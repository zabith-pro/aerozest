import type { Flight } from './data';

type Segment = {
  departure?: { datetime?: string; airportCode?: string; cityName?: string };
  arrival?: { datetime?: string; airportCode?: string; cityName?: string };
  flight?: { carrierCode?: string; carrierName?: string; flightNumber?: string };
};
type Offer = {
  id: string;
  pricing?: { finalPrice?: number; agencyCurrency?: string };
  itinerary?: Array<{ direction?: string; duration?: string; stops?: number; segments?: Segment[] }>;
  travelerPricing?: Array<{ fareDetailsBySegment?: Array<{ includedCheckedBags?: { quantity?: number } }> }>;
};
type Supplier = { success?: boolean; searchId?: string; results?: { offers?: Offer[] } };
type SearchResponse = { environment?: string; suppliers?: Supplier[]; failures?: Array<{ error?: string }> };

const time = (value?: string) => value?.slice(11, 16) || '--:--';
const duration = (value?: string) => {
  const hours = Number(value?.match(/(\d+)H/)?.[1] || 0);
  const minutes = Number(value?.match(/(\d+)M/)?.[1] || 0);
  return `${hours}h ${minutes}m`;
};

export async function searchFlights(input: {
  from: string; to: string; depart: string; returnDate?: string; pax: number; cabin: string;
}): Promise<{ flights: Flight[]; currency: string; environment: string }> {
  let response: Response;
  try {
    response = await fetch('/api/flights/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
  } catch {
    throw new Error('Could not reach the AeroZest search server. Start it with npm run start, then retry.');
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload.error || payload.errors?.[0]?.message;
    if (message) throw new Error(message);
    if (response.status >= 500) throw new Error('Could not reach the AeroZest search server. Start it with npm run start, then retry.');
    throw new Error(`Flight search failed (${response.status}).`);
  }

  const result = payload as SearchResponse;
  const flights = (result.suppliers || []).flatMap((supplier) => {
    if (!supplier.success || !supplier.searchId) return [];
    return (supplier.results?.offers || []).flatMap((offer, index) => {
      const outbound = offer.itinerary?.find((item) => item.direction === 'outbound') || offer.itinerary?.[0];
      const segments = outbound?.segments || [];
      const first = segments[0];
      const last = segments[segments.length - 1];
      if (!first || !last || typeof offer.pricing?.finalPrice !== 'number') return [];
      const carrier = first.flight?.carrierCode || 'FL';
      const bags = offer.travelerPricing?.[0]?.fareDetailsBySegment?.[0]?.includedCheckedBags?.quantity;
      const flight: Flight = {
        id: `LIVE-${supplier.searchId}-${offer.id}-${index}`,
        offerId: offer.id,
        searchId: supplier.searchId,
        airline: first.flight?.carrierName || carrier,
        mark: carrier,
        from: first.departure?.airportCode || input.from,
        to: last.arrival?.airportCode || input.to,
        depart: time(first.departure?.datetime),
        arrive: time(last.arrival?.datetime),
        duration: duration(outbound?.duration),
        stops: outbound?.stops ?? Math.max(segments.length - 1, 0),
        stop: segments.length > 1 ? `${segments.slice(0, -1).map((segment) => segment.arrival?.cityName || segment.arrival?.airportCode).join(', ')} · connection` : undefined,
        price: offer.pricing.finalPrice,
        currency: offer.pricing.agencyCurrency || 'USD',
        baggage: bags === undefined ? 'Baggage varies by fare' : bags === 0 ? 'No checked bag' : `${bags} checked bag${bags === 1 ? '' : 's'}`,
        departHour: Number(time(first.departure?.datetime).slice(0, 2)) || 0,
      };
      return [flight];
    });
  });
  if (!flights.length && result.failures?.length) throw new Error(result.failures.map((failure) => failure.error).filter(Boolean).join(' '));
  return { flights, currency: flights[0]?.currency || 'USD', environment: result.environment || 'sandbox' };
}
