// Regulatory rules for laboratory and analytical instruments.
// Source research: research/regulatory-rules-lab-instruments-eu-cee.md (Phase 0).
// Guidance compiled from public sources, not legal advice. Every rule carries
// its source and the date it was last checked.
//
// Fields:
//   id          unique id
//   market      'EU' (applies in every covered country) or a 2-letter country code
//   holder      'manufacturer' | 'distributor'
//   applies     'all' | 'batteries' | 'radio' | 'diagnostic' | 'medical'
//   kind        'document'  needs a stored document of one of `evidence` types
//               'product'   checked from a product field (see `field`)
//               'confirm'   a step the holder confirms themselves
//               'specialist' outside current coverage: route to a specialist
//   tender      true if tenders commonly ask for this as proof (not a legal requirement)

const CHECKED = '2026-12-11';
const R = (o) => ({ checked: CHECKED, tender: false, ...o });

// Covered markets. Tender feeds use ISO alpha-3 codes.
const MARKETS = {
  CZ: { name: 'Czechia', iso3: 'CZE', language: 'cs', languageName: 'Czech' },
  PL: { name: 'Poland', iso3: 'POL', language: 'pl', languageName: 'Polish' },
  HU: { name: 'Hungary', iso3: 'HUN', language: 'hu', languageName: 'Hungarian' },
  RO: { name: 'Romania', iso3: 'ROU', language: 'ro', languageName: 'Romanian' },
};

const DOC_TYPES = {
  eu_doc: 'EU declaration of conformity',
  iso9001: 'ISO 9001 certificate',
  iso13485: 'ISO 13485 certificate',
  authorised_rep_mandate: 'EU authorised representative mandate',
  weee_registration: 'Electronic-waste (WEEE) producer registration',
  battery_registration: 'Battery producer registration',
  packaging_registration: 'Packaging producer registration',
  other: 'Other document',
};

const SRC = {
  lvd: 'https://eur-lex.europa.eu/eli/dir/2014/35/eng',
  lvdOps: 'https://www.legislation.gov.uk/eudr/2014/35/chapter/2/data.htm?view=plain',
  msr4: 'https://www.legislation.gov.uk/eur/2019/1020/article/4/data.html',
  weee17: 'https://www.legislation.gov.uk/eudr/2012/19/article/17/data.html',
  batteries: 'https://www.hsfkramer.com/ru/insights/2025-10/eu-battery-regulation-latest-provisions-relating-to-battery-waste-management',
  ppwr: 'https://www.osborneclarke.com/insights/packaging-regulation-set-transform-eu-market-access-businesses-august',
  ruo: 'https://blog.johner-institute.com/regulatory-affairs/for-research-use-only-ruo/',
  ear: 'https://www.colorado.edu/researchinnovation/export-controls/International-Shipments/Classification-ECCN',
  unicef: 'https://UNICEF.org/supply/media/19491/file/Technical-Requirements-Medical-Devices-Oct-2023.pdf',
  cz: 'https://en.asekol.cz/data/uploads/2023/08/Manufacturers-obligations-by-Act-No.-542_2020-Coll..pdf',
  pl: 'https://revvity.com/policies/weee-poland',
  hu: 'https://faolex.fao.org/en/documents/LEX-FAOC246867/government-decree-no-80-2023-iii-14-on-the-detailed-rules-fo-hun-2023',
  ro: 'https://lappa.org/?p=30969',
};

const EU_RULES = [
  R({ id: 'eu-doc', market: 'EU', holder: 'manufacturer', applies: 'all', kind: 'document', evidence: ['eu_doc'],
    requirement: 'CE marking with an EU declaration of conformity',
    detail: 'Declaration covering the low-voltage, EMC and RoHS rules, usually citing EN 61010-1 and EN 61326-1, with a technical file kept on record.',
    renewal: 'Update when the product or the cited standards change.', authority: 'EU product rules (LVD 2014/35/EU, EMC 2014/30/EU, RoHS 2011/65/EU)', source: SRC.lvd }),
  R({ id: 'eu-radio', market: 'EU', holder: 'manufacturer', applies: 'radio', kind: 'confirm',
    requirement: 'Declaration of conformity cites the Radio Equipment Directive',
    detail: 'Products with Wi-Fi, Bluetooth or other radio modules are covered by the Radio Equipment Directive instead of the low-voltage rules.',
    renewal: 'With the declaration.', authority: 'Radio Equipment Directive 2014/53/EU', source: SRC.lvd }),
  R({ id: 'eu-diagnostic', market: 'EU', holder: 'manufacturer', applies: 'diagnostic', kind: 'specialist',
    requirement: 'In vitro diagnostic regulation (IVDR) applies',
    detail: 'Instruments intended for diagnosis are in vitro diagnostic devices. Research-use-only products must have no medical purpose at all. Not yet covered by this checklist: use a regulatory specialist.',
    renewal: 'Certificates and registrations under the IVDR.', authority: 'Regulation (EU) 2017/746', source: SRC.ruo }),
  R({ id: 'eu-medical', market: 'EU', holder: 'manufacturer', applies: 'medical', kind: 'specialist',
    requirement: 'Medical device regulation (MDR) applies',
    detail: 'Medical devices need MDR conformity assessment, an EU authorised representative and registrations. Not yet covered by this checklist: use a regulatory specialist.',
    renewal: 'Notified-body certificates and surveillance.', authority: 'Regulation (EU) 2017/745', source: SRC.ruo }),
  R({ id: 'eu-export', market: 'EU', holder: 'manufacturer', applies: 'all', kind: 'product', field: 'eccn',
    requirement: 'US export classification (ECCN or EAR99)',
    detail: 'Most lab instruments are EAR99 and need no licence except for embargoed destinations, restricted end users or prohibited end uses. Listed items may need a licence.',
    renewal: 'Review when the product or US rules change.', authority: 'US Export Administration Regulations', source: SRC.ear }),
  R({ id: 'eu-quality', market: 'EU', holder: 'manufacturer', applies: 'all', kind: 'document', evidence: ['iso9001', 'iso13485'], tender: true,
    requirement: 'Quality-management certificate (ISO 9001 or ISO 13485)',
    detail: 'Not a legal requirement for lab instruments, but tenders often ask for it with the certification body and expiry date.',
    renewal: 'Annual surveillance audit; recertification every three years.', authority: 'Accredited certification body', source: SRC.unicef }),
  R({ id: 'eu-operator-mfr', market: 'EU', holder: 'manufacturer', applies: 'all', kind: 'confirm', alsoOk: ['authorised_rep_mandate'],
    requirement: 'An EU-based operator is responsible for the product',
    detail: 'For a non-EU maker this is the importing distributor, or an authorised representative you appoint. Their name and contact must be on the product, packaging or documents.',
    renewal: 'Keep the name and contact current.', authority: 'Regulation (EU) 2019/1020, Article 4', source: SRC.msr4 }),
  R({ id: 'eu-operator-dst', market: 'EU', holder: 'distributor', applies: 'all', kind: 'confirm',
    requirement: 'You act as the EU importer for this product',
    detail: 'Your name and postal address must appear on the product, its packaging or accompanying documents, and you must check the CE marking and documents before selling.',
    renewal: 'Each new product or shipment.', authority: 'Regulation (EU) 2019/1020, Article 4; LVD distributor duties', source: SRC.lvdOps }),
];

function countryRules(cc) {
  const m = MARKETS[cc];
  const src = SRC[cc.toLowerCase()];
  const weeeAuthority = {
    CZ: 'Ministry of the Environment list of producers (Act 542/2020), usually through a collective scheme',
    PL: 'BDO database (bdo.mos.gov.pl) and a recovery organisation (WEEE Act of 11 Sept 2015)',
    HU: 'National waste authority register and MOHU (Government Decree 80/2023)',
    RO: 'ANPM National Register of EEE Producers, with reports to AFM (GEO 5/2015)',
  }[cc];
  return [
    R({ id: `${cc}-language`, market: cc, holder: 'manufacturer', applies: 'all', kind: 'product', field: 'manual_languages', value: m.language,
      requirement: `Instructions and safety information in ${m.languageName}`,
      detail: `${m.name} sets the language. The distributor must check this before selling.`,
      renewal: 'New edition with product changes.', authority: 'Low Voltage Directive, Article 6', source: SRC.lvdOps }),
    R({ id: `${cc}-weee`, market: cc, holder: 'distributor', applies: 'all', kind: 'document', evidence: ['weee_registration'],
      requirement: `Electronic-waste (WEEE) producer registration in ${m.name}`,
      detail: 'The importing distributor counts as producer. A manufacturer selling direct must appoint a local authorised representative instead.',
      renewal: 'Periodic reporting; keep the registration active.', authority: weeeAuthority, source: src }),
    R({ id: `${cc}-batteries`, market: cc, holder: 'distributor', applies: 'batteries', kind: 'document', evidence: ['battery_registration'],
      requirement: `Battery producer registration in ${m.name}`,
      detail: 'Needed when the instrument contains batteries (EU Batteries Regulation, since 18 Aug 2025).',
      renewal: 'Periodic reporting.', authority: 'National battery register', source: SRC.batteries }),
    R({ id: `${cc}-packaging`, market: cc, holder: 'distributor', applies: 'all', kind: 'document', evidence: ['packaging_registration'],
      requirement: `Packaging producer registration in ${m.name}`,
      detail: 'The first business to supply packaged goods in the country registers (EU packaging regulation, from 12 Aug 2026).',
      renewal: 'Periodic reporting.', authority: 'National packaging register', source: SRC.ppwr }),
  ];
}

const RULES = [...EU_RULES, ...Object.keys(MARKETS).flatMap(countryRules)];

function marketForCountry(country) {
  if (!country) return null;
  const c = String(country).trim().toUpperCase();
  for (const [cc, m] of Object.entries(MARKETS)) {
    if (c === cc || c === m.iso3 || c === m.name.toUpperCase()) return cc;
  }
  return null;
}

module.exports = { RULES, MARKETS, DOC_TYPES, CHECKED, marketForCountry };
