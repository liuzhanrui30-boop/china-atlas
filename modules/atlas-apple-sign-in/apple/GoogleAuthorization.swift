import AuthenticationServices
import CryptoKit
import Foundation
import Security
import UIKit

private final class NoRedirects: NSObject, URLSessionTaskDelegate {
  func urlSession(_ session: URLSession, task: URLSessionTask,
                  willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                  completionHandler: @escaping @Sendable (URLRequest?) -> Void) { completionHandler(nil) }
}

@MainActor
final class GoogleAuthorization: NSObject, ASWebAuthenticationPresentationContextProviding {
  nonisolated static var client: (id: String, scheme: String)? {
    let info = Bundle.main.infoDictionary
    guard let id = info?["AtlasGoogleClientID"] as? String,
          id.range(of: #"^[a-z0-9-]+\.apps\.googleusercontent\.com$"#, options: .regularExpression) != nil,
          let entries = info?["CFBundleURLTypes"] as? [[String: Any]] else { return nil }
    let scheme = id.split(separator: ".").reversed().joined(separator: ".")
    guard entries.contains(where: { ($0["CFBundleURLSchemes"] as? [String])?.contains(scheme) == true }) else { return nil }
    return (id, scheme)
  }

  private let window: UIWindow
  private let done: @MainActor ([String: String]) -> Void
  private var browser: ASWebAuthenticationSession?
  private var network: URLSession?

  init(window: UIWindow, done: @escaping @MainActor ([String: String]) -> Void) {
    self.window = window
    self.done = done
    super.init()
  }

  private func encode(_ data: Data) -> String {
    data.base64EncodedString().replacingOccurrences(of: "+", with: "-")
      .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
  }

  private func random() -> String? {
    var bytes = [UInt8](repeating: 0, count: 32)
    guard SecRandomCopyBytes(kSecRandomDefault, 32, &bytes) == errSecSuccess else { return nil }
    return encode(Data(bytes))
  }

  func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window }

  func start(nonce: String) {
    guard let client = Self.client, let verifier = random(), let state = random(),
          var url = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth") else {
      done(["status": "unavailable"])
      return
    }
    let redirect = client.scheme + ":/oauth2redirect"
    let fields = ["client_id": client.id, "redirect_uri": redirect, "response_type": "code", "scope": "openid",
                  "state": state, "nonce": nonce, "code_challenge_method": "S256",
                  "code_challenge": encode(Data(SHA256.hash(data: Data(verifier.utf8))))]
    url.queryItems = fields.map { URLQueryItem(name: $0.key, value: $0.value) }
    guard let target = url.url else { done(["status": "failed"]); return }
    let session = ASWebAuthenticationSession(url: target, callbackURLScheme: client.scheme) { [weak self] reply, error in
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        if let error {
          self.done(["status": (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin ? "cancelled" : "failed"])
          return
        }
        guard let reply, reply.absoluteString.hasPrefix(redirect + "?"), reply.fragment == nil,
              let items = URLComponents(url: reply, resolvingAgainstBaseURL: false)?.queryItems,
              items.filter({ $0.name == "state" }).count == 1,
              items.first(where: { $0.name == "state" })?.value == state,
              !items.contains(where: { $0.name == "error" }),
              items.filter({ $0.name == "code" }).count == 1,
              let code = items.first(where: { $0.name == "code" })?.value, !code.isEmpty else {
          self.done(["status": "failed"])
          return
        }
        self.exchange(["client_id": client.id, "redirect_uri": redirect, "code": code,
                       "code_verifier": verifier, "grant_type": "authorization_code"])
      }
    }
    session.presentationContextProvider = self
    session.prefersEphemeralWebBrowserSession = true
    browser = session
    if !session.start() { done(["status": "unavailable"]) }
  }

  private func exchange(_ fields: [String: String]) {
    guard let endpoint = URL(string: "https://oauth2.googleapis.com/token") else { done(["status": "failed"]); return }
    var request = URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
    request.httpMethod = "POST"
    request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
    let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~")
    var form: [String] = []
    for (key, value) in fields {
      guard let encoded = value.addingPercentEncoding(withAllowedCharacters: allowed) else { done(["status": "failed"]); return }
      form.append(key + "=" + encoded)
    }
    request.httpBody = Data(form.joined(separator: "&").utf8)
    let configuration = URLSessionConfiguration.ephemeral
    configuration.httpCookieStorage = nil
    configuration.urlCache = nil
    let session = URLSession(configuration: configuration, delegate: NoRedirects(), delegateQueue: nil)
    network = session
    session.dataTask(with: request) { [weak self] data, response, error in
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        self.network?.finishTasksAndInvalidate()
        guard error == nil, (response as? HTTPURLResponse)?.statusCode == 200, let data, data.count <= 65536,
              let body = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let token = body["id_token"] as? String, !token.isEmpty else { self.done(["status": "failed"]); return }
        self.done(["status": "token", "idToken": token])
      }
    }.resume()
  }

  func cancel() {
    browser?.cancel()
    network?.invalidateAndCancel()
  }
}
