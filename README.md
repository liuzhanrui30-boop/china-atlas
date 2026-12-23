# China Atlas

**0.9.0 · Free public preview**

[Open the travel planner](https://liuzhanrui30-boop.github.io/china-atlas/) · [Browse the source code](https://github.com/liuzhanrui30-boop/china-atlas/tree/source) · [Service setup and checks](https://github.com/liuzhanrui30-boop/china-atlas/blob/source/LIVE-SERVICES.md)

This branch serves the GitHub Pages app. The Expo app, backend, tests and deployment scripts live on the `source` branch. The app connects to the hosted trip service. The online trip assistant requires sign-in and consent. Offline planning remains available.

## New in 0.9

Check how you can enter China with your passport, plan across 41 cities and 21 ready-made routes, and read 29 short guides on paying, getting online, trains, hotels, holidays, tax refunds and more. Trips with the newer cities are planned on the device for now.

## New in 0.8

A redesigned interface with a light and dark look, a map-first home page with four labelled shortcuts, a clearer trip page and a faster first load. Change the look under Account → Appearance.

## Start with an idea

Choose [Help me choose a route](https://liuzhanrui30-boop.github.io/china-atlas/assistant/) in the assistant. Set your dates, interests, party and optional budget. Compare up to three matching options. Estimates exclude travel to and from the route. A group cap uses the top of the estimate and excludes partial totals.

Open [Trips](https://liuzhanrui30-boop.github.io/china-atlas/trips/) for the next preparation task or today’s itinerary in China. Use [Toolkit](https://liuzhanrui30-boop.github.io/china-atlas/toolkit/) to show a bilingual card offline. To read a public menu or sign, choose Translation → Menus & signs. Only send photos free of personal information. Online translation requires a separate confirmation.

## Take the day with you

In Trips, open **Take your trip offline**. On a regional trip, open Trip options first. Choose **Day card** for a date, check the gate or pier against your ticket, and save a bilingual image. You can also download a printable guide, export future preparation reminders, or save the photos for the route.

Save visit times, flights and trains on your device. Keep a group spending ledger, split costs, check reference exchange rates and find rail stations or airports using their Chinese names. Check alternatives for a rainy day before changing the plan. [See travel data and limits](https://github.com/liuzhanrui30-boop/china-atlas/blob/source/TRAVEL-SOURCES.md).

## Explore the regions

[Yunnan by rail](https://liuzhanrui30-boop.github.io/china-atlas/journey/yn/) · [Guilin to Yangshuo](https://liuzhanrui30-boop.github.io/china-atlas/journey/gx/) · [A short Hong Kong break](https://liuzhanrui30-boop.github.io/china-atlas/journey/hk/)

Plan a trip in any of [34 regions](https://github.com/liuzhanrui30-boop/china-atlas/blob/source/REGIONAL-REVIEW.md). Set your dates, party and pace. Pick a day to see the Chinese destination, a local guide and directions. Review each transfer, the nights in each neighborhood and the estimated group cost. Confirm the current schedule and entrance with the venue.

## Try a route

[Compare routes](https://liuzhanrui30-boop.github.io/china-atlas/routes/) · [Make a plan](https://liuzhanrui30-boop.github.io/china-atlas/plan/) · [Ask the assistant](https://liuzhanrui30-boop.github.io/china-atlas/assistant/) · [Open the toolkit](https://liuzhanrui30-boop.github.io/china-atlas/toolkit/)

Choose two routes and compare the same arrival date. Keep a must-see stop, save a plan, and try the Today view with a Chinese destination card. Download an offline itinerary or calendar and save just the photos for the region you need before leaving Wi-Fi. This preview has no checkout. Recheck admissions, reservations and transport with the relevant provider.

[Get help or report an error](https://liuzhanrui30-boop.github.io/china-atlas/support/) · [Privacy](https://liuzhanrui30-boop.github.io/china-atlas/privacy/) · [Photo credits](https://github.com/liuzhanrui30-boop/china-atlas/blob/source/PHOTO-SOURCES.md) · [Map credits](https://github.com/liuzhanrui30-boop/china-atlas/blob/source/MAP-SOURCES.md)

## Share a trip

Open [Trips](https://liuzhanrui30-boop.github.io/china-atlas/trips/) and choose **Transfer itinerary → Team sync**. If you have a saved trip, open its options first. Save your private account key in a password manager. Share only the one-use invitation with a companion. Share a city or regional itinerary. Publish changes manually and refresh before importing a teammate’s version. Compare the changed days before saving a copy. For city itineraries, including first-stop times is optional. Hotel addresses, reservations, expenses, notes and checklist progress stay on your device.

## Run locally

Use Node 24 and pnpm 11.25.0.

```sh
git clone --branch source https://github.com/liuzhanrui30-boop/china-atlas.git
cd china-atlas
pnpm install --frozen-lockfile
pnpm preview:local
```

Open http://127.0.0.1:8737/ in your browser. For team sync, choose **Trips → Transfer itinerary → Team sync**.
