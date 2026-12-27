# AeroZest

Responsive flight discovery and comparison frontend for Sri Lankan travellers. Flight search uses the FX-Port sandbox when configured. Sandbox fares and schedules are test data; AeroZest does not take payments or issue tickets.

## Run locally

```sh
npm install
```

Create a free FX-Port sandbox account and a **read-only** key starting with `fxp_test_` from the [API dashboard](https://fx-port.com/dashboard/api). Put the key in `.env.local` as `FXP_KEY=fxp_test_...`. Keep it server-side; do not use a `VITE_` variable or commit the key.

Start both the API and frontend together:

```sh
npm run start
```

Open the local Vite URL printed in the terminal. The API server listens on port 8787 and Vite proxies `/api` requests to it. Node.js 20.6 or newer is needed for `--env-file`.

Create a production build with `npm run build`; preview it with `npm run preview`.

## Demo behaviour

- Search airports, dates, travellers, and cabin through the FX-Port sandbox; results support price, stops, departure-time, and airline filters and four sort modes.
- Flight details show itinerary and fare information. The booking action records a unique click ID in browser local storage and opens a clearly marked `booking.example.com` placeholder in a new tab.
- Saved destinations and demo click events are stored in browser local storage.
- The admin dashboard uses sample analytics. Booking and commission values remain unavailable until verified partner reports are connected.

## Environment

The local API reads `FXP_KEY` from `.env.local`. The included integration only accepts FX-Port sandbox keys (`fxp_test_...`). Production deployment needs a server-side API host and a secure environment variable; Vite's static preview alone does not run the API server.

## Structure

`src/data.ts` contains airport and destination data. `src/flightApi.ts` maps sandbox offers into the UI, `server.mjs` keeps the FX-Port key on the server, and `src/App.tsx` contains reusable page and search components. `src/styles.css` contains responsive styling.
