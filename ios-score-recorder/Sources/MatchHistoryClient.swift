import Foundation

enum MatchHistoryClient {
    static func load(roomId: String, endedSinceMs: Int64, completion: @escaping ([String: Any], [[String: Any]]) -> Void) {
        let encoded = roomId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? roomId
        get(path: "badmintonRooms/\(encoded)") { room in
            query(roomId: encoded, endedSinceMs: endedSinceMs) { archived in
                completion(room, archived)
            }
        }
    }

    private static func get(path: String, completion: @escaping ([String: Any]) -> Void) {
        guard let url = URL(string: "https://firestore.googleapis.com/v1/projects/badminton-7a1c3/databases/(default)/documents/\(path)?key=\(apiKey)") else {
            completion([:])
            return
        }
        URLSession.shared.dataTask(with: url) { data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard status == 200, let data, let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                completion([:])
                return
            }
            completion(FirestoreDecode.documentFields(json))
        }.resume()
    }

    private static func query(roomId: String, endedSinceMs: Int64, completion: @escaping ([[String: Any]]) -> Void) {
        guard let url = URL(string: "https://firestore.googleapis.com/v1/projects/badminton-7a1c3/databases/(default)/documents/badmintonRooms/\(roomId):runQuery?key=\(apiKey)") else {
            completion([])
            return
        }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = [
            "structuredQuery": [
                "from": [["collectionId": "matchHistory"]],
                "where": [
                    "fieldFilter": [
                        "field": ["fieldPath": "endedAt"],
                        "op": "GREATER_THAN_OR_EQUAL",
                        "value": ["stringValue": iso(endedSinceMs)]
                    ]
                ]
            ]
        ]
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        URLSession.shared.dataTask(with: request) { data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard status == 200, let data, let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
                completion([])
                return
            }
            let archived = rows.compactMap { row -> [String: Any]? in
                guard let document = row["document"] as? [String: Any] else { return nil }
                var fields = FirestoreDecode.documentFields(document)
                if text(fields["matchId"]).isEmpty {
                    let name = document["name"] as? String ?? ""
                    fields["matchId"] = name.split(separator: "/").last.map(String.init) ?? ""
                }
                return fields
            }
            completion(archived)
        }.resume()
    }

    private static func iso(_ ms: Int64) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = TimeZone(secondsFromGMT: 0)
        formatter.dateFormat = "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'"
        return formatter.string(from: Date(timeIntervalSince1970: TimeInterval(ms) / 1000))
    }

    private static func text(_ value: Any?) -> String {
        (value as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    }

    private static let apiKey = "AIzaSyBrakbTPK7UqEChPBI6pM8-i03IcLq0IvM"
}
