// Finds people and their job titles in the text of a company's own page about its leaders. Only what is written
// there is used. Nobody is guessed: when a name or a title is not clear, it is left out.
import { ROLES } from './sectors.js';

const TITLE = /\b(founder|ceo|coo|cfo|cto|cio|cmo|chro|chief|managing director|director|president|vice president|\bvp\b|head|general manager|\bgm\b|chairman|chairperson|partner|owner|proprietor|principal|manager)\b/i;
// Board members who do not work there, and people who left.
const NOT_BUYER = /independent|non[- ]?executive|nominee|former|\bex[- ]|late\b|emeritus|advisor|trustee|committee|member of|visionary|windman|\bour\b|message|communication$|program|presentation|\bdeck\b|\bprof(essor)?\b|>/i;
const NOT_NAME = /\b(enterprise|opportunity|map|board|directors?|team|our|about|contact|company|group|limited|ltd|pvt|india|leadership|management|chief|officer|head|president|manager|executive|founder|chairman|secretarial|compliance|reports|stock|information|doctorate|courses?|academics|who|hub|developer|certified|partner|google|analytics|key|results|api|governance|challenges|read|more|view|profile|investors?|careers?|services?|solutions?|products?|home|menu|privacy|policy|terms|committee|corporate|global|business|sales|marketing|finance|human|resources|technology|operations|digital|vision|mission|values|history|awards?|news|media|events?|gallery|know|learn|meet|the|and|of|for|with|in|at|to|by|from|independent|senior|vice|general|quality|health|safety|supply|chain|customer|support|engineering|research|development|university|institute|college|hospital|school|bank|foundation|trust|industries|enterprises|private|download|annual|report|quick|links|follow|social|copyright|january|february|march|april|may|june|july|august|september|october|november|december|mumbai|pune|delhi|new|bengaluru|bangalore|chennai|hyderabad|kolkata|ahmedabad|noida|gurugram|gurgaon|maharashtra|gujarat|karnataka)\b/i;
const HONOUR = /^(mr|mrs|ms|miss|dr|shri|smt|sri|prof|capt|col|adv|ca|er)\b\.?\s*/i;

export function nameOf(line) {
  const text = line.replace(/\s+/g, ' ').replace(/[,|–—-]+$/, '').trim();
  const bare = text.replace(HONOUR, '').replace(HONOUR, '').trim();
  if (bare.length < 5 || bare.length > 40 || NOT_NAME.test(bare)) return '';
  const words = bare.split(' ');
  if (words.length < 2 || words.length > 4) return '';
  // "Asha Kulkarni", "ASHA KULKARNI", "A. K. Rao", "Asha D'Souza".
  if (!words.every((w) => /^[A-Z][a-z]+([A-Z'’-][a-z]+)*$|^[A-Z]\.?([A-Z]\.?)?$|^[A-Z]{3,}$|^[A-Z][’'][A-Z][a-z]+$/.test(w))) return '';
  // "Asha R." is how websites write customers and reviews.
  if (words.at(-1).replace(/\W/g, '').length < 2 || !words.some((w) => w.replace(/\W/g, '').length > 2)) return '';
  return words.map((w) => (/^[A-Z]{3,}$/.test(w) ? w[0] + w.slice(1).toLowerCase() : w)).join(' ');
}
const titleOf = (line) => {
  const text = line.replace(/\s+/g, ' ').replace(/^[\s,|:–—-]+|[\s,|:–—-]+$/g, '').trim();
  return text.length > 1 && text.length <= 90 && TITLE.test(text) && !NOT_BUYER.test(text) && !/[.!?]\s+[A-Z]|\b(he|she|his|her|has|have|was|is|with over|years)\b/i.test(text) ? tidy(text) : '';
};
// "MANAGING DIRECTOR (DIN: 0123)" is shown as "Managing Director".
const SHORT = /^(ceo|coo|cfo|cto|cio|cmo|chro|ciso|md|hr|it|vp|svp|evp|avp|gm|agm|dgm|us|uk|ai|llp)$/i;
const tidy = (title) => {
  const text = title.replace(/\s+[·•].*$/, '').replace(/\s*\(din\b[^)]*\)?/i, '').replace(/^\((.*)\)$/, '$1').replace(/^\(([^()]*)$/, '$1').trim();
  return /[a-z]/.test(text) ? text : text.toLowerCase().replace(/[a-z]+/g, (w) => (SHORT.test(w) ? w.toUpperCase() : /^(and|of|the|for)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1)));
};

// Many pages quote happy customers: "Asha Rao, HR Manager, Another Company". A title that names another company
// belongs to a customer, not to this one.
const FIELD = /\b(sales|marketing|finance|legal|hr|human|people|talent|operations?|product|technology|engineering|strategy|business|digital|data|delivery|customer|growth|global|india|asia|apac|emea|americas|supply|procurement|quality|research|r&d|design|content|brand|corporate|commercial|projects?|services?|solutions?|manufacturing|plant|media|innovation|information|security|revenue|partnerships?|communications?|accounts?|compliance|risk|investor|company secretary|co-?founder|founder|ceo|coo|cfo|cto|cio|cmo|chief|managing|director|president|head|chairman|evp|svp|vp|gm|group|exports?|international|domestic|region(al)?|north|south|east|west|division|unit|retail|digital)\b/i;
const plain = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
export function worksHere(title, company) {
  const own = plain(company).slice(0, 8);
  // "CEO of Quill & Quill Ltd." on the page of Quill Homes sits on its board, and works at the parent company.
  const other = /\b(?:of|at)\s+([A-Z].*?)\s*\b(?:limited|ltd|pvt)\b/i.exec(title);
  if (other && !plain(other[1]).includes(plain(company)) && !plain(company).includes(plain(other[1]))) return false;
  if (/\bat\s+[A-Z]|\b(limited|ltd|pvt|corporation|technologies|inc|university|bank)\b/i.test(title)) return plain(title).includes(own);
  return title.split(/\s*[,|]\s*|\s+[-–—]\s+/).slice(1).every((part) => FIELD.test(part) || plain(part).includes(own));
}
// Mr., Ms., Dr. and so on, only when the website itself writes it in front of this name. It is never guessed from the name.
const HONOURS = { mr: 'Mr.', mrs: 'Mrs.', ms: 'Ms.', miss: 'Miss', dr: 'Dr.', shri: 'Shri', sri: 'Sri', smt: 'Smt.', prof: 'Prof.', capt: 'Capt.', col: 'Col.', adv: 'Adv.' };
export function honourOf(name, text) {
  const words = name.split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  const said = new Set([...String(text).matchAll(new RegExp(`(?<![\\p{L}])(${Object.keys(HONOURS).join('|')})(?:\\.\\s*|\\s+)${words}(?![\\p{L}])`, 'giu'))].map((m) => HONOURS[m[1].toLowerCase()]));
  return said.size === 1 ? [...said][0] : ''; // two different ones: the website is not clear, so none
}
// A page about the team names several people, or at least one at the very top.
export function staffIn(text, company) {
  const people = peopleIn(text).filter((p) => worksHere(p.title, company));
  return people.some((p) => /\bc[efot]o\b|chief executive|founder|managing director|chairman/i.test(p.title)) ? people.map((p) => ({ ...p, honour: honourOf(p.name, text) })) : [];
}

// The line with a name, and the title in the same line or in one of the next two lines.
export function peopleIn(text) {
  const lines = String(text || '').split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 3000);
  const found = [];
  for (let i = 0; i < lines.length; i += 1) {
    const inLine = /^(.{5,45}?)\s*[,|–—:]\s*(.{2,80})$|^(.{5,45}?)\s+-\s+(.{2,80})$/.exec(lines[i]);
    let name = inLine && nameOf(inLine[1] || inLine[3]);
    let title = name ? titleOf(inLine[2] || inLine[4]) : '';
    if (!title) {
      name = nameOf(lines[i]);
      if (!name) continue;
      for (const next of lines.slice(i + 1, i + 3)) {
        if (nameOf(next)) break;
        if (NOT_BUYER.test(next) && next.length <= 80) break;
        title = titleOf(next);
        if (title) break;
      }
    }
    if (name && title && !found.some((p) => p.name === name)) found.push({ name, title });
  }
  return found.slice(0, 60);
}

// The people for the wanted roles, best first: the highest title of each role, in the order the visitor asked for
// them, and then the others.
export function pickPeople(people, roles) {
  // Who runs the company today comes before a founder with no other title.
  const rank = (t) => (/\b(deputy|joint|associate|assistant|interim)\b/i.test(t) ? 2 : /\b(ceo|chief executive|managing director|md)\b/i.test(t) ? 0 : /\b(chief|c[a-z]{1,2}o\b|founder|(?<!vice )president)/i.test(t) ? 1 : /head|director|vice president|\b[se]?vp\b/i.test(t) ? 3 : 4);
  const lists = roles.map((id) => {
    const role = ROLES.find((r) => r.id === id);
    const fits = role ? people.filter((p) => role.match.test(p.title) && (id === 'founder' || !/^(ceo|chief executive)/i.test(p.title))).sort((a, b) => rank(a.title) - rank(b.title)) : [];
    return fits.map((p) => ({ ...p, role: id }));
  });
  const seen = new Set();
  return [...lists.flatMap((l) => l.slice(0, 1)), ...lists.flatMap((l) => l.slice(1))].filter((p) => !seen.has(p.name) && seen.add(p.name));
}
export const pickPerson = (people, roles) => pickPeople(people, roles)[0] || null;

// How the person is greeted in an email.
export function firstName(name) {
  const words = name.replace(HONOUR, '').split(' ');
  return words.find((w) => w.replace(/\W/g, '').length > 2) || words[0];
}
