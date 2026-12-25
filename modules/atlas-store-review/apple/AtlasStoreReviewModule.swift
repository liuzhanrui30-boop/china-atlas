import ExpoModulesCore
import Network
import StoreKit
import UIKit

public final class AtlasStoreReviewModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AtlasStoreReview")

    // Observe the system path once. Never contact a server to test it.
    AsyncFunction("isOnline") { (promise: Promise) in
      let monitor = NWPathMonitor()
      @Sendable func finish(_ ready: Bool) {
        guard monitor.pathUpdateHandler != nil else { return }
        monitor.pathUpdateHandler = nil
        monitor.cancel()
        promise.resolve(ready)
      }
      monitor.pathUpdateHandler = { path in finish(path.status == .satisfied) }
      monitor.start(queue: .main)
      DispatchQueue.main.asyncAfter(deadline: .now() + 3) { finish(false) }
    }.runOnQueue(.main)

    AsyncFunction("requestReview") {
      MainActor.assumeIsolated {
        guard let window = self.appContext?.utilities?.currentViewController()?.viewIfLoaded?.window,
              window.isKeyWindow, window.rootViewController?.presentedViewController == nil,
              let scene = window.windowScene, scene.activationState == .foregroundActive else { return }
        if #available(iOS 18.0, *) {
          AppStore.requestReview(in: scene)
        } else {
          SKStoreReviewController.requestReview(in: scene)
        }
      }
    }.runOnQueue(.main)
  }
}
