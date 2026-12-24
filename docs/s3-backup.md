# Personal trip backup

## Storage inventory before S3

Web keys below have the `china-atlas:` prefix unless written in full. Native uses the same unprefixed keys in SQLite `china-atlas.db`. Android already moves the five trip and selection keys to `china-atlas-trips.db` for OS backup. OS backup and user exports are separate from account backup. Sizes here are schema bounds, not samples from a person's device. “Variable” means no byte limit in the existing reader. Storage capacity still applies.

| Key | Device schema and size | Account backup after consent |
| --- | --- | --- |
| `trip-v1` | One legacy `Trip`, up to 30 days and six cities | Existing loader converts it once to a saved city trip. No second upload. |
| `trips-v2` | `TripsStore`, variable list of `SavedTrip`, active ID, dates, names and custom mark | One city item per ID including name, stops, rail, costs, day edits, visits, food, mobility, children and seniors. Separate checklist and spending items. Selection stays local. |
| `region-plans-v1` | `RegionPlans`, one record per region, 1–4 picks, up to 30 days, visits, timing overrides (40 per day), saved helper schedule | Regional plan, name, day edits, visits and schedule. Separate checklist and spending items. |
| `regional-days-v1` | Map of region to 1–4 distinct pick indexes | Regional day choices, even before a full itinerary exists. |
| Nested city and regional bookings, stays and text | Up to 80 `Booking` records per trip, title 80, address 160 characters. Regional stay lines up to 320. City hotel text, custom activities, agent notes, arrival and departure text and retained addresses vary | Private by default. Only with the extra account switch. No document fields. |
| Nested `checked` and `done` | Task IDs, city variable, regional reader takes 20 | Checklist per trip. |
| Nested `spending` | `SpendBook`, limit, up to 240 expenses, up to 20 numbered participants each | Amounts, currency, categories, dates, original amounts and conversion source, payer and splits. Descriptions (48 characters) require the extra switch. |
| `favorites-v1` | `Favorites`, variable lists of city and place IDs | Favourites. |
| `travel-library-v1` | `TravelLibrary`, saved route slugs, 20 recent paths, history toggle | Saved routes are favourites. History and its privacy choice stay on the device. |
| `language`, `appearance`, `translate-language` | One of two app languages, three appearance choices, one supported translation language | Settings, excluding all translation content. |
| `money-v1` | `MoneyState`, currency, variable manual rate pairs, reference table, check time and stale flag | Currency and manual rates only. Public rates and freshness vary by device. |
| `trip-focus-v1` | One trip key and day | Device navigation only. |
| `trips-recovery` | One raw damaged store, variable | Recovery only. May contain unvalidated private data. |
| `guided-plans-v1` | Variable `Draft[]`, seven-step flow, answers, quiz and pre-edit copy | Unfinished input may contain personal details. Only saved trips qualify. |
| `starred-phrases-v1` | Unique indexes bounded by the built-in phrase lists | Translation shortcuts are outside trip favourites. |
| `passport-country` | One supported country code | Private entry checker choice. No document number is needed. |
| `departure-reminder-v1` | One `yes` flag after the first pre-trip checklist hint | Device only. No trip, account or purchase information. |
| `helper-consent-v1` | One `yes` flag or absent | Device permission for an outside AI service. Never inferred from backup consent. |
| `blocked-photographers-v1` | Variable list of normalized bylines | Local moderation preference. |
| `catalog-v1` | One variable public catalogue snapshot | Refreshable public content. |
| `specialist-requests-v1` | Legacy preview form with contact details, message, route and local ID, no current writer or size bound | Unrelated private requests are excluded. |
| `signup-device` / native SecureStore `china-atlas.signup.v1` | One random installation ID, 16–128 characters | Local rate-limit hint, never a backup item. |
| `china-atlas.signin.session.v1`, `china-atlas.signin.tab.v1` / native SecureStore `china-atlas.signin.v1` | One session or tab credential per store, API, 64-character key, lifetime metadata | Private authentication only. Never payloads, exports or sync metadata. |
| Cache Storage `china-atlas-pages-…`, photo cache, hosted shell and system caches | Variable public files, photos and offline shell | Re-downloadable. No cloud copy of cached files. |
| Temporary export, share and photo files | Variable platform files, no saved trip key | Explicit file actions only. Clipboard, navigation state, helper chats and translator inputs do not form an account archive. |

M1 keeps Play purchases out of personal backup, inactive libraries, device backup and the downloadable account JSON. The server reads membership from its own tables. There is no purchase field in the trip schema and the checklist reminder never writes to a trip.

The team route has its own room, invitation and revision. It is never a source for personal sync. Unknown device keys and new fields stay local pending review.

## Protocol and recovery

Apply `0012_backup.sql` after 0011 on the Worker. The local SQLite service upgrades on open. The client asks for its own account ID in the existing sign-in snapshot, even in a companion's room. Only a positive device decision starts personal backup. A later sign-in to the same account resumes the decision. Switching accounts first offers separate libraries, with copying as the explicit alternative.

The new local keys are `backup-state-v1` and `backup-copies-v1`. The first holds the owner, device decisions, last observed server rows, an unacknowledged batch, queued policy changes and inactive account libraries. The second holds alternate regional plans and remains readable for favourite and settings copies made by earlier versions. Both are variable-size private device state. Inactive libraries can include local bookings and notes. Neither key is sent wholesale or included in Android OS backup. Clear travel data removes both. During a switch, the previous library is saved before replacing any device key. An interrupted switch restores that library before syncing.

`POST /api/backup` uses the current account credential and an independent network bucket of 120 requests per minute by default (`ATLAS_BACKUP_PER_ADDRESS_MINUTE`). It never uses a team room as the account identifier. Read returns a consistent snapshot of policy and rows. A device with a complete snapshot can supply its account version on read. A match returns only `{version, unchanged: true}`. Policy changes and marker expiry advance the version. Download always returns the full snapshot. Each write supplies the observed account version and per-item revisions. Only the winning conditional version update authorizes mutations in the same database batch. Its writer ID is unique even for duplicate submissions. The last request digest makes a lost reply safe to retry. Older submissions receive a conflict and the device compares again.

The six row kinds are `city`, `region`, `favourites`, `checklist`, `spending` and `settings`. Standalone day picks are region rows. Each trip’s nonempty checklist and spending book have separate IDs tied to the parent. An account holds up to 200 rows including deletion markers. Limits are decimal UTF-8 bytes of serialized JSON payloads, 100,000 each and 2,000,000 in total. Deleting an item clears the payload immediately. Markers expire after 90 days by server time and are swept on backup requests. Deleting all cloud copies advances a generation so a disconnected device can neither restore the erased backup automatically nor erase its own trips by mistake.

The app persists edits first. It compares against server revisions on sign-in, opening, foregrounding, reconnecting and after changes. A burst waits 1.8 seconds after its last edit, with a checkpoint after 30 seconds of continuous edits. Retry delays start at 3 seconds and double up to 2 minutes. Web Locks serialize participating tabs where available. A pending batch is compared with the next server snapshot after a lost response. Neither the device clock nor the display timestamp wins a conflict.

### S3c reconciliation

The device compares each list with the last version shared with the server. A checklist tick or favourite added on either device stays. Removing an existing member takes effect when the other side left it alone. Expense entries use their own IDs. Independent additions, changes and removals share one book. If combining them would exceed the device limit of 240 expenses, the book stays pending on its device, the account keeps its version and Settings shows the limit. Removing entries to make space lets the next comparison finish. Competing edits to the same expense, a change against deletion, or incompatible changes to the plan keep both versions. This includes changing dates while another device ticks a task specific to the old dates.

City conflicts become regular saved trips. The regional editor has a single active slot. **Use copy** in account settings swaps a named alternative into that slot and keeps the displaced version. Local-only bookings stay with their own version. A day edit that would strand a private note also preserves a copy. The note switch is account-wide. Disabling it rebuilds every affected row from the basic allowlist in the same transaction as the policy change. An offline withdrawal stays queued, including if followed by Stop. Stop can keep or erase cloud copies. Account deletion removes rows and policy in the account transaction.

Settings never trigger a conflict sheet. At first backup, existing choices on this device stay in place. Missing values come from the account. The local baseline remembers any difference so opening the app again leaves both devices alone. Later changes are compared per setting, including currency and manual rates. Both directions of a currency pair represent one rate. The last accepted server write for that setting wins. Older clients can still submit whole records. Device-only fields are retained locally when applying updates to matching records.

Trip names are included with consent. The extra switch covers hotel addresses, booking times and places, notes and expense descriptions. No schema accepts a document-number field. Both gateways and the device check for labelled passport or ID values, one letter followed by eight digits, Chinese identity numbers with a valid check digit, and 13–19 digit payment numbers that pass Luhn. An unlabelled nine-digit ticket number or a phone number is allowed in notes.

A refused row stays on the device. Its last common revision is kept separately from the latest snapshot. A new trip’s dependent records wait for the parent. Other items can still sync, and no change or deletion is sent for the refused row. Settings shows the count and a short reason. A route name identifies a trip whose title contains a number flagged by these checks. Correcting the item makes it eligible again, and concurrent edits still use the last common revision. An unlabeled arbitrary identifier cannot always be distinguished from ordinary text. Do not type identification numbers into names or notes.

## Verification

The in-memory Node and Worker fixtures use the same device adapter and protocol as the app. In the virtual-clock test, 100 local edits spaced 600 ms apart produced two reads and two writes per backend, including the trailing flush after initial setup. This is a unit measurement.

Run `node node_modules/tsx/dist/cli.mjs tests/backup-browser.mjs` against the existing Pages export. The suite intercepts requests, checks the gzip budget, verifies downloaded JSON, checks both the collapsed and expanded skipped-item status and writes 320 px English and Simplified Chinese review images in light and dark appearances to `dist/review/S3`. Also run the team and smooth browser suites against that export.
