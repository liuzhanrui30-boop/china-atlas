# R6 account and question service

This contract covers the local Node server and the cloud worker. The changes have not been deployed. Use migration `0008_accounts.sql` after the existing cloud migrations. The local adapter imports the 0.9.0 account and room tables into the same schema in one SQLite transaction. It preserves key digests, room handles, owned trips, invitations, revisions and today's provider spend. Existing accounts start with five questions because the previous counter measured model calls.

## Server settings

| Setting | Effect |
| --- | --- |
| `ATLAS_IDENTITY_SECRET` | A stable, high-entropy server secret of at least 32 characters for HMAC-SHA-256. Keep it separate from the database and common to all instances. Changing it without a migration breaks sign-in matching and reuse of previous counts. |
| `ATLAS_GOOGLE_CLIENT_ID` | One allowed Google client ID or a comma-separated list for different clients. |
| `ATLAS_APPLE_CLIENT_ID` | Equivalent Apple audience setting. Leave unset until Apple sign-in is ready. |
| `ATLAS_EMAIL_SIGN_IN` | Set to `1` together with an injected server mail adapter. Its `ATLAS_MAILER.send({to, code, language, expires})` method must reject on delivery failure. No mail implementation or delivery credentials ship with this change. |
| `ATLAS_DAILY_QUESTION_LIMIT` | Per-account fair use, default 200 answered questions per UTC day, including members. |
| `ATLAS_DAILY_REQUEST_LIMIT` | Existing service-wide cost ceiling, default 100 upstream calls per UTC day. Tool rounds and failed upstream calls consume this budget. Cloud text and image translations share it. |

Each new method needs the identity secret. If no method is available, `create` still issues a private account key. Enabling a method closes anonymous registration. Existing private keys keep working. The service accepts 10 new accounts per address per hour, four per installation per UTC day and 150 per minute overall. New clients send a persistent, random `device` value of 16 to 128 letters, digits, underscores or hyphens at signup. Older `create` requests without it share a four-per-day bucket at their address. This identifier is resettable and never authenticates a user.

## Sign-in and linking

Use JSON POST requests to `/api/sync`. Keep credentials out of URLs, logs and reports.

1. Send `action: "challenge"` with `provider` set to `google`, `apple` or `email`, plus `device`. For email include `email` and `language`. For linking include the existing account `token`. The response contains only a single-use `nonce`.
2. For Google or Apple, supply that exact nonce to the identity provider so it appears in the signed ID token. For email, use the six-digit string from the mailbox. The challenge expires after ten minutes. Resending invalidates the prior email code. Five tries exhaust it.
3. Send `action: "signIn"`, `device`, `provider` and `nonce`, plus `idToken` or the pair `email` and `code`. The response contains a 30-day session `token`. Use `action: "read"` with this token for the existing trip snapshot.
4. To link, use `action: "link"` instead of `signIn` and include the existing `token` again. Challenges are tied to the target account. One identity per provider can be linked. A conflict or an in-flight question gives HTTP 409. No accounts are merged from an email claim.

`action: "delete"` with a valid token removes the account, all sessions, owned shared trip, invitations, links, pending questions and account usage. Guests return to their own rooms. For each linked identity with spent free questions, only the one-way keyed hash and used count survive. On a later sign-in or link the higher of the two counts applies. No field on a client request grants membership.

## Assistant

`GET /api/plan/status` returns `enabled`, `accountRequired`, the `signIn` method flags, `signedIn`, `freeQuestionsLeft`, `member` and `memberUntil`. Pass `Authorization: Bearer <token>` for account status. Without credentials the balance is zero. An invalid or expired credential gives HTTP 401. An active membership end is a Unix timestamp in milliseconds, otherwise null. Members retain their unused free balance.

`POST /api/plan` accepts the existing authenticated envelope. The server strips credentials and day notes before the model call. Messages remain subject to the privacy filter. Five lifetime questions are shared across all sessions. Admission reserves capacity for up to 75 seconds. Only a validated answer consumes it. A failed or cancelled request releases its hold. The UTC day and entitlement are determined at admission.

HTTP 429 responses carry a localized `error` and a `code` of `free_limit`, `fair_use`, `service_limit`, `in_progress` or `busy`. Only server-verified, unexpired `active`, `grace` or paid-through `cancelled` rows in `atlas_entitlements` bypass free usage. The store and purchase ID form a unique pair. This part only reads that record. Tests seed it directly. Purchase verification, notifications and restore belong to the next service ticket.
