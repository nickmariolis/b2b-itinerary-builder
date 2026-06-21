// Curated ferry-port lookup for the structured transport search form.
//
// The Ferryhopper adapter searches by port CODE, not name (ferryhopper.ts:343-349),
// but agents think in port names. This module backs the origin/destination
// autocomplete with a bundled list so we don't depend on an undocumented
// Ferryhopper locations endpoint (a live endpoint is a follow-up; see spec).
//
// ⚠️ The `code` values are a best-effort seed for major Greek/Aegean routes.
// Ferryhopper port codes may differ from these. Wrong codes → empty live
// results, so validate against the live API for the seed routes before relying
// on them in production (acceptance criterion in the spec).

export interface Port {
  /** Ferryhopper port code, sent as departurePortCode / arrivalPortCode. */
  code: string;
  /** Human-facing port name shown in the autocomplete. */
  name: string;
  /** ISO 3166-1 alpha-2 country code. */
  country: string;
}

/** Major Greek/Aegean + Ionian ferry ports. Extend as routes are added. */
export const PORTS: Port[] = [
  // Mainland gateways
  { code: 'PIR', name: 'Piraeus', country: 'GR' },
  { code: 'RAF', name: 'Rafina', country: 'GR' },
  { code: 'LAV', name: 'Lavrio', country: 'GR' },
  { code: 'GPA', name: 'Patras', country: 'GR' },
  { code: 'KYL', name: 'Kyllini', country: 'GR' },
  { code: 'SKG', name: 'Thessaloniki', country: 'GR' },
  { code: 'VOL', name: 'Volos', country: 'GR' },
  { code: 'KVA', name: 'Kavala', country: 'GR' },
  { code: 'AXD', name: 'Alexandroupoli', country: 'GR' },
  { code: 'IGO', name: 'Igoumenitsa', country: 'GR' },
  // Cyclades
  { code: 'JTR', name: 'Santorini (Thira)', country: 'GR' },
  { code: 'JMK', name: 'Mykonos', country: 'GR' },
  { code: 'PAS', name: 'Paros', country: 'GR' },
  { code: 'JNX', name: 'Naxos', country: 'GR' },
  { code: 'IOS', name: 'Ios', country: 'GR' },
  { code: 'MLO', name: 'Milos', country: 'GR' },
  { code: 'JSY', name: 'Syros', country: 'GR' },
  { code: 'JTY', name: 'Tinos', country: 'GR' },
  { code: 'JAN', name: 'Andros', country: 'GR' },
  { code: 'SIF', name: 'Sifnos', country: 'GR' },
  { code: 'SER', name: 'Serifos', country: 'GR' },
  { code: 'FOL', name: 'Folegandros', country: 'GR' },
  // Dodecanese
  { code: 'RHO', name: 'Rhodes', country: 'GR' },
  { code: 'KGS', name: 'Kos', country: 'GR' },
  { code: 'PMS', name: 'Patmos', country: 'GR' },
  { code: 'KAL', name: 'Kalymnos', country: 'GR' },
  { code: 'LRS', name: 'Leros', country: 'GR' },
  { code: 'SYM', name: 'Symi', country: 'GR' },
  { code: 'AOK', name: 'Karpathos', country: 'GR' },
  // Crete
  { code: 'HER', name: 'Heraklion', country: 'GR' },
  { code: 'JSH', name: 'Chania (Souda)', country: 'GR' },
  // North-east Aegean
  { code: 'JKH', name: 'Chios', country: 'GR' },
  { code: 'MJT', name: 'Mytilene (Lesvos)', country: 'GR' },
  { code: 'SMI', name: 'Samos', country: 'GR' },
  // Ionian
  { code: 'CFU', name: 'Corfu', country: 'GR' },
  { code: 'EFL', name: 'Kefalonia', country: 'GR' },
  { code: 'ZTH', name: 'Zakynthos', country: 'GR' },
];

const norm = (s: string): string => s.trim().toLowerCase();

/**
 * Case-insensitive lookup over port name and code. Name matches are ranked
 * ahead of code-only matches, and prefix matches ahead of mid-string matches,
 * so typing "pa" surfaces Paros/Patras before incidental substring hits.
 * Returns at most `limit` ports. An empty query returns the first `limit`.
 */
export function searchPorts(query: string, limit = 8): Port[] {
  const q = norm(query);
  if (!q) return PORTS.slice(0, limit);

  const scored: Array<{ port: Port; score: number }> = [];
  for (const port of PORTS) {
    const name = norm(port.name);
    const code = norm(port.code);
    let score = -1;
    if (name.startsWith(q)) score = 0;
    else if (code.startsWith(q)) score = 1;
    else if (name.includes(q)) score = 2;
    else if (code.includes(q)) score = 3;
    if (score >= 0) scored.push({ port, score });
  }

  scored.sort((a, b) => a.score - b.score || a.port.name.localeCompare(b.port.name));
  return scored.slice(0, limit).map((s) => s.port);
}

/** Exact lookup by code (used to rehydrate a selection). */
export function portByCode(code: string): Port | undefined {
  const c = norm(code);
  return PORTS.find((p) => norm(p.code) === c);
}
