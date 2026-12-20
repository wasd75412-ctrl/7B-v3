import Foundation

struct UploadEntry: Codable {
    var id: String
    var roomId: String
    var startMs: Int64
    var endMs: Int64
    var fileName: String
    var title: String
    var details: String
    var sessionURL: String
    var videoId: String
    var playlistAdded: Bool
    var message: String
}

final class RecordingUploadQueue {
    static let shared = RecordingUploadQueue()
    var onStatus: ((String) -> Void)?
    var onTimeline: ((String) -> Void)?

    private let lock = NSLock()
    private var entries: [UploadEntry] = []
    private var working = false
    private let directory: URL

    private init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        directory = base.appendingPathComponent("uploads", isDirectory: true)
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        if let data = try? Data(contentsOf: directory.appendingPathComponent("uploads.json")),
           let saved = try? JSONDecoder().decode([UploadEntry].self, from: data) {
            entries = saved
        }
    }

    func take(file: URL, roomId: String, startedAt: Date, endedAt: Date) {
        let id = UUID().uuidString
        let name = id + ".mp4"
        let dest = directory.appendingPathComponent(name)
        do {
            try FileManager.default.moveItem(at: file, to: dest)
        } catch {
            try? FileManager.default.copyItem(at: file, to: dest)
            try? FileManager.default.removeItem(at: file)
        }
        let entry = UploadEntry(
            id: id,
            roomId: roomId,
            startMs: Self.millis(startedAt),
            endMs: Self.millis(endedAt),
            fileName: name,
            title: "",
            details: "",
            sessionURL: "",
            videoId: "",
            playlistAdded: false,
            message: ""
        )
        lock.lock()
        entries.append(entry)
        persist()
        lock.unlock()
        resume(automatic: false)
    }

    func visibleTimeline() -> String {
        lock.lock()
        let text = entries.reversed().compactMap { $0.details.isEmpty ? nil : $0.details }.joined(separator: "\n\n")
        lock.unlock()
        return text
    }

    func resume(automatic: Bool) {
        lock.lock()
        let busy = working
        if !busy { working = true }
        lock.unlock()
        guard !busy else { return }
        step(automatic: automatic)
    }

    private func step(automatic: Bool) {
        let now = Self.millis(Date())
        lock.lock()
        var markedOld = false
        for index in entries.indices {
            let entry = entries[index]
            if entry.videoId.isEmpty && !RecordingTimeline.sameDay(startMs: entry.startMs, nowMs: now) && entry.message != "僅今日自動上傳" {
                entries[index].message = "僅今日自動上傳"
                markedOld = true
            }
        }
        if markedOld { persist() }
        let index = entries.firstIndex { entry in
            if entry.playlistAdded && !entry.videoId.isEmpty { return false }
            if automatic && (entry.message == "今日上傳額度已滿" || entry.message == "上傳失敗") { return false }
            if entry.videoId.isEmpty && !RecordingTimeline.sameDay(startMs: entry.startMs, nowMs: now) { return false }
            return true
        }
        lock.unlock()
        guard let index else {
            finishBatch(message: latestMessage())
            return
        }
        var entry = entries[index]
        if entry.details.isEmpty || (RecordingTimeline.sameDay(startMs: entry.startMs, nowMs: now) && !RecordingTimeline.hasGameChapter(entry.details)) {
            prepare(index: index, automatic: automatic)
            return
        }
        proceed(index: index, automatic: automatic)
    }

    private func proceed(index: Int, automatic: Bool) {
        let now = Self.millis(Date())
        let entry = entries[index]
        if entry.videoId.isEmpty && !RecordingTimeline.sameDay(startMs: entry.startMs, nowMs: now) {
            update(index: index, message: "僅今日自動上傳")
            step(automatic: automatic)
            return
        }
        if !YouTubeAccount.shared.isLinked {
            update(index: index, message: "YouTube 未連結")
            finishBatch(message: "YouTube 未連結")
            return
        }
        if UploadNetwork.isHotspotOnly() {
            update(index: index, message: "個人熱點不上傳")
            finishBatch(message: "個人熱點不上傳")
            return
        }
        if !UploadNetwork.isConnected() {
            update(index: index, message: "等待 Wi-Fi")
            finishBatch(message: "等待 Wi-Fi")
            return
        }
        upload(index: index, automatic: automatic)
    }

    private func prepare(index: Int, automatic: Bool) {
        let entry = entries[index]
        MatchHistoryClient.load(roomId: entry.roomId, endedSinceMs: entry.startMs) { [weak self] room, archived in
            guard let self else { return }
            let matches = RecordingTimeline.matches(room: room, archived: archived)
            let fresh = RecordingTimeline.timeline(matches: matches, recordingStartMs: entry.startMs, recordingEndMs: entry.endMs)
            var details = fresh
            if RecordingTimeline.hasGameChapter(entry.details), RecordingTimeline.gameCount(fresh) < RecordingTimeline.gameCount(entry.details) {
                details = entry.details
            }
            let title = RecordingTimeline.title(startMs: entry.startMs, ordinal: self.ordinal(for: entry))
            if details == entry.details {
                self.proceed(index: index, automatic: automatic)
                return
            }
            self.update(index: index, title: title, details: details)
            self.step(automatic: automatic)
        }
    }

    private func upload(index: Int, automatic: Bool) {
        let entry = entries[index]
        if !entry.videoId.isEmpty {
            YouTubeAccount.shared.token { [weak self] token in
                guard let self, let token else {
                    self?.update(index: index, message: "YouTube 未連結")
                    self?.finishBatch(message: "YouTube 未連結")
                    return
                }
                YouTubeUploader.shared.addToPlaylist(token: token, videoId: entry.videoId) { playlist in
                    if case .success = playlist { self.update(index: index, playlistAdded: true) }
                    YouTubeUploader.shared.finish(token: token, videoId: entry.videoId, title: entry.title, description: entry.details) { _ in
                        self.update(index: index, message: "已上傳")
                        self.step(automatic: automatic)
                    }
                }
            }
            return
        }
        YouTubeAccount.shared.token { [weak self] token in
            guard let self else { return }
            guard let token else {
                self.update(index: index, message: "YouTube 未連結")
                self.finishBatch(message: "YouTube 未連結")
                return
            }
            let file = self.directory.appendingPathComponent(entry.fileName)
            let length = ((try? FileManager.default.attributesOfItem(atPath: file.path))?[.size] as? NSNumber)?.int64Value ?? 0
            let begin: (String) -> Void = { sessionURL in
                self.update(index: index, sessionURL: sessionURL)
                YouTubeUploader.shared.upload(sessionURL: sessionURL, token: token, file: file, length: length, progress: { percent in
                    self.update(index: index, message: "上傳中 \(percent)%")
                }) { result in
                    self.uploaded(index: index, automatic: automatic, token: token, file: file, result: result)
                }
            }
            if !entry.sessionURL.isEmpty {
                begin(entry.sessionURL)
                return
            }
            YouTubeUploader.shared.createSession(token: token, title: entry.title, description: entry.details, length: length) { result in
                switch result {
                case let .success(sessionURL):
                    begin(sessionURL)
                case let .failure(error):
                    self.fail(index: index, error: error)
                }
            }
        }
    }

    private func uploaded(index: Int, automatic: Bool, token: String, file: URL, result: Result<String, Error>) {
        switch result {
        case let .failure(error):
            fail(index: index, error: error)
        case let .success(videoId):
            update(index: index, videoId: videoId, message: "上傳中 100%")
            try? FileManager.default.removeItem(at: file)
            let entry = entries[index]
            YouTubeUploader.shared.addToPlaylist(token: token, videoId: videoId) { [weak self] playlist in
                guard let self else { return }
                if case .success = playlist { self.update(index: index, playlistAdded: true) }
                YouTubeUploader.shared.finish(token: token, videoId: videoId, title: entry.title, description: entry.details) { _ in
                    self.update(index: index, message: "已上傳")
                    self.step(automatic: automatic)
                }
            }
        }
    }

    private func fail(index: Int, error: Error) {
        let quota = (error as? YouTubeFailure)?.isQuota == true
        update(index: index, message: quota ? "今日上傳額度已滿" : "上傳失敗")
        finishBatch(message: quota ? "今日上傳額度已滿" : "上傳失敗")
    }

    private func update(index: Int, title: String? = nil, details: String? = nil, sessionURL: String? = nil, videoId: String? = nil, playlistAdded: Bool? = nil, message: String? = nil) {
        lock.lock()
        guard entries.indices.contains(index) else {
            lock.unlock()
            return
        }
        if let title { entries[index].title = title }
        if let details { entries[index].details = details }
        if let sessionURL { entries[index].sessionURL = sessionURL }
        if let videoId { entries[index].videoId = videoId }
        if let playlistAdded { entries[index].playlistAdded = playlistAdded }
        if let message { entries[index].message = message }
        let timelineChanged = details != nil
        persist()
        let text = entries[index].message
        lock.unlock()
        if timelineChanged { publishTimeline() }
        if !text.isEmpty { publish(text) }
    }

    private func ordinal(for entry: UploadEntry) -> Int {
        let date = RecordingTimeline.dateKey(startMs: entry.startMs)
        return entries.reduce(1) { count, other in
            count + (other.startMs < entry.startMs && RecordingTimeline.dateKey(startMs: other.startMs) == date ? 1 : 0)
        }
    }

    private func latestMessage() -> String {
        entries.last(where: { !$0.message.isEmpty })?.message ?? ""
    }

    private func finishBatch(message: String) {
        lock.lock()
        working = false
        lock.unlock()
        publish(message)
    }

    private func persist() {
        if let data = try? JSONEncoder().encode(entries) {
            try? data.write(to: directory.appendingPathComponent("uploads.json"), options: .atomic)
        }
    }

    private func publish(_ text: String) {
        DispatchQueue.main.async { self.onStatus?(text) }
    }

    private func publishTimeline() {
        let text = visibleTimeline()
        DispatchQueue.main.async { self.onTimeline?(text) }
    }

    private static func millis(_ date: Date) -> Int64 {
        Int64(date.timeIntervalSince1970 * 1000)
    }
}
