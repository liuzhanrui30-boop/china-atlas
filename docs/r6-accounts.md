# R6 account and question service

This contract covers the local Node server and the cloud worker. The changes have not been deployed. Apply migrations in order through `0016_request_paths.sql`, including `0008_accounts.sql` and `0014_identity_guard.sql`. The local adapter imports the 0.9.0 account and room tables into the same schema in one SQLite transaction. It preserves key digests, room handles, owned trips, invitations, revisions and today's provider spend.

## Release order for the owner

**Turn on verified sign-in before opening the helper to the public.** Existing private keys still open trips and allow sharing, even when all new settings are empty. A private key alone gives no free questions.

1. Keep the public helper off. Have the operator back up the database and check the account migration on a copy first.
2. **The live 0.9.0 service has no identity secret.** Its private keys use plain SHA-256 digests. Keep the old database read-only. Generate `ATLAS_IDENTITY_SECRET` once for the new production service, store it in the owner’s password manager and use it on every production instance. The first identity check after import registers it automatically. No enrollment override is needed. Only a service already running the accounts release must recover and verify its original value before moving. Follow the [migration instructions](hosting.md#选择身份密钥). After loss of an enrolled secret, a verified email alone cannot recover the original account.
3. Create your own Google sign-in clients for the app and web domains you control. Give the operator their client IDs. For email codes, choose a delivery service, verify your sending address and have the operator connect and test the mail adapter before turning on email. Apple stays off until you set up its client.
4. Enable at least one verified method. Check it in the app with the sign-in and linking screens available. Link a private-key account, confirm its trip is intact, ask a question, then sign in again and check the balance. Verify that a key-only account can still sync but sees “Sign in to ask.”
5. Check daily caps and account deletion. Only then enable the public helper. Keep it off if no verified sign-in method works.

## Server settings

| Setting | Effect |
| --- | --- |
| `ATLAS_IDENTITY_SECRET` | A stable, high-entropy server secret of at least 32 characters for HMAC-SHA-256. Keep it separate from the database and common to all instances. A mismatch pauses sign-in, registration and identity-based deletion. Valid sessions and private keys still work, including for deletion. |
| `ATLAS_IDENTITY_ENROLLMENT` | For an existing identity database without a verifier, the owner first confirms the original secret. Temporarily set `verified-original-0014`, check the admin overview, remove the setting and check again. This cannot replace an existing verifier. |
| `ATLAS_GOOGLE_CLIENT_ID` | One allowed Google client ID or a comma-separated list for different clients. |
| `ATLAS_APPLE_CLIENT_ID` | Equivalent Apple audience setting. Leave unset until Apple sign-in is ready. |
| `ATLAS_EMAIL_SIGN_IN` | Set to `1` after verifying the sender and configuring one [S2 mail provider](#email-delivery-s2). Without a complete configuration the server hides email sign-in. |
| `ATLAS_DAILY_QUESTION_LIMIT` | Per-account fair use, default 200 answered questions per UTC day, including members. |
| `ATLAS_DAILY_REQUEST_LIMIT` | Daily helper calls, including failed calls and tool rounds. See [usage and spending](s4-usage.md) for the separate translation budgets, monthly ceiling and address settings. |

Each new method needs the identity secret. If no method is available, `create` still issues a private account key. Enabling a method closes anonymous registration. Existing private keys keep working. By default the service accepts 60 new accounts per address per hour, four per installation per UTC day and 150 per minute overall. New clients send a persistent, random `device` value of 16 to 128 letters, digits, underscores or hyphens at signup. Older `create` requests without it share a four-per-day bucket at their address. This identifier is resettable and never authenticates a user.

## Email delivery (S2)

Set `ATLAS_MAIL_PROVIDER` to `cloudflare` or `resend` and set `ATLAS_MAIL_FROM` to a verified, bare email address. There is no default sender or delivery service. Keep `ATLAS_EMAIL_SIGN_IN` off until the delivery test succeeds. Sign-in uses the identity secret registered for that database. A temporary guard failure returns HTTP 503 with `sign_in_retry`. A mismatch or missing migration pauses sign-in until corrected. The optional `ATLAS_BUDGET_EMAIL` is a separate recipient for [usage alerts](s4-usage.md). Leave it unset to disable alerts. Alerts work independently of the sign-in switch.

The operator checked these contracts against the providers’ documentation on **2026-12-25**. Local and Worker tests use recorded replies. Follow the [owner steps in Chinese](google-play.md#邮箱验证码s2) for the delivery test.

The server builds `ATLAS_MAILER` in memory. Each challenge sends one bilingual message. A manual resend creates a fresh challenge and invalidates the previous code. A delivery failure removes the challenge and returns a generic HTTP 503. Diagnostics are limited to recognized error names or validated binding codes. Never log provider replies, messages, addresses, sign-in codes or authorization headers.

### Resend

Store `ATLAS_RESEND_API_KEY` as a server secret. The adapter sends `POST https://api.resend.com/emails` with Bearer authorization, `Content-Type: application/json`, `Idempotency-Key` and the required `User-Agent: china-atlas/1.0`. Workers may omit a User-Agent by default, which causes a 403. The JSON body has `from`, `to` (a one-element array), `subject` and `text`. Success requires HTTP 200 and a nonempty `id`. See the [API introduction](https://resend.com/docs/api-reference/introduction) and [send email](https://resend.com/docs/api-reference/emails/send-email).

[Idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys) have 1–256 characters and last 24 hours per method and endpoint. One sign-in challenge uses one key derived from its nonce digest. Repeating the same key and body returns the original answer without another delivery. A changed body gives 409 `invalid_idempotent_request` and ends the attempt. A request still in progress gives 409 `concurrent_idempotent_requests`. The adapter waits 250 ms and retries that conflict once. A network failure or 5xx on the first attempt also allows one retry. Every attempt uses the same key and bytes, rejects redirects and times out after four seconds. Even a timeout followed by a concurrent request takes at most three attempts within the app’s 15-second wait.

Before domain verification, only the owner’s own address can receive mail. Other addresses give 403 `validation_error`. The team shares a limit of 10 requests per second. The free plan allows 100 emails per day and 3,000 per month. A 429 ends the send. Check the log for `rate_limit_exceeded`, `daily_quota_exceeded` or `monthly_quota_exceeded`. See [errors](https://resend.com/docs/api-reference/errors) and [rate limits](https://resend.com/docs/api-reference/rate-limit).

### Cloudflare Email Sending

[Cloudflare Email Service](https://developers.cloudflare.com/email-service/) is in beta. Add `"send_email": [{"name": "ATLAS_EMAIL"}]` to the Worker’s Wrangler configuration. The [Workers API](https://developers.cloudflare.com/email-service/workers-api/) accepts `await env.ATLAS_EMAIL.send({from, to, subject, text})` and returns `{messageId}`. The legacy raw message form is still supported. The object form rejects custom Message-ID, Date and MIME [headers](https://developers.cloudflare.com/email-service/headers/). The binding supplies them. Node tests inject the same object interface.

On failure the binding throws. Only an error code matching `/^E_[A-Z_]+$/` can appear in the log. Examples include `E_SENDER_NOT_VERIFIED`, `E_RECIPIENT_PLAN_RESTRICTED`, `E_RATE_LIMIT_EXCEEDED`, `E_DAILY_LIMIT_EXCEEDED` and `E_DELIVERY_FAILED`. There is no idempotency key. Never repeat a send automatically. The server permanently claims each [budget warning](s4-usage.md#money-and-alerts) before sending. If it stops just after sending, delivery may be unknown and the warning will not be sent again. If it stops before dispatch, the warning can be missed. Check the admin overview even if no email arrives.

The free plan can send only to the account’s own verified addresses. Sending to visitors requires Workers Paid and a sending domain onboarded in Cloudflare DNS. Review existing mail first. Onboarding adds DMARC with `p=reject` if the domain lacks a DMARC record. New accounts have a small unpublished daily quota that can be raised on request. Workers Paid includes 3,000 messages a month, then costs USD 0.35 per 1,000. See [limits](https://developers.cloudflare.com/email-service/limits/) and [pricing](https://developers.cloudflare.com/email-service/pricing/).

## Sign-in and linking

Use JSON POST requests to `/api/sync`. Keep credentials out of URLs, logs and reports.

1. Send `action: "challenge"` with `provider` set to `google`, `apple` or `email`, plus `device`. For email include `email` and `language`. For linking include the existing account `token`. The response contains only a single-use `nonce`.
2. For Google or Apple, supply that exact nonce to the identity provider so it appears in the signed ID token. For email, use the six-digit string from the mailbox. The challenge expires after ten minutes. Resending invalidates the prior email code. Five tries exhaust it.
3. Send `action: "signIn"`, `device`, `provider` and `nonce`, plus `idToken` or the pair `email` and `code`. The response contains a 30-day session `token`. Use `action: "read"` with this token for the existing trip snapshot.
4. To link, use `action: "link"` instead of `signIn` and include the existing `token` again. Challenges are tied to the target account. One identity per provider can be linked. A conflict or an in-flight question gives HTTP 409. No accounts are merged from an email claim.
5. To remove a method, send `action: "unlink"`, `provider` and `token`. The last method can only be removed using the original private key. Unlinking revokes all temporary sessions and preserves the spent count for both the account and the detached identity. Linking a second method never gives a second allowance.

`action: "delete"` with a valid token removes the account, all sessions, owned shared trip, invitations, links, pending questions and account usage. Guests return to their own rooms. For each linked identity with spent free questions, only the one-way keyed hash and used count survive. On a later sign-in or link the higher of the two counts applies. No field on a client request grants membership.

## Google sign-in (S2)

Web and Android read the existing public `googleClientId` from `deletionMethods` only when Google is enabled. Set `ATLAS_GOOGLE_WEB_CLIENT_ID` to the Web client and include it in `ATLAS_GOOGLE_CLIENT_ID`. The original single-client configuration also works with the Web ID first. An absent or disallowed client hides Google. No client ID is built into the app. See [Android certificate setup](google-play.md#google-登录s2).

The web app loads Google’s own button only on request. Android uses the local Expo module. Both pass the exact server nonce. No Google token, name, photo or email is saved by the app. An eight-second delay suggests email when available. Cancellation never resubmits. Google remains hidden on iPhone. When sign-in expires the app clears the session and consent, keeps the unsent question in memory and waits for the person to send it again. Explicit sign-out also clears the draft.

## Assistant

`GET /api/plan/status` returns `enabled`, `accountRequired`, the `signIn` method flags, `signedIn`, `identityVerified`, `freeQuestionsLeft`, `member` and `memberUntil`. Pass `Authorization: Bearer <token>` for account status. Without credentials the balance is zero. An invalid or expired credential gives HTTP 401. A valid private key without a linked identity has `signedIn` true, `identityVerified` false and zero free questions. The helper returns HTTP 403 with `sign_in_required`. Keep the trip session open. An active membership end is a Unix timestamp in milliseconds, otherwise null. Members retain their unused free balance.

`POST /api/plan` accepts the existing authenticated envelope. The server strips credentials and day notes before the model call. Messages remain subject to the privacy filter. Five lifetime questions are shared across all sessions. Admission reserves capacity for up to 75 seconds. Only a validated answer consumes it. A failed or cancelled request releases its hold. The UTC day and entitlement are determined at admission.

HTTP 429 responses carry a localized `error` and a `code` of `free_limit`, `fair_use`, `service_limit`, `monthly_limit`, `in_progress` or `busy`. Only server-verified, unexpired `active`, `grace` or paid-through `cancelled` rows in `atlas_entitlements` bypass free usage. The store and purchase ID form a unique pair.
