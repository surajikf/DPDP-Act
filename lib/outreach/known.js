// Which companies on our list the visitor already works with, read from their own website: the logos and names they
// show, and the websites they link to. Nobody wants a cold email sent to their own client.
import { siteKey } from '../db.js';
import { COMPANIES } from './companies.js';

const words = (text) => ` ${String(text || '').replace(/['’]s\b/g, 's').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const NAMES = COMPANIES.map((c) => {
  const name = words(c.name).trim();
  const short = name.replace(/ (India|Group)$/, '');
  // Logos are often called by the company's first word, when that is also its web address (sudarshan-client.png).
  const stem = c.domain.split('.')[0];
  const first = short.split(' ')[0].toLowerCase();
  // A single word such as "Titan" or "Atul" can mean something else, so in running text it is not enough.
  return { id: c.domain, name: ` ${short} `, single: !short.includes(' '), marks: [` ${short.toLowerCase()} `, ` ${short.replace(/ /g, '').toLowerCase()} `, ...(first === stem && stem.length > 5 ? [` ${stem} `] : [])] };
});

// pages: { text, marks, links, clients }. marks are the names of pictures; clients is true for a page about clients.
export function knownClients(pages, host = '') {
  const found = new Set();
  for (const page of pages) {
    const text = words(page.text);
    const marks = words((page.marks || []).join(' | ')).toLowerCase();
    const linked = new Set((page.links || []).map((l) => siteKey(l.href)));
    for (const n of NAMES) {
      if (n.id !== host && (linked.has(n.id) || n.marks.some((m) => marks.includes(m)) || ((page.clients || !n.single) && text.includes(n.name)))) found.add(n.id);
    }
  }
  return [...found];
}
