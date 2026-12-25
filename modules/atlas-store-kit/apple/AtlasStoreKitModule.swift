import ExpoModulesCore
import StoreKit
import UIKit

public final class AtlasStoreKitModule: Module {
  private var listener: Task<Void, Never>?
  @MainActor private var pending: [String: StoreKit.Transaction] = [:]

  public func definition() -> ModuleDefinition {
    Name("AtlasStoreKit")
    Events("purchase")

    OnCreate {
      self.listener = Task { @MainActor [weak self] in
        for await result in StoreKit.Transaction.updates {
          guard !Task.isCancelled, let self else { break }
          guard case .verified(let transaction) = result else { continue }
          self.pending[String(transaction.id)] = transaction
          self.sendEvent("purchase", ["status": "purchased"])
        }
      }
    }
    OnDestroy { self.listener?.cancel() }

    AsyncFunction("country") { () async -> String? in
      await Storefront.current?.countryCode
    }
    AsyncFunction("products") { (ids: [String]) async throws -> [[String: String]] in
      try await Product.products(for: ids).compactMap(Self.offer)
    }
    AsyncFunction("buy") { (id: String, account: String, price: String, period: String) async throws -> [String: String] in
      try await self.buy(id, account, price, period)
    }
    AsyncFunction("owned") { (restore: Bool) async throws -> [String] in
      if restore { try await AppStore.sync() }
      return await self.owned()
    }
    AsyncFunction("unfinishedPass") { (id: String) async -> [String: String]? in
      await self.unfinishedPass(id)
    }
    AsyncFunction("finish") { (id: String) async in
      await self.finish(id)
    }
    AsyncFunction("manage") { () async throws in
      try await self.manage()
    }
    AsyncFunction("refunds") { (account: String) async -> [[String: String]] in
      await self.refunds(account)
    }
    AsyncFunction("refund") { (id: String, account: String) async throws -> String in
      try await self.refund(id, account)
    }
  }

  private static func offer(_ product: Product) -> [String: String]? {
    var row = ["product": product.id, "name": product.displayName, "price": product.displayPrice]
    if product.type == .nonRenewable {
      row["type"] = "pass"
    } else if product.type == .autoRenewable, let period = product.subscription?.subscriptionPeriod {
      let unit: String
      switch period.unit {
      case .day: unit = "D"
      case .week: unit = "W"
      case .month: unit = "M"
      case .year: unit = "Y"
      @unknown default: return nil
      }
      row["type"] = "subscription"
      row["period"] = "P\(period.value)\(unit)"
    } else { return nil }
    return row
  }

  @MainActor private func scene() throws -> UIWindowScene {
    guard let window = appContext?.utilities?.currentViewController()?.viewIfLoaded?.window,
          window.isKeyWindow, let scene = window.windowScene,
          scene.activationState == .foregroundActive else { throw StoreError.unavailable }
    return scene
  }

  @MainActor private func buy(_ id: String, _ account: String, _ price: String, _ period: String) async throws -> [String: String] {
    guard let uuid = UUID(uuidString: account),
          let product = try await Product.products(for: [id]).first(where: { $0.id == id }),
          let offer = Self.offer(product), price == product.displayPrice, period == (offer["period"] ?? "") else {
      return ["status": "unavailable"]
    }
    let windowScene = try scene()
    let options: Set<Product.PurchaseOption> = [.appAccountToken(uuid)]
    let result: Product.PurchaseResult
    if #available(iOS 17.0, *) {
      result = try await product.purchase(confirmIn: windowScene, options: options)
    } else {
      result = try await product.purchase(options: options)
    }
    switch result {
    case .success(.verified(let transaction)):
      let key = String(transaction.id)
      pending[key] = transaction
      return ["status": "purchased", "transactionId": key]
    case .userCancelled: return ["status": "cancelled"]
    case .pending: return ["status": "pending"]
    default: throw StoreError.unavailable
    }
  }

  @MainActor private func owned() async -> [String] {
    for await case .verified(let tx) in StoreKit.Transaction.unfinished {
      pending[String(tx.id)] = tx
    }
    var ids = Set(pending.keys)
    // Includes the last finished non-renewing pass even after it ends.
    // Only the server decides the interval or whether access is still valid.
    for await case .verified(let tx) in StoreKit.Transaction.currentEntitlements {
      ids.insert(String(tx.id))
    }
    return ids.sorted()
  }

  @MainActor private func unfinishedPass(_ id: String) -> [String: String]? {
    guard let tx = pending[id], tx.productType == .nonRenewable, let account = tx.appAccountToken else { return nil }
    return ["account": account.uuidString, "product": tx.productID,
            "completed": String(Int64(tx.purchaseDate.timeIntervalSince1970 * 1000))]
  }

  @MainActor private func finish(_ id: String) async {
    // Only the JS delivery path, after a stored reply, calls this function.
    if let tx = pending.removeValue(forKey: id) { await tx.finish() }
  }

  @MainActor private func manage() async throws {
    try await AppStore.showManageSubscriptions(in: scene())
  }

  private func refunds(_ account: String) async -> [[String: String]] {
    guard let uuid = UUID(uuidString: account) else { return [] }
    var rows: [[String: String]] = []
    for await case .verified(let tx) in StoreKit.Transaction.currentEntitlements {
      guard tx.appAccountToken == uuid, tx.revocationDate == nil, !tx.isUpgraded else { continue }
      rows.append(["transactionId": String(tx.id), "product": tx.productID])
    }
    return rows
  }

  @MainActor private func refund(_ id: String, _ account: String) async throws -> String {
    guard let uuid = UUID(uuidString: account) else { throw StoreError.unavailable }
    for await case .verified(let tx) in StoreKit.Transaction.currentEntitlements {
      guard String(tx.id) == id, tx.appAccountToken == uuid, tx.revocationDate == nil, !tx.isUpgraded else { continue }
      switch try await tx.beginRefundRequest(in: scene()) {
      case .success: return "submitted"
      case .userCancelled: return "cancelled"
      @unknown default: throw StoreError.unavailable
      }
    }
    throw StoreError.unavailable
  }

  private enum StoreError: Error { case unavailable }
}
