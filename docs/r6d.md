# R6d sign-out and web deletion

The local server and worker use `server/api.mjs` as their shared entry point. The actions below use JSON POST requests to `/api/sync`. Keep credentials out of URLs, browser storage and logs.

## Sign-out

Send `action` set to `signOut` with the current `token` to revoke just that 30-day session. Send `signOutAll` to revoke every session for that account. A valid request returns `signedOut` true. Neither action deletes the account, changes a trip or invalidates a permanent private key. With the key itself, `signOut` has no temporary session to remove. The key can still authorize `signOutAll`. Keep a private backup if it is your only way back in.

The app immediately clears its in-memory and saved sign-in. It sends the revocation request in the background and never stores the credential for a retry. If offline, the server cannot receive the request. A session can then remain valid until it expires or is revoked from another device.

## Before making deletion public

1. Complete [verified sign-in setup](r6-accounts.md) and the [membership migrations](r6-membership.md). Release the server actions before the updated deletion page.
2. Register the deletion page’s HTTPS origin with the owner’s Google web sign-in client. Include its client ID in `ATLAS_GOOGLE_CLIENT_ID`. If several clients are allowed, set `ATLAS_GOOGLE_WEB_CLIENT_ID` to the web client. The default is the first allowed ID. A web ID outside the allowed list disables the button. Only the public web ID is sent to the page.
3. Test mail delivery with the configured adapter. Check both language versions of `/delete-account/` with a key, email and Google. With no provider configured, key verification and the privacy support form remain available. Keep that support route staffed. Never ask for keys, email codes or purchase tokens in support messages.
4. Check the billing warning and subscription link before confirming deletion in the app and on the web. Show them if any Google Play subscription record for the account is outside the three final states `expired`, `refunded` and `replaced`. This includes pending purchases, holds, pauses, cancellations and missed renewals even after the last verified end date. Confirm that deletion removes access and restore on a new account requires another verified Play response.

## Verification and confirmation

The deletion response keeps the field `playMember` for compatibility. It signals possible subscription billing only. The optional `playPass` flag means a verified one-time pass has days left or has yet to start. Show the same-Google-account restore notice for this flag. Both flags can be true. The pass digest, dates, duration and settlement status survive deletion separately from all account links. Use `member` from `/api/plan/status` to decide whether membership access is current.

- `deletionMethods` returns `email` and `googleClientId`. The page only loads Google’s sign-in script after a tap. Changing back to key or email verification loads a fresh page.
- The app and key form send `prepareDelete` with `token`. The server returns `playMember`. A failed check blocks confirmation. A confirmed request uses the existing `delete` action with the authenticated token.
- For Google or email, request a normal `challenge`. Send `prepareDelete` with the same provider and nonce plus the Google ID token or email and six-digit code. The server checks the linked identity without registering a new account or issuing a login session. It returns `playMember` and a single-use `deletionToken` valid for ten minutes.
- After explicit confirmation, send `delete` with only `deletionToken`. A deletion proof gives no access to trips, questions or other account actions. A lost or expired proof requires fresh verification. Only a successful response with `deleted` true confirms deletion.

## For R7

Keep the standard sign-out immediate. Offer a separate way to revoke all sessions with a visible result when online. Distinguish temporary sessions from permanent keys in account settings and only offer key backup for a permanent key. When billing is available, provide restore on a new account and retain the subscription management warning before deletion.
