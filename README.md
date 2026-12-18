# China Atlas

**0.3.0 · Free public preview**

[Open the travel planner](https://liuzhanrui30-boop.github.io/china-atlas/) · [Browse the source code](https://github.com/liuzhanrui30-boop/china-atlas/tree/source) · [Service setup and checks](https://github.com/liuzhanrui30-boop/china-atlas/blob/source/LIVE-SERVICES.md)

This branch serves the GitHub Pages app. The Expo app, backend, tests and deployment scripts live on the `source` branch. The app connects to the hosted trip service. DeepSeek requires a server-side key, sign-in and consent. Offline planning remains available.

## Try a route

[Compare routes](https://liuzhanrui30-boop.github.io/china-atlas/routes/) · [Make a plan](https://liuzhanrui30-boop.github.io/china-atlas/plan/) · [Ask the assistant](https://liuzhanrui30-boop.github.io/china-atlas/assistant/) · [Open the toolkit](https://liuzhanrui30-boop.github.io/china-atlas/toolkit/)

Choose two routes and compare the same arrival date. Keep a must-see stop, save a plan, and try the Today view with a Chinese destination card. Use Toolkit to save a photo pack before leaving Wi-Fi. This preview has no checkout. Recheck admissions, reservations and transport with the relevant provider.

[Get help or report an error](https://liuzhanrui30-boop.github.io/china-atlas/support/) · [Privacy](https://liuzhanrui30-boop.github.io/china-atlas/privacy/) · [Photo credits](https://github.com/liuzhanrui30-boop/china-atlas/blob/source/PHOTO-SOURCES.md) · [Map credits](https://github.com/liuzhanrui30-boop/china-atlas/blob/source/MAP-SOURCES.md)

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
