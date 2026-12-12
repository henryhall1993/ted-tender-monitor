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
  DE: { name: 'Germany', iso3: 'DEU', language: 'de', languageName: 'German' },
  IT: { name: 'Italy', iso3: 'ITA', language: 'it', languageName: 'Italian' },
  ES: { name: 'Spain', iso3: 'ESP', language: 'es', languageName: 'Spanish' },
  // Norway is in the EEA: CE marking and EU product rules apply; its own take-back rules.
  NO: { name: 'Norway', iso3: 'NOR', language: 'no', languageName: 'Norwegian' },
  // Great Britain: CE marking still recognised, but its own importer, WEEE,
  // battery and packaging rules. Northern Ireland follows EU product rules.
  GB: { name: 'United Kingdom', iso3: 'GBR', aliases: ['UK', 'UKM', 'ENG', 'SCT', 'WLS', 'NIR', 'SCOTLAND', 'ENGLAND', 'WALES', 'NORTHERN IRELAND', 'GREAT BRITAIN'], language: 'en', languageName: 'English', eu: false },
};

const DOC_TYPES = {
  eu_doc: 'EU declaration of conformity',
  iso9001: 'ISO 9001 certificate',
  iso13485: 'ISO 13485 certificate',
  authorised_rep_mandate: 'EU authorised representative mandate',
  weee_registration: 'Electronic-waste (WEEE) producer registration',
  battery_registration: 'Battery producer registration',
  packaging_registration: 'Packaging producer registration',
  ukca_doc: 'UK declaration of conformity (UKCA)',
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
  czPkg: 'https://lappa.org/guides/epr/czech-republic-epr/',
  czIspop: 'https://www.mzp.gov.cz/system/files/2025-03/OODP-vybrane_ukazatele_elektrozarizeni_2022-20240422.pdf',
  plFee: 'https://eli.gov.pl/eli/DU/2024/1901/ogl/pol/pdf',
  plDates: 'https://www.roedl.pl/en/good-to-know/good-to-know/environmental-protection-law/upcoming-bdo-and-kobize-deadlines',
  huEpr: 'https://kpmg.com/hu/en/insights/2023/06/taxalert-2023-06-08.html',
  huFees: 'https://www.forvismazars.com/hu/en/insights/newsletters/tax-newsletters-2025/significant-increase-in-epr-fees',
  roAgency: 'https://regsurance.com/romania-extended-producer-responsibility-epr-service-guide-registration-data-reporting/',
  roAfm: 'https://www.ecotic.ro/en/I-am-a-manufacturer/',
  deWeee: 'https://www.stiftung-ear.de/en/topics/elektrog/producers-ar/registration/registration',
  deUba: 'https://umweltbundesamt.de/en/topics/waste-resources/product-stewardship-waste-management/electrical-electronic-waste/electrical-electronic-equipment-act',
  deBatt: 'https://www.stiftung-ear.de/fileadmin/redakteur/downloads/20250401_EU-BattVO_information_for_producers.pdf',
  dePkg: 'https://www.verpackungsregister.org/en/lucid-packaging-register',
  itWeee: 'https://www.impresainungiorno.gov.it/web/l-impresa-e-la-pa-centrale/ministero-dell-ambiente/-/asset_publisher/17FR2z4ZtgcA/content/servizio-di-registro-dei-rifiuti-elettrici-ed-elettronici-raee-iscrizioni-e-variazioni',
  itBatt: 'https://www.fi.camcom.gov.it/print/pdf/node/56253',
  itPkg: 'https://www.conai.org/en/?p=24301',
  esWeee: 'https://administracion.gob.es/pag_Home/en/Tu-espacio-europeo/derechos-obligaciones/empresas/productos/normas-requisitos/productos-industriales.html',
  esPkg: 'https://www.miteco.gob.es/es/calidad-y-evaluacion-ambiental/temas/prevencion-y-gestion-residuos/registro-productores-producto/registro-productores-producto-seccion-envases.html',
  noWeee: 'https://www.environmentagency.no/areas-of-activity/waste/extended-producer-responsibility/',
  noPkg: 'https://www.environmentagency.no/areas-of-activity/waste/packaging-and-packaging-waste/',
  gbCe: 'https://www.gov.uk/government/publications/electrical-equipment-safety-regulations-2016/electrical-equipment-safety-regulations-2016-great-britain',
  gbImporter: 'https://www.legislation.gov.uk/uksi/2016/1101/regulation/18/data.html',
  gbWeee: 'https://www.gov.uk/guidance/electrical-and-electronic-equipment-eee-producer-responsibility',
  gbBatteries: 'https://www.gov.uk/guidance/waste-batteries-producer-responsibility',
  gbPackaging: 'https://www.gov.uk/guidance/extended-producer-responsibility-for-packaging-who-is-affected-and-what-to-do',
};

// Country detail from the fees and reporting check (11 Dec 2026). Guidance only.
const COUNTRY = {
  CZ: {
    weeeAuthority: 'Ministry of the Environment list of EEE producers (Act 542/2020); a collective scheme usually enters you on the list. Enforced by the Czech Environmental Inspectorate.',
    weeeRenewal: 'Annual report through ISPOP by 31 March (the collective scheme files it for members; members report volumes to the scheme). WEEE take-back fee shown separately on invoices.',
    weeeSource: SRC.czIspop,
    batteryRenewal: 'Same list and annual report as electrical equipment, through a battery collective scheme.',
    packagingAuthority: 'Packaging list of the Ministry of the Environment, usually through EKO-KOM (one-off sign-up fee about EUR 66)',
    packagingRenewal: 'Quarterly reports to EKO-KOM within 30 days of each quarter; small-volume producers may qualify for exemptions.',
    packagingSource: SRC.czPkg,
  },
  PL: {
    weeeAuthority: 'BDO register at the regional marshal office (WEEE Act of 11 Sept 2015) plus a recovery organisation. Foreign makers selling direct need a Polish authorised representative.',
    weeeRenewal: 'BDO annual fee by 28 February (PLN 200 micro-enterprises, PLN 800 others; the same amount again as the one-off registration fee). Annual equipment report in BDO in March. The BDO number must appear on invoices and documents.',
    weeeSource: SRC.plFee,
    batteryRenewal: 'Same BDO entry and annual fee; quarterly reports to the take-back scheme and an annual report by 15 March.',
    packagingAuthority: 'BDO register (packaging section) and a recovery organisation',
    packagingRenewal: 'Annual packaging report and any product fee by 15 March; one BDO annual fee covers all product types.',
    packagingSource: SRC.plDates,
  },
  HU: {
    weeeAuthority: 'Registration with the national waste authority (OKIR portal) and the MOHU partner portal before first sale (Government Decree 80/2023). Foreign sellers need a Hungarian authorised representative.',
    weeeRenewal: 'Quarterly EPR data by the 20th day after each quarter; pay the MOHU invoice within 15 days. EPR fees rose sharply from 1 Oct 2025; fines have applied since April 2025.',
    weeeSource: SRC.huEpr,
    batteryRenewal: 'Same quarterly EPR data and MOHU fee as electrical equipment.',
    packagingAuthority: 'National waste authority and MOHU (same EPR registration)',
    packagingRenewal: 'Quarterly EPR data by the 20th day after each quarter; MOHU invoices the fee.',
    packagingSource: SRC.huFees,
  },
  DE: {
    weeeAuthority: 'stiftung ear (ElektroG). Registration per brand and equipment type before first sale; the WEEE registration number goes on invoices. Foreign producers without a German branch must appoint an authorised representative.',
    weeeDetail: 'The importing distributor (first distributor in Germany) registers with stiftung ear. For B2B equipment the producer also files a take-back concept for used equipment from business users.',
    weeeRenewal: 'Registration is permanent but must be kept current; monthly or annual quantity reports through the ear portal, depending on the equipment type.',
    weeeSource: SRC.deWeee,
    batteryRenewal: 'Separate battery registration with stiftung ear (BattDG, in force since Oct 2025) and membership of a producer responsibility organisation; foreign producers need an authorised representative since 18 Aug 2025.',
    batterySource: SRC.deBatt,
    packagingAuthority: 'LUCID Packaging Register (ZSVR)',
    packagingDetail: 'Every business that first places packaged goods in Germany registers in LUCID, including transport and other B2B packaging (since 1 July 2022). Only consumer packaging also needs a take-back system contract.',
    packagingRenewal: 'Keep the LUCID entry current; quantity reports only for packaging that ends up with private consumers.',
    packagingSource: SRC.dePkg,
  },
  IT: {
    weeeAuthority: 'National Register of EEE producers (Registro AEE), filed online through the Chamber of Commerce, plus a collective scheme. Foreign producers without an Italian entity appoint an authorised representative.',
    weeeRenewal: 'Register before first sale. The registration number goes on commercial documents within 30 days. Annual declaration of equipment placed on the market.',
    weeeSource: SRC.itWeee,
    batteryRenewal: 'Registro Pile e Accumulatori (Chamber of Commerce), with an annual declaration of batteries placed on the market in pieces and weight.',
    batterySource: SRC.itBatt,
    packagingAuthority: 'CONAI membership (packaging consortium)',
    packagingRenewal: 'CONAI environmental contribution declared periodically on packaging first placed on the Italian market, including imported packaging.',
    packagingSource: SRC.itPkg,
  },
  ES: {
    weeeAuthority: 'Integrated Industrial Register for EEE producers (RII-AEE), Ministry of Industry, plus a collective scheme (SCRAP). An authorised representative may register for a foreign producer.',
    weeeRenewal: 'Quarterly electronic reports to the RII-AEE of equipment placed on the market, by category and household or professional use. The RII number must appear on import documents.',
    weeeSource: SRC.esWeee,
    batteryRenewal: 'Separate registration in the battery section of the Integrated Industrial Register (Royal Decree 106/2008), with periodic reporting.',
    batterySource: SRC.esWeee,
    packagingAuthority: 'Registro de Productores de Producto, packaging section (MITECO), plus a packaging scheme for commercial and industrial packaging',
    packagingDetail: 'Covers household, commercial and industrial packaging (Royal Decree 1055/2022). The registration number must appear on invoices for packaged goods.',
    packagingRenewal: 'Annual declaration of packaging placed on the market by 31 March of the following year.',
    packagingSource: SRC.esPkg,
  },
  NO: {
    weeeAuthority: 'Membership of an approved take-back company (returselskap) under the Waste Regulations chapter 1; the Norwegian Environment Agency supervises. Only companies with a Norwegian VAT number can join; a foreign maker selling direct uses an authorised representative.',
    weeeRenewal: 'Annual membership; the take-back company reports to the Environment Agency each year.',
    weeeSource: SRC.noWeee,
    batteryRenewal: 'Membership of an approved battery take-back scheme (Waste Regulations chapter 3).',
    batterySource: SRC.noWeee,
    packagingAuthority: 'Producer responsibility organisation for packaging (Waste Regulations chapter 7), e.g. Grønt Punkt Norge',
    packagingRenewal: 'Annual membership and EPR fees; the organisation reports to the Environment Agency before 1 April.',
    packagingSource: SRC.noPkg,
  },
  RO: {
    weeeAuthority: 'National register of EEE producers, now run by ANMAP (which replaced ANPM on 3 April 2025), plus a collective organisation. Foreign companies register through a Romanian representative.',
    weeeRenewal: 'A registration number for each product type, given to every sales channel. Monthly declarations to the Environment Fund (AFM) by the 25th; a 2 lei per kg contribution on any shortfall against collection targets.',
    weeeSource: SRC.roAfm,
    batteryRenewal: 'Separate battery registration number from ANMAP; monthly AFM declarations.',
    packagingAuthority: 'Environment Fund (AFM) registration and a licensed packaging organisation (OIREP); annual data to ANMAP',
    packagingRenewal: 'Monthly AFM declaration by the 25th; annual packaging data to ANMAP.',
    packagingSource: SRC.roAgency,
  },
};

const EU_RULES = [
  R({ id: 'eu-doc', market: 'EU', holder: 'manufacturer', applies: 'all', kind: 'document', evidence: ['eu_doc'],
    requirement: 'CE marking with an EU declaration of conformity',
    detail: 'Declaration covering the low-voltage, EMC and RoHS rules, usually citing EN 61010-1 and EN 61326-1, with a technical file kept on record.',
    renewal: 'Update when the product or the cited standards change.', authority: 'EU product rules (LVD 2014/35/EU, EMC 2014/30/EU, RoHS 2011/65/EU)', source: SRC.lvd }),
  R({ id: 'eu-radio', market: 'EU', alsoGB: true, holder: 'manufacturer', applies: 'radio', kind: 'confirm',
    requirement: 'Declaration of conformity cites the Radio Equipment Directive',
    detail: 'Products with Wi-Fi, Bluetooth or other radio modules are covered by the Radio Equipment Directive instead of the low-voltage rules.',
    renewal: 'With the declaration.', authority: 'Radio Equipment Directive 2014/53/EU', source: SRC.lvd }),
  R({ id: 'eu-diagnostic', market: 'EU', alsoGB: true, holder: 'manufacturer', applies: 'diagnostic', kind: 'specialist',
    requirement: 'In vitro diagnostic regulation (IVDR) applies',
    detail: 'Instruments intended for diagnosis are in vitro diagnostic devices. Research-use-only products must have no medical purpose at all. Not yet covered by this checklist: use a regulatory specialist.',
    renewal: 'Certificates and registrations under the IVDR.', authority: 'Regulation (EU) 2017/746', source: SRC.ruo }),
  R({ id: 'eu-medical', market: 'EU', alsoGB: true, holder: 'manufacturer', applies: 'medical', kind: 'specialist',
    requirement: 'Medical device regulation (MDR) applies',
    detail: 'Medical devices need MDR conformity assessment, an EU authorised representative and registrations. Not yet covered by this checklist: use a regulatory specialist.',
    renewal: 'Notified-body certificates and surveillance.', authority: 'Regulation (EU) 2017/745', source: SRC.ruo }),
  R({ id: 'eu-export', market: 'EU', alsoGB: true, holder: 'manufacturer', applies: 'all', kind: 'product', field: 'eccn',
    requirement: 'US export classification (ECCN or EAR99)',
    detail: 'Most lab instruments are EAR99 and need no licence except for embargoed destinations, restricted end users or prohibited end uses. Listed items may need a licence.',
    renewal: 'Review when the product or US rules change.', authority: 'US Export Administration Regulations', source: SRC.ear }),
  R({ id: 'eu-quality', market: 'EU', alsoGB: true, holder: 'manufacturer', applies: 'all', kind: 'document', evidence: ['iso9001', 'iso13485'], tender: true,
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
  const c = COUNTRY[cc];
  return [
    R({ id: `${cc}-language`, market: cc, holder: 'manufacturer', applies: 'all', kind: 'product', field: 'manual_languages', value: m.language,
      requirement: `Instructions and safety information in ${m.languageName}`,
      detail: `${m.name} sets the language. The distributor must check this before selling.`,
      renewal: 'New edition with product changes.', authority: 'Low Voltage Directive, Article 6', source: SRC.lvdOps }),
    R({ id: `${cc}-weee`, market: cc, holder: 'distributor', applies: 'all', kind: 'document', evidence: ['weee_registration'],
      requirement: `Electronic-waste (WEEE) producer registration in ${m.name}`,
      detail: c.weeeDetail || 'The importing distributor counts as producer. A manufacturer selling direct must appoint a local authorised representative instead.',
      renewal: c.weeeRenewal, authority: c.weeeAuthority, source: c.weeeSource || src }),
    R({ id: `${cc}-batteries`, market: cc, holder: 'distributor', applies: 'batteries', kind: 'document', evidence: ['battery_registration'],
      requirement: `Battery producer registration in ${m.name}`,
      detail: 'Needed when the instrument contains batteries (EU Batteries Regulation, since 18 Aug 2025).',
      renewal: c.batteryRenewal, authority: 'National battery register (EU Batteries Regulation 2023/1542)', source: c.batterySource || SRC.batteries }),
    R({ id: `${cc}-packaging`, market: cc, holder: 'distributor', applies: 'all', kind: 'document', evidence: ['packaging_registration'],
      requirement: `Packaging producer registration in ${m.name}`,
      detail: c.packagingDetail || 'The first business to supply packaged goods in the country registers (EU packaging regulation, from 12 Aug 2026).',
      renewal: c.packagingRenewal, authority: c.packagingAuthority, source: c.packagingSource }),
  ];
}

const GB_RULES = [
  R({ id: 'GB-marking', market: 'GB', holder: 'manufacturer', applies: 'all', kind: 'document', evidence: ['eu_doc', 'ukca_doc'],
    requirement: 'CE or UKCA marking with a declaration of conformity',
    detail: 'Great Britain recognises the EU CE marking indefinitely for electrical safety, EMC and most RoHS cases, so an EU declaration is enough. UKCA is optional. Northern Ireland needs CE.',
    renewal: 'Update when the product or the cited standards change.', authority: 'Electrical Equipment (Safety) Regulations 2016; EMC Regulations 2016', source: SRC.gbCe }),
  R({ id: 'GB-importer-mfr', market: 'GB', holder: 'manufacturer', applies: 'all', kind: 'confirm',
    requirement: 'A UK importer is named on the product',
    detail: 'For a maker outside the UK, the UK importer (usually your distributor) puts its name and postal address on the product, packaging or documents.',
    renewal: 'Keep the name and address current.', authority: 'Electrical Equipment (Safety) Regulations 2016, regulation 18', source: SRC.gbImporter }),
  R({ id: 'GB-importer-dst', market: 'GB', holder: 'distributor', applies: 'all', kind: 'confirm',
    requirement: 'You act as the UK importer for this product',
    detail: 'Put your name and postal address on the product, packaging or documents, check the marking and declaration, and keep the declaration for 10 years.',
    renewal: 'Each new product.', authority: 'Electrical Equipment (Safety) Regulations 2016, regulations 15-22', source: SRC.gbImporter }),
  R({ id: 'GB-weee', market: 'GB', holder: 'distributor', applies: 'all', kind: 'document', evidence: ['weee_registration'],
    requirement: 'Electronic-waste (WEEE) producer registration in the UK',
    detail: 'The importer is the producer. Lab instruments are usually non-household (B2B) equipment. Over 5 tonnes a year: join a producer compliance scheme. Under 5 tonnes: register directly as a small producer.',
    renewal: 'Annual registration (small producers pay about GBP 30 a year); compliance schemes report quarterly.', authority: 'WEEE Regulations 2013; Environment Agency, SEPA, NRW or NIEA', source: SRC.gbWeee }),
  R({ id: 'GB-batteries', market: 'GB', holder: 'distributor', applies: 'batteries', kind: 'document', evidence: ['battery_registration'],
    requirement: 'Battery producer registration in the UK',
    detail: 'Needed when the instrument contains batteries. Portable batteries: 1 tonne a year or less, register directly; more, join a battery compliance scheme. Industrial batteries register with the Office for Product Safety and Standards.',
    renewal: 'Annual registration and reporting (small producers about GBP 30 a year).', authority: 'Waste Batteries and Accumulators Regulations 2009', source: SRC.gbBatteries }),
  R({ id: 'GB-packaging', market: 'GB', holder: 'distributor', applies: 'all', kind: 'confirm',
    requirement: 'Packaging producer duties in the UK (only above the thresholds)',
    detail: 'Packaging EPR applies only to businesses with over GBP 1 million turnover that handle more than 25 tonnes of packaging a year. Most specialist lab distributors fall below this; confirm yours.',
    renewal: 'If in scope: register each year and report packaging data (small producers by 1 April).', authority: 'Packaging EPR regulations; UK environmental regulators', source: SRC.gbPackaging }),
  R({ id: 'GB-language', market: 'GB', holder: 'manufacturer', applies: 'all', kind: 'product', field: 'manual_languages', value: 'en',
    requirement: 'Instructions and safety information in English',
    detail: 'Instructions must be in a language easily understood by UK end users.',
    renewal: 'New edition with product changes.', authority: 'Electrical Equipment (Safety) Regulations 2016', source: SRC.gbCe }),
];

const RULES = [...EU_RULES, ...Object.keys(MARKETS).filter((cc) => MARKETS[cc].eu !== false).flatMap(countryRules), ...GB_RULES];

// Which rules apply in a market: its own, plus EU-wide ones (only those marked alsoGB outside the EU).
function rulesFor(market) {
  const m = MARKETS[market];
  if (!m) return [];
  return RULES.filter((r) => r.market === market || (r.market === 'EU' && (m.eu !== false || r.alsoGB)));
}

function marketForCountry(country) {
  if (!country) return null;
  const c = String(country).trim().toUpperCase();
  for (const [cc, m] of Object.entries(MARKETS)) {
    if (c === cc || c === m.iso3 || c === m.name.toUpperCase() || (m.aliases || []).includes(c)) return cc;
  }
  return null;
}

module.exports = { RULES, MARKETS, DOC_TYPES, CHECKED, marketForCountry, rulesFor };
