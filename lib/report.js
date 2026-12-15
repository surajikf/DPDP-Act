// The complete report that IKF sends to a client, and the look shared by all the PDFs.
import fs from 'node:fs';
import path from 'node:path';
import { BRAND, DISCLAIMER } from './brand.js';
import { MANUAL_CHECKS, topGaps } from './checks.js';
import { istText } from './dates.js';
import { escapeHtml as e } from './http.js';
import { hostOf } from './mail.js';
import { headingOf, plainDetail, TAG, WORDS } from './plain.js';
import { PITCH, PITCH_AREA } from './report-notes.js';
import { finesHtml, glance, growthHtml, hero, insideHtml, timelineHtml, VISUAL_CSS, visitHtml } from './visuals.js';

export const when = (iso) => (istText(iso) ? `${istText(iso)} IST` : 'Date not recorded');
// Score colours, for the admin.
export const COLOUR = { A: '#16a34a', B: '#65a30d', C: '#d99a06', D: '#ea6a0c', F: '#dc2626' };

// Inlined because the PDF is rendered offline.
let logo;
export const logoSvg = () => (logo ??= fs.readFileSync(path.join(process.cwd(), 'public', 'ikf-logo.svg'), 'utf8')
  .replace(/<\?xml[^>]*>/, '').replace('<svg ', '<svg class="logo" '));

const CSS = `
  *{box-sizing:border-box}body{font:12px/1.55 Arial,"Open Sans",sans-serif;color:#25242a;margin:0}
  .brand{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #17008a;padding-bottom:10px;margin-bottom:16px}
  .logo{height:40px;width:auto}.right{text-align:right;color:#5c5a6e;font-size:10.5px}
  h1{font-size:23px;line-height:1.25;margin:0;color:#17008a}h2{font-size:15.5px;color:#17008a;margin:22px 0 7px;break-after:avoid}
  h3{font-size:13px;margin:0 0 3px;break-after:avoid}p{margin:4px 0}.gap{margin-top:14px}
  .muted{color:#5c5a6e;font-size:10.5px}.wrap{overflow-wrap:anywhere}
  .flag{background:#fff6d6;border:1px solid #eccb4e;border-radius:6px;padding:6px 10px;margin:0 0 12px;font-weight:700}
  .box{border:1px solid #dcd9ec;border-radius:8px;padding:10px 12px;margin:8px 0;break-inside:avoid}
  .say{background:#f3f1fc;border-radius:8px;padding:10px 13px;margin:7px 0;break-inside:avoid}
  ul{margin:4px 0;padding-left:17px}li{margin:3px 0}
  table{border-collapse:collapse;width:100%;margin:6px 0;font-size:11px}th,td{border-bottom:1px solid #e1deee;padding:5px 7px 5px 0;text-align:left;vertical-align:top;overflow-wrap:anywhere}
  th{color:#5c5a6e;border-bottom:1.5px solid #b9b4d8;overflow-wrap:normal}thead{display:table-header-group}tr{break-inside:avoid}.label{width:150px;color:#5c5a6e}
  .tag{display:inline-block;min-width:44px;text-align:center;border-radius:4px;padding:0 7px;font-size:10.5px;line-height:17px;font-weight:700;margin-right:5px;white-space:nowrap}
  .tag.fail{background:#fdeae8;color:#a3190e}.tag.review{background:#fff2cc;color:#6f4900}.tag.pass{background:#e1f4e8;color:#11602f}.tag.na{background:#eeedf2;color:#5c5a6e}
  .fail{color:#b42318;font-weight:700}.review{color:#8a5a00;font-weight:700}
  code,pre{font:10.5px/1.45 Consolas,"Liberation Mono",monospace}pre{background:#f6f5fb;border:1px solid #e1deee;border-radius:5px;padding:7px 9px;margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere;break-inside:avoid}
  .finding{border-top:1px solid #dcd9ec;padding:11px 0 5px}.finding li{break-inside:avoid}.keep{break-inside:avoid}
  .note{color:#5c5a6e;font-size:10px;margin-top:20px;border-top:1px solid #e1deee;padding-top:8px}${VISUAL_CSS}`;

export const shell = (body) => `<!doctype html><html lang="en"><meta charset="utf-8"><style>${CSS}</style>
  <div class="brand">${logoSvg()}<div class="right"><b>${e(BRAND.legalName)}</b><br>${e(BRAND.website.replace('https://', ''))} · ${e(BRAND.contactPhone)}</div></div>${body}</html>`;
export const tag = (f) => `<span class="tag ${e(f.status)}">${TAG[f.status]}</span>`;
export const table = (heads, rows) => `<table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
export const labelRow = (label, value) => `<tr><td class="label">${label}</td><td>${value}</td></tr>`;
export const wordList = () => `<div class="keep"><h2>Words in this report</h2><table><tbody>${WORDS.map(([word, text]) => labelRow(`<b>${e(word)}</b>`, e(text))).join('')}</tbody></table></div>`;
export const pitchOf = (f) => PITCH[f.id] || PITCH_AREA[f.area] || ['This is something the new law asks for.', 'Who looks after this today?'];

export function reportHtml(result) {
  const { findings } = result;
  const open = topGaps(findings, findings.length);
  const first = open.slice(0, 3);
  const later = open.slice(3);
  const good = findings.filter((f) => f.status === 'pass');
  return shell(`
  <h1 class="wrap">Your DPDP website report</h1>
  <div class="muted wrap">${e(result.finalUrl)} · Checked ${e(when(result.scannedAt))}</div>
  ${hero(result)}
  <p>The DPDP Act is India’s law on how companies must handle people’s personal details. We opened your website the way any visitor would and compared it with the law.</p>
  ${glance(result)}
  ${visitHtml(result)}
  ${growthHtml(result)}

  ${first.length ? `<h2>${first.length === 1 ? 'Start with this' : `Start with these ${first.length}`}</h2>${first.map((f, i) => `<div class="box wrap"><h3>${tag(f)} ${i + 1}. ${e(headingOf(f))}</h3>
    <p><b>What we found:</b> ${e(plainDetail(f))}</p><p><b>Why it matters:</b> ${e(pitchOf(f)[0])}</p>${f.fix ? `<p><b>What to do:</b> ${e(f.fix)}</p>` : ''}</div>`).join('')}`
    : '<h2>Nothing to fix</h2><p>Everything we can check from outside looks good. The list of things to check inside your company is below.</p>'}
  ${timelineHtml()}
  ${finesHtml(findings)}

  ${later.length ? `<h2>Then do these</h2>${table(['', 'What we found', 'What to do'], later.map((f) =>
    [tag(f), `<b>${e(headingOf(f))}</b>${f.status === 'review' ? `<br>${e(plainDetail(f))}` : ''}`, e(f.fix)]))}` : ''}
  ${good.length ? `<div class="keep"><h2>Already good</h2><ul>${good.map((f) => `<li>${e(headingOf(f))}</li>`).join('')}</ul></div>` : ''}

  <h2>What to check inside your company</h2><p>A website check cannot see these. The law covers them too.</p>
  ${insideHtml(MANUAL_CHECKS)}

  <div class="keep"><h2>Need help?</h2><div class="say">${e(BRAND.company)} can update your policy, cookie banner and forms, and check the parts inside your company.<br><b>${e(BRAND.contactEmail)} · ${e(BRAND.contactPhone)}</b></div></div>
  ${wordList()}

  ${open.length ? `<h2>For your legal adviser</h2><p class="muted">The part of the law behind each point.</p>${table(['Point', 'Act or Rules'], open.map((f) => [e(headingOf(f)), e(f.law)]))}` : ''}
  <div class="keep"><h2>Pages we looked at</h2><div class="wrap">${(result.pagesChecked || []).map((p) => `<div>${e(p)}</div>`).join('')}</div>
  ${result.unloaded?.length ? `<p class="muted">Did not open in time: ${e(result.unloaded.join(', '))} page.</p>` : ''}</div>
  <div class="note">${e(DISCLAIMER)} The parts of the law named here are a guide for your legal adviser.</div>`);
}

export const reportPdf = (result) => renderPdf(reportHtml(result), `DPDP report · ${hostOf(result.finalUrl)}`);

export async function renderPdf(html, footer = '') {
  // Loaded only when a PDF is made. The admin uses this file for its logo and wording, and on
  // Vercel its function does not carry the browser, so loading it at the top breaks the admin.
  const { newContext } = await import('./browser.js');
  const context = await newContext({ javaScriptEnabled: false, offline: true });
  try {
    const page = await context.newPage();
    await page.setContent(html);
    return await page.pdf({ format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
      footerTemplate: `<div style="width:100%;padding:0 14mm;font:8px Arial,sans-serif;color:#5c5a6e;display:flex;justify-content:space-between"><span>${e(footer)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
      margin: { top: '14mm', bottom: '16mm', left: '14mm', right: '14mm' } });
  } finally {
    await context.close();
  }
}
