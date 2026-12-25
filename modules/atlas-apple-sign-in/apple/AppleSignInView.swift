import AuthenticationServices
import ExpoModulesCore
import UIKit

final class AppleSignInView: ExpoView {
  let onSignIn = EventDispatcher()
  private var button: ASAuthorizationAppleIDButton?
  var label = "" { didSet { button?.accessibilityLabel = label } }
  var enabled = true { didSet { button?.isEnabled = enabled } }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isAccessibilityElement = false
    installButton()
  }

  override func traitCollectionDidChange(_ previous: UITraitCollection?) {
    super.traitCollectionDidChange(previous)
    if previous?.userInterfaceStyle != traitCollection.userInterfaceStyle { installButton() }
  }

  private func installButton() {
    button?.removeFromSuperview()
    let control = ASAuthorizationAppleIDButton(type: .continue,
      style: traitCollection.userInterfaceStyle == .dark ? .white : .black)
    control.isEnabled = enabled
    if !label.isEmpty { control.accessibilityLabel = label }
    control.addTarget(self, action: #selector(tapped), for: .touchUpInside)
    control.frame = bounds
    control.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    addSubview(control)
    button = control
  }

  @objc private func tapped() { onSignIn([:]) }
}
