# R6 membership service

This part adds server verification and restore. No service was deployed or connected to a store. It does not add a billing library, a purchase screen or StoreKit verification.

## Android billing (M1)

M1 will connect the store adapter to a small local Android module using Google’s Play Billing Library. No npm billing package is planned. The module supplies localized offers and receipts. The caller must still check the server account and supported product list before checkout, then verify purchases on the server.

## Before launch

1. Follow [the account release order](r6-accounts.md). Enable and test verified sign-in first. Keep the same `ATLAS_IDENTITY_SECRET` across instances. It also generates the opaque account identifier for Play.
2. Back up the database and test `0009_store_checks.sql` and then `0010_store_accounts.sql` on a copy after `0008_accounts.sql`. They add short-lived verification locks and an optional random account reference. Existing keys, trips and the shared entitlement table are unchanged. The Node adapter applies the same upgrades on opening a local database.
3. When the owner has a Play account, register the app and its subscription products. Enable Android Publisher API access for a dedicated service account with permission to read subscriptions and orders and acknowledge purchases for this app. Keep its credentials in server secret storage.
4. Connect Play real-time developer notifications to a Pub/Sub topic. Use an authenticated **wrapped** push subscription to the HTTPS path `/api/membership/play/notifications`. Use a dedicated push identity and an audience unique to this endpoint. Restrict who can publish to the topic or issue tokens for that identity. Set the sender, audience and subscription on the server before enabling purchases.
5. For the closed test, list the licence testers in Play Console. Only those accounts can make licence-test purchases. Set `ATLAS_PLAY_ALLOW_TEST_PURCHASES` to `1` on the isolated test server. Check the authenticated test push, a purchase with the app account ID, acknowledgement, restore on a second device, expiry and refund. Monitor failed deliveries and configure retries. Offline fixtures cannot verify the owner's permissions or store configuration.
6. **Before public release**, remove `ATLAS_PLAY_ALLOW_TEST_PURCHASES` or set it to `0` on every server and worker. Check the deployed settings separately from the local release check. Confirm a receipt marked `testPurchase` is refused. Keep the test database separate because changing this setting does not remove existing grants.

## Server settings

| Name | Value |
| --- | --- |
| `ATLAS_PLAY_PACKAGE_NAME` | The exact Android application ID. |
| `ATLAS_PLAY_PRODUCT_IDS` | Comma-separated subscription product IDs that grant membership. |
| `ATLAS_PLAY_SERVICE_ACCOUNT` | Private service account JSON with `client_email`, `private_key` in PKCS#8 PEM format and optional `private_key_id`. Never put it in Expo or a web build. |
| `ATLAS_PLAY_PUSH_EMAIL` | Verified service account email used for the Pub/Sub push. |
| `ATLAS_PLAY_PUSH_AUDIENCE` | Exact audience configured on that push subscription. |
| `ATLAS_PLAY_PUSH_SUBSCRIPTION` | Optional exact resource name, including project and subscription. Set it to limit delivery to the intended subscription. |
| `ATLAS_PLAY_ALLOW_TEST_PURCHASES` | Closed tests only. Only the exact string `1` accepts receipts marked `testPurchase`. All other values and a missing setting reject them. The same store, account, acknowledgement and refund checks still apply. |

The purchase endpoint needs the identity secret and the first three Play settings. The notification endpoint also requires the push email and audience. Missing configuration returns HTTP 503 with `membership_unavailable`. Local preview uses the same server rules as the worker. Never log request bodies, authorization headers, purchase tokens or upstream URLs containing them.

## Client contract

Use JSON POST requests to `/api/membership/play` over HTTPS. Include the signed-in account's `token` in the body. The account needs a linked Google, Apple or email sign-in. Optional `language` is `en` or `zh`.

- Before launching billing, send `action` set to `account`. Supply the returned `obfuscatedAccountId` to Play as the obfuscated account ID. The server checks it whenever Play returns one.
- The same account response lists `supportedProducts`. Each entry gives the store ID in `product` and its `type`. This server returns only `subscription` entries from `ATLAS_PLAY_PRODUCT_IDS`. An absent list authorizes no sales. Release the server change before switching on the native store.
- Show only products with a matching ID and type, a localized name and price, and renewal terms for a subscription. Preserve the store order. Check the account and the selected product again on purchase. M1 must verify one-time purchases before advertising any `pass` entries. Do not put pass IDs in the subscription setting.
- Send `purchaseToken` and `action` set to `verify` after purchase. For restore, query owned subscriptions on the device and send each current token with `action` set to `restore`. Both paths recheck the store. A purchase without a store-supplied account ID binds to the first verified account that presents it. An existing binding or linked predecessor on another account gives HTTP 409 with `purchase_conflict`.
- Success returns `state` for this purchase and `member`, `memberUntil` and `freeQuestionsLeft` for the account. Dates are Unix milliseconds. Use `GET /api/plan/status` for the current account balance. A successful check can return `member` false.
- A key-only account gets HTTP 403 with `sign_in_required`. An invalid purchase gives HTTP 400 with `invalid_purchase`. For HTTP 503 with `store_retry`, retry with backoff. Never grant access from a client flag or a failed check.

## How access changes

The server signs a short-lived service account assertion, then calls `purchases.subscriptionsv2.get` for the configured package. It selects an allowed product and checks its expiry. When an eligible line has a latest successful order ID, `orders.get` checks for a full refund. A new purchase requiring acknowledgement is bound first. It stays in `awaiting_ack` until `purchases.subscriptions.acknowledge` succeeds or a later read confirms acknowledgement.

Only `active`, `grace` and `cancelled` with time remaining grant access. Renewals extend the verified end. Hold, pause, expiry, pending payment, full refund and replacement do not grant access. A missing or gone token ends an existing grant. A temporary read failure preserves the last verified end and returns a retryable error. Members retain their free balance. The account's daily fair-use limit, each function’s daily call budget and the [monthly member threshold](s4-usage.md) still apply.

A push must carry a Google-signed bearer ID token with the expected issuer, audience, verified sender and valid times. The server checks the package, uses the notification only to find a bound token, then reads Play again. Test messages and unbound tokens cannot grant access. Retries and delayed messages are safe to deliver. An initial unbound purchase needs a client verification or restore. Subscription and voided subscription messages are supported.

`atlas_entitlements` holds the store, purchase digest, product, owner, state, verified end and check time. The store and purchase digest are unique together. A future StoreKit verifier can write this same record. The raw Play token is used in memory for the request and is never stored. That means a later check needs a notification or the device to supply it again. Deleting an account removes its entitlement records. Store subscriptions must be managed separately through the store.

## Deletion and restore

Review [the sign-out and web deletion steps](r6d.md) before release. Account deletion does not cancel Google Play billing. The app and web page link to subscription management whenever billing may continue, including during a hold or pause.

Each store reference is random. The server authenticates it with a keyed tag when issuing the Play account ID. A receipt naming a different existing account cannot be transferred, even before the first verification. On deletion the reference disappears with the account. No deleted-owner list is kept.

To recover a purchase, sign in to the new account and restore the current purchase token from the store. The server checks Play again, authenticates any original account ID and checks that the old account and purchase binding are gone. Only an explicit restore can reclaim a receipt that names a deleted account. The first successful binding excludes other claimants. Later notifications continue to update that binding. The old trip and account do not return.
