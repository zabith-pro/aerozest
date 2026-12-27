import { useEffect, useState } from 'react';

export type DisplayCurrency = 'USD' | 'LKR';
type RateResponse = { result?: string; conversion_rates?: Record<string, number>; stale?: boolean };

export function useDisplayCurrency(baseCurrency: string) {
  const [currency, setCurrency] = useState<DisplayCurrency>(() =>
    localStorage.getItem('aerozest_display_currency') === 'USD' ? 'USD' : 'LKR'
  );
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  const [rateUnavailable, setRateUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    const base = (baseCurrency || 'USD').toUpperCase();
    const cacheKey = `aerozest_rates_v3_${base}`;
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as { savedAt: number; rates: Record<string, number> };
        if (Date.now() - parsed.savedAt < 24 * 60 * 60 * 1000) {
          setRates(parsed.rates);
          setRateUnavailable(false);
          return () => { active = false; };
        }
      } catch { /* refresh malformed cache */ }
    }

    fetch(`/api/exchange-rate?base=${encodeURIComponent(base)}`)
      .then((response) => {
        if (!response.ok) throw new Error('Exchange rate request failed');
        return response.json() as Promise<RateResponse>;
      })
      .then((data) => {
        if (data.result !== 'success' || !data.conversion_rates) throw new Error('Exchange rate unavailable');
        if (!active) return;
        setRates(data.conversion_rates);
        setRateUnavailable(false);
        const savedAt = data.stale ? Date.now() - 24 * 60 * 60 * 1000 + 5 * 60 * 1000 : Date.now();
        localStorage.setItem(cacheKey, JSON.stringify({ savedAt, rates: data.conversion_rates }));
      })
      .catch(() => {
        if (active) setRateUnavailable(true);
      });

    return () => { active = false; };
  }, [baseCurrency]);

  function setDisplayCurrency(next: DisplayCurrency) {
    setCurrency(next);
    localStorage.setItem('aerozest_display_currency', next);
  }

  function format(amount: number, sourceCurrency = baseCurrency || 'USD') {
    const source = sourceCurrency.toUpperCase();
    if (source === currency) return new Intl.NumberFormat(currency === 'LKR' ? 'en-LK' : 'en-US', {
      style: 'currency', currency, maximumFractionDigits: 0,
    }).format(amount);

    let converted: number | undefined;
    if (rates && source === (baseCurrency || 'USD').toUpperCase()) converted = amount * rates[currency];
    else if (rates && currency === (baseCurrency || 'USD').toUpperCase()) converted = amount / rates[source];

    if (converted === undefined || !Number.isFinite(converted)) {
      return 'Exchange rate unavailable';
    }
    return new Intl.NumberFormat(currency === 'LKR' ? 'en-LK' : 'en-US', {
      style: 'currency', currency, maximumFractionDigits: 0,
    }).format(converted);
  }

  return { currency, setDisplayCurrency, format, rateUnavailable };
}
