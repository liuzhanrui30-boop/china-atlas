# China Atlas

[Open the travel planner](https://liuzhanrui30-boop.github.io/china-atlas/) · [Browse the source code](https://github.com/liuzhanrui30-boop/china-atlas/tree/source) · [Service setup and checks](https://github.com/liuzhanrui30-boop/china-atlas/blob/source/LIVE-SERVICES.md)

This branch serves the GitHub Pages app. The Expo app, backend, tests and deployment scripts live on the `source` branch. The app connects to the hosted trip service. DeepSeek requires a server-side key, sign-in and consent. Offline planning remains available.

## Share a trip

Open [Trips](https://liuzhanrui30-boop.github.io/china-atlas/trips/) and choose **Transfer itinerary → Team sync**. If you have a saved trip, open its options first. Save your private account key in a password manager. Share only the one-use invitation with a companion. Publish changes manually and refresh before importing a teammate’s version.

## Run locally

Use Node 24 and pnpm 11.25.0.

```sh
git clone --branch source https://github.com/liuzhanrui30-boop/china-atlas.git
cd china-atlas
pnpm install --frozen-lockfile
pnpm preview:local
```

Open http://127.0.0.1:8737/ in your browser. For team sync, choose **Trips → Transfer itinerary → Team sync**.
