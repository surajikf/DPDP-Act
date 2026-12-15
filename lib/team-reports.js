// The two reports for the IKF team: a call sheet in plain words for sales, and a technical
// report for whoever fixes the site. Both are built from the same saved check.
import { BRAND, DISCLAIMER } from './brand.js';
import { actionPlan, MANUAL_CHECKS, topGaps } from './checks.js';
import { escapeHtml as e } from './http.js';
import { hostOf } from './mail.js';
import { aboutThem, headingOf, plainDetail } from './plain.js';
import { areaScores, badge, bars, countsText, daysLeft, deadlineHtml, labelRow, pitchOf, plural, renderPdf, shell, table, tag, when, wordList } from './report.js';
import { HOW, OFFER } from './report-notes.js';

// ---------- Sales ----------

function contactBox(lead) {
  if (!lead) {
    return `<div class="box"><b>No contact details.</b> This person checked the website but did not fill in the form. They may not work at the company, so ask who looks after the website before you pitch.</div>`;
  }
  const row = (label, value) => (value ? `<div><span class="muted">${label}</span> <b>${e(value)}</b></div>` : '');
  return `<div class="box wrap">${row('Name', lead.name)}${row('Phone', lead.phone)}${row('Email', lead.email)}
    ${lead.wants_full ? '<p class="fail">Asked for the complete report. Call this lead first.</p>' : ''}
    ${lead.phone ? '' : '<p>No phone number given. Start with an email.</p>'}
    <p class="muted">${lead.marketing ? 'Agreed to receive updates and offers.' : 'Did not agree to updates and offers. Talk only about this report, and do not add them to a mailing list.'}</p></div>`;
}

function objections(result, lead) {
  const { findings } = result;
  const policy = findings.find((f) => f.id === 'policy-exists');
  const missing = findings.filter((f) => f.area === 'Privacy policy' && f.status === 'fail' && f.id !== 'policy-exists' && f.id !== 'policy-linked')
    .sort((a, b) => b.weight - a.weight);
  const list = [];
  if (policy?.status === 'pass' && missing.length) {
    list.push(['“We already have a privacy policy.”', `Yes, and our tool read it. It did not pass ${plural(missing.length, 'point')} the new law asks for, for example: ${headingOf(missing[0]).toLowerCase()}.`]);
  }
  list.push(['“We are too small for this.”', 'The law covers businesses of every size that handle people’s details in digital form. The government can relax some duties for some startups, but a small company should not count on it.']);
  const left = daysLeft();
  list.push(left
    ? ['“There is a lot of time left.”', `There ${left === 1 ? 'is' : 'are'} ${plural(left, 'day')} until 13 May 2027. Changing the wording is quick. Changing tracking tools, training staff and updating contracts takes longer.`]
    : ['“We will look at it later.”', 'The main rules have applied since 13 May 2027, so this is worth fixing now.']);
  list.push(['“Our web team can do it.”', 'Good. We have a technical report they can use. They will still need the right wording for the policy and a way to record who agreed. We can help with that.']);
  list.push(['“How did you get this?”', lead
    ? 'You asked for a report using our free DPDP checker. We looked only at pages anyone can open.'
    : 'Someone checked your website with our free DPDP checker. We looked only at pages anyone can open. We did not log in to anything.']);
  return list;
}

export function salesHtml(result, { lead = null } = {}) {
  const host = hostOf(result.finalUrl);
  const { findings } = result;
  const gaps = topGaps(findings, 3);
  const good = findings.filter((f) => f.status === 'pass').sort((a, b) => b.weight - a.weight).slice(0, 3);
  // Areas with the heaviest open gaps first.
  const areaWeight = {};
  for (const f of findings) {
    if (f.status === 'fail' || f.status === 'review') areaWeight[f.area] = (areaWeight[f.area] || 0) + f.weight * (f.status === 'fail' ? 2 : 1);
  }
  const offers = Object.keys(areaWeight).sort((a, b) => areaWeight[b] - areaWeight[a]).filter((a) => OFFER[a]);
  const first = gaps[0];
  const hello = lead?.name
    ? `Hello ${lead.name}, this is [your name] from ${BRAND.company}. You checked ${host} on our free DPDP tool.`
    : `Hello, this is [your name] from ${BRAND.company}. Someone checked ${host} on our free DPDP tool.`;
  const projected = result.projection?.score;

  return shell(`
  <div class="flag">For the ${e(BRAND.company)} sales team only. Do not send this to the client.</div>
  <h1 class="wrap">Sales call sheet: ${e(host)}</h1>
  <div class="muted wrap">${e(result.finalUrl)} · Checked ${e(when(result.scannedAt))}</div>
  <div class="top">${badge(result)}<div><p><b>${e(result.title || `Score ${result.score} out of 100`)}</b></p><p>${e(result.verdict || '')}</p>
    <p class="muted">${countsText(result)}</p></div></div>
  ${first ? `<div class="say"><b>In short</b><ul><li><b>Main problem:</b> ${e(headingOf(first))}.</li>
    ${OFFER[first.area] ? `<li><b>What to offer first:</b> ${e(OFFER[first.area])}.</li>` : ''}
    <li><b>Goal of the call:</b> Fix a 30-minute meeting with the person who looks after the website.</li></ul></div>` : ''}
  <h2>Who to call</h2>${contactBox(lead)}

  <h2>How to open the call</h2>
  <div class="say">“${e(hello)} It scored ${e(result.score)} out of 100. ${first
    ? `${e(result.verdict || `The first thing to look at is this: ${first.detail}`)} Can I take two minutes to explain what that means for you?`
    : 'The parts we can see from outside look good. Can I ask about the parts we cannot see, like how you store customer details?'}”</div>

  ${gaps.length ? `<h2>${gaps.length === 1 ? 'The main point' : `The ${gaps.length} main points`} to talk about</h2>${gaps.map((g, i) => {
    const [why, ask] = pitchOf(g);
    return `<div class="box"><h3>${tag(g)} ${i + 1}. ${e(headingOf(g))}</h3>
      <p class="wrap"><b>What we found:</b> ${e(aboutThem(plainDetail(g)))}</p><p><b>Why it matters:</b> ${e(why)}</p><p><b>Ask them:</b> “${e(ask)}”</p></div>`;
  }).join('')}
  <p class="muted">${tag({ status: 'fail' })} means something is missing. ${tag({ status: 'review' })} means our tool could not be sure, so ask them.</p>` : ''}

  ${deadlineHtml(findings)}
  ${areaScores(result)}
  ${good.length ? `<div class="keep"><h2>Good things to mention</h2><ul>${good.map((f) => `<li>${e(aboutThem(headingOf(f)))}</li>`).join('')}</ul></div>` : ''}

  <div class="keep"><h2>What ${e(BRAND.company)} can offer</h2>
  <ul>${offers.map((a) => `<li><b>${e(a)}:</b> ${e(OFFER[a])}</li>`).join('')}
    <li><b>Internal review:</b> Check the parts no website check can see, such as customer lists, contracts with suppliers and what to do if data leaks</li></ul>
  ${projected > result.score ? `<p>Fixing only the quick items could take the score from <b>${e(result.score)}</b> to about <b>${e(projected)}</b>.</p>` : ''}</div>

  <h2>If they say…</h2>
  ${objections(result, lead).map(([q, a]) => `<div class="box"><h3>${e(q)}</h3><p>${e(a)}</p></div>`).join('')}

  <div class="keep"><h2>Please avoid saying</h2>
  <ul><li>“You are breaking the law” or “you will be fined”. This check looks only at public pages.</li>
    <li>“We will make you 100% compliant”. Nobody can promise that from a website check.</li>
    <li>Anything that sounds like an official government notice.</li></ul></div>

  <div class="keep"><h2>End the call with a next step</h2>
  <div class="say">“Can we fix a 30-minute call with you and the person who manages your website? We will go through the full list and tell you what to do first.”</div></div>
  ${wordList()}
  <div class="note">${e(DISCLAIMER)}</div>`);
}

// ---------- Technical ----------

const cap = (text = '') => text.charAt(0).toUpperCase() + text.slice(1);
const yes = (value) => (value ? 'Yes' : 'No');

const HEADER_USE = {
  'strict-transport-security': 'Makes browsers always use HTTPS',
  'content-security-policy': 'Limits which scripts can run',
  'x-content-type-options': 'Stops browsers guessing file types',
  'x-frame-options': 'Stops other sites showing yours in a frame',
  'referrer-policy': 'Limits what other sites learn when a link is clicked',
  'permissions-policy': 'Limits use of the camera, microphone and location',
};

function evidenceHtml(result) {
  const ev = result.evidence;
  const facts = result.facts || {};
  if (!ev) {
    return `<p>This check was saved before full evidence was kept. Run the check again for the complete list of hosts, cookies, headers and forms.</p>
      <table><tbody>${labelRow('Trackers before consent', e((facts.trackers || []).join(', ') || 'None seen'))}
      ${labelRow('Tracking cookies', e(facts.trackingCookies ?? 'Not recorded'))}
      ${labelRow('Consent tool', e((facts.consentTools || []).join(', ') || 'None seen'))}
      ${labelRow('Outside companies', e(facts.thirdParties ?? 'Not recorded'))}
      ${labelRow('Forms', e(facts.forms ?? 'Not recorded'))}</tbody></table>`;
  }
  return `
    <h3>Outside servers contacted before any click</h3>
    <p>The page contacted these as soon as it opened. Red ones are known tracking tools and should wait until the visitor agrees.</p>
    ${ev.hosts.length ? table(['Server', 'Requests', 'Tracking tool'], ev.hosts.map((h) => [`<code>${e(h.host)}</code>`, e(h.requests), h.tracker ? `<span class="fail">${e(h.tracker)}</span>` : '']))
    : '<p>None seen.</p>'}
    <h3 class="gap">Cookies set before any click</h3>
    <p>Tracking cookies should be set only after the visitor agrees. “Secure” means the cookie is sent only over HTTPS. “HttpOnly” means scripts on the page cannot read it. “SameSite” limits when other websites can trigger it.</p>
    ${ev.cookies.length ? table(['Name', 'Domain', 'Tracking', 'Secure', 'HttpOnly', 'SameSite', 'Lasts'], ev.cookies.map((c) =>
    [`<code>${e(c.name)}</code>`, e(c.domain), c.tracking ? '<span class="fail">Yes</span>' : '', yes(c.secure), yes(c.httpOnly), e(c.sameSite || 'Not set'),
      c.days === null ? 'Session' : c.days < 1 ? 'Under 1 day' : plural(c.days, 'day')]))
    : '<p>None seen.</p>'}
    <h3 class="gap">Security headers on the home page</h3>
    ${table(['Header', 'What it does', 'Value'], ev.headers.map((h) => [`<code>${e(h.name)}</code>`, e(HEADER_USE[h.name] || ''), h.value ? `<code>${e(h.value)}</code>` : '<span class="review">Missing</span>']))}
    <h3 class="gap">Forms that collect personal data</h3>
    ${ev.forms.length ? table(['Page', 'Personal fields', 'Privacy wording', 'Tick boxes', 'Already ticked', 'Sensitive details'], ev.forms.map((f) =>
    [e(f.page), e(f.personalFields), f.privacyMention ? 'Yes' : '<span class="fail">No</span>', e(f.checkboxes),
      f.preChecked ? `<span class="fail">${e(f.preChecked)}</span>` : '0', e(f.sensitive.join(', ') || 'None')]))
    : '<p>None seen on the pages checked.</p>'}
    <h3 class="gap">Cookie banner</h3>
    <p>${ev.bannerButtons ? `Shown. Buttons: ${e(ev.bannerButtons.join(' · ') || 'none read')}.` : 'Not seen.'}${facts.consentTools?.length ? ` Consent tool: ${e(facts.consentTools.join(', '))}.` : ''}</p>`;
}

function findingHtml(f, n) {
  const how = HOW[f.id];
  return `<div class="finding"><div class="keep"><h3>${tag(f)} ${n}. ${e(headingOf(f))}</h3>
    <div class="muted">${e(cap(f.severity))} priority · ${f.effort === 'quick' ? 'Quick' : 'Larger'} · ${e(f.law)} · <code>${e(f.id)}</code></div>
    <p class="wrap"><b>What we found:</b> ${e(f.detail)}</p>${f.fix ? `<p><b>What to change:</b> ${e(f.fix)}</p>` : ''}</div>
    ${how ? `<p><b>Steps:</b></p><ul>${how.steps.map((s) => `<li>${e(s)}</li>`).join('')}</ul>
      ${how.code ? `<div class="keep"><div class="muted">${e(how.code[0])}</div><pre>${e(how.code[1])}</pre></div>` : ''}
      <p><b>How to test it:</b> ${e(how.verify)}</p>` : ''}</div>`;
}

export function technicalHtml(result) {
  const { findings } = result;
  const plan = actionPlan(findings);
  const open = [...plan.now, ...plan.soon];
  const rest = findings.filter((f) => f.status === 'pass' || f.status === 'na');
  return shell(`
  <h1 class="wrap">Technical DPDP report: ${e(hostOf(result.finalUrl))}</h1>
  <div class="muted">For the developer or IT team who will fix the website</div>
  <div class="top">${badge(result)}<div style="flex:1">${bars(result)}</div></div>
  ${open.length ? `<div class="say"><b>How to use this report</b><ul><li>Work down the fix list from the top. Quick fixes come first, then larger work and things to check.</li>
    <li>Each item then has its own section: what we found, the steps, and how to test it.</li>
    <li>The raw evidence (servers, cookies, headers and forms) is after the fixes.</li>
    <li><b>Fix</b> means it is missing or wrong. <b>Check</b> means our tool could not be sure. <b>Quick</b> is a wording or settings change. <b>Larger</b> needs planning.</li></ul></div>` : ''}
  <table><tbody>
    ${labelRow('Address checked', e(result.finalUrl))}
    ${labelRow('Checked', `${e(when(result.scannedAt))}${result.durationSec ? `, took ${plural(result.durationSec, 'second')}` : ''}`)}
    ${labelRow('Pages read', (result.pagesChecked || []).map((p) => e(p)).join('<br>'))}
    ${result.unloaded?.length ? labelRow('Did not load', e(result.unloaded.join(', '))) : ''}
    ${labelRow('Results', countsText(result))}
    ${result.rulesVersion ? labelRow('Rules version', e(result.rulesVersion)) : ''}
  </tbody></table>

  ${open.length ? `<h2>Fix list</h2>${table(['No.', '', 'Item', 'Priority', 'Work'], open.map((f, i) =>
    [i + 1, tag(f), e(headingOf(f)), e(cap(f.severity)), f.effort === 'quick' ? 'Quick' : 'Larger']))}
  <h2>How to fix each one</h2>${open.map((f, i) => findingHtml(f, i + 1)).join('')}` : ''}

  <h2>Evidence</h2>${evidenceHtml(result)}
  ${rest.length ? `<h2>Already good, or not needed</h2>${table(['', 'Item', 'What we saw'], rest.map((f) =>
    [tag(f), e(headingOf(f)), e(f.detail)]))}` : ''}

  <h2>What this check cannot see</h2><p>These need a review inside the company.</p>
  ${table(['Area', 'What to review', 'Law'], MANUAL_CHECKS.map((m) => [e(m.title), e(m.detail), e(m.law)]))}
  <div class="keep"><h2>How the check works</h2>
  <p>A real browser opens the home page and records every request and cookie before anything is clicked. It then reads up to four linked pages: privacy policy, contact, cookie policy and data requests. It does not submit forms, log in or accept cookies, so tools that load later are not listed.</p></div>
  <div class="note">${e(DISCLAIMER)} Code samples are starting points. Test them before going live. Section and Rule references are a guide for your legal adviser.</div>`);
}

export const salesPdf = (result, options) => renderPdf(salesHtml(result, options), `Sales call sheet · ${hostOf(result.finalUrl)} · For the IKF team only`);
export const technicalPdf = (result) => renderPdf(technicalHtml(result), `Technical report · ${hostOf(result.finalUrl)}`);
