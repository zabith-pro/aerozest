import { createServer } from 'node:http';

const port = Number(process.env.API_PORT || 8787);
const apiKey = process.env.FXP_KEY?.trim();

function send(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(payload));
}

const server = createServer(async (req, res) => {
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
