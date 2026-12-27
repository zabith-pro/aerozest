# AeroZest

Responsive flight discovery and comparison frontend for Sri Lankan travellers. Flight search uses the FX-Port sandbox when configured. Sandbox fares and schedules are test data; AeroZest does not take payments or issue tickets.

## Run locally

```sh
npm install
```

Create a free FX-Port sandbox account and a **read-only** key starting with `fxp_test_` from the [API dashboard](https://fx-port.com/dashboard/api). Put the key in `.env.local` as `FXP_KEY=fxp_test_...`. Put your ExchangeRate-API key there as `EXCHANGE_RATE_API_KEY=...`. Keep both keys server-side; do not use `VITE_` variables or commit the keys.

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

The local API reads `FXP_KEY` and `EXCHANGE_RATE_API_KEY` from `.env.local`. The included FX-Port integration only accepts sandbox keys (`fxp_test_...`). On Render, add both keys as service environment variables. The exchange-rate key is used only by the server and is never sent to the browser. Exchange rates are cached for 24 hours in the shared API process and in each user's browser. If a refresh fails, the server serves the last rate and retries after five minutes; if no cached rate exists, the next request tries the provider again.

## Structure

`src/data.ts` contains airport and destination data. `src/flightApi.ts` maps sandbox offers into the UI, `server.mjs` keeps the FX-Port key on the server, and `src/App.tsx` contains reusable page and search components. `src/styles.css` contains responsive styling.
