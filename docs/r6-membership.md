# Membership service · R6 and M1

Android uses a local Expo module with Google Play Billing 9.1.0. Web and iPhone have no checkout. Offline tests use recorded responses. No store, payment, release build or deployment was used for M1.

## Android billing

The module in `modules/atlas-play-billing` uses the installed Expo autolinker. It looks up only server-listed IDs, returns Play's localized names, formatted prices and offer tokens, and queries both one-time items and subscriptions for restore. An auto-renewing offer has a renewal period and can include introductory phases. Keep prepaid plans, installments, rentals and multi-quantity offers out of this catalogue. Set pass duration only in server settings. Never encode a price in client settings.

## Before launch

1. Follow [the account release order](r6-accounts.md). Enable and test verified sign-in first. Keep the same `ATLAS_IDENTITY_SECRET` across instances. It also generates the opaque account identifier for Play.
2. Back up the database and test `0009_store_checks.sql` and then `0010_store_accounts.sql` on a copy after `0008_accounts.sql`. They add short-lived verification locks and an optional random account reference. Existing keys, trips and the shared entitlement table are unchanged. Apply 0011 and 0012, then `0013_trip_passes.sql` before enabling the new code. It adds a pass timing table keyed by receipt digest without changing existing rows. The Node adapter applies the same upgrades on opening a local database.
3. When the owner has a Play account, register the app and its one-time products and subscriptions. Enable Android Publisher API access for a dedicated service account with permission to read products, subscriptions and orders, acknowledge purchases and consume one-time purchases for this app. Keep its credentials in server secret storage.
4. Connect Play real-time developer notifications to a Pub/Sub topic. Use an authenticated **wrapped** push subscription to the HTTPS path `/api/membership/play/notifications`. Use a dedicated push identity and an audience unique to this endpoint. Restrict who can publish to the topic or issue tokens for that identity. Set the sender, audience and subscription on the server before enabling purchases.
5. For the closed test, list the licence testers in Play Console. Only those accounts can make licence-test purchases. Set `ATLAS_PLAY_ALLOW_TEST_PURCHASES` to `1` on the isolated test server. Check the authenticated test push, a purchase with the app account ID, acknowledgement, restore on a second device, expiry and refund. Monitor failed deliveries and configure retries. Offline fixtures cannot verify the owner's permissions or store configuration.
6. **Before public release**, remove `ATLAS_PLAY_ALLOW_TEST_PURCHASES` or set it to `0` on every server and worker. Check the deployed settings separately from the local release check. Confirm that `testPurchaseContext` on a pass and `testPurchase` on a subscription are refused. Keep the test database separate because changing this setting does not remove existing grants.

## Server settings

| Name | Value |
| --- | --- |
| `ATLAS_PLAY_PACKAGE_NAME` | The exact Android application ID. |
| `ATLAS_PLAY_PRODUCT_IDS` | Comma-separated subscription product IDs. Leave empty for passes only. |
| `ATLAS_PLAY_PASS_DAYS` | JSON object mapping each one-time Play product ID to a positive integer duration in days. Leave empty or use `{}` for subscriptions only. Do not reuse an ID across the two lists. |
| `ATLAS_PLAY_MAX_START_DAYS` | Integer from 0 to 180, default 180. It limits the start date after completion, independently of the pass duration. |
| `ATLAS_PLAY_SERVICE_ACCOUNT` | Private service account JSON with `client_email`, `private_key` in PKCS#8 PEM format and optional `private_key_id`. Never put it in Expo or a web build. |
| `ATLAS_PLAY_PUSH_EMAIL` | Verified service account email used for the Pub/Sub push. |
| `ATLAS_PLAY_PUSH_AUDIENCE` | Exact audience configured on that push subscription. |
| `ATLAS_PLAY_PUSH_SUBSCRIPTION` | Optional exact resource name, including project and subscription. Set it to limit delivery to the intended subscription. |
| `ATLAS_PLAY_ALLOW_TEST_PURCHASES` | Closed tests only. Only the exact string `1` accepts receipts marked `testPurchase` or `testPurchaseContext`. All other values and a missing setting reject them. The same store, account, acknowledgement and refund checks still apply. |

The purchase endpoint needs the identity secret, fixed package name, service account and at least one configured product. Keep sold products configured until their last pass or subscription has ended and settlement is complete. Stop new sales in Play first. The notification endpoint also requires the push email and audience. Missing configuration returns HTTP 503 with `membership_unavailable`. Local preview uses the same server rules as the worker. Never log request bodies, authorization headers, purchase tokens or upstream URLs containing them.

## Client contract

Use JSON POST requests to `/api/membership/play` over HTTPS. Include the signed-in account's `token` in the body. The account needs a linked Google, Apple or email sign-in. Optional `language` is `en` or `zh`.

- Before launching billing, send `action` set to `account`. Supply the returned `obfuscatedAccountId` to Play as the obfuscated account ID. The server checks it whenever Play returns one.
- The account response lists `supportedProducts` with the ID in `product`, its `type` and, for a pass, `days`. When passes are offered it also returns `today` and `latestDate` in China time. An absent list authorizes no sale. Filter Play results by ID and kind, show passes first, preserve store order within each kind and leave multiple offers unselected. Recheck the account and product before checkout.
- After checkout send `action` set to `verify`, the `purchaseToken`, and `type` set to `pass` or `subscription`. An optional `startDate` for a pass is a China calendar date in YYYY-MM-DD format. Never send a device timestamp or trip. A pending receipt can carry this choice forward to completion. Restore sends `action` set to `restore` with each owned token and its type, without a new date. Subscriptions without a type still use the R6 contract. Only the verified store response decides the product and purchase state.
- Play account identifiers must match their signed random references. A receipt without a store account ID binds to the first verified account presenting it. An existing binding or linked predecessor on another account gives HTTP 409 with `purchase_conflict`.
- To change a future date, send `action` set to `schedule`, the current `product` and `startsAt` from the signed-in status, and the new `startDate`. The old start only identifies the revision being edited. The server checks ownership, time, the original limit and the verification lease. A stale or out-of-range choice returns HTTP 400 with `invalid_start`. Choosing today in this form starts the pass at the server's current instant.
- Success returns `state` for this purchase and `member`, `memberUntil` and `freeQuestionsLeft` for the account. Dates are Unix milliseconds. Use `GET /api/plan/status` for the current account balance. A successful check can return `member` false. Optional `passes` entries include a product and status. Only completed purchases have start and end times. `nextPassChange` is a server-calculated delay in milliseconds until the next date boundary. Use it to refresh status, never to grant access.
- A key-only account gets HTTP 403 with `sign_in_required`. An invalid purchase gives HTTP 400 with `invalid_purchase`. For HTTP 503 with `store_retry`, retry with backoff. Never grant access from a client flag or a failed check.

## How access changes

For one-time purchases the server calls `purchases.productsv2.getproductpurchasev2` under the configured package. It validates the product line, account, licence-test context, state, completion time and acknowledgement. When available it checks the order for a full refund. Pending payment grants nothing. A completed purchase is bound before `purchases.products.acknowledge`. A failed acknowledgement requires another check before access.

An unanswered start defaults to Google's exact completion time. A chosen future day begins at midnight in China. A delayed payment cannot start before completion. The fixed end is the start plus the configured number of 24-hour days. The first binding records the original duration and start window. Verification, restore, price changes and notifications cannot slide that window. The helper and translation limits use the latest end among grants already in force. Overlapping days count once. A future pass leaves normal free-question accounting in place.

Only the server calls `purchases.products.consume`, at or after the end. Failed settlement leaves the item ineligible for access. Retry on redelivered push, app open or resume, restore and Play's already-owned response. A fresh Play read reporting consumption is also confirmation. If Play has already removed the item after a lost reply, a successful ownership query can clear an ended item from the checkout screen. It cannot grant access. A new purchase needs a new token. With no raw tokens on disk there is no unattended timer that can call Play without a device or notification supplying the token.

For subscriptions the server signs a short-lived service account assertion, then calls `purchases.subscriptionsv2.get` for the configured package. It selects an allowed product and checks its expiry. When an eligible line has a latest successful order ID, `orders.get` checks for a full refund. A new purchase requiring acknowledgement is bound first. It stays in `awaiting_ack` until `purchases.subscriptions.acknowledge` succeeds or a later read confirms acknowledgement.

Only `active`, `grace` and `cancelled` with time remaining grant access. Renewals extend the verified end. Hold, pause, expiry, pending payment, full refund and replacement do not grant access. A missing or gone token ends an existing grant. A temporary read failure preserves the last verified end and returns a retryable error. Members retain their free balance. The account's daily fair-use limit, each function’s daily call budget and the [monthly member threshold](s4-usage.md) still apply.

A push must carry a Google-signed bearer ID token with the expected issuer, audience, verified sender and valid times. The server checks the package, uses the notification only to find a bound token, then reads Play again. Test messages and unbound tokens cannot grant access. Retries and delayed messages are safe to deliver. An initial unbound purchase needs a client verification or restore. Subscription, one-time product and both kinds of voided-purchase messages use the stored binding and a new Play read. A confirmed refund is terminal for a pass, including before the start.

`atlas_entitlements` holds the store, purchase digest, product, owner, state, verified end and check time. The store and purchase digest are unique together. A future StoreKit verifier can write this same record. The raw Play token is used in memory for the request and is never stored. That means a later check needs a notification or the device to supply it again. Deleting an account removes its entitlement records. `atlas_play_passes` keeps only the Play purchase digest, start, original duration, latest allowed start and settlement state. It contains no owner, store account reference, product ID, trip or raw token. This prevents a deleted account from restarting the days. Purchases are excluded from personal backup and download. Store subscriptions must be managed separately through the store.

## Deletion and restore

Review [the sign-out and web deletion steps](r6d.md) before release. Account deletion does not cancel Google Play billing. The app and web page link to subscription management whenever billing may continue, including during a hold or pause.

Each store reference is random. The server authenticates it with a keyed tag when issuing the Play account ID. A receipt naming a different existing account cannot be transferred, even before the first verification. On deletion the reference disappears with the account. No deleted-owner list is kept.

To recover a purchase, sign in to the new account and restore the current purchase token from the store. The server checks Play again, authenticates any original account ID and checks that the old account and purchase binding are gone. Only an explicit restore can reclaim a receipt that names a deleted account. The first successful binding excludes other claimants. Later notifications continue to update that binding. For a pass use the same Google Play account. Only remaining days can be restored. Show the restore notice before deletion, with a billing warning only for a separate subscription. The old trip and account do not return.
