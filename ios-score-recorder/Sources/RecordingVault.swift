import Foundation
import Photos

enum RecordingVault {
    private static let folderName = "recordings"

    static func keep(_ source: URL, roomId: String, startedAt: Date, endedAt: Date) -> URL {
        let directory = directoryURL()
        let ext = source.pathExtension.isEmpty ? "mp4" : source.pathExtension
        let name = UUID().uuidString + "." + ext
        let dest = directory.appendingPathComponent(name)
        do {
            try FileManager.default.moveItem(at: source, to: dest)
        } catch {
            try? FileManager.default.copyItem(at: source, to: dest)
            try? FileManager.default.removeItem(at: source)
        }
        writeMeta(name: name, roomId: roomId, startedAt: startedAt, endedAt: endedAt, photosSaved: false)
        return dest
    }

    static func markPhotosSaved(_ file: URL) {
        let name = file.lastPathComponent
        guard let meta = readMeta(name: name) else { return }
        writeMeta(name: name, roomId: meta["roomId"] as? String ?? "", startedAt: dateValue(meta["startedAt"]), endedAt: dateValue(meta["endedAt"]), photosSaved: true)
    }

    static func remove(_ file: URL) {
        try? FileManager.default.removeItem(at: file)
        try? FileManager.default.removeItem(at: metaURL(file.lastPathComponent))
    }

    static func recover() {
        let directory = directoryURL()
        let files = (try? FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)) ?? []
        for file in files where file.pathExtension.lowercased() == "mov" || file.pathExtension.lowercased() == "mp4" {
            let meta = readMeta(name: file.lastPathComponent) ?? [:]
            let photosSaved = meta["photosSaved"] as? Bool ?? false
            if photosSaved {
                queueUpload(file: file, meta: meta)
                continue
            }
            saveRecovered(file: file, meta: meta)
        }
    }

    private static func saveRecovered(file: URL, meta: [String: Any]) {
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { allowed in
            guard allowed == .authorized || allowed == .limited else { return }
            PHPhotoLibrary.shared().performChanges({
                PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: file)
            }) { success, _ in
                guard success else { return }
                markPhotosSaved(file)
                queueUpload(file: file, meta: meta)
            }
        }
    }

    private static func queueUpload(file: URL, meta: [String: Any]) {
        let roomId = (meta["roomId"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let started = dateValue(meta["startedAt"])
        let ended = dateValue(meta["endedAt"])
        guard !roomId.isEmpty else {
            remove(file)
            return
        }
        let copy = FileManager.default.temporaryDirectory.appendingPathComponent("7b-recover-\(UUID().uuidString).\(file.pathExtension)")
        try? FileManager.default.copyItem(at: file, to: copy)
        RecordingUploadQueue.shared.take(file: copy, roomId: roomId, startedAt: started, endedAt: ended)
        remove(file)
    }

    private static func directoryURL() -> URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let directory = base.appendingPathComponent(folderName, isDirectory: true)
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        return directory
    }

    private static func metaURL(_ name: String) -> URL {
        directoryURL().appendingPathComponent(name + ".json")
    }

    private static func dateValue(_ value: Any?) -> Date {
        if let seconds = value as? Double { return Date(timeIntervalSince1970: seconds) }
        if let seconds = value as? NSNumber { return Date(timeIntervalSince1970: seconds.doubleValue) }
        return Date()
    }

    private static func writeMeta(name: String, roomId: String, startedAt: Date, endedAt: Date, photosSaved: Bool) {
        let payload: [String: Any] = [
            "roomId": roomId,
            "startedAt": startedAt.timeIntervalSince1970,
            "endedAt": endedAt.timeIntervalSince1970,
            "photosSaved": photosSaved
        ]
        if let data = try? JSONSerialization.data(withJSONObject: payload) {
            try? data.write(to: metaURL(name), options: .atomic)
        }
    }

    private static func readMeta(name: String) -> [String: Any]? {
        guard let data = try? Data(contentsOf: metaURL(name)),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        return json
    }
}
