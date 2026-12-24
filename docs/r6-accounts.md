# R6 account and question service

This contract covers the local Node server and the cloud worker. The changes have not been deployed. Use migration `0008_accounts.sql` after the existing cloud migrations. The local adapter imports the 0.9.0 account and room tables into the same schema in one SQLite transaction. It preserves key digests, room handles, owned trips, invitations, revisions and today's provider spend.

## Release order for the owner

**Turn on verified sign-in before opening the helper to the public.** Existing private keys still open trips and allow sharing, even when all new settings are empty. A private key alone gives no free questions.

1. Keep the public helper off. Have the operator back up the database and check the account migration on a copy first.
2. As owner, create a strong, permanent server secret in your service’s secret manager. Give the operator access to configure `ATLAS_IDENTITY_SECRET` on every instance. Keep it out of the app, source files and messages. Losing it breaks the match between returning users and their used questions.
3. Create your own Google sign-in clients for the app and web domains you control. Give the operator their client IDs. For email codes, choose a delivery service, verify your sending address and have the operator connect and test the mail adapter before turning on email. Apple stays off until you set up its client.
4. Enable at least one verified method. Check it in the app with the sign-in and linking screens available. Link a private-key account, confirm its trip is intact, ask a question, then sign in again and check the balance. Verify that a key-only account can still sync but sees “Sign in to ask.”
5. Check daily caps and account deletion. Only then enable the public helper. Keep it off if no verified sign-in method works.

## Server settings

| Setting | Effect |
| --- | --- |
| `ATLAS_IDENTITY_SECRET` | A stable, high-entropy server secret of at least 32 characters for HMAC-SHA-256. Keep it separate from the database and common to all instances. Changing it without a migration breaks sign-in matching and reuse of previous counts. |
| `ATLAS_GOOGLE_CLIENT_ID` | One allowed Google client ID or a comma-separated list for different clients. |
| `ATLAS_APPLE_CLIENT_ID` | Equivalent Apple audience setting. Leave unset until Apple sign-in is ready. |
| `ATLAS_EMAIL_SIGN_IN` | Set to `1` together with an injected server mail adapter. Its `ATLAS_MAILER.send({to, code, language, expires})` method must reject on delivery failure. No mail implementation or delivery credentials ship with this change. |
| `ATLAS_DAILY_QUESTION_LIMIT` | Per-account fair use, default 200 answered questions per UTC day, including members. |
| `ATLAS_DAILY_REQUEST_LIMIT` | Daily helper calls, including failed calls and tool rounds. See [usage and spending](s4-usage.md) for the separate translation budgets, monthly ceiling and address settings. |

Each new method needs the identity secret. If no method is available, `create` still issues a private account key. Enabling a method closes anonymous registration. Existing private keys keep working. By default the service accepts 60 new accounts per address per hour, four per installation per UTC day and 150 per minute overall. New clients send a persistent, random `device` value of 16 to 128 letters, digits, underscores or hyphens at signup. Older `create` requests without it share a four-per-day bucket at their address. This identifier is resettable and never authenticates a user.

## Sign-in and linking

Use JSON POST requests to `/api/sync`. Keep credentials out of URLs, logs and reports.

1. Send `action: "challenge"` with `provider` set to `google`, `apple` or `email`, plus `device`. For email include `email` and `language`. For linking include the existing account `token`. The response contains only a single-use `nonce`.
2. For Google or Apple, supply that exact nonce to the identity provider so it appears in the signed ID token. For email, use the six-digit string from the mailbox. The challenge expires after ten minutes. Resending invalidates the prior email code. Five tries exhaust it.
3. Send `action: "signIn"`, `device`, `provider` and `nonce`, plus `idToken` or the pair `email` and `code`. The response contains a 30-day session `token`. Use `action: "read"` with this token for the existing trip snapshot.
4. To link, use `action: "link"` instead of `signIn` and include the existing `token` again. Challenges are tied to the target account. One identity per provider can be linked. A conflict or an in-flight question gives HTTP 409. No accounts are merged from an email claim.
5. To remove a method, send `action: "unlink"`, `provider` and `token`. The last method can only be removed using the original private key. Unlinking revokes all temporary sessions and preserves the spent count for both the account and the detached identity. Linking a second method never gives a second allowance.

`action: "delete"` with a valid token removes the account, all sessions, owned shared trip, invitations, links, pending questions and account usage. Guests return to their own rooms. For each linked identity with spent free questions, only the one-way keyed hash and used count survive. On a later sign-in or link the higher of the two counts applies. No field on a client request grants membership.

## Android sign-in (S2)

S2 will connect the existing sign-in adapter to a small local Android module using Google’s own sign-in libraries. It must pass the server challenge nonce through to the signed identity token. No npm sign-in package is planned. Keep native Google sign-in hidden until the module and the server client IDs are ready.

## Assistant

`GET /api/plan/status` returns `enabled`, `accountRequired`, the `signIn` method flags, `signedIn`, `identityVerified`, `freeQuestionsLeft`, `member` and `memberUntil`. Pass `Authorization: Bearer <token>` for account status. Without credentials the balance is zero. An invalid or expired credential gives HTTP 401. A valid private key without a linked identity has `signedIn` true, `identityVerified` false and zero free questions. The helper returns HTTP 403 with `sign_in_required`. Keep the trip session open. An active membership end is a Unix timestamp in milliseconds, otherwise null. Members retain their unused free balance.

`POST /api/plan` accepts the existing authenticated envelope. The server strips credentials and day notes before the model call. Messages remain subject to the privacy filter. Five lifetime questions are shared across all sessions. Admission reserves capacity for up to 75 seconds. Only a validated answer consumes it. A failed or cancelled request releases its hold. The UTC day and entitlement are determined at admission.

HTTP 429 responses carry a localized `error` and a `code` of `free_limit`, `fair_use`, `service_limit`, `monthly_limit`, `in_progress` or `busy`. Only server-verified, unexpired `active`, `grace` or paid-through `cancelled` rows in `atlas_entitlements` bypass free usage. The store and purchase ID form a unique pair.
