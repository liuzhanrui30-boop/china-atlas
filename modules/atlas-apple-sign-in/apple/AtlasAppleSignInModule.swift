import AuthenticationServices
import ExpoModulesCore
import UIKit

public final class AtlasAppleSignInModule: Module {
  @MainActor private var active: SignInSession?

  public func definition() -> ModuleDefinition {
    Name("AtlasAppleSignIn")
    View(AppleSignInView.self) {
      Events("onSignIn")
      Prop("label") { (view: AppleSignInView, value: String) in view.label = value }
      Prop("enabled") { (view: AppleSignInView, value: Bool) in view.enabled = value }
    }

    Function("hasGoogleClient") { GoogleAuthorization.client != nil }

    AsyncFunction("signIn") { (provider: String, nonce: String, promise: Promise) in
      MainActor.assumeIsolated {
        guard self.active == nil, !nonce.isEmpty,
              let window = self.appContext?.utilities?.currentViewController()?.viewIfLoaded?.window,
              window.isKeyWindow, window.windowScene?.activationState == .foregroundActive else {
          promise.resolve(["status": "unavailable"])
          return
        }
        let session = SignInSession(window: window) { [weak self] result in
          self?.active = nil
          promise.resolve(result)
        }
        self.active = session
        session.start(provider: provider, nonce: nonce)
      }
    }.runOnQueue(.main)

    AsyncFunction("cancel") {
      MainActor.assumeIsolated { self.active?.cancel() }
    }.runOnQueue(.main)

    AsyncFunction("credentialState") { (user: String, promise: Promise) in
      MainActor.assumeIsolated {
        ASAuthorizationAppleIDProvider().getCredentialState(forUserID: user) { state, error in
          guard error == nil else { promise.resolve("unknown"); return }
          switch state {
          case .revoked: promise.resolve("revoked")
          case .notFound:
            #if targetEnvironment(simulator)
            promise.resolve("unknown")
            #else
            promise.resolve("notFound")
            #endif
          case .authorized: promise.resolve("authorized")
          default: promise.resolve("unknown")
          }
        }
      }
    }.runOnQueue(.main)
  }
}

@MainActor
private final class SignInSession: NSObject, ASAuthorizationControllerDelegate,
  ASAuthorizationControllerPresentationContextProviding {
  private let window: UIWindow
  private var finish: (@MainActor ([String: String]) -> Void)?
  private var controller: ASAuthorizationController?
  private var google: GoogleAuthorization?

  init(window: UIWindow, finish: @escaping @MainActor ([String: String]) -> Void) {
    self.window = window
    self.finish = finish
    super.init()
  }

  func start(provider: String, nonce: String) {
    if provider == "google" {
      let browser = GoogleAuthorization(window: window) { [weak self] in self?.complete($0) }
      google = browser
      browser.start(nonce: nonce)
      return
    }
    guard provider == "apple" else { complete(["status": "unavailable"]); return }
    let request = ASAuthorizationAppleIDProvider().createRequest()
    request.requestedScopes = []
    request.nonce = nonce
    let authorization = ASAuthorizationController(authorizationRequests: [request])
    authorization.delegate = self
    authorization.presentationContextProvider = self
    controller = authorization
    authorization.performRequests()
  }

  func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { window }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
    guard let apple = authorization.credential as? ASAuthorizationAppleIDCredential,
          let token = apple.identityToken.flatMap({ String(data: $0, encoding: .utf8) }),
          let code = apple.authorizationCode.flatMap({ String(data: $0, encoding: .utf8) }),
          !token.isEmpty, !code.isEmpty, !apple.user.isEmpty else {
      complete(["status": "failed"])
      return
    }
    complete(["status": "token", "idToken": token, "authorizationCode": code, "user": apple.user])
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
    complete(["status": (error as? ASAuthorizationError)?.code == .canceled ? "cancelled" : "failed"])
  }

  func cancel() {
    controller?.cancel()
    google?.cancel()
    complete(["status": "cancelled"])
  }

  private func complete(_ result: [String: String]) {
    let callback = finish
    finish = nil
    controller = nil
    google = nil
    callback?(result)
  }
}
