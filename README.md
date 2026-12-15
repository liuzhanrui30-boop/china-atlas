# China Atlas

[Open the travel planner](https://liuzhanrui30-boop.github.io/china-atlas/) · [Browse the source code](https://github.com/liuzhanrui30-boop/china-atlas/tree/source) · [Service setup and checks](https://github.com/liuzhanrui30-boop/china-atlas/blob/source/LIVE-SERVICES.md)

This branch serves the static GitHub Pages preview. The Expo app, backend, tests and deployment scripts live on the `source` branch. The preview does not host the private trip sync service or the DeepSeek gateway.

## Run locally

Use Node 24 and pnpm 11.25.0.

```sh
git clone --branch source https://github.com/liuzhanrui30-boop/china-atlas.git
cd china-atlas
pnpm install --frozen-lockfile
pnpm preview:local
```

Open http://127.0.0.1:8737/ in your browser. For team sync, choose **Trips → Transfer itinerary → Team sync**.
