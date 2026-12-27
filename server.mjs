import { createServer } from 'node:http';

const port = Number(process.env.API_PORT || 8787);
const apiKey = process.env.FXP_KEY?.trim();
const exchangeRateApiKey = process.env.EXCHANGE_RATE_API_KEY?.trim();
const exchangeRateCache = new Map();
const exchangeRateRefreshes = new Map();
const exchangeRateRetryAfter = new Map();
const exchangeRateTtlMs = 24 * 60 * 60 * 1000;
const exchangeRateRetryCooldownMs = 5 * 60 * 1000;

function send(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(payload));
}

const server = createServer(async (req, res) => {
  if (req.method === 'GET' && req.url?.startsWith('/api/exchange-rate')) {
    const url = new URL(req.url, 'http://127.0.0.1');
    const base = (url.searchParams.get('base') || 'USD').toUpperCase();
    if (!/^[A-Z]{3}$/.test(base)) {
      send(res, 400, { error: 'Use a three-letter currency code.' });
      return;
    }

    const cached = exchangeRateCache.get(base);
    const now = Date.now();
    if (cached && cached.expiresAt > now) {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=86400' });
      res.end(JSON.stringify(cached.payload));
      return;
    }

    try {
      let refresh = exchangeRateRefreshes.get(base);
      if (!refresh && (exchangeRateRetryAfter.get(base) || 0) <= now) {
        refresh = (async () => {
          const endpoint = exchangeRateApiKey
            ? `https://v6.exchangerate-api.com/v6/${encodeURIComponent(exchangeRateApiKey)}/latest/${base}`
            : `https://open.er-api.com/v6/latest/${base}`;
          const response = await fetch(endpoint, { signal: AbortSignal.timeout(15_000) });
          const data = await response.json();
          if (!response.ok || data.result !== 'success' || !data.conversion_rates) {
            throw new Error('Could not retrieve exchange rates.');
          }
          const payload = {
            result: 'success',
            base_code: data.base_code || base,
            conversion_rates: data.conversion_rates,
            time_last_update_utc: data.time_last_update_utc,
          };
          exchangeRateCache.set(base, { payload, expiresAt: Date.now() + exchangeRateTtlMs });
          exchangeRateRetryAfter.delete(base);
          return payload;
        })();
        exchangeRateRefreshes.set(base, refresh);
      }
      const payload = refresh ? await refresh : cached ? { ...cached.payload, stale: true } : undefined;
      if (!payload) {
        send(res, 502, { error: 'Could not retrieve exchange rates.' });
        return;
      }
      const remainingSeconds = Math.max(0, Math.floor(((exchangeRateCache.get(base)?.expiresAt || Date.now()) - Date.now()) / 1000));
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': `public, max-age=${payload.stale ? 300 : remainingSeconds}`,
      });
      res.end(JSON.stringify(payload));
    } catch {
      if (cached) {
        exchangeRateRetryAfter.set(base, Date.now() + exchangeRateRetryCooldownMs);
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300' });
        res.end(JSON.stringify({ ...cached.payload, stale: true }));
      } else {
        send(res, 502, { error: 'Could not retrieve exchange rates.' });
      }
    } finally {
      exchangeRateRefreshes.delete(base);
    }
    return;
  }

  if (req.method !== 'POST' || req.url !== '/api/flights/search') {
    send(res, 404, { error: 'Not found' });
    return;
  }

  if (!apiKey) {
    send(res, 503, { error: 'FX-Port key is missing. Add your fxp_test_ key to FXP_KEY in .env.local, then restart the API server.' });
    return;
  }
  if (!apiKey.startsWith('fxp_test_')) {
    send(res, 400, { error: 'This local integration is configured for sandbox keys only. Use an FX-Port fxp_test_ key.' });
    return;
  }

  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 16_384) {
      send(res, 413, { error: 'Search request is too large.' });
      return;
    }
  }

  let input;
  try {
    input = JSON.parse(raw || '{}');
  } catch {
    send(res, 400, { error: 'Invalid JSON request.' });
    return;
  }

  const { from, to, depart, returnDate, pax, cabin } = input;
  if (!/^[A-Z]{3}$/.test(from || '') || !/^[A-Z]{3}$/.test(to || '') || from === to) {
    send(res, 400, { error: 'Choose valid, different airport codes.' });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(depart || '') || (returnDate && !/^\d{4}-\d{2}-\d{2}$/.test(returnDate))) {
    send(res, 400, { error: 'Choose valid travel dates.' });
    return;
  }

  const cabinClass = ({ Economy: 'economy', 'Premium economy': 'premium_economy', Business: 'business', First: 'first' })[cabin] || 'economy';
  const requestBody = {
    origin: from,
    destination: to,
    departure_date: depart,
    ...(returnDate ? { return_date: returnDate } : {}),
    passengers: { adults: Math.min(Math.max(Number(pax) || 1, 1), 9) },
    cabin_class: cabinClass,
  };

  try {
    const response = await fetch('https://api.fx-port.com/api/v1/get_flights', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', 'accept-encoding': 'gzip' },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(90_000),
    });
    const payload = await response.json();
    send(res, response.status, payload);
  } catch (error) {
    send(res, 502, { error: error instanceof Error ? `Could not reach FX-Port: ${error.message}` : 'Could not reach FX-Port.' });
  }
});

server.listen(port, '127.0.0.1', () => console.log(`AeroZest flight API listening on http://127.0.0.1:${port}`));
