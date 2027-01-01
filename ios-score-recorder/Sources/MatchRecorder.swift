import AVFoundation
import Combine
import Photos
import UIKit

final class MatchRecorder: NSObject, ObservableObject, AVCaptureVideoDataOutputSampleBufferDelegate, AVCaptureAudioDataOutputSampleBufferDelegate {
    let session = AVCaptureSession()
    @Published var status = "相機準備中…"
    @Published var alertMessage = ""
    @Published var showAlert = false
    @Published var busy = false
    @Published var finished = false
    @Published var previewReady = false

    private let videoOutput = AVCaptureVideoDataOutput()
    private let audioOutput = AVCaptureAudioDataOutput()
    private let queue = DispatchQueue(label: "tw.club7b.score-recorder")
    private var intent: Intent = .none
    private var pendingURL: URL?
    private var configured = false
    private var recordAttempts = 0
    private var recordingQueued = false
    private var recording = false
    private var finishing = false
    private var startedAt: Date?
    private var endedAt: Date?
    private var originalSaved = false
    private var movieOrientation = UIInterfaceOrientation.landscapeRight
    private var currentBoard: Scoreboard?
    private var encoder: LiveScoreEncoder?
    private var audioFormatKnown = false
    private var audioSampleRate = 44100.0
    private var audioChannels = 1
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
            AVCaptureDevice.requestAccess(for: .audio) { [weak self] mic in
                guard let self else { return }
                guard mic else { self.present("需要允許麥克風權限。"); return }
                self.queue.async { self.configureAndStart() }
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
            guard recording || finishing else {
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
            finishRecording()
        }
    }

    func discard() {
        queue.async { [weak self] in
            guard let self, intent == .none else { return }
            intent = .discard
            if recording || finishing {
                finishRecording()
            } else {
                removePending()
                DispatchQueue.main.async { self.finished = true }
            }
        }
    }

    func leaveIfIdle() {
        queue.async { [weak self] in
            guard let self, intent == .none else { return }
            if recording || finishing || pendingURL != nil {
                DispatchQueue.main.async { self.stopSaving() }
                return
            }
        }
    }

    private func configureAndStart() {
        guard !configured else { return }
        configured = true
        configureAudioSession()
        session.beginConfiguration()
        session.sessionPreset = .high
        let cameraReady = installCamera()
        videoOutput.alwaysDiscardsLateVideoFrames = true
        videoOutput.videoSettings = [
            kCVPixelBufferPixelFormatTypeKey as String: NSNumber(value: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange)
        ]
        videoOutput.setSampleBufferDelegate(self, queue: queue)
        audioOutput.setSampleBufferDelegate(self, queue: queue)
        if cameraReady, session.canAddOutput(videoOutput), session.canAddOutput(audioOutput) {
            if session.canSetSessionPreset(.hd1920x1080) { session.sessionPreset = .hd1920x1080 }
            session.addOutput(videoOutput)
            session.addOutput(audioOutput)
        }
        session.commitConfiguration()
        guard cameraReady, session.outputs.contains(where: { $0 === videoOutput }), session.outputs.contains(where: { $0 === audioOutput }) else {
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
            self?.currentBoard = board
        }
    }

    private func beginRecordingBody() {
        guard intent == .none, !recording, !finishing, session.isRunning, recordAttempts < 2 else { return }
        recordAttempts += 1
        if let connection = videoOutput.connection(with: .video) {
            connection.isEnabled = true
            CaptureOrientation.apply(connection, interface: movieOrientation)
        }
        if let connection = audioOutput.connection(with: .audio) {
            connection.isEnabled = true
        }
        recording = true
        startedAt = Date()
        endedAt = nil
        encoder = nil
        DispatchQueue.main.async { [weak self] in
            guard let self, !self.busy else { return }
            self.status = "● 錄影中"
        }
    }

    private func finishRecording() {
        guard recording || encoder != nil else {
            completeFinish(url: pendingURL, ok: pendingURL != nil)
            return
        }
        recording = false
        finishing = true
        if endedAt == nil { endedAt = Date() }
        guard let encoder else {
            finishing = false
            completeFinish(url: nil, ok: false)
            return
        }
        encoder.finish { [weak self] ok in
            self?.queue.async {
                guard let self else { return }
                self.finishing = false
                self.encoder = nil
                self.completeFinish(url: encoder.outputURL, ok: ok)
            }
        }
    }

    private func completeFinish(url: URL?, ok: Bool) {
        let bytes = url.flatMap { (try? FileManager.default.attributesOfItem(atPath: $0.path)[.size] as? NSNumber)?.int64Value } ?? 0
        if intent == .save, (ok || bytes > 0), let url {
            pendingURL = url
            DispatchQueue.main.async { self.persist(url) }
            return
        }
        if intent == .discard {
            if let url { try? FileManager.default.removeItem(at: url) }
            pendingURL = nil
            DispatchQueue.main.async { self.finished = true }
            return
        }
        if bytes > 0, let url {
            pendingURL = url
            DispatchQueue.main.async { self.status = "可保存" }
            return
        }
        if let url { try? FileManager.default.removeItem(at: url) }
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

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        if output === audioOutput {
            rememberAudioFormat(sampleBuffer)
            if recording { encoder?.appendAudio(sampleBuffer) }
            return
        }
        guard recording else { return }
        if encoder == nil {
            guard audioFormatKnown, let image = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
            let width = CVPixelBufferGetWidth(image)
            let height = CVPixelBufferGetHeight(image)
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("7b-score-\(UUID().uuidString).mp4")
            encoder = LiveScoreEncoder(url: url, width: width, height: height, sampleRate: audioSampleRate, channels: audioChannels)
            if encoder == nil {
                recording = false
                completeFinish(url: nil, ok: false)
                return
            }
        }
        _ = encoder?.appendVideo(sampleBuffer, board: currentBoard)
    }

    private func rememberAudioFormat(_ sample: CMSampleBuffer) {
        guard let format = CMSampleBufferGetFormatDescription(sample),
              let asbd = CMAudioFormatDescriptionGetStreamBasicDescription(format)?.pointee else { return }
        if asbd.mSampleRate > 0 { audioSampleRate = asbd.mSampleRate }
        if asbd.mChannelsPerFrame > 0 { audioChannels = Int(asbd.mChannelsPerFrame) }
        audioFormatKnown = true
    }

    private func installCamera() -> Bool {
        guard let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
              let cameraInput = try? AVCaptureDeviceInput(device: camera),
              session.canAddInput(cameraInput) else {
            present("無法啟動後方相機。")
            return false
        }
        session.addInput(cameraInput)
        guard let mic = AVCaptureDevice.default(for: .audio),
              let micInput = try? AVCaptureDeviceInput(device: mic),
              session.canAddInput(micInput) else {
            present("無法啟動麥克風。")
            return false
        }
        session.addInput(micInput)
        return true
    }

    private func configureAudioSession() {
        let audio = AVAudioSession.sharedInstance()
        do {
            try audio.setCategory(.playAndRecord, mode: .videoRecording, options: [.defaultToSpeaker, .allowBluetooth])
            try audio.setActive(true)
        } catch {
            present("無法啟動麥克風。")
        }
    }

    private func persist(_ url: URL) {
        let task = UIApplication.shared.beginBackgroundTask(withName: "7b-save") { [weak self] in
            self?.saveOriginalNow()
        }
        let endTask = {
            if task != .invalid { UIApplication.shared.endBackgroundTask(task) }
        }
        queue.async { [weak self] in
            guard let self else {
                DispatchQueue.main.async(execute: endTask)
                return
            }
            if self.session.isRunning { self.session.stopRunning() }
            let durable = RecordingVault.keep(url, roomId: self.roomId, startedAt: self.startedAt ?? Date(), endedAt: self.endedAt ?? Date())
            self.pendingURL = durable
            DispatchQueue.main.async {
                self.status = "保存中…"
                self.saveScoredClip(durable, done: endTask)
            }
        }
    }

    private func saveOriginalNow() {
        queue.async { [weak self] in
            guard let self, let url = self.pendingURL, !self.originalSaved else { return }
            DispatchQueue.main.async { self.savePhoto(url) { saved in
                if saved { self.originalSaved = true; RecordingVault.markPhotosSaved(url) }
            } }
        }
    }

    private func saveScoredClip(_ url: URL, done: @escaping () -> Void) {
        savePhoto(url) { [weak self] saved in
            guard let self else { done(); return }
            guard saved else {
                done()
                return
            }
            self.originalSaved = true
            RecordingVault.markPhotosSaved(url)
            self.finishSaved(url)
            done()
        }
    }

    private func finishSaved(_ url: URL) {
        let started = startedAt ?? Date()
        let ended = endedAt ?? Date()
        let copy = FileManager.default.temporaryDirectory.appendingPathComponent("7b-upload-\(UUID().uuidString).\(url.pathExtension)")
        try? FileManager.default.copyItem(at: url, to: copy)
        RecordingUploadQueue.shared.take(file: copy, roomId: roomId, startedAt: started, endedAt: ended)
        RecordingVault.remove(url)
        queue.async { [weak self] in self?.pendingURL = nil }
        DispatchQueue.main.async { self.finished = true }
    }

    private func savePhoto(_ url: URL, done: @escaping (Bool) -> Void) {
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { [weak self] allowed in
            guard let self else { done(false); return }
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
                done(false)
                return
            }
            PHPhotoLibrary.shared().performChanges({
                PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: url)
            }) { [weak self] success, _ in
                guard let self else { done(false); return }
                if !success {
                    self.queue.async { [weak self] in self?.intent = .none }
                    DispatchQueue.main.async {
                        self.busy = false
                        self.status = "影片保存失敗"
                        self.present("影片保存失敗")
                    }
                }
                done(success)
            }
        }
    }

    private func removePending() {
        if let url = pendingURL { try? FileManager.default.removeItem(at: url) }
        pendingURL = nil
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
