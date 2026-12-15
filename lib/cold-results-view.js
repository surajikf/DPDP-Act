// The Results page of Cold Emails, as plain HTML. The numbers come from lib/cold-results.js.
import { admin, ago, page, plural } from './admin-view.js';
import { coldLink, dial, rupees } from './cold-view.js';
import { escapeHtml as e } from './http.js';

const number = (n) => Number(n).toLocaleString('en-IN');
const share = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '');
const time = (h) => (h < 1 ? 'less than an hour' : h < 48 ? `about ${plural(Math.round(h), 'hour')}` : `about ${plural(Math.round(h / 24), 'day')}`);

const FULL = [['sent', 'Emails sent'], ['replied', 'Replied'], ['interested', 'Interested'], ['meetings', 'Meetings'], ['won', 'Won'], ['value', 'Won value']];
const TEAM = [['interested', 'Interested'], ['waiting', 'Waiting now'], ['meetings', 'Meetings'], ['won', 'Won'], ['value', 'Won value'], ['open', 'Open deals']];
function table(title, label, rows, columns, name, known) {
  const cell = (r, key) => {
    if (!known && (key === 'sent' || key === 'replied')) return '<td class="muted">?</td>';
    const text = key === 'value' || key === 'open' ? (r[key] ? rupees(r[key]) : '0') : number(r[key]);
    return `<td${r[key] ? (key === 'won' || key === 'value' ? ' class="good"' : key === 'waiting' ? ' class="late"' : '') : ' class="muted"'}>${text}</td>`;
  };
  return `<h2>${title}</h2>${rows.length ? `<div class="panel scroll" tabindex="0" role="region" aria-label="${title}"><table class="months"><thead><tr><th scope="col">${label}</th>${columns.map(([, text]) => `<th scope="col">${text}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr><th scope="row">${e(name(r.name))}</th>${columns.map(([key]) => cell(r, key)).join('')}</tr>`).join('')}</tbody></table></div>` : '<div class="panel empty">Nothing in this period.</div>'}`;
}

// ---------- Graphs: plain HTML and SVG that move once when the page opens (lib/admin-style.js) ----------

const counter = (n, tag = 'b') => `<${tag} data-count="${n}">${number(n)}</${tag}>`;

// Emails sent is far larger than the rest, so it is a number of its own and the bars compare
// only people: everyone who replied is the full width.
function journey(t, known) {
  const most = Math.max(known ? t.replied : 0, t.interested, t.meetings, t.won, 1);
  const bars = [...(known ? [['People replied', t.replied, t.sent && t.replied ? `1 in every ${number(Math.round(t.sent / t.replied))} emails` : '']] : []),
    ['Interested', t.interested, known && t.replied >= t.interested && t.interested ? `${share(t.interested, t.replied)} of replies` : ''],
    ['Meetings', t.meetings, t.meetings && t.interested >= t.meetings ? `${share(t.meetings, t.interested)} of interested` : ''],
    ['Clients won', t.won, t.value ? rupees(t.value) : '', 'won']];
  return `<section class="hero journey" aria-label="From email to client"><div class="lift"><div class="kicker">Emails sent</div>${known ? counter(t.sent, 'strong') : '<strong>?</strong>'}
      <svg viewBox="0 0 220 84" aria-hidden="true"><path class="trail" pathLength="1" d="M4 76C60 78 70 30 112 38s62 10 92-26"/><g class="plane"><path d="M0-9L22 0 0 9l4-9z"/></g></svg></div>
    <ol>${bars.map(([label, n, note, look = ''], i) => `<li class="${look}" style="--i:${i}"><span class="what">${label}</span><span class="track"><i style="width:${((n / most) * 100).toFixed(1)}%"></i></span>${counter(n)}<span class="small muted">${note}</span></li>`).join('')}</ol></section>`;
}

// One measure in one colour. The tallest column is named, the others show when you point at them.
function columns(title, trend, key) {
  const most = Math.max(...trend.map((d) => d[key]));
  const peak = trend.find((d) => d[key] === most);
  return `<figure class="panel graph"><figcaption>${title}<span class="muted small">${most ? `Most: ${number(most)}, ${e(peak.label)}` : 'None in this period'}</span></figcaption>
    <div class="plot" aria-hidden="true">${trend.map((d, i) => `<span data-tip="${number(d[key])}" data-tip-label="${e(d.label)}" style="--i:${(i / trend.length).toFixed(2)}"><i style="height:${most ? ((d[key] / most) * 100).toFixed(1) : 0}%"></i></span>`).join('')}</div>
    <div class="ends small muted"><span>${e(trend[0].label)}</span><span>${e(trend.at(-1).label)}</span></div></figure>`;
}
const trendTable = (trend, known) => `<details class="small"><summary>See these graphs as a table</summary><div class="panel scroll" tabindex="0" role="region" aria-label="Graph numbers" style="margin-top:8px"><table class="months"><thead><tr><th scope="col">When</th>${known ? '<th scope="col">Emails sent</th><th scope="col">Replied</th>' : ''}<th scope="col">Interested</th></tr></thead><tbody>${[...trend].reverse().map((d) => `<tr><th scope="row">${e(d.label)}</th>${known ? `<td>${number(d.sent)}</td><td>${number(d.replied)}</td>` : ''}<td>${number(d.interested)}</td></tr>`).join('')}</tbody></table></div></details>`;

function serviceBars(rows) {
  const some = rows.filter((r) => r.interested).sort((a, b) => b.interested - a.interested);
  const most = some[0]?.interested;
  return some.length ? `<ul class="bars">${some.map((r, i) => `<li style="--i:${i}"><span>${e(r.name === 'Other' ? 'Other' : r.name)}</span><span class="track"><i style="width:${((r.interested / most) * 100).toFixed(1)}%"></i></span><b>${number(r.interested)}</b></li>`).join('')}</ul>` : '<p class="muted">Nobody in this period yet.</p>';
}

export function outcomesPage({ results: r, ctx }) {
  const { total: t, speed, period, known, late } = r;
  const oldest = late[0];
  return page('Results', 'outcomes', ctx, `<h1>Results of our cold emails</h1><p class="muted">From the first email to a won client. ${e(period.name)}.</p>
    <div class="chips">${period.options.map(([id, label]) => `<a href="${admin(`?view=outcomes${id === 'month' ? '' : `&amp;period=${id}`}`)}"${id === period.id ? ' aria-current="true"' : ''}>${label}</a>`).join('')}</div>
    ${known ? '' : '<p class="alert">Instantly did not give us the emails sent and replies just now, so those show “?”. Everything else is correct.</p>'}
    ${journey(t, known)}
    ${t.unpriced ? `<p class="muted small">${t.unpriced === 1 ? '1 won client has' : `${t.unpriced} won clients have`} no deal value yet. <a href="${admin('?view=cold&amp;show=won')}">Add it</a></p>` : ''}
    <h2>Needs attention today</h2>${late.length ? `<div class="next" style="margin:0"><div><b>${plural(late.length, 'person is', 'people are')} waiting for our answer</b><br><span class="small">Longest: <a href="${coldLink(oldest.email)}">${e(oldest.name)}</a>${oldest.company ? `, ${e(oldest.company)}` : ''}, wrote ${e(ago(oldest.replied))}. ${oldest.owner ? `${e(oldest.owner)} looks after them.` : 'Nobody looks after them yet.'}</span></div><a class="btn" href="${admin('?view=cold')}">See who is waiting</a></div>` : '<div class="panel empty">Everyone who wrote has been answered.</div>'}
    <h2>${{ year: 'Month by month', quarter: 'Week by week' }[period.id] || 'Day by day'}</h2><div class="graphs">${known ? columns('Emails sent', r.trend, 'sent') + columns('People replied', r.trend, 'replied') : ''}${columns('Interested people', r.trend, 'interested')}</div>${trendTable(r.trend, known)}
    <div class="pair"><section><h2>What they are interested in</h2><div class="panel pad">${serviceBars(r.service)}</div></section>
      <section><h2>How fast we answer</h2><div class="panel pad speed">${speed.hours == null ? `<p>${speed.unanswered ? `${plural(speed.unanswered, 'person', 'people')} first wrote in this period, and we have not recorded an answer yet.` : 'Nothing to measure in this period yet.'}</p>` : `${dial(speed.day, speed.answered + speed.unanswered, 'answered within a day')}<div><p><b>Usually ${time(speed.hours)}</b></p><p class="muted small">${speed.day} of ${speed.answered + speed.unanswered} people were answered within a day of first writing to us.${speed.unanswered ? ` ${speed.unanswered} had no answer yet.` : ''}</p></div>`}</div>
      ${r.unread ? `<p class="muted small">${plural(r.unread, 'older conversation is', 'older conversations are')} still being read, so this can change a little.</p>` : ''}</section></div>
    ${table('By service', 'Service', r.service, FULL, (n) => (n === 'Other' ? 'Mixed campaigns' : n), known)}
    ${table('By salesperson', 'Salesperson', r.person, TEAM, (n) => n || 'Nobody yet', known)}
    ${table('By campaign', 'Campaign', r.campaign, FULL, (n) => n, known)}
    <details style="margin-top:20px"><summary class="small">How we count</summary><p class="muted small">Each thing is counted on the day it happened, so a client won this month may come from an email sent earlier. Emails sent and replies come from Instantly, without automatic replies. The total includes campaigns that are no longer in Instantly. Someone who replied on two days can be counted on both days in the graphs. A campaign for several services is counted under Mixed campaigns for emails sent, while its leads are counted under their own service. Waiting now and Open deals show today, whichever period you choose. Leads older than 12 months are removed.</p></details>`);
}
