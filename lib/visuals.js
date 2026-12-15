// The charts in the PDFs. Plain HTML and SVG drawn from the saved check: nothing is estimated
// except where the words say so. Older saved checks may lack some facts, so each chart leaves
// itself out when it has nothing to show.
import { AREAS, PENALTY, scoreOf } from './checks.js';
import { escapeHtml as e } from './http.js';
import { TAG } from './plain.js';

const DEADLINE = Date.parse('2027-05-13T00:00:00+05:30');
const DAY = 86_400_000;
const dateText = (t) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const WORK_WEEKS = [6, 10]; // how long fixing a website usually takes
export const daysLeft = () => Math.max(0, Math.ceil((DEADLINE - Date.now()) / DAY));
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Told apart by colour-blind readers too, and every mark also carries a sign.
export const VISUAL_CSS = `
  .hero{display:flex;align-items:center;gap:24px;background:#17008a;color:#fff;border-radius:12px;padding:18px 24px;margin:14px 0;break-inside:avoid}
  .hero svg{flex:none;width:168px;height:104px}.hero h2{color:#fff;font-size:20px;margin:0 0 4px}.hero p{margin:0;font-size:12.5px}
  .tally{display:flex;gap:22px;margin-top:11px}.tally div{display:flex;align-items:center;gap:7px}.tally b{font-size:19px;line-height:1}
  .m{display:inline-grid;place-items:center;flex:none;width:18px;height:18px;border-radius:4px}.m svg{width:12px;height:12px;fill:none;stroke:#fff;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
  .m.fail{background:#a3190e}.m.review{background:#cf8f00}.m.pass{background:#0f9d76}
  .key{display:grid;gap:4px;margin:8px 0 14px;font-size:11px}.key div{display:flex;align-items:center;gap:7px}
  .glance{margin-top:6px}.glance>div{display:flex;align-items:center;gap:10px;border-top:1px solid #e9e7f4;padding:7px 0}
  .glance .name{flex:none;width:138px;font-weight:700}.glance .marks{flex:1;display:flex;flex-wrap:wrap;gap:3px}.glance .score{flex:none;width:62px;text-align:right;color:#5c5a6e;font-size:10.5px}.glance .score b{font-size:15px;color:#25242a}
  .visit{display:grid;grid-template-columns:128px 22px 1fr;align-items:center;border:1px solid #dcd9ec;border-radius:10px;padding:13px 14px}
  .visit .who{text-align:center;font-size:11px}.visit .who svg{width:38px;height:38px;display:block;margin:0 auto 4px;fill:none;stroke:#17008a;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
  .visit .arrow{width:18px;height:18px;fill:none;stroke:#8a84b5;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  .tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.tiles div{background:#f3f1fc;border-radius:8px;padding:8px 11px;font-size:11px;line-height:1.35}.tiles b{display:block;font-size:23px;line-height:1.15;color:#17008a}
  .chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}.chips span{border:1px solid #c9c4e6;border-radius:99px;padding:1px 9px;font-size:10.5px}
  .grow{display:flex;gap:2px;margin:9px 0 7px}.grow div{height:26px;border-radius:4px;padding-left:8px;font-weight:700;line-height:26px;white-space:nowrap}
  .now{background:#17008a;color:#fff}.quick{background:#7460cf;color:#fff}.rest{background:#e4e0f5;color:#25242a}
  .steps3{display:flex;flex-wrap:wrap;gap:4px 22px;font-size:11px}.steps3 div{display:flex;align-items:center;gap:6px}.steps3 i{width:11px;height:11px;border-radius:3px}
  .line{display:flex;gap:2px;margin:10px 0 5px}.line div{height:12px;border-radius:3px}.dates{position:relative;height:33px;font-size:11px;line-height:1.35}.dates div{position:absolute;top:0}.dates b{display:block}
  .fines>div{display:grid;grid-template-columns:200px 1fr;align-items:center;gap:10px;margin:7px 0}.fines .f{display:flex;align-items:center;gap:8px;font-weight:700;white-space:nowrap}.fines i{height:14px;border-radius:0 4px 4px 0;background:#d3cfe4}.fines .on i{background:#17008a}.fines small{font-size:10.5px;color:#5c5a6e;display:block}
  .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin-top:8px}.cards div{border:1px solid #dcd9ec;border-radius:8px;padding:10px 11px;font-size:11px;line-height:1.45;break-inside:avoid}.cards svg{width:22px;height:22px;fill:none;stroke:#17008a;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.cards b{display:block;font-size:12px;margin:2px 0}
  .grid td{vertical-align:middle;width:41%}.grid td:first-child{width:18%;font-weight:700}.nums{display:flex;flex-wrap:wrap;gap:4px}.nums span{display:grid;place-items:center;min-width:21px;height:21px;border-radius:4px;background:#17008a;color:#fff;font-size:10.5px;font-weight:700}
  .req{display:flex;align-items:center;gap:6px}.req i{height:9px;border-radius:0 3px 3px 0;background:#17008a}`;

const SIGN = { fail: 'M6 6l12 12M18 6L6 18', review: 'M8 8.5a4 4 0 1 1 5.6 3.7c-1 .5-1.6 1.1-1.6 2.3M12 19v.1', pass: 'M5 12.5l4.5 4.5L19 7' };
const mark = (status) => `<span class="m ${status}"><svg viewBox="0 0 24 24"><path d="${SIGN[status]}"/></svg></span>`;
const ORDER = ['fail', 'review', 'pass'];
const countOf = (findings, status) => findings.filter((f) => f.status === status).length;

// The score on a dial, the verdict and the three counts.
export function hero(r) {
  const counts = ORDER.map((s) => `<div>${mark(s)}<b>${countOf(r.findings, s)}</b><span>${{ fail: 'to fix', review: 'to check', pass: 'good' }[s]}</span></div>`).join('');
  const score = Math.min(100, Math.max(0, Number(r.score) || 0));
  return `<div class="hero"><svg viewBox="0 0 168 104" role="img" aria-label="Score ${score} out of 100">
    <path d="M14 88a70 70 0 0 1 140 0" fill="none" stroke="#4b3aa8" stroke-width="13" stroke-linecap="round"/>
    ${score ? `<path d="M14 88a70 70 0 0 1 140 0" fill="none" stroke="#fecb1a" stroke-width="13" stroke-linecap="round" pathLength="100" stroke-dasharray="${score} 200"/>` : ''}
    <text x="84" y="80" text-anchor="middle" fill="#fff" font-size="40" font-weight="700">${score}</text><text x="84" y="98" text-anchor="middle" fill="#fff" font-size="11">out of 100</text></svg>
    <div><h2>${e(r.title || `Score ${score} out of 100`)}</h2><p>${e(r.verdict || '')}</p><div class="tally">${counts}</div></div></div>`;
}

// One mark for each check, grouped by part, with the score of the part.
export function glance(r) {
  const names = [...new Set([...AREAS, ...r.findings.map((f) => f.area)])];
  const rows = names.map((name) => {
    const items = r.findings.filter((f) => f.area === name && ORDER.includes(f.status)).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
    return items.length ? `<div><span class="name">${e(name)}</span><span class="marks">${items.map((f) => mark(f.status)).join('')}</span><span class="score"><b>${scoreOf(items)}</b> / 100</span></div>` : '';
  }).join('');
  return `<div class="keep"><h2>Every check at a glance</h2><p class="muted">Each square is one thing we checked. The score of each part is on the right, and bigger problems count more.</p><div class="glance">${rows}</div>
    <div class="key"><div>${mark('fail')}<span><b>${TAG.fail}:</b> something is missing or does not match the law.</span></div><div>${mark('review')}<span><b>${TAG.review}:</b> we could not be sure. Someone should look.</span></div><div>${mark('pass')}<span><b>${TAG.pass}:</b> this looked fine from outside.</span></div></div></div>`;
}

// What a visitor's browser did before they agreed to anything.
export function visitHtml(r, whose = 'your') {
  const f = r.facts;
  if (!f || !Array.isArray(f.trackers)) return '';
  const tiles = [[f.trackers.length, f.trackers.length === 1 ? 'tracking tool starts' : 'tracking tools start'], [f.trackingCookies, f.trackingCookies === 1 ? 'tracking cookie is saved' : 'tracking cookies are saved'], [f.thirdParties, f.thirdParties === 1 ? 'outside company is contacted' : 'outside companies are contacted']]
    .filter(([n]) => Number.isFinite(n));
  return `<div class="keep"><h2>What happens when someone opens ${whose} website</h2><p class="muted">This is what we saw before the visitor clicked or agreed to anything.</p>
    <div class="visit"><div class="who"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.700-6 7.500-6s6.700 2 7.500 6"/></svg>One visitor opens the home page</div>
    <svg class="arrow" viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg>
    <div><div class="tiles">${tiles.map(([n, text]) => `<div><b>${e(n)}</b>${text}</div>`).join('')}</div>${f.trackers.length ? `<div class="chips">${f.trackers.map((t) => `<span>${e(t)}</span>`).join('')}</div>` : ''}</div></div></div>`;
}

// The score now, after the quick fixes, and after everything.
export function growthHtml(r) {
  const now = Number(r.score);
  const then = Math.max(now, Number(r.projection?.score) || now);
  if (!Number.isFinite(now) || now >= 100) return '';
  const quick = r.projection?.quickWins || 0;
  const part = (cls, size, text) => (size > 0 ? `<div class="${cls}" style="width:${size}%">${size >= 7 ? text : ''}</div>` : '');
  return `<div class="keep"><h2>How the score can grow</h2><div class="grow">${part('now', now, now)}${part('quick', then - now, `+${then - now}`)}${part('rest', 100 - then, `+${100 - then}`)}</div>
    <div class="steps3"><div><i class="now"></i><span>Score now: <b>${now}</b></span></div>${then > now ? `<div><i class="quick"></i><span>After ${quick ? plural(quick, 'quick fix').replace('fixs', 'fixes') : 'the quick fixes'}: about <b>${then}</b></span></div>` : ''}<div><i class="rest"></i><span>After ${then > now ? 'the larger work and the points to check' : 'everything is fixed and checked'}: up to <b>100</b></span></div></div></div>`;
}

// Today, the latest sensible start and the deadline.
export function timelineHtml() {
  const left = daysLeft();
  if (!left) return '<div class="keep"><h2>The deadline</h2><p>The main rules have applied since 13 May 2027, so this work is due now.</p></div>';
  const work = WORK_WEEKS[1] * 7;
  const free = Math.max(0, left - work);
  const at = (free / left) * 100;
  const soon = at < 22; // too close to today for a label of its own
  return `<div class="keep"><h2>${plural(left, 'day')} left to get ready</h2><p class="muted">Fixing a website usually takes ${WORK_WEEKS[0]} to ${WORK_WEEKS[1]} weeks.</p>
    <div class="line">${free ? `<div class="rest" style="width:${at}%"></div>` : ''}<div class="now" style="width:${100 - at}%"></div></div>
    <div class="dates"><div><b>${dateText(Date.now())}</b>${soon ? 'Today. Start now' : 'Today'}</div>${soon ? '' : `<div style="left:${Math.min(at, 70)}%"><b>${dateText(DEADLINE - work * DAY)}</b>Start by this date</div>`}<div style="right:0;text-align:right"><b>${dateText(DEADLINE)}</b>The main rules apply</div></div></div>`;
}

// The highest fines in the Act, with the ones that cover a problem we found picked out.
export function finesHtml(findings) {
  const has = (status, crore) => findings.some((f) => f.status === status && f.penaltyCrore === crore);
  const rows = Object.values(PENALTY).sort((a, b) => b.crore - a.crore).map((p) => {
    const on = has('fail', p.crore);
    const name = p.label.split(': for ')[1];
    return `<div class="${on ? 'on' : ''}"><span>${e(name[0].toUpperCase() + name.slice(1))}<small>${on ? '<b>Covers problems we found</b>' : has('review', p.crore) ? 'Only points to check here' : 'We found no problem here'}</small></span><span class="f"><i style="width:${(p.crore / 250) * 72}%"></i>₹${p.crore} crore</span></div>`;
  }).join('');
  return `<div class="keep"><h2>The highest fines in the law</h2><div class="fines">${rows}</div><p class="muted">These are the maximum the law allows, not what a company will have to pay.</p></div>`;
}

const ICONS = ['M12 4l9 16H3zM12 10v4.500M12 17.300v.1', 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h4', 'M4 6.500c0-1.700 3.600-3 8-3s8 1.300 8 3-3.600 3-8 3-8-1.300-8-3zM4 6.500v11c0 1.700 3.600 3 8 3s8-1.300 8-3v-11M4 12c0 1.700 3.600 3 8 3s8-1.300 8-3', 'M5 4h14v16H5zM8.500 12.500l2.500 2.500 4.500-5', 'M8 3h8v18H8zM11 18h2'];
export const insideHtml = (checks) => `<div class="cards">${checks.map((m, i) => `<div><svg viewBox="0 0 24 24"><path d="${ICONS[i] || ICONS[4]}"/></svg><b>${e(m.title)}</b>${e(m.detail)}</div>`).join('')}</div>`;

// For developers: the numbers of the fix list, by priority and size of the work.
export function workGrid(open) {
  const nums = (severity, quick) => `<div class="nums">${open.map((f, i) => (f.severity === severity && (f.effort === 'quick') === quick ? `<span>${i + 1}</span>` : '')).join('')}</div>`;
  const rows = ['critical', 'high', 'medium', 'low'].filter((s) => open.some((f) => f.severity === s))
    .map((s) => `<tr><td>${s[0].toUpperCase()}${s.slice(1)}</td><td>${nums(s, true)}</td><td>${nums(s, false)}</td></tr>`).join('');
  return `<div class="keep"><h2>Where to start</h2><p class="muted">Each number is an item in the fix list below. Start at the top left.</p><table class="grid"><thead><tr><th>Priority</th><th>Quick</th><th>Larger</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
export const requestBar = (n, max) => `<div class="req"><i style="width:${Math.max(3, Math.round((n / Math.max(1, max)) * 70))}px"></i>${e(n)}</div>`;
