import AVFoundation
import Combine
import Photos
import UIKit

final class MatchRecorder: NSObject, ObservableObject, AVCaptureFileOutputRecordingDelegate {
    let session = AVCaptureSession()
    @Published var status = "相機準備中…"
    @Published var alertMessage = ""
    @Published var showAlert = false
    @Published var busy = false
    @Published var finished = false
    @Published var previewReady = false

    private let output = AVCaptureMovieFileOutput()
    private let queue = DispatchQueue(label: "tw.club7b.score-recorder")
    private var intent: Intent = .none
    private var pendingURL: URL?
    private var configured = false
    private var recordAttempts = 0
    private var recordingQueued = false
    private var startedAt: Date?
    private var movieOrientation = UIInterfaceOrientation.landscapeRight
    private var marks: [(date: Date, board: Scoreboard)] = []
    var orientationWindow: () -> UIWindow? = { nil }
    private let roomId: String

    init(roomId: String) {
        self.roomId = roomId
        super.init()
    }

    func start() {
        CaptureOrientation.capture(window: orientationWindow())
        AVCaptureDevice.requestAccess(for: .video) { [weak self] camera in
            guard let self else { return }
            guard camera else { self.present("需要允許相機權限。"); return }
            AVCaptureDevice.requestAccess(for: .audio) { [weak self] _ in
                self?.queue.async { self?.configureAndStart() }
            }
        }
    }

    func stopSaving() {
        queue.async { [weak self] in
            guard let self else { return }
            if let url = pendingURL {
                DispatchQueue.main.async { self.busy = true; self.status = "保存中…"; self.persist(url) }
                return
            }
            guard intent == .none else { return }
            guard output.isRecording else {
                DispatchQueue.main.async {
                    self.busy = false
                    if self.recordAttempts == 0 {
                        self.status = "相機準備中…"
                    } else {
                        self.status = "沒有可保存的影片"
                        self.finished = true
                    }
                }
                return
            }
            intent = .save
            DispatchQueue.main.async { self.busy = true; self.status = "保存中…" }
            output.stopRecording()
        }
    }

    func discard() {
        queue.async { [weak self] in
            guard let self, intent == .none else { return }
            intent = .discard
            if output.isRecording {
                output.stopRecording()
            } else {
                removePending()
                DispatchQueue.main.async { self.finished = true }
            }
        }
    }

    func leaveIfIdle() {
        queue.async { [weak self] in
            guard let self, intent == .none else { return }
            intent = .discard
            if output.isRecording { output.stopRecording() }
            else { removePending() }
        }
    }

    private func configureAndStart() {
        guard !configured else { return }
        configured = true
        session.beginConfiguration()
        session.sessionPreset = .high
        let cameraReady = installCamera()
        if cameraReady, session.canAddOutput(output) {
            if session.canSetSessionPreset(.hd1920x1080) { session.sessionPreset = .hd1920x1080 }
            session.addOutput(output)
        }
        session.commitConfiguration()
        guard cameraReady, session.outputs.contains(where: { $0 === output }) else {
            if cameraReady { present("裝置不支援影片輸出。") }
            return
        }
        session.startRunning()
        DispatchQueue.main.async { self.previewReady = true }
    }

    func beginRecording() {
        queue.async { [weak self] in
            guard let self, !recordingQueued else { return }
            recordingQueued = true
            queue.asyncAfter(deadline: .now() + 0.35) { [weak self] in
                DispatchQueue.main.async {
                    guard let self else { return }
                    let orientation = CaptureOrientation.capture(window: self.orientationWindow())
                    self.queue.async {
                        self.movieOrientation = orientation
                        self.beginRecordingBody()
                    }
                }
            }
        }
    }

    func note(_ board: Scoreboard) {
        queue.async { [weak self] in
            guard let self else { return }
            if self.marks.last?.board == board { return }
            self.marks.append((Date(), board))
        }
    }

    private func beginRecordingBody() {
        guard intent == .none, !output.isRecording, session.isRunning, recordAttempts < 2 else { return }
        recordAttempts += 1
        output.movieFragmentInterval = .invalid
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("7b-score-\(UUID().uuidString).mov")
        if let connection = output.connection(with: .video) {
            connection.isEnabled = true
            CaptureOrientation.apply(connection, interface: movieOrientation)
        }
        output.startRecording(to: url, recordingDelegate: self)
    }

    private func installCamera() -> Bool {
        guard let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
              let cameraInput = try? AVCaptureDeviceInput(device: camera),
              session.canAddInput(cameraInput) else {
            present("無法啟動後方相機。")
            return false
        }
        session.addInput(cameraInput)
        if let mic = AVCaptureDevice.default(for: .audio),
           let micInput = try? AVCaptureDeviceInput(device: mic),
           session.canAddInput(micInput) {
            session.addInput(micInput)
        }
        return true
    }

    func fileOutput(_ output: AVCaptureFileOutput, didStartRecordingTo fileURL: URL, from connections: [AVCaptureConnection]) {
        queue.async { [weak self] in
            if self?.startedAt == nil { self?.startedAt = Date() }
        }
        DispatchQueue.main.async { [weak self] in
            guard let self, !self.busy else { return }
            self.status = "● 錄影中"
        }
    }

    func fileOutput(_ output: AVCaptureFileOutput, didFinishRecordingTo outputFileURL: URL, from connections: [AVCaptureConnection], error: Error?) {
        queue.async { [weak self] in
            guard let self else { return }
            if intent == .save, recordingSucceeded(error) {
                pendingURL = outputFileURL
                DispatchQueue.main.async { self.persist(outputFileURL) }
                return
            }
            let bytes = (try? FileManager.default.attributesOfItem(atPath: outputFileURL.path)[.size] as? NSNumber)?.int64Value ?? 0
            if intent == .save, recordingSucceeded(error) || bytes > 0 {
                pendingURL = outputFileURL
                DispatchQueue.main.async { self.persist(outputFileURL) }
                return
            }
            if intent == .discard {
                try? FileManager.default.removeItem(at: outputFileURL)
                pendingURL = nil
                DispatchQueue.main.async { self.finished = true }
                return
            }
            if bytes > 0 {
                pendingURL = outputFileURL
                DispatchQueue.main.async { self.status = "可保存" }
                return
            }
            try? FileManager.default.removeItem(at: outputFileURL)
            pendingURL = nil
            if intent == .save {
                intent = .none
                DispatchQueue.main.async {
                    self.busy = false
                    self.status = "影片保存失敗"
                    self.finished = true
                    self.present("影片保存失敗")
                }
                return
            }
            if recordAttempts < 2 {
                beginRecordingBody()
                return
            }
            DispatchQueue.main.async {
                self.busy = false
                self.status = "錄影中斷"
            }
        }
    }

    private func persist(_ url: URL) {
        let task = UIApplication.shared.beginBackgroundTask(withName: "7b-save") {}
        let endTask = {
            if task != .invalid { UIApplication.shared.endBackgroundTask(task) }
        }
        queue.async { [weak self] in
            guard let self else {
                DispatchQueue.main.async(execute: endTask)
                return
            }
            if self.session.isRunning { self.session.stopRunning() }
            let samples = self.exportSamples()
            DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                let burned = ScoreBurner.export(source: url, samples: samples) { fraction in
                    let percent = Int((fraction * 100).rounded())
                    DispatchQueue.main.async { self?.status = "寫入比分 \(percent)%" }
                }
                let file = burned ?? url
                if burned != nil { try? FileManager.default.removeItem(at: url) }
                self?.queue.async { self?.pendingURL = file }
                DispatchQueue.main.async {
                    guard let self else {
                        endTask()
                        return
                    }
                    self.status = "保存中…"
                    self.savePhoto(file, done: endTask)
                }
            }
        }
    }

    private func exportSamples() -> [ScoreSample] {
        let start = startedAt ?? marks.first?.date ?? Date()
        var samples = marks.map { mark in
            ScoreSample(
                seconds: max(0, mark.date.timeIntervalSince(start)),
                teamA: mark.board.teamA,
                scoreA: mark.board.scoreA,
                teamB: mark.board.teamB,
                scoreB: mark.board.scoreB
            )
        }
        if let first = samples.first, first.seconds > 0 {
            var opening = first
            opening.seconds = 0
            samples.insert(opening, at: 0)
        }
        return samples
    }

    private func savePhoto(_ url: URL, done: @escaping () -> Void) {
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { [weak self] allowed in
            guard let self else { done(); return }
            guard allowed == .authorized || allowed == .limited else {
                self.queue.async { [weak self] in
                    self?.intent = .none
                    self?.pendingURL = url
                }
                DispatchQueue.main.async {
                    self.busy = false
                    self.status = "尚未保存"
                    self.present("需要允許加入照片的權限。")
                }
                done()
                return
            }
            PHPhotoLibrary.shared().performChanges({
                PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: url)
            }) { [weak self] success, _ in
                guard let self else { done(); return }
                if success {
                    let started = self.startedAt ?? Date()
                    RecordingUploadQueue.shared.take(file: url, roomId: self.roomId, startedAt: started, endedAt: Date())
                    self.queue.async { [weak self] in self?.pendingURL = nil }
                    DispatchQueue.main.async { self.finished = true }
                } else {
                    self.queue.async { [weak self] in self?.intent = .none }
                    DispatchQueue.main.async {
                        self.busy = false
                        self.status = "影片保存失敗"
                        self.finished = true
                        self.present("影片保存失敗")
                    }
                }
                done()
            }
        }
    }

    private func removePending() {
        if let url = pendingURL { try? FileManager.default.removeItem(at: url) }
        pendingURL = nil
    }

    private func recordingSucceeded(_ error: Error?) -> Bool {
        guard let error else { return true }
        return ((error as NSError).userInfo[AVErrorRecordingSuccessfullyFinishedKey] as? Bool) == true
    }

    private func present(_ message: String) {
        DispatchQueue.main.async { [weak self] in
            self?.status = message
            self?.alertMessage = message
            self?.showAlert = true
        }
    }

    private enum Intent { case none, save, discard }
}
