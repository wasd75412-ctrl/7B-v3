import AuthenticationServices
import CryptoKit
import UIKit

final class YouTubeAccount: NSObject, ASWebAuthenticationPresentationContextProviding {
    static let shared = YouTubeAccount()
    // iOS OAuth client for tw.club7b.scorerecorder. Empty until the Cloud project has one.
    static let clientID = "883534015507-sjm09ds6ejoqmtld65apceeg701d0jq8.apps.googleusercontent.com"

    static var canLink: Bool { clientID.contains("googleusercontent.com") }

    var onStatus: ((String) -> Void)?
    private var presenter: UIViewController?
    private var session: ASWebAuthenticationSession?
    private var verifier = ""

    var isLinked: Bool {
        if refreshToken != nil { return true }
        guard let expiry = expiry, expiry > Date() else { return false }
        return accessToken != nil
    }

    func link(from presenter: UIViewController) {
        guard Self.canLink else {
            onStatus?("無法連結 YouTube")
            return
        }
        self.presenter = presenter
        verifier = Self.randomVerifier()
        var parts = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")
        parts?.queryItems = [
            URLQueryItem(name: "client_id", value: Self.clientID),
            URLQueryItem(name: "redirect_uri", value: Self.redirectURI),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "scope", value: "https://www.googleapis.com/auth/youtube"),
            URLQueryItem(name: "code_challenge", value: Self.challenge(verifier)),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "access_type", value: "offline"),
            URLQueryItem(name: "prompt", value: "consent")
        ]
        guard let url = parts?.url else { return }
        let session = ASWebAuthenticationSession(url: url, callbackURLScheme: Self.redirectScheme) { [weak self] callback, _ in
            guard let self, let callback, let code = Self.query(callback, named: "code") else {
                self?.onStatus?("YouTube 連結失敗")
                return
            }
            self.exchange(code: code)
        }
        session.presentationContextProvider = self
        session.prefersEphemeralWebBrowserSession = false
        self.session = session
        if !session.start() { onStatus?("YouTube 連結失敗") }
    }

    func token(_ completion: @escaping (String?) -> Void) {
        if let accessToken, let expiry, expiry.timeIntervalSinceNow > 60 {
            completion(accessToken)
            return
        }
        guard let refreshToken else {
            completion(nil)
            return
        }
        var request = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        request.httpBody = Self.form(["client_id": Self.clientID, "grant_type": "refresh_token", "refresh_token": refreshToken])
        URLSession.shared.dataTask(with: request) { [weak self] data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard status == 200, let data, let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let access = json["access_token"] as? String else {
                completion(nil)
                return
            }
            self?.store(access: access, refresh: json["refresh_token"] as? String, expiresIn: json["expires_in"] as? Double ?? 3600)
            completion(access)
        }.resume()
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        presenter?.view.window ?? ASPresentationAnchor()
    }

    private func exchange(code: String) {
        var request = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        request.httpBody = Self.form([
            "client_id": Self.clientID,
            "code": code,
            "code_verifier": verifier,
            "grant_type": "authorization_code",
            "redirect_uri": Self.redirectURI
        ])
        URLSession.shared.dataTask(with: request) { [weak self] data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard status == 200, let data, let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let access = json["access_token"] as? String else {
                DispatchQueue.main.async { self?.onStatus?("YouTube 連結失敗") }
                return
            }
            self?.store(access: access, refresh: json["refresh_token"] as? String, expiresIn: json["expires_in"] as? Double ?? 3600)
            DispatchQueue.main.async {
                self?.onStatus?("YouTube 已連結")
                RecordingUploadQueue.shared.resume(automatic: false)
            }
        }.resume()
    }

    private func store(access: String, refresh: String?, expiresIn: Double) {
        UserDefaults.standard.set(access, forKey: "youtubeAccessToken")
        if let refresh, !refresh.isEmpty { UserDefaults.standard.set(refresh, forKey: "youtubeRefreshToken") }
        UserDefaults.standard.set(Date().addingTimeInterval(expiresIn).timeIntervalSince1970, forKey: "youtubeAccessExpiry")
    }

    private var accessToken: String? { UserDefaults.standard.string(forKey: "youtubeAccessToken") }
    private var refreshToken: String? { UserDefaults.standard.string(forKey: "youtubeRefreshToken") }
    private var expiry: Date? {
        let value = UserDefaults.standard.double(forKey: "youtubeAccessExpiry")
        return value > 0 ? Date(timeIntervalSince1970: value) : nil
    }

    private static var redirectScheme: String {
        let prefix = clientID.replacingOccurrences(of: ".apps.googleusercontent.com", with: "")
        return "com.googleusercontent.apps.\(prefix)"
    }

    private static var redirectURI: String { "\(redirectScheme):/oauth2redirect" }

    private static func query(_ url: URL, named name: String) -> String? {
        URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == name }?.value
    }

    private static func challenge(_ verifier: String) -> String {
        let digest = SHA256.hash(data: Data(verifier.utf8))
        return Data(digest).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    private static func randomVerifier() -> String {
        let alphabet = Array("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~")
        return String((0..<64).map { _ in alphabet.randomElement()! })
    }

    private static func form(_ fields: [String: String]) -> Data {
        let text = fields.map { key, value in
            let encoded = value.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? value
            return "\(key)=\(encoded)"
        }.joined(separator: "&")
        return Data(text.utf8)
    }
}
