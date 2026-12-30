// Reads what a privacy policy really says. A topic counts only when one sentence states it: a single
// word somewhere on the page is no proof, and "you cannot withdraw consent" is the opposite of one.
// Pure functions. Each reader returns 'pass', 'review' (mentioned, but not clearly) or 'fail'.

const sentencesOf = (text) => text.split(/(?<=[.!?])\s+/);
const some = (text, ...patterns) => sentencesOf(text).some((s) => patterns.every((p) => p.test(s)));

const NUMBER = '(\\d{1,3}|one|two|three|four|five|six|seven|eight|ten|twelve|fifteen|thirty|forty-five|sixty|ninety)\\s*(\\(\\w+\\)\\s*)?';
const DATA = /\b(data|information|details|records?|account|it|them|this)\b/i;

// ---------- People's rights ----------

const ASKED = /\b(rights?|entitled|you (can|may|could)|ask (us|for|that)|request(s|ed|ing)?|(write|e-?mail|contact)( to)? us)\b/i;
// Many policies speak of "the user" and not of "you", or say what the company offers: "we provide a way to correct".
const PEOPLE = '(users?|customers?|clients?|visitors?|individuals?|persons?|people|members?|patients?|students?|data (principals?|subjects?)|they)';
const OFFERED = new RegExp(`\\b${PEOPLE} (can|may|could|are able to|are allowed to)(?! not\\b)\\b|\\bwe (also )?(provide|offer|give|have|allow|enable)( (you|them|(the |our |all )?${PEOPLE}))?( with)? ((a|an|the) )?(\\w+ )?(way|option|means|facility|ability|chance|choice|process|mechanism)s? (to|for|of)\\b`, 'i');
const RIGHTS = [
  /\b(access|obtain|view|review|see|copy|summary)\b/i,
  /\b(correct\w*|rectif\w*|updat\w*|amend\w*|modif\w*)\b/i,
  /\b(delet\w*|eras\w*|remov\w*)\b/i,
];
export function rightsIn(text) {
  const told = RIGHTS.filter((right) => sentencesOf(text).some((s) => right.test(s) && (ASKED.test(s) || OFFERED.test(s))
    && (/\b(data|information|details)\b/i.test(s) || new RegExp(`\\brights? (to|of) [^.]{0,60}${right.source}`, 'i').test(s))
    && !/\b(cannot|can not|can't|no right to)\b/i.test(s))).length;
  return told === 3 ? 'pass' : told === 2 ? 'review' : 'fail';
}

const TAKE_BACK = /(withdr(aw|ew)|revo(ke|ki|ca))[^.]{0,60}(consent|permission)|(consent|permission)[^.]{0,60}(withdr(aw|ew)|revo(ke|ki))/i;
const NOT_TAKE_BACK = /\b(cannot|can not|can't|may not|must not|unable to|not (be )?(able|allowed|permitted|possible) to|no (right|option|way) to)\s+(\w+\s+){0,2}(withdraw|revoke)|\b(consent|permission)\b[^.]{0,40}\b(cannot|can not|can't|may not|must not) be (\w+ )?(withdrawn|revoked)/i;
export const withdrawIn = (text) => (sentencesOf(text).some((s) => TAKE_BACK.test(s) && !NOT_TAKE_BACK.test(s)) ? 'pass' : 'fail');

// ---------- Complaints ----------

// "Complaints about damaged goods" is about a purchase, not about someone's details.
const GOODS = /\b(goods|products?|deliver(y|ed)|orders?|refunds?|damaged|warranty)\b/i;
const HOW = /@|\b(contact|write|e-?mail|call|rais\w+|lodg\w+|fil(e|ed|ing)|submit\w*|register\w*|reach|address\w*|resolv\w+|respond\w*|answer\w*|handl\w+|send|redress\w*|officer)\b/i;
export const complaintIn = (text) => (sentencesOf(text).some((s) => !/\b(no|not have an?|without an?) (grievance|complaint)/i.test(s)
  && (/\bgrievances?\b/i.test(s) || (/\bcomplain(t|ts|ing)?\b/i.test(s) && HOW.test(s) && (!GOODS.test(s) || /\b(privacy|personal data|personal information)\b/i.test(s))))) ? 'pass' : 'fail');

const BOARD = /data protection board/i;
export function boardIn(text) {
  if (!BOARD.test(text)) return 'fail';
  return some(text, BOARD, /\b(complain\w*|grievances?|approach\w*|appeal\w*|lodg\w+|fil(e|ed|ing)|escalat\w+|contact\w*|rights?|write)\b/i) ? 'pass' : 'review';
}

const OFFICER = /\b(data protection|grievance|privacy|nodal) (officer|team|contact)\b|\bdpo\b/i;
export const contactIn = (text) => (sentencesOf(text).some((s) => OFFICER.test(s) && !/\b(no|not have an?|not (yet )?(appointed|named) an?|without an?)\s+(\w+\s+){0,2}(officer|dpo)\b/i.test(s))
  || /\b(privacy|dpo|grievance|data|data[.-]?(privacy|protection))[\w.+-]{0,20}(?<!base)@[\w-]+\.[a-z]/i.test(text)
  || /contact (us|our)[\s\S]{0,120}@[\w-]+\.[a-z]{2,}/i.test(text) ? 'pass' : 'fail');

// ---------- Keeping and sharing ----------

const KEEP = /\b(retain\w*|retention|storage period)\b/i;
const HOW_LONG = new RegExp(`\\b(as long as|no longer than|necessary|needed|required|until|${NUMBER}(days?|weeks?|months?|years?))`, 'i');
const KEPT_FOR = new RegExp(`\\b(keep|kept|stor(e|es|ed)|hold|held)\\b[^.]{0,100}\\b(as long as|no longer than|only until|(for|up to|within|after)( up to| at least| a (minimum|maximum|period) of)? ${NUMBER}(days?|weeks?|months?|years?))`, 'i');
// A heading and a list under it: "How long we keep data. Enquiries: 3 years after our last contact".
const LISTED = new RegExp(`\\bhow long (do )?(we|your|it)\\b[^.]{0,40}\\b(keep|kept|retain\\w*|stor\\w+|hold|held)\\b[\\s\\S]{0,300}\\b${NUMBER}(days?|weeks?|months?|years?)`, 'i');
export function retentionIn(text) {
  if (LISTED.test(text)) return 'pass';
  const said = sentencesOf(text).filter((s) => !/\b(no|not have an?) (\w+ )?retention\b/i.test(s));
  if (said.some((s) => (KEEP.test(s) && HOW_LONG.test(s) && DATA.test(s)) || (KEPT_FOR.test(s) && DATA.test(s)))) return 'pass';
  return said.some((s) => KEEP.test(s)) ? 'review' : 'fail';
}

const SHARE = /\b(shar(e|es|ed|ing)|disclos\w+|transfer\w*|sell|sold|rent(ed)?|pass(ed)? on|provided? to|made available)\b/i;
const WHO = /\bthird[- ]part(y|ies)\b|\b(service providers?|partners?|vendors?|affiliates?|processors?|contractors?|subsidiar(y|ies)|(group|other|selected|associated) compan(y|ies)|agenc(y|ies)|authorit(y|ies)|anyone|anybody|nobody|no one)\b|\b(with|to) others\b/i;
export function sharingIn(text) {
  if (some(text, SHARE, WHO)) return 'pass';
  return some(text, SHARE, /\b(data|information|details)\b/i) || /service providers/i.test(text) ? 'review' : 'fail';
}

// ---------- The language of the page ----------

const INDIAN = /[\u0900-\u0DFF\u0600-\u06FF]/g;
// True when most of the page is written in an Indian language. Our checks read only English.
export function inIndianLanguage(text) {
  const indian = (text.match(INDIAN) || []).length;
  return indian > 100 && indian > (text.match(/[a-z]/gi) || []).length * 0.5;
}
// "Privacy" in Hindi and Marathi, Bengali, Gujarati, Punjabi, Odia, Tamil, Telugu, Kannada, Malayalam and Urdu.
export const PRIVACY_WORDS = 'privacy|गोपनीयता|निजता|গোপনীয়তা|গোপনীয়তা|ગોપનીયતા|ਗੋਪਨੀਯਤਾ|ਪਰਦੇਦਾਰੀ|ଗୋପନୀୟତା|தனியுரிமை|గోప్యత|ಗೌಪ್ಯತ|സ്വകാര്യത|رازداری';

// ---------- The date ----------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const LABEL = /\b(last (updated?|modified|revised|revision|reviewed|amended)|effective (date|from|as of|on)|effective:|(updated|revised|amended) (on|:)|updated:|with effect from|version (dated|date))/gi;
const YEAR = '((?:19|20)\\d{2})\\b';
// The first date in a short text: 5 January 2026, January 5, 2026, 05/01/2026 (day first, as in India), 2026-01-05 or only a year.
function dateIn(text) {
  const read = [
    [`\\b(\\d{1,2})(?:st|nd|rd|th)?[ ,.-]+(?:of )?${MONTH}[ ,.'-]+${YEAR}`, (m) => [m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, m[1]]],
    [`\\b${MONTH}[ .]+(\\d{1,2})(?:st|nd|rd|th)?[ ,]+${YEAR}`, (m) => [m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, m[2]]],
    [`\\b${MONTH}[ ,.'-]+${YEAR}`, (m) => [m[2], MONTHS.indexOf(m[1].toLowerCase()) + 1, 0]],
    [`\\b(\\d{1,2})[/.-](\\d{1,2})[/.-]${YEAR}`, (m) => (Number(m[2]) > 12 ? [m[3], m[1], m[2]] : [m[3], m[2], m[1]])],
    [`\\b${YEAR}-(\\d{2})-(\\d{2})\\b`, (m) => [m[1], m[2], m[3]]],
    [`\\b${YEAR}`, (m) => [m[1], 0, 0]],
  ].map(([pattern, parts]) => { const m = new RegExp(pattern, 'i').exec(text); return m && { at: m.index, parts: parts(m).map(Number) }; }).filter(Boolean);
  const first = read.sort((a, b) => a.at - b.at)[0];
  if (!first) return null;
  const [year, month, day] = first.parts;
  return month > 12 || day > 31 ? { year, month: 0, day: 0 } : { year, month, day };
}
const order = (d) => d.year * 10_000 + d.month * 100 + d.day;
// The newest date the policy gives for itself, or null. A date still to come by more than a year is a typing mistake.
export function policyDate(text, now = Date.now()) {
  const next = new Date(now).getUTCFullYear() + 1;
  const dates = [...text.matchAll(LABEL)].map((m) => dateIn(text.slice(m.index + m[0].length, m.index + m[0].length + 45))).filter((d) => d && d.year <= next);
  return dates.sort((a, b) => order(b) - order(a))[0] || null;
}
// The words that give this date, "Last updated: 5 January 2020", as they stand in the text.
export function policyDateLine(text, now = Date.now()) {
  const date = policyDate(text, now);
  if (!date) return null;
  for (const m of text.matchAll(LABEL)) {
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 45);
    const own = dateIn(after);
    if (own && order(own) === order(date)) return { date, line: m[0] + after.slice(0, after.indexOf(String(date.year)) + 4) };
  }
  return null;
}
// Before the DPDP Rules came out on 14 November 2025? null when only "2025" is given.
export function beforeRules({ year, month, day }) {
  if (year !== 2025) return year < 2025;
  if (!month) return null;
  return month < 11 || (month === 11 && day > 0 && day < 14);
}
export const dateText = ({ year, month }) => `${month ? `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][month - 1]} ` : ''}${year}`;
