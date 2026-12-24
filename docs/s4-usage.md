# S4 usage and spending

The Worker and full Node service use the same gateway and SQL. Limits apply per database. Run one shared database per budget. A separate deployment with its own database has its own ceiling.

Apply `0011_usage.sql` after `0010_store_accounts.sql` on a backup copy before release. Node upgrades its SQLite database on open. The migration adds tables and indexes only. It keeps the previous `provider` count as today’s helper count, including any earlier translations already counted there. The two new daily call counters start empty. Earlier versions did not store tokens. The first month covers only calls metered after upgrade. Account for earlier bills when choosing the remaining budget.

## Server settings

Set these on the server only. Keep settings identical across instances. Counts are positive integers in fixed UTC windows. Dollar amounts are plain nonnegative decimals. Supply the actual tariff for the configured model, including its image input and cache terms. Check the provider’s maximum billable prompt size before enabling a ceiling.

| Setting | Default | Meaning |
| --- | --- | --- |
| `ATLAS_ACCOUNT_TEXT_DAILY` | 30 | Successful text translations per signed-in account per day. |
| `ATLAS_ACCOUNT_PHOTO_DAILY` | 5 | Successful photo reads per signed-in account per day. |
| `ATLAS_MEMBER_TEXT_DAILY` | 90 | Total daily text allowance for a current member. |
| `ATLAS_MEMBER_PHOTO_DAILY` | 15 | Total daily photo allowance for a current member. |
| `ATLAS_DEVICE_TEXT_DAILY` | 5 | Daily text allowance per signed-out installation. |
| `ATLAS_DEVICE_PHOTO_DAILY` | 1 | Daily photo allowance per signed-out installation. |
| `ATLAS_DAILY_QUESTION_LIMIT` | 200 | Existing per-account daily helper answer limit, including members. |
| `ATLAS_DAILY_REQUEST_LIMIT` | 500 | Helper provider calls per day, including tool rounds and failed attempts. |
| `ATLAS_DAILY_TEXT_CALLS` | 500 | Text provider calls per day. |
| `ATLAS_DAILY_PHOTO_CALLS` | 100 | Photo provider calls per day. |
| `ATLAS_DAILY_TRANSLATIONS` | Unset | Legacy fallback for each translation call budget without its own setting. Set the two new limits explicitly when upgrading. |
| `ATLAS_SIGNUPS_PER_ADDRESS_HOUR` | 60 | New account attempts per network per hour, including key creation. Returning sign-ins use no signup slots. |
| `ATLAS_REQUESTS_PER_ADDRESS_MINUTE` | 600 | Gateway API requests per network per minute, excluding CORS preflight. |
| `ATLAS_CHALLENGES_PER_ADDRESS_10_MIN` | 600 | Sign-in and link challenges per network per ten minutes. |
| `ATLAS_EMAILS_PER_ADDRESS_HOUR` | 120 | Sign-in code sends per network per hour. |
| `ATLAS_INPUT_USD_PER_MILLION` | Unset | USD per million input tokens. Up to three decimal places. |
| `ATLAS_CACHED_INPUT_USD_PER_MILLION` | Same input tariff | Optional separate USD per million cache hits. Set this for discounted input. |
| `ATLAS_OUTPUT_USD_PER_MILLION` | Unset | USD per million output tokens. Up to three decimal places. |
| `ATLAS_PROVIDER_MAX_INPUT_TOKENS` | 1048576 | Cap on reserved input tokens for text and Helper. Photos reserve this full amount. Must cover the upstream model’s enforced maximum. |
| `ATLAS_MONTHLY_USD` | Unset | Shared spending ceiling for one UTC calendar month. Up to nine decimal places. Zero stops all calls. |
| `ATLAS_FREE_STOP_PERCENT` | 80 | Percentage of the shared ceiling available before guest and nonmember use stops. |
| `ATLAS_ALL_STOP_PERCENT` | 100 | Percentage at which member use also stops. Whole percentages must satisfy 1 ≤ free < all ≤ 100. |

Members get three times the account allowance. The default daily budgets allow 100 visitors a full five-call helper turn each, five text calls and one photo call each. They bound calls independently. Review them against the actual tariff before rollout. Five lifetime helper answers per verified nonmember remain unchanged. Free use stops at 80% to leave the final fifth for members and give the operator time to respond to the 80% warning. Member usage also contributes to the shared total from the first call.

## Admission and privacy

Send a bearer session or account key to the matching Atlas translation endpoints. Signed-out clients send the existing random installation ID as `X-Atlas-Device`. The request body still contains just the chosen text and direction or photo, plus language. `Accept-Language` selects English or Simplified Chinese errors independently of the translation language. The app withholds both identifiers from unrelated endpoint overrides. A bad bearer credential gets 401. If a session expires or is revoked while a translation is running, the server discards the result and releases the personal slot. The app clears that sign-in and its consent, explains the choice to sign in or retry using the device allowance, and never retries automatically. A late response cannot sign out a newer session. Older requests without either identifier share one guest allowance per network. Removing or inventing an installation ID can reset its small allowance. The network limit, independent daily budgets and monthly ceiling protect the service.

The Worker relies on the managed edge overwriting `CF-Connecting-IP`. Keep it behind that edge. Node constructs that header from `req.socket.remoteAddress`, discarding client address and forwarding headers. A reverse proxy therefore counts as one peer on Node. IPv4-mapped sockets use their IPv4 address. IPv6 addresses share a /64. A missing address shares one fallback bucket.

No raw address goes into SQLite or D1. The gateway rotates a domain-separated address HMAC daily using the existing identity secret. Without a configured identity secret, legacy installations use a daily SHA-256 digest, which provides weaker protection against guessing. Rate rows contain a bucket, window start and count. Old buckets are pruned during account and challenge activity. The existing signup safeguards remain four per installation per day and 150 per minute globally. Mail retains its per-email, per-installation and global guards.

Translation slots use the account’s internal home ID or a daily installation digest. They expire at UTC midnight after success or after 75 seconds if abandoned. The next translation removes expired slots. Account deletion removes its slots immediately. Answer and translation failures release the person’s slot. Daily provider attempts still count. Only the three provider functions share the monthly budget. Offline phrases, trips and sign-in stay available.

## Money and alerts

Without a ceiling, requests continue under personal, address and daily limits. Missing rates show **Cost unknown**. A configured ceiling with missing or invalid rates or invalid shares stops calls. Adding valid prices and a ceiling during the month immediately enables the remaining budget.

Each ceiling check values earlier unpriced token reports at the current input, cache and output rates. The daily and monthly admin totals include that estimate and show its amount separately. Changing prices again recalculates the estimate. Calls admitted with prices keep their recorded cost and stored dollar reservations. No historical prices are inferred or written back.

The existing daily table keeps priced and unpriced totals in separate rows when both occur for one function on one day. The admin page groups them together. An older row that already combined both kinds lacks a token breakdown by price. For that row, the estimate uses the combined tokens at current rates, with the previously recorded charge as a floor. Check these estimates against the provider bill.

Each provider call atomically checks its daily count and admits only if the maximum cost fits, including concurrent holds across all three functions. For Helper and text translation, the input reserve is the smaller of `ATLAS_PROVIDER_MAX_INPUT_TOKENS` and the UTF-8 byte count of the actual outgoing JSON body plus 64 tokens for message framing. Each tool round is measured again, including instructions, tools and earlier results. Photos use the full configured input maximum. The reserve prices input at the higher of the two input rates and adds the request’s `max_tokens` at the output rate. A large reserve can stop use before a threshold or prevent a very small budget from admitting even one call. An understated upstream bound or tariff can cause an overspend. This is an application guard, not a provider billing guarantee.

Settlement uses integer nanodollars. Multiply cache misses, cache hits and completion tokens by their respective nanodollars per token and add once. Reasoning tokens are included in the completion total. Day and month are fixed at the start of each provider call. Daily totals contain only the function, day, counts, tokens and money. A response with usage is charged even when the provider reports an error or the answer fails validation. A missing or malformed token report leaves the actual cost unknown. The ceiling counts the original dollar reserve if available. Otherwise it counts one full maximum per call at current rates, using the configured input cap at the higher input rate plus the function’s output cap (Helper 4,800, text 768, photo 1,200). This also covers calls still open when prices are added. Without a positive maximum for such a call, the ceiling stays closed. An old mixed row may contain a sum of several reserves with no count. In that case the check conservatively allows for up to one missing reserve per unpriced call, excluding at least one report covered by the stored sum.

Open the protected `/manage/overview` through the Worker owner/admin session or the Node local admin port. The admin page shows daily totals, unconfirmed charges, outstanding and unreported calls, the amount reserved and how much of that reserve uses estimated maxima. A later token report replaces an open hold at settlement. If a process stops before settlement, its anonymous reservation continues to count until the month changes. A crash after settlement leaves the recorded cost intact. Personal holds expire independently.

The overview shows warnings at 50%, 80% and 100% of the monthly ceiling. Spend includes recorded charges and estimated charges for reported tokens at current rates. Reserves for outstanding calls and missing reports reduce available capacity but do not trigger warnings. The exact bill remains with the provider.

Configure the [S2 mail adapter](r6-accounts.md#email-delivery-s2) and set `ATLAS_BUDGET_EMAIL` to the operator’s address. Without either setting no email is attempted. Repricing can move the overview below a warning level. Crossing it again in the same UTC month does not repeat a delivered warning.

One database claim per UTC month and level prevents concurrent sends. The adapter receives the month, percentage and stable ID, with no dollar amount. Resend keeps the claim’s idempotency key for 24 hours. An explicit first-attempt rejection such as a quota error releases the claim for a later check. A key already used for another body stays claimed.

If a Resend delivery is uncertain or the server stops just after sending, the claim stays in place for one minute. A later settlement or overview read can then recover that warning once with the same key. Recovery closes one minute before the 24-hour window ends to allow time for the request. After that the server leaves the claim alone to avoid duplicate mail. A missed warning remains visible in the overview.

Cloudflare has no idempotency key. The server records a permanent claim before calling the binding, including when delivery fails. If the server stops just after sending, the email may have arrived without confirmation. There is no automatic retry, so a stop before sending can leave a warning undelivered. Check the overview for all reached levels.

HTTP 429 distinguishes personal `text_limit`, `photo_limit`, `fair_use` or `free_limit`, service `busy` or `service_limit`, and `monthly_limit`. A member never consumes free questions. See [account behavior](r6-accounts.md) and [membership verification](r6-membership.md).
