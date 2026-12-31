import Foundation

struct TimelineMatch {
    var startMs: Int64
    var endMs: Int64
    var left: String
    var right: String
    var scoreA: Int
    var scoreB: Int
}

enum RecordingTimeline {
    static func matches(room: [String: Any], archived: [[String: Any]]) -> [TimelineMatch] {
        let names = collectNames(room["retiredPlayers"]).merging(collectNames(room["roster"])) { _, name in name }
        var history = room["history"] as? [Any] ?? []
        for row in archived {
            if truth(row["testMode"]) { continue }
            let matchId = text(row["matchId"])
            if !matchId.isEmpty && containsMatch(history, matchId) { continue }
            if containsStart(history, row["startedAt"]) { continue }
            history.append(row)
        }
        var matches: [TimelineMatch] = []
        for item in history {
            guard let entry = item as? [String: Any] else { continue }
            matches.append(contentsOf: match(from: entry, names: names, historyScores: true))
        }
        if let current = room["match"] as? [String: Any] {
            for item in match(from: current, names: names, historyScores: false) {
                if !matches.contains(where: { $0.startMs == item.startMs }) { matches.append(item) }
            }
        }
        return matches.sorted { $0.startMs < $1.startMs }
    }

    static func timeline(matches: [TimelineMatch], recordingStartMs: Int64, recordingEndMs: Int64) -> String {
        let duration = max(Int64(0), recordingEndMs - recordingStartMs) / 1000
        var included: [TimelineMatch] = []
        for match in matches {
            let end = match.endMs > 0 ? min(match.endMs, recordingEndMs) : recordingEndMs
            if match.startMs >= recordingEndMs || end <= recordingStartMs { continue }
            if end >= match.startMs { included.append(match) }
        }
        included.sort { $0.startMs < $1.startMs }
        var unique: [TimelineMatch] = []
        var previousStart = Int64.min
        for match in included where match.startMs != previousStart {
            unique.append(match)
            previousStart = match.startMs
        }
        var text = "00:00:00  準備與熱身"
        var previous: Int64 = 0
        for (index, match) in unique.enumerated() {
            var offset = max(Int64(0), match.startMs - recordingStartMs) / 1000
            if offset < previous + 10 { offset = previous + 10 }
            if offset >= duration { break }
            previous = offset
            text += "\n\(formatOffset(offset))  Game\(index + 1) \(match.left) \(match.scoreA)：\(match.scoreB) \(match.right)"
        }
        appendEnd(&text, previous: previous, duration: duration)
        return text
    }

    static func hasGameChapter(_ description: String) -> Bool {
        description.contains("Game")
    }

    static func gameCount(_ description: String) -> Int {
        description.split(separator: "\n").reduce(0) { count, line in
            count + (line.range(of: #"^\d{2}:\d{2}:\d{2} +Game\d+ "#, options: .regularExpression) == nil ? 0 : 1)
        }
    }

    static func title(startMs: Int64, ordinal: Int) -> String {
        let date = Date(timeIntervalSince1970: TimeInterval(startMs) / 1000)
        let parts = taipei.dateComponents([.year, .month, .day], from: date)
        let base = "\(parts.year ?? 0)年\(parts.month ?? 0)月\(parts.day ?? 0)日"
        return ordinal > 1 ? base + "（\(ordinal)）" : base
    }

    static func dateKey(startMs: Int64) -> String {
        let date = Date(timeIntervalSince1970: TimeInterval(startMs) / 1000)
        let parts = taipei.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    static func sameDay(startMs: Int64, nowMs: Int64) -> Bool {
        dateKey(startMs: startMs) == dateKey(startMs: nowMs)
    }

    static func formatOffset(_ seconds: Int64) -> String {
        let safe = max(Int64(0), seconds)
        return String(format: "%02d:%02d:%02d", safe / 3600, (safe % 3600) / 60, safe % 60)
    }

    private static let taipei: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Asia/Taipei") ?? .current
        return calendar
    }()

    private static func appendEnd(_ text: inout String, previous: Int64, duration: Int64) {
        let lines = text.split(separator: "\n", omittingEmptySubsequences: false).count
        if lines >= 3 || !text.contains("Game") { return }
        var offset = duration - 1
        if offset < previous + 10 { offset = previous + 10 }
        if offset < previous + 10 || offset >= duration { return }
        text += "\n\(formatOffset(offset))  錄影結束"
    }

    private static func match(from entry: [String: Any], names: [String: String], historyScores: Bool) -> [TimelineMatch] {
        if truth(entry["testMode"]) || truth(entry["practice"]) { return [] }
        let started = parseTime(entry["startedAt"])
        let ended = parseTime(entry["endedAt"])
        if started <= 0 { return [] }
        let start = started
        let scores = scorePair(entry, historyScores: historyScores)
        return [TimelineMatch(
            startMs: start,
            endMs: ended,
            left: side(names, players: teamSide(entry, key: "teamA", index: 0), first: entry["teamA1"], second: entry["teamA2"]),
            right: side(names, players: teamSide(entry, key: "teamB", index: 1), first: entry["teamB1"], second: entry["teamB2"]),
            scoreA: scores.0,
            scoreB: scores.1
        )]
    }

    private static func collectNames(_ value: Any?) -> [String: String] {
        var names: [String: String] = [:]
        for item in value as? [Any] ?? [] {
            guard let player = item as? [String: Any] else { continue }
            let id = text(player["id"])
            let name = text(player["name"])
            if !id.isEmpty && !name.isEmpty { names[id] = name }
        }
        return names
    }

    private static func side(_ names: [String: String], players: Any?, first: Any?, second: Any?) -> String {
        if let list = players as? [Any] {
            let labels = list.compactMap { item -> String? in
                let key = text(item)
                if key.isEmpty { return nil }
                return names[key] ?? key
            }
            if !labels.isEmpty { return labels.joined(separator: "／") }
        }
        let labels = [first, second].compactMap { item -> String? in
            let key = text(item)
            if key.isEmpty { return nil }
            return names[key] ?? key
        }
        return labels.isEmpty ? "—" : labels.joined(separator: "／")
    }

    private static func teamSide(_ entry: [String: Any], key: String, index: Int) -> Any? {
        if let direct = entry[key] as? [Any] { return direct }
        if let players = entry["players"] as? [Any], players.count > index { return players[index] }
        if let teams = entry["teams"] as? [Any], teams.count > index { return teams[index] }
        return nil
    }

    private static func scorePair(_ entry: [String: Any], historyScores: Bool) -> (Int, Int) {
        let archived = entry["scoreA"] != nil || entry["scoreB"] != nil
        if let scores = entry["scores"] as? [Any], !historyScores || !archived {
            return (intValue(scores.first), intValue(scores.count > 1 ? scores[1] : nil))
        }
        return (intValue(entry["scoreA"]), intValue(entry["scoreB"]))
    }

    private static func containsMatch(_ history: [Any], _ matchId: String) -> Bool {
        history.contains { item in
            guard let entry = item as? [String: Any] else { return false }
            return text(entry["matchId"]) == matchId
        }
    }

    private static func containsStart(_ history: [Any], _ startedAt: Any?) -> Bool {
        let start = text(startedAt)
        if start.isEmpty { return false }
        return history.contains { item in
            guard let entry = item as? [String: Any] else { return false }
            return text(entry["startedAt"]) == start
        }
    }

    private static func parseTime(_ value: Any?) -> Int64 {
        if let number = value as? Int { return Int64(number) }
        if let number = value as? Double { return Int64(number) }
        if let number = value as? NSNumber { return number.int64Value }
        let raw = text(value)
        if raw.isEmpty { return 0 }
        if let date = isoDate(raw) { return Int64(date.timeIntervalSince1970 * 1000) }
        return 0
    }

    private static func isoDate(_ value: String) -> Date? {
        let posix = DateFormatter()
        posix.locale = Locale(identifier: "en_US_POSIX")
        posix.timeZone = TimeZone(secondsFromGMT: 0)
        for format in ["yyyy-MM-dd'T'HH:mm:ss.SSSXXXXX", "yyyy-MM-dd'T'HH:mm:ssXXXXX", "yyyy-MM-dd'T'HH:mm:ss.SSSZ", "yyyy-MM-dd'T'HH:mm:ssZ"] {
            posix.dateFormat = format
            if let date = posix.date(from: value) { return date }
        }
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let date = fractional.date(from: value) { return date }
        let plain = ISO8601DateFormatter()
        plain.formatOptions = [.withInternetDateTime]
        return plain.date(from: value)
    }

    private static func intValue(_ value: Any?) -> Int {
        if let number = value as? Int { return number }
        if let number = value as? Double { return Int(number) }
        if let number = value as? NSNumber { return number.intValue }
        if let text = value as? String, let number = Int(text) { return number }
        return 0
    }

    private static func text(_ value: Any?) -> String {
        if let text = value as? String { return text.trimmingCharacters(in: .whitespacesAndNewlines) }
        if let number = value as? NSNumber { return number.stringValue }
        return ""
    }

    private static func truth(_ value: Any?) -> Bool {
        if let flag = value as? Bool { return flag }
        if let number = value as? NSNumber { return number.boolValue }
        return false
    }
}
