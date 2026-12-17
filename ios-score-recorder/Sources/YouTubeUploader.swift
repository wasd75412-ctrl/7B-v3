import Foundation

final class YouTubeUploader: NSObject, URLSessionTaskDelegate {
    static let shared = YouTubeUploader()
    static let playlistTitle = "7B羽球社"
    private let chunkBytes = 8 * 1024 * 1024
    private lazy var session: URLSession = URLSession(configuration: .default, delegate: self, delegateQueue: nil)

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    func createSession(token: String, title: String, description: String, length: Int64, completion: @escaping (Result<String, Error>) -> Void) {
        let body: [String: Any] = [
            "snippet": [
                "title": clean(title, 100),
                "description": clean(description, 4900),
                "categoryId": "17"
            ],
            "status": [
                "privacyStatus": "unlisted",
                "selfDeclaredMadeForKids": false
            ]
        ]
        var request = requestJSON("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", token: token, method: "POST")
        request.setValue("video/mp4", forHTTPHeaderField: "X-Upload-Content-Type")
        request.setValue(String(length), forHTTPHeaderField: "X-Upload-Content-Length")
        send(request, body: try? JSONSerialization.data(withJSONObject: body)) { result in
            switch result {
            case let .success(response):
                if let location = response.response.value(forHTTPHeaderField: "Location"), !location.isEmpty {
                    completion(.success(location))
                } else {
                    completion(.failure(response.error ?? YouTubeFailure(code: response.code, body: "")))
                }
            case let .failure(error):
                completion(.failure(error))
            }
        }
    }

    func upload(sessionURL: String, token: String, file: URL, length: Int64, progress: @escaping (Int) -> Void, completion: @escaping (Result<String, Error>) -> Void) {
        guard let url = URL(string: sessionURL) else {
            completion(.failure(YouTubeFailure(code: 0, body: "")))
            return
        }
        query(url: url, token: token, length: length) { [weak self] result in
            switch result {
            case let .success(state):
                if let videoId = state.videoId {
                    completion(.success(videoId))
                    return
                }
                self?.sendChunks(url: url, token: token, file: file, length: length, offset: state.offset, progress: progress, completion: completion)
            case let .failure(error):
                completion(.failure(error))
            }
        }
    }

    func finish(token: String, videoId: String, title: String, description: String, completion: @escaping (Result<Void, Error>) -> Void) {
        let body: [String: Any] = [
            "id": videoId,
            "snippet": ["title": clean(title, 100), "description": clean(description, 4900), "categoryId": "17"]
        ]
        let request = requestJSON("https://www.googleapis.com/youtube/v3/videos?part=snippet", token: token, method: "PUT")
        send(request, body: try? JSONSerialization.data(withJSONObject: body)) { result in
            switch result {
            case let .success(response):
                if let error = response.error { completion(.failure(error)) }
                else { completion(.success(())) }
            case let .failure(error):
                completion(.failure(error))
            }
        }
    }

    func addToPlaylist(token: String, videoId: String, completion: @escaping (Result<Void, Error>) -> Void) {
        findPlaylist(token: token, page: "") { [weak self] result in
            switch result {
            case let .success(playlistId):
                let body: [String: Any] = [
                    "snippet": [
                        "playlistId": playlistId,
                        "resourceId": ["kind": "youtube#video", "videoId": videoId]
                    ]
                ]
                let request = self?.requestJSON("https://www.googleapis.com/youtube/v3/playlistItems?part=snippet", token: token, method: "POST")
                guard let request else { return }
                self?.send(request, body: try? JSONSerialization.data(withJSONObject: body)) { sent in
                    completion(sent.map { _ in () })
                }
            case let .failure(error):
                completion(.failure(error))
            }
        }
    }

    private func findPlaylist(token: String, page: String, completion: @escaping (Result<String, Error>) -> Void) {
        var url = "https://www.googleapis.com/youtube/v3/playlists?part=snippet&mine=true&maxResults=50"
        if !page.isEmpty, let encoded = page.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) {
            url += "&pageToken=\(encoded)"
        }
        send(requestJSON(url, token: token, method: "GET"), body: nil) { [weak self] result in
            switch result {
            case let .success(response):
                if let error = response.error {
                    completion(.failure(error))
                    return
                }
                let items = (response.json?["items"] as? [[String: Any]]) ?? []
                for item in items {
                    let snippet = item["snippet"] as? [String: Any]
                    let title = (snippet?["title"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                    if title == Self.playlistTitle, let id = item["id"] as? String {
                        completion(.success(id))
                        return
                    }
                }
                let next = response.json?["nextPageToken"] as? String ?? ""
                if !next.isEmpty {
                    self?.findPlaylist(token: token, page: next, completion: completion)
                    return
                }
                let body: [String: Any] = [
                    "snippet": ["title": Self.playlistTitle],
                    "status": ["privacyStatus": "unlisted"]
                ]
                let request = self?.requestJSON("https://www.googleapis.com/youtube/v3/playlists?part=snippet,status", token: token, method: "POST")
                guard let request else { return }
                self?.send(request, body: try? JSONSerialization.data(withJSONObject: body)) { created in
                    switch created {
                    case let .success(createdResponse):
                        if let id = createdResponse.json?["id"] as? String {
                            completion(.success(id))
                        } else {
                            completion(.failure(createdResponse.error ?? YouTubeFailure(code: createdResponse.code, body: "")))
                        }
                    case let .failure(error):
                        completion(.failure(error))
                    }
                }
            case let .failure(error):
                completion(.failure(error))
            }
        }
    }

    private func sendChunks(url: URL, token: String, file: URL, length: Int64, offset: Int64, progress: @escaping (Int) -> Void, completion: @escaping (Result<String, Error>) -> Void) {
        if offset >= length {
            query(url: url, token: token, length: length) { result in
                switch result {
                case let .success(state):
                    if let videoId = state.videoId { completion(.success(videoId)) }
                    else { completion(.failure(YouTubeFailure(code: 0, body: ""))) }
                case let .failure(error):
                    completion(.failure(error))
                }
            }
            return
        }
        let size = Int(min(Int64(chunkBytes), length - offset))
        guard let data = read(file: file, offset: offset, size: size) else {
            completion(.failure(YouTubeFailure(code: 0, body: "")))
            return
        }
        var request = URLRequest(url: url)
        request.httpMethod = "PUT"
        request.timeoutInterval = 120
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("video/mp4", forHTTPHeaderField: "Content-Type")
        request.setValue("bytes \(offset)-\(offset + Int64(size) - 1)/\(length)", forHTTPHeaderField: "Content-Range")
        send(request, body: data) { [weak self] result in
            switch result {
            case let .success(response):
                if response.code == 200 || response.code == 201, let videoId = response.json?["id"] as? String {
                    progress(100)
                    completion(.success(videoId))
                    return
                }
                if response.code != 308 {
                    completion(.failure(response.error ?? YouTubeFailure(code: response.code, body: "")))
                    return
                }
                let next = Self.nextOffset(response.response.value(forHTTPHeaderField: "Range"), fallback: offset + Int64(size))
                progress(length == 0 ? 0 : Int((next * 100) / length))
                self?.sendChunks(url: url, token: token, file: file, length: length, offset: next, progress: progress, completion: completion)
            case let .failure(error):
                completion(.failure(error))
            }
        }
    }

    private func query(url: URL, token: String, length: Int64, completion: @escaping (Result<(offset: Int64, videoId: String?), Error>) -> Void) {
        var request = URLRequest(url: url)
        request.httpMethod = "PUT"
        request.timeoutInterval = 60
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("bytes */\(length)", forHTTPHeaderField: "Content-Range")
        send(request, body: Data()) { result in
            switch result {
            case let .success(response):
                if response.code == 200 || response.code == 201 {
                    completion(.success((length, response.json?["id"] as? String)))
                    return
                }
                if response.code == 308 {
                    completion(.success((Self.nextOffset(response.response.value(forHTTPHeaderField: "Range"), fallback: 0), nil)))
                    return
                }
                completion(.failure(response.error ?? YouTubeFailure(code: response.code, body: "")))
            case let .failure(error):
                completion(.failure(error))
            }
        }
    }

    private func send(_ request: URLRequest, body: Data?, completion: @escaping (Result<YouTubeResponse, Error>) -> Void) {
        let task = session.uploadTask(with: request, from: body ?? Data()) { data, response, error in
            if let error {
                completion(.failure(error))
                return
            }
            guard let http = response as? HTTPURLResponse else {
                completion(.failure(YouTubeFailure(code: 0, body: "")))
                return
            }
            let payload = data ?? Data()
            let object = try? JSONSerialization.jsonObject(with: payload)
            let json = object as? [String: Any]
            let text = String(data: payload, encoding: .utf8) ?? ""
            let wrapped = YouTubeResponse(code: http.statusCode, response: http, json: json, body: text)
            completion(.success(wrapped))
        }
        task.resume()
    }

    private func requestJSON(_ url: String, token: String, method: String) -> URLRequest {
        guard let parsed = URL(string: url) else { return URLRequest(url: URL(string: "https://www.googleapis.com/youtube/v3/videos")!) }
        var request = URLRequest(url: parsed)
        request.httpMethod = method
        request.timeoutInterval = 60
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        return request
    }

    private func read(file: URL, offset: Int64, size: Int) -> Data? {
        guard let handle = try? FileHandle(forReadingFrom: file) else { return nil }
        defer { try? handle.close() }
        do {
            try handle.seek(toOffset: UInt64(offset))
            return handle.readData(ofLength: size)
        } catch {
            return nil
        }
    }

    private func clean(_ value: String, _ max: Int) -> String {
        let text = value.replacingOccurrences(of: "<", with: "").replacingOccurrences(of: ">", with: "").trimmingCharacters(in: .whitespacesAndNewlines)
        return text.count > max ? String(text.prefix(max)) : text
    }

    private static func nextOffset(_ range: String?, fallback: Int64) -> Int64 {
        guard let range, let dash = range.lastIndex(of: "-") else { return fallback }
        let number = range[range.index(after: dash)...].trimmingCharacters(in: .whitespaces)
        if let value = Int64(number) { return value + 1 }
        return fallback
    }
}

struct YouTubeFailure: Error {
    let code: Int
    let body: String
    var isQuota: Bool {
        (code == 400 || code == 403) && (body.contains("quotaExceeded") || body.contains("uploadLimitExceeded"))
    }
}

struct YouTubeResponse {
    let code: Int
    let response: HTTPURLResponse
    let json: [String: Any]?
    let body: String
    var error: YouTubeFailure? {
        guard code != 200 && code != 201 && code != 308 else { return nil }
        return YouTubeFailure(code: code, body: body)
    }
}
