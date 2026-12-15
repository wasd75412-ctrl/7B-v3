MatchRecorder.swift 187L cognitive
// d:\Data\ChatGPT\7B羽球社\ios-score-recorder\Sources\MatchRecorder.swift
§ function function (L26-L42)
    func stopSaving() {
        queue.async { [weak self] in
            guard let self else { return }
            if let url = pendingURL {
                DispatchQueue.main.async { self.busy = true; self.status = "保存中…"; self.persist(url) }
                return
            }
            guard intent == .none else { return }
            guard output.isRecording else {
                DispatchQueue.main.async { self.status = "錄影正在準備中" }
                return
            }
            intent = .save
            DispatchQueue.main.async { self.busy = true; self.status = "保存中…" }
            output.stopRecording()
        }
    }
// ... 1 lines omitted
§ function function (L44-L55)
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
// ... 1 lines omitted
§ function function (L57-L64)
    func leaveIfIdle() {
        queue.async { [weak self] in
            guard let self, intent == .none else { return }
            intent = .discard
            if output.isRecording { output.stopRecording() }
            else { removePending() }
        }
    }
// ... 1 lines omitted
§ function function (L66-L87)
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
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("7b-score-\(UUID().uuidString).mov")
        DispatchQueue.main.sync {
            if let connection = self.output.connection(with: .video) { CaptureOrientation.apply(connection) }
        }
        output.startRecording(to: url, recordingDelegate: self)
    }
// ... 1 lines omitted
§ function function (L89-L103)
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
// ... 8 lines omitted
§ function function (L112-L133)
    func fileOutput(_ output: AVCaptureFileOutput, didFinishRecordingTo outputFileURL: URL, from connections: [AVCaptureConnection], error: Error?) {
        queue.async { [weak self] in
            guard let self else { return }
            if intent == .save, recordingSucceeded(error) {
                pendingURL = outputFileURL
                DispatchQueue.main.async { self.persist(outputFileURL) }
                return
            }
            try? FileManager.default.removeItem(at: outputFileURL)
            pendingURL = nil
            if intent == .save {
                intent = .none
                DispatchQueue.main.async {
                    self.busy = false
                    self.status = "影片保存失敗"
                    self.present("影片保存失敗")
                }
                return
            }
            DispatchQueue.main.async { self.finished = true }
        }
    }
// ... 1 lines omitted
§ function function (L135-L167)
    private func persist(_ url: URL) {
        Task { [weak self] in
            guard let self else { return }
            let allowed = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
            guard allowed == .authorized || allowed == .limited else {
                self.queue.async { [weak self] in
                    self?.intent = .none
                    self?.pendingURL = url
                }
                await MainActor.run {
                    self.busy = false
                    self.status = "尚未保存"
                    self.present("需要允許加入照片的權限。")
                }
                return
            }
            do {
                try await PHPhotoLibrary.shared().performChanges {
                    PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: url)
                }
                self.queue.async { [weak self] in self?.pendingURL = nil }
                try? FileManager.default.removeItem(at: url)
                await MainActor.run { self.finished = true }
            } catch {
                self.queue.async { [weak self] in self?.intent = .none }
                await MainActor.run {
                    self.busy = false
                    self.status = "尚未保存"
                    self.present("影片保存失敗")
                }
            }
        }
    }
7/16 chunks shown (1051 tokens)
[lean-ctx] full source: read "d:\Data\ChatGPT\7B羽球社\ios-score-recorder\Sources\MatchRecorder.swift" directly (no MCP)  ·  or ctx_read("d:\Data\ChatGPT\7B羽球社\ios-score-recorder\Sources\MatchRecorder.swift", mode="full")
