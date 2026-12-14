import fs from 'node:fs';
import path from 'node:path';
import { BRAND, DISCLAIMER } from './brand.js';
import { escapeHtml as e } from './http.js';
import { newContext } from './browser.js';
import { freeReport, gradeOf, MANUAL_CHECKS } from './checks.js';

const LABEL = { pass: 'Pass', fail: 'Fail', review: 'Needs review', na: 'Not applicable' };
// Inlined because the PDF is rendered offline.
let logo;
const logoSvg = () => (logo ??= fs.readFileSync(path.join(process.cwd(), 'public', 'ikf-logo.svg'), 'utf8')
  .replace(/<\?xml[^>]*>/, '').replace('<svg ', '<svg class="logo" '));

const COLOUR = { A: '#16a34a', B: '#65a30d', C: '#d99a06', D: '#ea6a0c', F: '#dc2626' };

export function reportHtml(result, { full = false } = {}) {
  const grade = result.grade || gradeOf(result.score);
  const free = freeReport(result.findings, full ? Infinity : undefined);
  const areas = [...new Set(result.findings.map((f) => f.area))];
  const list = (items) => `<ol>${items.map((f) => `<li><b>${e(f.title)}.</b> ${e(f.fix)}${f.law ? ` <span class="meta">(${e(f.law)})</span>` : ''}</li>`).join('')}</ol>`;

  return `<!doctype html><meta charset="utf-8"><style>
    body{font:11.5px/1.5 Arial,sans-serif;color:#25242a}
    .brand{display:flex;justify-content:space-between;align-items:center;border-bottom:4px solid #17008a;padding-bottom:10px;margin-bottom:14px}
    .logo{height:44px;width:auto}.brand-right{text-align:right;color:#5c5a6e;font-size:10.5px}
    h1{font-size:22px;margin:0;color:#17008a}h2{font-size:15px;color:#17008a;border-bottom:2px solid #8100ba;padding-bottom:3px;margin:22px 0 8px;break-after:avoid}
    h3{font-size:12.5px;margin:12px 0 4px}
    .top{display:flex;gap:20px;align-items:center;margin:14px 0}
    .grade{width:86px;height:86px;border-radius:50%;border:8px solid ${COLOUR[grade]};display:flex;flex-direction:column;align-items:center;justify-content:center}
    .grade b{font-size:34px;line-height:1}.grade span{font-size:10px;color:#5a6478}
    .pill{display:inline-block;background:#f0eff9;border-radius:9px;padding:1px 8px;margin:2px 4px 2px 0}
    .bar{display:flex;align-items:center;gap:8px;margin:3px 0}.bar span{width:170px}.track{flex:1;height:8px;background:#e8ecf4;border-radius:4px}
    .fill{height:8px;border-radius:4px}
    .item{margin:7px 0;padding-left:8px;border-left:3px solid #e1e6ef;break-inside:avoid}
    .item.fail{border-color:#b42318}.item.review{border-color:#e2b23c}.item.pass{border-color:#7fd0a0}
    .tag{font-weight:700}.pass{color:#157a3c}.fail{color:#b42318}.review{color:#8a5a00}.na{color:#6b7280}
    .meta{color:#5c5a6e;font-size:10.5px}.help{background:#f0eff9;border-left:4px solid #fecb1a;padding:8px 10px}.exposure{background:#fff4f2;border-left:3px solid #b42318;padding:6px 8px}
    ol{padding-left:18px;margin:4px 0}li{margin:3px 0}
    .note{color:#5a6478;font-size:10px;margin-top:20px}
    .locked-box{background:#f0eff9;border:1px dashed #8100ba;border-radius:6px;padding:8px 10px;margin-top:10px}.locked-box ul{margin:4px 0;columns:2}
  </style>
  <div class="brand">${logoSvg()}<div class="brand-right"><b>${e(BRAND.legalName)}</b><br>${e(BRAND.website.replace('https://', ''))} · ${e(BRAND.contactPhone)}</div></div>
  <h1>DPDP Readiness Report</h1>
  <div>${e(result.finalUrl)} · Checked on ${e(new Date(result.scannedAt).toLocaleDateString('en-IN', { dateStyle: 'long', timeZone: 'Asia/Kolkata' }))}</div>
  <div class="top">
    <div class="grade"><b>${e(grade)}</b><span>${e(result.score)} / 100</span></div>
    <div>
      ${result.risk ? `<span class="pill">${e(result.risk)} risk</span><span class="pill">Confidence: ${e(result.confidence)}</span>` : ''}
      ${result.counts ? `<div>${result.counts.fail} failed, ${result.counts.review} to review, ${result.counts.pass} passed</div>` : ''}
    </div>
  </div>
  ${result.exposure ? `<div class="exposure"><b>Highest penalty band for the gaps found:</b> ${e(result.exposure.replace(':', ' for'))}.</div>` : ''}
  ${(result.areas || []).map((a) => `<div class="bar"><span>${e(a.name)}</span><div class="track"><div class="fill" style="width:${Math.max(3, a.score)}%;background:${COLOUR[gradeOf(a.score)]}"></div></div><b>${e(a.score)}</b></div>`).join('')}

  <h2>${full ? `Your fix plan: all ${free.shown.length} fixes` : `Your top ${free.shown.length} fixes`}</h2>
  ${list(free.shown)}
  ${full ? `<h2>Internal audit checklist</h2><ol>${MANUAL_CHECKS.map((m) => `<li><b>${e(m.title)}:</b> ${e(m.detail)} <span class="meta">(${e(m.law)} · ${e(m.penalty)})</span></li>`).join('')}</ol>` : ''}
  ${free.locked.length ? `<div class="locked-box"><b>${free.locked.length} more fix${free.locked.length === 1 ? '' : 'es'} are in your complete report${free.lockedCritical ? `, including ${free.lockedCritical} critical or high-severity` : ''}:</b>
    <ul>${free.locked.map((f) => `<li>${e(f.title)}</li>`).join('')}</ul>
    The complete report adds step-by-step fixes, a roadmap to 13 May 2027 and a ${free.manual.length}-point internal audit (${e(free.manual.map((m) => m.title).join(', '))}).<br>
    <b>Contact ${e(BRAND.company)} for your complete report: ${e(BRAND.contactEmail)} · ${e(BRAND.contactPhone)}</b></div>` : ''}

  ${areas.map((area) => `<h2>${e(area)}</h2>${free.findings.filter((f) => f.area === area).map((f) => `
    <div class="item ${e(f.status)}"><span class="tag ${e(f.status)}">${LABEL[f.status]}</span> &nbsp;<b>${e(f.title)}</b><br>${e(f.detail)}
    ${f.fix ? `<br><i>What to do:</i> ${e(f.fix)}` : f.locked ? '<br><i>What to do:</i> <span class="meta">step-by-step fix in your complete report</span>' : ''}
    ${f.law && f.fix ? `<br><span class="meta">${e(f.law)}${f.penalty ? ` · ${e(f.penalty)}` : ''}</span>` : ''}</div>`).join('')}`).join('')}

  <h2>Pages checked</h2>${result.pagesChecked.map((p) => `<div>${e(p)}</div>`).join('')}
  ${result.unloaded?.length ? `<div class="meta">Did not load in time: ${e(result.unloaded.join(', '))} page.</div>` : ''}
  <h2>Need help fixing these?</h2>
  <div class="help">${e(BRAND.company)} can update your policy, consent and forms, and run the internal audit before 13 May 2027.<br>${e(BRAND.contactEmail)} · ${e(BRAND.contactPhone)}</div>
  <div class="note">${e(DISCLAIMER)} Section and Rule references are a guide for your legal adviser. Penalty bands are the maximums in the Schedule to the Act, not an estimate of any fine.</div>`;
}

export async function reportPdf(result, options = {}) {
  const context = await newContext({ javaScriptEnabled: false, offline: true });
  try {
    const page = await context.newPage();
    await page.setContent(reportHtml(result, options));
    return await page.pdf({ format: 'A4', printBackground: true, margin: { top: '14mm', bottom: '14mm', left: '14mm', right: '14mm' } });
  } finally {
    await context.close();
  }
}
