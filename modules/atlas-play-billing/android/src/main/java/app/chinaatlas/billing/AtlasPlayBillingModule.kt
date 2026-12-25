package app.chinaatlas.billing

import com.android.billingclient.api.*
import com.android.billingclient.api.BillingClient.BillingResponseCode as Code
import com.android.billingclient.api.BillingClient.ProductType
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AtlasPlayBillingModule : Module() {
  private var client: BillingClient? = null
  private val waiting = mutableListOf<(BillingClient?) -> Unit>()
  private var checkout: Pair<String, Promise>? = null

  override fun definition() = ModuleDefinition {
    Name("AtlasPlayBilling")
    Events("purchase")

    Function("isAvailable") {
      try {
        appContext.reactContext?.packageManager?.getApplicationInfo("com.android.vending", 0)?.enabled == true
      } catch (_: Exception) { false }
    }

    AsyncFunction("country") { promise: Promise ->
      connect { api ->
        if (api == null) promise.resolve(null)
        else try {
          api.getBillingConfigAsync(GetBillingConfigParams.newBuilder().build()) { result, config ->
            promise.resolve(if (result.responseCode == Code.OK) config?.countryCode else null)
          }
        } catch (_: Exception) { promise.resolve(null) }
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("products") { ids: List<String>, promise: Promise ->
      connect { api ->
        if (api == null || ids.isEmpty()) promise.resolve(emptyList<Any>())
        else details(api, ids.distinct()) { items -> promise.resolve(items.flatMap { offers(it) }) }
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("buy") { product: String, token: String, account: String, promise: Promise ->
      if (checkout != null || !account.matches(Regex("[a-f0-9]{64}")) || token.isBlank()) {
        promise.resolve(mapOf("status" to "failed"))
      } else {
        checkout = product to promise
        connect { api ->
          if (api == null) finish("unavailable")
          else details(api, listOf(product)) { items ->
            if (checkout?.second !== promise) return@details
            val item = items.firstOrNull { it.productId == product && offers(it).any { row -> row["offerToken"] == token } }
            val activity = appContext.currentActivity
            if (item == null || activity == null || activity.isFinishing || activity.isDestroyed) {
              finish("unavailable")
            } else activity.runOnUiThread {
              if (checkout?.second !== promise) return@runOnUiThread
              try {
                val selected = BillingFlowParams.ProductDetailsParams.newBuilder()
                  .setProductDetails(item).setOfferToken(token).build()
                val params = BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(selected))
                  .setObfuscatedAccountId(account).build()
                val result = api.launchBillingFlow(activity, params)
                if (result.responseCode != Code.OK) failure(result.responseCode)
              } catch (_: Exception) { finish("failed") }
            }
          }
        }
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("owned") { promise: Promise ->
      connect { api ->
        if (api == null) promise.reject("store_retry", "store_retry", null)
        else {
          val rows = mutableListOf<Map<String, String>>()
          fun query(type: String) {
            val params = QueryPurchasesParams.newBuilder().setProductType(type).build()
            api.queryPurchasesAsync(params) { result, purchases ->
              if (result.responseCode == Code.OK) {
                for (purchase in purchases) for (product in purchase.products) {
                  rows.add(mapOf("product" to product, "type" to kind(type), "purchaseToken" to purchase.purchaseToken))
                }
              } else if (type == ProductType.INAPP || result.responseCode != Code.FEATURE_NOT_SUPPORTED) {
                promise.reject("store_retry", "store_retry", null)
                return@queryPurchasesAsync
              }
              if (type == ProductType.INAPP) query(ProductType.SUBS) else promise.resolve(rows)
            }
          }
          query(ProductType.INAPP)
        }
      }
    }.runOnQueue(Queues.MAIN)

    OnActivityDestroys { if (checkout != null) finish("cancelled") }
    OnDestroy {
      if (checkout != null) finish("cancelled")
      ready(null)
      client?.endConnection()
      client = null
    }
  }

  private fun ready(api: BillingClient?) {
    val callbacks = waiting.toList()
    waiting.clear()
    callbacks.forEach { it(api) }
  }

  private fun connect(callback: (BillingClient?) -> Unit) {
    val context = appContext.reactContext ?: return callback(null)
    val existing = client
    if (existing != null && existing.isReady) return callback(existing)
    waiting.add(callback)
    if (waiting.size > 1) return
    try {
      val api = existing ?: BillingClient.newBuilder(context)
        .enableAutoServiceReconnection()
        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
        .setListener { result, purchases ->
          if (result.responseCode != Code.OK) failure(result.responseCode)
          else {
            val item = purchases?.firstOrNull { it.products.any { id -> id == checkout?.first } }
            if (checkout == null) {
              // A pending payment completed while the app was open. The
              // account listener will query owned items for a fresh check.
              val paid = purchases.orEmpty().any { it.purchaseState == Purchase.PurchaseState.PURCHASED }
              sendEvent("purchase", mapOf("status" to if (paid) "purchased" else "pending"))
            } else when (item?.purchaseState) {
              Purchase.PurchaseState.PURCHASED -> finish("purchased", item.purchaseToken)
              Purchase.PurchaseState.PENDING -> finish("pending", item.purchaseToken)
              else -> finish("failed")
            }
          }
        }.build().also { client = it }
      api.startConnection(object : BillingClientStateListener {
        override fun onBillingSetupFinished(result: BillingResult) {
          ready(if (result.responseCode == Code.OK) api else null)
        }
        override fun onBillingServiceDisconnected() { ready(null) }
      })
    } catch (_: Exception) { ready(null) }
  }

  private fun kind(type: String) = if (type == ProductType.INAPP) "pass" else "subscription"

  private fun details(api: BillingClient, ids: List<String>, done: (List<ProductDetails>) -> Unit) {
    val rows = mutableListOf<ProductDetails>()
    fun query(type: String) {
      val products = ids.map { QueryProductDetailsParams.Product.newBuilder().setProductId(it).setProductType(type).build() }
      api.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(products).build()) { result, response ->
        if (result.responseCode == Code.OK) rows.addAll(response.productDetailsList)
        if (type == ProductType.INAPP) query(ProductType.SUBS) else done(rows)
      }
    }
    query(ProductType.INAPP)
  }

  private fun offers(item: ProductDetails): List<Map<String, Any>> {
    val base = mapOf("product" to item.productId, "name" to item.name, "type" to kind(item.productType))
    if (item.productType == ProductType.INAPP) {
      return item.oneTimePurchaseOfferDetailsList.orEmpty().mapNotNull {
        val token = it.offerToken ?: return@mapNotNull null
        base + mapOf("price" to it.formattedPrice, "offerToken" to token)
      }
    }
    // Include each introductory phase separately. Only the last, recurring
    // phase supplies the renewal price. A prepaid plan is not a subscription.
    return item.subscriptionOfferDetails.orEmpty().mapNotNull { offer ->
      val phases = offer.pricingPhases.pricingPhaseList
      val renewal = phases.lastOrNull() ?: return@mapNotNull null
      if (renewal.recurrenceMode != ProductDetails.RecurrenceMode.INFINITE_RECURRING) return@mapNotNull null
      val intro = phases.dropLast(1).map { phase ->
        mapOf("price" to phase.formattedPrice, "period" to phase.billingPeriod,
          "cycles" to phase.billingCycleCount.coerceAtLeast(1))
      }
      base + mapOf("price" to renewal.formattedPrice, "period" to renewal.billingPeriod,
        "introductory" to intro, "offerToken" to offer.offerToken)
    }
  }

  private fun failure(code: Int) = when (code) {
    Code.USER_CANCELED -> finish("cancelled")
    Code.BILLING_UNAVAILABLE, Code.ITEM_UNAVAILABLE, Code.SERVICE_UNAVAILABLE -> finish("unavailable")
    else -> finish("failed", alreadyOwned = code == Code.ITEM_ALREADY_OWNED)
  }

  private fun finish(status: String, token: String? = null, alreadyOwned: Boolean = false) {
    val caller = checkout?.second ?: return
    checkout = null
    val event = mapOf("status" to status, "alreadyOwned" to alreadyOwned)
    sendEvent("purchase", event)
    caller.resolve(if (token == null) event else event + ("purchaseToken" to token))
  }
}
