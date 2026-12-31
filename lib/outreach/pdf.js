// The proposal as a PDF: the plan first, then the people and the emails. Email addresses stay hidden here too.
import fs from 'node:fs';
import path from 'node:path';
import { BRAND } from '../brand.js';
import { escapeHtml as e } from '../http.js';
import { fontFaces } from '../report-style.js';
import { number } from './campaign.js';

let logo;
const ikf = () => (logo ??= `data:image/svg+xml;base64,${fs.readFileSync(path.join(process.cwd(), 'public', 'ikf-logo.svg')).toString('base64')}`);
const mark = (text) => `"${String(text).replace(/[\\"<\r\n]/g, ' ')}"`;
const FOOT = 'border-top:1px solid #dcdde2;padding-top:7px;vertical-align:top;font:12px/1.45 Inter,Arial,sans-serif;color:#4a5266';
const css = () => `${fontFaces()}
  @page{size:A4;margin:44px 52px 58px;@bottom-left{content:${mark(`${BRAND.legalName} · ${BRAND.contactPhone} · ${BRAND.contactEmail}`)};width:80%;text-align:left;${FOOT}}@bottom-right{content:"Page " counter(page) " of " counter(pages);width:20%;text-align:right;${FOOT}}}
  *{box-sizing:border-box;margin:0;padding:0}body{font:14px/1.55 Inter,Arial,sans-serif;color:#14213d;overflow-wrap:break-word}
  header{display:flex;justify-content:space-between;align-items:center;padding-bottom:16px;border-bottom:3px solid #17008a;color:#4a5266}header img{height:50px}
  h1,h2,h3,.big{font-family:"Space Grotesk",Inter,sans-serif;line-height:1.2;break-after:avoid}h1{font-size:32px;margin:30px 0 6px}h2{font-size:21px;margin:28px 0 10px;color:#17008a}h3{font-size:16px}
  .soft{color:#4a5266}.small{font-size:12.5px}
  .facts{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin:22px 0 0}.facts div{background:#f1effb;border-radius:10px;padding:14px 16px}.facts span{display:block;font-size:12.5px;color:#4a5266}.big{font-size:22px;font-weight:700}
  ol,ul{padding-left:20px}li{margin:5px 0}
  table{width:100%;border-collapse:collapse}th{font-size:12.5px;text-align:left;color:#4a5266;font-weight:400}th,td{padding:8px 10px 8px 0;border-bottom:1px solid #dcdde2;vertical-align:top}tr{break-inside:avoid}
  .mail{border:1px solid #dcdde2;border-radius:10px;margin:0 0 12px;break-inside:avoid;overflow:hidden;font-size:13px;line-height:1.42}.mail .top{background:#f6f6f9;padding:8px 16px;border-bottom:1px solid #dcdde2}.mail pre{font:inherit;white-space:pre-wrap;padding:10px 16px}.later{break-inside:avoid}.later p{padding:9px 16px}.later p+p{border-top:1px solid #dcdde2}
  .new{break-before:page;margin-top:0}.call{background:#17008a;color:#fff;border-radius:12px;padding:18px 22px;margin-top:24px;break-inside:avoid}.call h3{margin-bottom:4px}`;
const hiddenMail = (domain) => `••••••••@${e(domain)}`;
const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] || '');

export function proposalHtml(c, created) {
  const who = (p) => (p.first ? `<b>${e(p.name || p.first)}</b>` : '<span class="soft">Name to be confirmed</span>');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Cold email proposal for ${e(c.company)}</title><style>${css()}</style></head><body>
  <header><img src="${ikf()}" alt="${e(BRAND.company)}"><span>${new Date(created).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })}</span></header>
  <h1>Cold email campaign for ${e(c.company)}</h1><p class="soft">${e(c.host)}</p>
  <div class="facts"><div><span>Country</span><p class="big">${e(c.country)}</p></div><div><span>Emails a month</span><p class="big">${number(c.emails)}</p></div></div>
  <h2>What you want to sell</h2><p>${e(c.offer.charAt(0).toUpperCase() + c.offer.slice(1))}</p>
  <h2>Who we will write to</h2><p>${e(and(c.roles))}${c.buyers.length ? ` at companies in these fields: ${e(and(c.buyers))}` : ''}.${c.country === 'India' ? '' : ` The companies shown here are in India. We will prepare a similar list for ${e(c.country)}.`}</p>
  <h2>What we will do</h2><ol><li>Prepare the list of companies and people</li><li>Check every email address before sending</li><li>Write the first email and two follow-ups for your approval</li><li>Send the emails and pass every reply to you</li></ol>
  <div class="call"><h3>To start, call ${e(BRAND.contactPhone)}</h3><p>Or write to ${e(BRAND.contactEmail)}. We will agree the final list, the emails and the start date with you.</p></div>
  <p class="small soft" style="margin-top:14px">The number of replies cannot be promised.</p>
  <h2 class="new">The people we would write to</h2>
  <table><thead><tr><th>Name</th><th>Job title</th><th>Company</th><th>Email</th></tr></thead><tbody>${c.people.map((p) => `<tr><td>${who(p)}</td><td>${e(p.title)}</td><td>${e(p.company.name)}, ${e(p.company.city)}</td><td>${hiddenMail(p.domain)}</td></tr>`).join('')}</tbody></table>
  <p class="small soft" style="margin-top:10px">Names come from each company’s own website. We confirm each person and email address before a campaign starts.</p>
  <h2>What we would send them</h2>${c.samples.map((m) => { const p = c.people[m.who]; return `<div class="mail"><div class="top"><span class="soft">To ${e(p.name || p.first || p.title)}, ${e(p.company.name)}</span><br><b>${e(m.subject)}</b></div><pre>${e(m.body)}</pre></div>`; }).join('')}
  <div class="later"><h2>If they do not reply</h2><div class="mail">${c.followUps.map((f) => `<p><b>${e(f.day)}</b><br>${e(f.text)}</p>`).join('')}</div></div>
  </body></html>`;
}

export async function proposalPdf(campaign, created) {
  const { newContext } = await import('../browser.js'); // loaded only when a PDF is made
  const context = await newContext({ javaScriptEnabled: false, offline: true });
  try {
    const page = await context.newPage();
    await page.setContent(proposalHtml(campaign, created));
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    return await page.pdf({ preferCSSPageSize: true, printBackground: true });
  } finally { await context.close(); }
}
