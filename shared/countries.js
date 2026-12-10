// Country list shared by the sign-up pages (browser) and the API (Node).
// Tender feeds use ISO 3166 alpha-3 codes (EU, UK), "SCT"/"ENG"/... for UK
// nations, and plain English names for World Bank notices.
(function (root) {
  const COUNTRIES = [
    // Central and Eastern Europe (pilot focus)
    { code: 'CZE', name: 'Czechia', group: 'Central & Eastern Europe', aliases: ['czech republic'] },
    { code: 'POL', name: 'Poland', group: 'Central & Eastern Europe' },
    { code: 'HUN', name: 'Hungary', group: 'Central & Eastern Europe' },
    { code: 'ROU', name: 'Romania', group: 'Central & Eastern Europe' },
    { code: 'SVK', name: 'Slovakia', group: 'Central & Eastern Europe' },
    { code: 'BGR', name: 'Bulgaria', group: 'Central & Eastern Europe' },
    { code: 'HRV', name: 'Croatia', group: 'Central & Eastern Europe' },
    { code: 'SVN', name: 'Slovenia', group: 'Central & Eastern Europe' },
    { code: 'LTU', name: 'Lithuania', group: 'Central & Eastern Europe' },
    { code: 'LVA', name: 'Latvia', group: 'Central & Eastern Europe' },
    { code: 'EST', name: 'Estonia', group: 'Central & Eastern Europe' },
    { code: 'SRB', name: 'Serbia', group: 'Central & Eastern Europe' },
    { code: 'MDA', name: 'Moldova', group: 'Central & Eastern Europe' },
    { code: 'ALB', name: 'Albania', group: 'Central & Eastern Europe' },
    { code: 'MKD', name: 'North Macedonia', group: 'Central & Eastern Europe' },
    { code: 'BIH', name: 'Bosnia and Herzegovina', group: 'Central & Eastern Europe' },
    { code: 'MNE', name: 'Montenegro', group: 'Central & Eastern Europe' },
    { code: 'UKR', name: 'Ukraine', group: 'Central & Eastern Europe' },
    // Western and Northern Europe
    { code: 'AUT', name: 'Austria', group: 'Western & Northern Europe' },
    { code: 'DEU', name: 'Germany', group: 'Western & Northern Europe' },
    { code: 'ITA', name: 'Italy', group: 'Western & Northern Europe' },
    { code: 'ESP', name: 'Spain', group: 'Western & Northern Europe' },
    { code: 'FRA', name: 'France', group: 'Western & Northern Europe' },
    { code: 'PRT', name: 'Portugal', group: 'Western & Northern Europe' },
    { code: 'BEL', name: 'Belgium', group: 'Western & Northern Europe' },
    { code: 'NLD', name: 'Netherlands', group: 'Western & Northern Europe' },
    { code: 'LUX', name: 'Luxembourg', group: 'Western & Northern Europe' },
    { code: 'IRL', name: 'Ireland', group: 'Western & Northern Europe' },
    { code: 'GBR', name: 'United Kingdom', group: 'Western & Northern Europe', aliases: ['uk', 'eng', 'sct', 'wls', 'nir', 'ukm', 'england', 'scotland', 'wales', 'northern ireland'] },
    { code: 'DNK', name: 'Denmark', group: 'Western & Northern Europe' },
    { code: 'SWE', name: 'Sweden', group: 'Western & Northern Europe' },
    { code: 'NOR', name: 'Norway', group: 'Western & Northern Europe' },
    { code: 'FIN', name: 'Finland', group: 'Western & Northern Europe' },
    { code: 'GRC', name: 'Greece', group: 'Western & Northern Europe' },
    { code: 'CYP', name: 'Cyprus', group: 'Western & Northern Europe' },
    { code: 'MLT', name: 'Malta', group: 'Western & Northern Europe' },
    { code: 'CHE', name: 'Switzerland', group: 'Western & Northern Europe' },
  ];

  // Special option: every World Bank-funded tender, wherever the buyer is.
  const WORLD_BANK_ALL = 'WB_ALL';

  const _lookup = {};
  COUNTRIES.forEach((c) => {
    _lookup[c.code.toLowerCase()] = c.code;
    _lookup[c.name.toLowerCase()] = c.code;
    (c.aliases || []).forEach((a) => { _lookup[a] = c.code; });
  });

  // Turn a tender's country field into a code from the list, or null.
  function normaliseCountry(value) {
    if (!value) return null;
    const v = String(value).trim().toLowerCase();
    return _lookup[v] || null;
  }

  const api = { COUNTRIES, WORLD_BANK_ALL, normaliseCountry };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MTCountries = api;
})(typeof window !== 'undefined' ? window : globalThis);
