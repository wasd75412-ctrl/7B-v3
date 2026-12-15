import Combine
import Foundation

struct LiveMatch {
    var active: Bool
    var teamA: [String]
    var teamB: [String]
    var scoreA: Int
    var scoreB: Int
    var syncEpoch: Int
    var updatedAt: Date
}

enum FirestoreDecode {
    static func documentFields(_ json: [String: Any]) -> [String: Any] {
        decodeMap(json["fields"])
    }

    static func decodeMap(_ value: Any?) -> [String: Any] {
        guard let fields = value as? [String: Any] else { return [:] }
        var decoded: [String: Any] = [:]
        for (key, raw) in fields {
            decoded[key] = decode(raw)
        }
        return decoded
    }

    static func decode(_ value: Any?) -> Any? {
        guard let map = value as? [String: Any] else { return nil }
        if map["nullValue"] != nil { return nil }
        if let text = map["stringValue"] as? String { return text }
        if let number = map["integerValue"] as? String, let parsed = Int(number) { return parsed }
        if let number = map["integerValue"] as? Int { return number }
        if let number = map["doubleValue"] as? Double { return number }
        if let number = map["doubleValue"] as? String, let parsed = Double(number) { return parsed }
        if let number = map["doubleValue"] as? Int { return number }
        if let stamp = map["timestampValue"] as? String { return stamp }
        if map["booleanValue"] != nil { return bool(map["booleanValue"]) }
        if let array = map["arrayValue"] as? [String: Any] {
            let values = array["values"] as? [Any] ?? []
            return values.compactMap { decode($0) }
        }
        if let object = map["mapValue"] as? [String: Any] {
            return decodeMap(object["fields"])
        }
        return nil
    }

    static func date(_ value: Any?) -> Date {
        guard let text = value as? String else { return .distantPast }
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let parsed = fractional.date(from: text) { return parsed }
        let plain = ISO8601DateFormatter()
        plain.formatOptions = [.withInternetDateTime]
        return plain.date(from: text) ?? .distantPast
    }

    private static func bool(_ value: Any?) -> Bool {
        if let flag = value as? Bool { return flag }
        if let number = value as? NSNumber { return number.boolValue }
        if let text = value as? String { return text == "true" }
        return false
    }
}

enum LiveScoreParse {
    static func match(fields: [String: Any]) -> LiveMatch? {
        let match = fields["match"] as? [String: Any] ?? [:]
        guard !match.isEmpty else { return nil }
        let scores = integers(match["scores"])
        return LiveMatch(
            active: match["active"] as? Bool ?? false,
            teamA: strings(match["teamA"]),
            teamB: strings(match["teamB"]),
            scoreA: scores.first ?? 0,
            scoreB: scores.dropFirst().first ?? 0,
            syncEpoch: integer(match["syncEpoch"]),
            updatedAt: FirestoreDecode.date(fields["updatedAt"])
        )
    }

    static func names(roster fields: [String: Any]) -> [String: String] {
        var names: [String: String] = [:]
        let roster = fields["roster"] as? [Any] ?? []
        for item in roster {
            guard let player = item as? [String: Any] else { continue }
            let id = player["id"] as? String ?? ""
            let name = (player["name"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if !id.isEmpty && !name.isEmpty { names[id] = name }
        }
        return names
    }

    static func newer(_ first: LiveMatch?, _ second: LiveMatch?) -> LiveMatch? {
        switch (first, second) {
        case let (lhs?, rhs?):
            if lhs.syncEpoch != rhs.syncEpoch { return lhs.syncEpoch > rhs.syncEpoch ? lhs : rhs }
            return lhs.updatedAt >= rhs.updatedAt ? lhs : rhs
        case let (lhs?, nil): return lhs
        case let (nil, rhs?): return rhs
        default: return nil
        }
    }

    static func board(_ match: LiveMatch, names: [String: String]) -> Scoreboard? {
        guard match.active, !match.teamA.isEmpty, !match.teamB.isEmpty else { return nil }
        return Scoreboard(
            teamA: label(match.teamA, names: names),
            teamB: label(match.teamB, names: names),
            scoreA: match.scoreA,
            scoreB: match.scoreB
        )
    }

    private static func label(_ ids: [String], names: [String: String]) -> String {
        ids.map { names[$0] ?? "球員" }.joined(separator: "・")
    }

    private static func strings(_ value: Any?) -> [String] {
        (value as? [Any] ?? []).compactMap { item in
            let text = (item as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            return text.isEmpty ? nil : text
        }
    }

    private static func integers(_ value: Any?) -> [Int] {
        (value as? [Any] ?? []).map { integer($0) }
    }

    private static func integer(_ value: Any?) -> Int {
        if let number = value as? Int { return max(0, number) }
        if let number = value as? Double { return max(0, Int(number)) }
        if let number = value as? NSNumber { return max(0, number.intValue) }
        return 0
    }
}

final class LiveScoreClient: ObservableObject {
    @Published var board: Scoreboard?
    @Published var status = "連線中…"
    private var timer: Timer?
    private let roomId: String
    private var refreshing = false

    init(roomId: String) { self.roomId = roomId }

    func start() {
        guard timer == nil else { return }
        refresh()
        let timer = Timer(timeInterval: 1, repeats: true) { [weak self] _ in self?.refresh() }
        RunLoop.main.add(timer, forMode: .common)
        self.timer = timer
    }

    func stop() {
        timer?.invalidate()
        timer = nil
    }

    private func refresh() {
        guard !refreshing else { return }
        refreshing = true
        let state = FetchState()
        let updates = DispatchQueue(label: "tw.club7b.live-score")
        let group = DispatchGroup()
        group.enter()
        get(path: "badmintonRooms/\(encodedRoom)") { result in
            updates.async {
                if case let .success(value) = result { state.room = value } else { state.failed = true }
                group.leave()
            }
        }
        group.enter()
        get(path: "badmintonRooms/\(encodedRoom)/liveScore/current") { result in
            updates.async {
                if case let .success(value) = result { state.live = value } else { state.failed = true }
                group.leave()
            }
        }
        group.notify(queue: .main) { [weak self] in
            guard let self else { return }
            self.refreshing = false
            self.apply(state)
        }
    }

    private func apply(_ state: FetchState) {
        if state.failed {
            noteFailure()
            return
        }
        if state.room.status == 404 {
            board = nil
            status = "找不到球局"
            return
        }
        guard state.room.status == 200, let roomJSON = state.room.json else {
            noteFailure()
            return
        }
        let roomFields = FirestoreDecode.documentFields(roomJSON)
        let liveFields = state.live.status == 200 ? FirestoreDecode.documentFields(state.live.json ?? [:]) : [:]
        let match = LiveScoreParse.newer(LiveScoreParse.match(fields: roomFields), LiveScoreParse.match(fields: liveFields))
        guard let match else {
            board = nil
            status = "等待比賽"
            return
        }
        if let board = LiveScoreParse.board(match, names: LiveScoreParse.names(roster: roomFields)) {
            self.board = board
            status = ""
        } else {
            board = nil
            status = "等待比賽"
        }
    }

    private func noteFailure() {
        guard board == nil else { return }
        status = "比分連線失敗"
    }

    private var encodedRoom: String {
        roomId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? roomId
    }

    private func get(path: String, completion: @escaping (Result<FetchPayload, Error>) -> Void) {
        guard let url = URL(string: "https://firestore.googleapis.com/v1/projects/badminton-7a1c3/databases/(default)/documents/\(path)?key=\(Self.apiKey)") else {
            completion(.failure(URLError(.badURL)))
            return
        }
        URLSession.shared.dataTask(with: url) { data, response, error in
            if let error {
                completion(.failure(error))
                return
            }
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard status == 200, let data else {
                completion(.success(FetchPayload(status: status, json: nil)))
                return
            }
            let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
            completion(.success(FetchPayload(status: status, json: json ?? nil)))
        }.resume()
    }

    // Same public web client key. Room documents are world-readable.
    private static let apiKey = "AIzaSyBrakbTPK7UqEChPBI6pM8-i03IcLq0IvM"
}

private struct FetchPayload {
    var status: Int
    var json: [String: Any]?
}

private final class FetchState {
    var room = FetchPayload(status: 0, json: nil)
    var live = FetchPayload(status: 0, json: nil)
    var failed = false
}
