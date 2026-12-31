// What we know about each kind of company: how to recognise it from the words on its website, what it
// usually sells, who usually buys that, and which people there decide. No outside service is asked.

// The people a cold email can go to. match finds them in a job title on a company's own website.
export const ROLES = [
  { id: 'founder', name: 'Founder or CEO', match: /\b(co-?\s?founder|founder|ceo|chief executive|managing director|joint managing director|md|owner|proprietor)\b|^president\b(?!\s*[-–—,:(]|.*\b(sales|marketing|operations|human|hr|finance|chro|cio|cfo|coo))/i },
  { id: 'marketing', name: 'Marketing head', match: /\b(marketing|cmo|brand|communications?|chief digital officer|digital media)\b/i },
  { id: 'sales', name: 'Sales head', match: /\b(sales|business development|revenue|commercial officer|growth)\b/i },
  { id: 'hr', name: 'HR head', match: /\b(hr|human resources?|people|talent|chro)\b/i },
  { id: 'it', name: 'IT head', match: /\b(cto|cio|technology|information (officer|technology)|\bit\b|engineering)\b/i },
  { id: 'operations', name: 'Operations or purchase head', match: /\b(operations?|coo|supply chain|procurement|purchase|sourcing|plant|manufacturing|projects?)\b/i },
  { id: 'finance', name: 'Finance head', match: /\b(cfo|finance|financial officer)\b/i },
];
export const roleName = (id) => ROLES.find((r) => r.id === id)?.name || '';

// words: signs on a website. offers: what it sells, as the end of "We help companies with ...".
// buyers: the kinds of companies that usually buy it, best first. roles: who decides there.
export const SECTORS = {
  agency: { name: 'Marketing and design', words: [/digital marketing/gi, /branding/gi, /\bseo\b/gi, /social media/gi, /creative agency|advertising agency|marketing agency/gi, /web(site)? design/gi, /performance marketing/gi],
    offers: [[/brand(ing| strategy| identity)/gi, 'branding'], [/web(site)? (design|development)/gi, 'website design'], [/digital marketing/gi, 'digital marketing'], [/\bseo\b|search engine/gi, 'search engine marketing'], [/social media/gi, 'social media'], [/video|film production/gi, 'video production']],
    buyers: ['manufacturing', 'realestate', 'hospital', 'education', 'food', 'building'], roles: ['marketing', 'founder'] },
  software: { name: 'Software products', words: [/\bsaas\b/gi, /free trial/gi, /book a demo|request a demo|get a demo|schedule a demo/gi, /\bplatform\b/gi, /integrations?/gi, /automation/gi, /cloud[- ]based/gi],
    offers: [[/\bcrm\b/gi, 'customer management software'], [/payroll|hrms|\bhr software/gi, 'HR and payroll software'], [/\berp\b/gi, 'ERP software'], [/billing|invoic/gi, 'billing software'], [/analytics/gi, 'analytics software'], [/automation/gi, 'automation software'], [/security/gi, 'security software']],
    buyers: ['finance', 'retail', 'manufacturing', 'logistics', 'hospital', 'education'], roles: ['it', 'operations', 'founder'] },
  it: { name: 'IT services', words: [/software development/gi, /it services|it solutions|it consulting/gi, /digital transformation/gi, /cloud (services|migration|computing)/gi, /application (development|maintenance)/gi, /managed services/gi, /product engineering/gi, /mobile app/gi, /(technology|digital|consulting) (services|consulting|solutions|company)/gi, /cyber ?security/gi],
    offers: [[/software development|application development/gi, 'custom software development'], [/mobile app/gi, 'mobile app development'], [/cloud/gi, 'cloud services'], [/data (analytics|engineering)/gi, 'data and analytics'], [/cyber ?security/gi, 'cyber security'], [/\bsap\b|\berp\b/gi, 'ERP implementation'], [/managed services|it support/gi, 'managed IT services']],
    buyers: ['finance', 'manufacturing', 'hospital', 'logistics', 'retail', 'pharma'], roles: ['it', 'founder', 'operations'] },
  manufacturing: { name: 'Manufacturing and engineering', words: [/manufactur(er|ing|e)/gi, /machin(e|ery|ing)/gi, /engineering (products|solutions|company)/gi, /\bpumps?\b|\bvalves?\b|compressors?|boilers?/gi, /\biso 9001/gi, /industrial/gi, /fabrication/gi, /cables?|electrical/gi],
    offers: [[/\bpumps?\b/gi, 'pumps'], [/\bvalves?\b/gi, 'valves'], [/compressors?/gi, 'compressors'], [/boilers?/gi, 'boilers and heating systems'], [/fabrication/gi, 'fabrication'], [/automation/gi, 'factory automation'], [/cnc|machine tools?/gi, 'machine tools'], [/cables?/gi, 'cables'], [/packag/gi, 'packaging machines']],
    buyers: ['chemicals', 'pharma', 'food', 'auto', 'energy', 'building'], roles: ['operations', 'founder'] },
  auto: { name: 'Vehicles and auto parts', words: [/auto(motive)? (components?|parts|ancillar)/gi, /\boems?\b/gi, /two[- ]wheelers?|passenger vehicles?|commercial vehicles?/gi, /automotive/gi, /automobiles?|car ?makers?|\btractors?\b/gi],
    offers: [[/castings?/gi, 'castings'], [/forgings?/gi, 'forgings'], [/suspension/gi, 'suspension parts'], [/braking|brakes?/gi, 'brake systems'], [/wir(e|ing) harness/gi, 'wiring harnesses'], [/automotive|components?/gi, 'automotive components']],
    buyers: ['auto', 'manufacturing', 'logistics', 'energy'], roles: ['operations', 'founder'] },
  realestate: { name: 'Real estate', words: [/real estate/gi, /\b[1-4] ?bhk\b/gi, /\bapartments?\b|\bflats?\b|\bvillas?\b/gi, /residential projects?|commercial projects?/gi, /\brera\b/gi, /township/gi, /co-?working|office space/gi],
    offers: [[/office space|co-?working|commercial (space|project|properties)/gi, 'office and commercial space'], [/warehous|industrial park/gi, 'warehouse space'], [/residential|apartments?|\bbhk\b/gi, 'homes for your employees']],
    buyers: ['it', 'software', 'finance', 'staffing', 'retail'], roles: ['founder', 'operations', 'hr'] },
  hospital: { name: 'Hospitals and healthcare', words: [/hospitals?/gi, /\bdoctors?\b/gi, /patients?/gi, /\bclinics?\b/gi, /surger(y|ies)/gi, /health ?check/gi, /diagnostics?|patholog/gi],
    offers: [[/health ?check/gi, 'employee health check-ups'], [/\beye (hospital|care|clinic)|lasik|cataract/gi, 'eye check-up camps for employees'], [/dental/gi, 'dental care for employees'], [/diagnostics?|patholog/gi, 'diagnostic tests'], [/hospital|doctors?/gi, 'corporate healthcare for employees']],
    buyers: ['it', 'manufacturing', 'finance', 'auto', 'software'], roles: ['hr', 'founder'] },
  pharma: { name: 'Pharma', words: [/pharmaceuticals?|pharma\b/gi, /formulations?/gi, /\bapis?\b/g, /\busfda\b|who-?gmp/gi, /medicines?|drug/gi, /biotech/gi],
    offers: [[/contract manufacturing|\bcdmo\b/gi, 'contract manufacturing'], [/active pharmaceutical|\bAPIs?\b/g, 'active ingredients'], [/formulations?/gi, 'finished formulations'], [/nutraceuticals?/gi, 'nutraceuticals']],
    buyers: ['hospital', 'pharma', 'retail', 'food'], roles: ['operations', 'founder'] },
  hotel: { name: 'Hotels and travel', words: [/\bhotels?\b/gi, /resorts?/gi, /book (your|a) (stay|room)|check-?in/gi, /banquet/gi, /\btours?\b|holidays?|travel/gi, /weddings?/gi],
    offers: [[/banquet|conference|meeting/gi, 'venues for meetings and events'], [/hotels?|rooms?|stay/gi, 'business stays'], [/resorts?|holidays?/gi, 'team offsites'], [/\btours?\b|travel/gi, 'corporate travel']],
    buyers: ['it', 'pharma', 'finance', 'software', 'manufacturing'], roles: ['hr', 'marketing', 'operations'] },
  education: { name: 'Education and training', words: [/admissions?/gi, /\bcourses?\b/gi, /students?/gi, /universit(y|ies)|college|school|institute/gi, /curriculum/gi, /placements?/gi, /training/gi],
    offers: [[/corporate training|executive education|upskill/gi, 'corporate training'], [/placements?|recruit/gi, 'campus hiring'], [/certificat/gi, 'certified courses for employees'], [/training|courses?/gi, 'training programmes']],
    buyers: ['it', 'software', 'finance', 'manufacturing', 'staffing'], roles: ['hr', 'founder'] },
  finance: { name: 'Finance', words: [/\bloans?\b/gi, /\bnbfc\b/gi, /insurance/gi, /mutual funds?|investments?|wealth/gi, /\bemi\b/gi, /interest rates?/gi, /accounting|taxation|chartered accountant/gi],
    offers: [[/business loans?|working capital|sme/gi, 'business loans'], [/insurance/gi, 'group insurance'], [/accounting|taxation|\bgst\b/gi, 'accounting and tax support'], [/wealth|investment|mutual/gi, 'investment planning'], [/loans?/gi, 'finance']],
    buyers: ['manufacturing', 'retail', 'food', 'auto', 'building'], roles: ['finance', 'founder'] },
  retail: { name: 'Retail and fashion', words: [/add to (cart|bag)/gi, /shop now/gi, /free shipping/gi, /\bstores?\b/gi, /collections?/gi, /jewell?ery|jewellers/gi, /apparel|clothing|fashion|footwear/gi],
    offers: [[/gift/gi, 'corporate gifts'], [/uniform/gi, 'uniforms'], [/jewell?er/gi, 'gold and silver gifts for employees'], [/apparel|clothing/gi, 'branded clothing for teams'], [/shop|store/gi, 'bulk orders for companies']],
    buyers: ['it', 'finance', 'pharma', 'manufacturing', 'realestate'], roles: ['hr', 'marketing', 'operations'] },
  food: { name: 'Food and consumer goods', words: [/\bfoods?\b/gi, /snacks?|dairy|spices|beverages?|bakery/gi, /recipes?/gi, /\bfmcg\b/gi, /ingredients?/gi, /restaurants?|catering/gi],
    offers: [[/catering/gi, 'office catering'], [/private label|contract manufactur/gi, 'private label manufacturing'], [/ingredients?/gi, 'food ingredients'], [/gift|hamper/gi, 'festival gift boxes'], [/snacks?|foods?|dairy|beverages?/gi, 'bulk food supply']],
    buyers: ['hotel', 'retail', 'hospital', 'education', 'it'], roles: ['operations', 'founder'] },
  logistics: { name: 'Logistics', words: [/logistics/gi, /warehous/gi, /supply chain/gi, /freight|cargo|shipping/gi, /\btransport(ation)?\b/gi, /courier|last[- ]mile/gi],
    offers: [[/warehous/gi, 'warehousing'], [/freight|cargo/gi, 'freight'], [/last[- ]mile|courier|parcel/gi, 'deliveries'], [/cold (chain|storage)/gi, 'cold storage'], [/transport|truck/gi, 'transport']],
    buyers: ['retail', 'food', 'pharma', 'auto', 'chemicals', 'building'], roles: ['operations', 'founder'] },
  chemicals: { name: 'Chemicals', words: [/chemicals?/gi, /\bpigments?\b|\bdyes?\b/gi, /polymers?|resins?/gi, /specialty|speciality/gi, /fertili[sz]ers?/gi, /adhesives?|coatings?/gi],
    offers: [[/pigments?|dyes?/gi, 'pigments and dyes'], [/polymers?|resins?/gi, 'polymers and resins'], [/adhesives?/gi, 'adhesives'], [/coatings?/gi, 'coatings'], [/chemicals?/gi, 'speciality chemicals']],
    buyers: ['pharma', 'building', 'auto', 'food', 'manufacturing'], roles: ['operations', 'founder'] },
  building: { name: 'Construction and building materials', words: [/construction|infrastructure projects?|civil engineering/gi, /\btiles?\b/gi, /plywood|laminates?|veneers?/gi, /cement|concrete/gi, /paints?\b/gi, /interior design|interiors/gi, /sanitary ?ware|faucets?/gi, /furniture/gi, /architect/gi],
    offers: [[/interior design|fit-?outs?|turnkey interiors?/gi, 'office interiors'], [/office furniture|modular furniture/gi, 'office furniture'], [/construction|civil engineering/gi, 'construction'], [/tiles?/gi, 'tiles'], [/plywood|laminates?/gi, 'plywood and laminates'], [/paints?\b/gi, 'paints'], [/cement|concrete/gi, 'cement and concrete']],
    buyers: ['realestate', 'hotel', 'hospital', 'education', 'retail'], roles: ['operations', 'founder'] },
  energy: { name: 'Energy and solar', words: [/\bsolar\b/gi, /renewable/gi, /\bwind (power|energy|turbine)/gi, /\bmw\b/gi, /\bepc\b/gi, /batter(y|ies)|ev charg/gi],
    offers: [[/solar/gi, 'rooftop solar'], [/ev charg/gi, 'EV charging'], [/batter(y|ies)|storage/gi, 'energy storage'], [/wind/gi, 'wind power'], [/\bepc\b/gi, 'power projects']],
    buyers: ['manufacturing', 'auto', 'food', 'hospital', 'education', 'hotel'], roles: ['operations', 'finance', 'founder'] },
  staffing: { name: 'Hiring and business services', words: [/recruitment|staffing/gi, /talent acquisition|executive search/gi, /payroll/gi, /facility management|housekeeping/gi, /security (guards?|services)/gi, /\bhr (services|consult)/gi, /job seekers?/gi],
    offers: [[/recruitment|executive search|hiring/gi, 'hiring'], [/staffing/gi, 'contract staffing'], [/payroll/gi, 'payroll management'], [/facility management|housekeeping/gi, 'facility management'], [/security (guards?|services)/gi, 'security staff']],
    buyers: ['it', 'manufacturing', 'finance', 'retail', 'logistics'], roles: ['hr', 'operations', 'founder'] },
};
export const sectorName = (id) => SECTORS[id]?.name || '';

const count = (text, pattern) => (text.match(pattern) || []).length;

// One word used fifty times must not win over several different signs.
export function sectorOf({ title = '', description = '', text = '' }) {
  const top = `${title} ${description}`;
  const scores = Object.entries(SECTORS).map(([id, { words }]) => {
    let points = 0;
    let signs = 0;
    for (const word of words) {
      const n = Math.min(6, count(text, word));
      const high = Math.min(2, count(top, word));
      points += n + high * 6;
      if (n || high) signs += 1;
    }
    return { id, points: points * (1 + signs / 4), signs };
  }).sort((a, b) => b.points - a.points);
  const [first, second] = scores;
  // A weaker best guess is still used. The page then says that we are not sure, and the visitor can change it.
  const clear = first.points >= 8 && first.signs > 1;
  return { id: clear || (first.points >= 4 && first.points > second.points) ? first.id : '', sure: clear && first.points >= 20 && first.points > second.points * 1.3 };
}

export const joined = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

// What the company sells, in its own field's words, most used first.
export function offerOf(sector, text) {
  const { offers } = SECTORS[sector];
  const found = offers.map(([pattern, words]) => ({ words, n: count(text, pattern) })).filter((o) => o.n > 0).sort((a, b) => b.n - a.n)
    .filter((o, i, all) => o.n * 5 >= all[0].n).slice(0, 3) // a word used once in passing is not what they sell
    .map((o) => o.words);
  return joined(found.length ? found : [offers.at(-1)[1]]);
}

// Which kinds of companies to write to. What the field usually sells to comes first, and the companies this
// website and similar companies speak about ("industries", "clients") move up. So do the fields of the visitor's own
// clients (clientFields), because more companies like those are likely to buy.
const SPEAKS = {
  manufacturing: /manufactur/gi, realestate: /real estate|builders?|developers?\b/gi, hospital: /health ?care|hospitals?/gi, pharma: /pharma/gi, education: /education|universit|schools?/gi, food: /\bfmcg\b|food/gi,
  building: /construction|building materials?|interiors?/gi, finance: /banking|\bbfsi\b|financial services|insurance/gi, retail: /retail|e-?commerce|fashion/gi, logistics: /logistics|supply chain/gi, hotel: /hospitality|hotels?/gi,
  it: /\bit\b (companies|services)|technology companies/gi, software: /start-?ups?|saas/gi, auto: /automo(tive|bile)/gi, chemicals: /chemicals?/gi, energy: /energy|power|solar/gi, staffing: /staffing/gi,
};
export function buyersOf(sector, texts, clientFields = []) {
  const usual = SECTORS[sector].buyers;
  const said = (id) => texts.reduce((n, text) => n + Math.min(3, count(text, SPEAKS[id])), 0);
  const has = (id) => clientFields.filter((f) => f === id).length;
  return Object.keys(SECTORS).filter((id) => usual.includes(id) || (id !== sector && (said(id) >= 6 || has(id) >= 2)))
    .map((id) => ({ id, points: (usual.includes(id) ? 10 - usual.indexOf(id) : 0) + said(id) + Math.min(9, has(id) * 3) }))
    .sort((a, b) => b.points - a.points).slice(0, 5).map((b) => b.id);
}
