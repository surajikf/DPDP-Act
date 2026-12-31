'use client';
import { useEffect, useRef, useState } from 'react';
import Progress from './progress.js';
import { withBase } from '../../lib/base.js';
import { whyAsked } from '../../lib/blocked.js';
import { CONSENT } from '../../lib/consent.js';
import { COUNTRIES, MOST_PICKED, PLAN } from '../../lib/outreach/plan.js';

const number = (n) => n.toLocaleString('en-IN');
const friendly = (message) => Object.assign(new Error(message), { friendly: true });

// Sends the question and reads the progress, one line at a time.
async function ask(path, body, onEvent) {
  let response;
  try {
    response = await fetch(withBase(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(130_000) });
  } catch { throw friendly('We could not reach our server. Check your internet connection and try again.'); }
  if (!response.ok) throw friendly((await response.json().catch(() => ({}))).error || 'Something went wrong. Please try again.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  for (;;) {
    let part;
    try { part = await reader.read(); } catch { throw friendly('The connection was lost. Please try again.'); }
    rest += decoder.decode(part.value || new Uint8Array(), { stream: !part.done });
    const lines = rest.split('\n');
    rest = lines.pop();
    for (const line of lines.filter(Boolean)) {
      const event = JSON.parse(line);
      if (event.type === 'error') throw friendly(event.error);
      if (event.type === 'done') return event.result;
      onEvent(event);
    }
    if (part.done) throw friendly('This stopped before it was finished. Please try again.');
  }
}

const STAGES = ['Your website', 'Companies', 'People and emails', 'Proposal'];
const PLACE = { form: 0, why: 0, companies: 1, people: 2, proposal: 3 };
// The steps stay at the top. A step that is ready can be opened again, so nobody has to scroll back.
function Stages({ at, open, onOpen }) {
  return (
    <nav className="card scan-form ce-bar" aria-label="Steps"><ol className="ce-stages">
      {STAGES.map((name, i) => {
        const inside = <><b>{i < at ? '✓' : i + 1}</b><span>{name}</span></>;
        return <li key={name} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>{open(i) ? <button type="button" aria-label={`Go to: ${name}`} onClick={() => onOpen(i)}>{inside}</button> : <div>{inside}</div>}</li>;
      })}
    </ol></nav>
  );
}

// The part before the @ is always hidden.
const Hidden = ({ domain }) => <span className="ce-mail"><span className="ce-dots" aria-label="hidden">••••••••</span>@{domain}</span>;

function Person({ person }) {
  return (
    <li>
      <span className="ce-face" aria-hidden="true">{(person.first || person.title).charAt(0)}</span>
      <div><strong>{person.name || person.title}</strong><small>{person.first ? `${person.title}, ` : ''}{person.company.name}</small><Hidden domain={person.domain} /></div>
    </li>
  );
}

const LockIcon = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
const moreOf = (n, one, many) => `+${n} more ${n === 1 ? one : many}`;

function Emails({ emails, followUps, us, more, onUnlock }) {
  const [open, setOpen] = useState(0);
  const mail = emails[open];
  return (
    <>
      <div className="ce-tabs"><div role="tablist" aria-label="Sample emails">
        {emails.map((e, i) => <button type="button" role="tab" key={i} id={`ce-tab-${i}`} aria-controls="ce-mail" aria-selected={i === open} className={i === open ? 'on' : ''} onClick={() => setOpen(i)}>{e.to.name || e.to.title}<small>{e.to.company.name}</small></button>)}
        </div>{more > 0 && <button type="button" className="ce-lock" onClick={onUnlock}><LockIcon /><span>{moreOf(more, 'email', 'emails')}<small>Fill in the form</small></span></button>}
      </div>
      <article className="ce-letter" id="ce-mail" role="tabpanel" aria-labelledby={`ce-tab-${open}`}>
        <dl><div><dt>From</dt><dd>{us}</dd></div><div><dt>To</dt><dd>{mail.to.name} <Hidden domain={mail.to.domain} /></dd></div><div><dt>Subject</dt><dd><b>{mail.subject}</b></dd></div></dl>
        <p className="ce-body">{mail.body}</p>
      </article>
      <h3>If they do not reply</h3>
      <ul className="ce-follow">{followUps.map((f) => <li key={f.day}><b>{f.day}</b><span>{f.text}</span></li>)}</ul>
    </>
  );
}

// The same form as on the DPDP checker. The proposal is made only after it is sent.
async function send(path, body) {
  let response;
  try { response = await fetch(withBase(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(45_000) }); } catch { throw friendly('We could not reach our server. Check your internet connection and try again.'); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw friendly(data.error || 'Something went wrong. Please try again.');
  return data;
}
const said = (error) => (error.friendly ? error.message : 'Something went wrong. Please try again.');
const hostOf = (url) => { try { return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, ''); } catch { return url; } };
const telOf = (phone) => `tel:${phone.replace(/[^\d+]/g, '')}`;

function Unlock({ campaign, total, company, email, phone, onSent }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [codeFor, setCodeFor] = useState(''); // only when email codes are switched on
  const formRef = useRef(null);
  async function submit(event, { resend = false } = {}) {
    event?.preventDefault();
    const formEl = formRef.current;
    if (resend && !formEl.reportValidity()) return;
    const form = new FormData(formEl);
    const mine = Object.fromEntries(['name', 'email', 'phone'].map((k) => [k, String(form.get(k) || '').trim()]));
    setBusy(true); setError('');
    try {
      const data = await send('/api/lead', { ...mine, campaign, consent: form.get('consent') === 'on', marketing: form.get('marketing') === 'on', code: codeFor && codeFor === mine.email && !resend ? form.get('code') : undefined, resend });
      if (!data.verify) { onSent({ ...mine, token: data.token }, data); return; }
      setCodeFor(mine.email);
      setTimeout(() => formEl.querySelector('input[name=code]')?.focus(), 50);
    } catch (e) { setError(said(e)); }
    setBusy(false);
  }
  return (
    <form ref={formRef} onSubmit={submit} className="card unlock">
      <h2>Get your proposal as a PDF</h2>
      <p className="unlock-sub">Share your details and download it straight away. It has:</p>
      <ul className="gets"><li>Your campaign plan</li><li>{total > 1 ? `All ${total} people` : 'The person'} we would write to, and the emails</li><li>What we do and how to start</li></ul>
      <p className="small muted">We use these details to prepare your proposal and contact you about it. You can change your mind at any time with our <a href={withBase('/data-request')} target="_blank">data request form</a>. See our <a href={withBase('/privacy')} target="_blank">Privacy Policy</a>.</p>
      <div className="two">
        <label>Name<input name="name" required maxLength={100} autoComplete="name" /></label>
        <label>Work email<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
      </div>
      <label>Phone (optional)<input name="phone" type="tel" maxLength={20} autoComplete="tel" /></label>
      <label className="tick"><input type="checkbox" name="consent" required /> {CONSENT.campaign(company)}</label>
      <label className="tick"><input type="checkbox" name="marketing" /> {CONSENT.campaignMarketing(company)}</label>
      {codeFor && (
        <div className="code-step">
          <label>Enter the 6-digit code we sent to {codeFor}<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required /></label>
          <button type="button" className="linklike" disabled={busy} onClick={() => submit(null, { resend: true })}>Send a new code</button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button disabled={busy}>{busy ? 'Sending…' : codeFor ? 'Confirm and get my proposal' : 'Get my proposal'}</button>
      <div className="talk">
        <p>Prefer to talk to our team now?</p>
        <div className="talk-actions"><a className="button" href={telOf(phone)}>Call {phone}</a><a className="button" href={`mailto:${email}?subject=${encodeURIComponent(`Cold email campaign for ${campaign.company}`)}`}>Email {email}</a></div>
      </div>
    </form>
  );
}

function Received({ lead, name, company, email, phone }) {
  const [pdf, setPdf] = useState(''); // '' | 'busy' | what went wrong
  const [hurry, setHurry] = useState(''); // '' | 'busy' | 'done' | 'failed'
  async function download() {
    setPdf('busy');
    try {
      const response = await fetch(withBase(`/api/outreach/pdf/${lead.token}`), { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw friendly((await response.json().catch(() => ({}))).error || 'The PDF could not be created just now. Please try again in a minute.');
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await response.blob()), download: `Cold email proposal for ${name.replace(/[\\/:*?"<>|]/g, '')}.pdf` });
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      setPdf('');
    } catch (e) { setPdf(e.friendly ? e.message : 'The PDF could not be downloaded just now. Please try again.'); }
  }
  async function hurryUp() {
    setHurry('busy');
    try { await send('/api/lead/full', { token: lead.token }); setHurry('done'); } catch { setHurry('failed'); }
  }
  return (
    <section className="card received">
      <div className="received-head">
        <span className="received-tick" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg></span>
        <div>
          <p className="eyebrow-dark">Enquiry received</p>
          <h2>Thank you, {lead.name.split(/\s+/)[0]}. Your proposal is ready.</h2>
          <p>Our team will contact you about <b>{name}</b> {lead.phone ? <>on <b>{lead.phone}</b> or at <b>{lead.email}</b></> : <>at <b>{lead.email}</b></>}.</p>
        </div>
      </div>
      {pdf && pdf !== 'busy' && <p className="error" role="alert">{pdf}</p>}
      <div className="ce-actions"><button type="button" disabled={pdf === 'busy'} onClick={download}>{pdf === 'busy' ? 'Preparing your PDF…' : 'Download my proposal'}</button></div>
      <div className="hurry" aria-live="polite">
        {hurry === 'done' ? <p className="hurry-done"><b>Done.</b> We have told our team that you need this soon.</p> : <p><b>Need it soon?</b> {hurry === 'failed' ? 'We could not send that just now. Please call us instead.' : 'Tell our team, or talk to us now.'}</p>}
        <div className="talk-actions">{hurry !== 'done' && <button type="button" disabled={hurry === 'busy'} onClick={hurryUp}>{hurry === 'busy' ? 'Sending…' : 'I need this soon'}</button>}<a className="button" href={telOf(phone)}>Call {phone}</a></div>
      </div>
      <p className="small muted received-foot">Typed something wrong? Write to <a href={`mailto:${email}?subject=${encodeURIComponent(`Cold email campaign for ${name}`)}`}>{email}</a> and the {company} team will correct it.</p>
    </section>
  );
}

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// One step is on the page at a time. The finished step fades away and the next one takes its place.
export default function Audit({ company, email, phone, roles, sectors }) {
  const [at, setAt] = useState('form'); // form | why | companies | people | proposal
  const [busy, setBusy] = useState(''); // '' | site | people
  const [leaving, setLeaving] = useState(false);
  const [moves, setMoves] = useState(0);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState({ step: '', found: [], started: 0 });
  const [url, setUrl] = useState('');
  const [site, setSite] = useState(null);
  const [offer, setOffer] = useState('');
  const [wanted, setWanted] = useState([]);
  const [picked, setPicked] = useState([]);
  const [result, setResult] = useState(null);
  const [plan, setPlan] = useState({ country: COUNTRIES[0], emails: PLAN.usual });
  const [asked, setAsked] = useState(false); // the form was opened
  const [sent, setSent] = useState(null); // the form was sent
  const [opened, setOpened] = useState(null); // the people and emails the form unlocked
  const flow = useRef(null);
  const ready = site && !site.blocked;

  // Fades the step on the page away, then puts the next one in its place.
  async function go(update) {
    if (!still()) { setLeaving(true); await new Promise((r) => setTimeout(r, 220)); }
    update();
    setLeaving(false);
    setMoves((n) => n + 1);
  }
  // Every step starts at the same place on the screen, and keyboard focus moves with it.
  useEffect(() => {
    if (!moves) return undefined;
    const timer = setTimeout(() => {
      flow.current?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
      const next = [...(flow.current?.querySelectorAll('.ce-view h2, .ce-view input[name=url]') || [])].find((el) => el.offsetParent);
      if (next?.tagName === 'H2') next.setAttribute('tabindex', '-1');
      next?.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [moves]);

  const watch = (e) => setProgress((p) => (e.type === 'step' ? { ...p, step: e.text } : { ...p, found: [...p.found, e.text] }));
  const forget = () => { setResult(null); setAsked(false); setSent(null); setOpened(null); };

  async function start(body) {
    await go(() => { setBusy('site'); setUrl(body.url); setError(''); setSite(null); setPicked([]); forget(); setProgress({ step: 'Opening the website', found: [], started: Date.now() }); });
    try {
      const found = await ask('/api/outreach', body, watch);
      await go(() => {
        setSite({ ...found, url: body.url }); setOffer(body.offer || found.offer || ''); // the visitor's own words are kept
        setWanted(found.roles || []);
        if (found.companies) setPicked(found.companies.slice(0, 3).map((c) => c.id));
        setAt(found.blocked ? 'why' : 'companies'); setBusy('');
      });
    } catch (e) { await go(() => { setError(said(e)); setAt('form'); setBusy(''); }); }
  }
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    start({ url: String(form.get('url')).trim(), authorised: form.get('authorised') === 'on' });
  }
  // The field was only corrected: this is still the same visit, so the list just shown does not count as seen.
  const known = () => ({ visit: site.visit, city: site.city, clients: (site.clients || []).map((c) => c.id), before: (site.companies || []).map((c) => c.id) });
  function chooseField(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    start({ url: site.url, name: String(form.get('name') || site.name), sector: form.get('sector'), offer: String(form.get('offer')).trim(), ...known() });
  }
  // A change in an earlier step makes the later ones out of date.
  const change = (set) => (value) => { set(value); forget(); };
  const toggle = (list, set, most = 99) => (id) => change(set)(list.includes(id) ? list.filter((x) => x !== id) : list.length < most ? [...list, id] : list);

  async function people() {
    await go(() => { setBusy('people'); setError(''); forget(); setProgress({ step: 'Reading the websites of the companies you chose', found: [], started: Date.now() }); });
    try {
      const found = await ask('/api/outreach/people', { companies: picked, more: site.companies.map((c) => c.id).filter((id) => !picked.includes(id)), roles: wanted, name: site.name, offer, visit: site.visit }, watch);
      await go(() => { setResult(found); setAt('people'); setBusy(''); });
    } catch (e) { await go(() => { setError(said(e)); setBusy(''); }); }
  }

  const asking = site?.blocked && whyAsked(site.blocked, site.host);
  // What the server needs to make the proposal. It looks up the rest itself.
  const campaign = result && { host: site.host, company: site.name, offer, roles: wanted, buyers: site.buyers, people: result.people.map((p) => ({ id: p.company.id, first: p.first, name: p.name, title: p.title })), rest: result.rest, companies: picked, ...plan };
  const seen = result && { people: [...result.people, ...(opened?.people || [])], emails: [...result.emails, ...(opened?.emails || [])] };
  const more = result && !opened ? result.more : 0;
  const replan = (changes) => { setPlan({ ...plan, ...changes }); setSent(null); };
  const askFor = () => { go(() => { setAsked(true); setAt('proposal'); }); fetch(withBase('/api/lead'), { cache: 'no-store' }).catch(() => {}); }; // wakes the server while they type
  const place = busy ? (busy === 'people' ? 2 : 0) : PLACE[at];
  const canOpen = (i) => !busy && (i !== place || at === 'why') && [true, ready, result, asked][i];
  const view = `ce-view${leaving ? ' leaving' : ''}`;

  const peopleCard = result && (
    <section className="card ce-people">
      <h2>The people we would write to</h2>
      <ul className="ce-persons">
        {seen.people.map((p, i) => <Person key={i} person={p} />)}
        {more > 0 && <li className="ce-more"><button type="button" className="ce-lock" onClick={askFor}><span className="ce-face"><LockIcon /></span><span><strong>{moreOf(more, 'person', 'people')}</strong><small>Fill in the form to see {more === 1 ? 'this person' : 'them'}</small></span></button></li>}
      </ul>
      <p className="muted small">Names come from each company’s own website. Email addresses stay hidden here, and we confirm each one before a campaign starts.</p>
      <h2 className="ce-next">What we would send them</h2>
      <Emails emails={seen.emails} followUps={result.followUps} us={site.name} more={more} onUnlock={askFor} />
    </section>
  );

  return (
    <div className="ce" ref={flow}>
      {(busy || at !== 'form') && <Stages at={place} open={canOpen} onOpen={(i) => go(() => { setError(''); setAt(['form', 'companies', 'people', 'proposal'][i]); })} />}

      {busy && <div className={view} key={busy}><Progress kind={busy} name={busy === 'site' ? hostOf(url) : site.name} {...progress} /></div>}

      {!busy && at === 'form' && (
        <div className={view} key="form">
          <form onSubmit={submit} className="card scan-form">
            <label>Your company website<input name="url" placeholder="yourcompany.com" defaultValue={url} required maxLength={300} autoComplete="url" autoCapitalize="none" spellCheck="false" /></label>
            <label className="tick"><input type="checkbox" name="authorised" required /> I own this website or am allowed to check it.</label>
            <button>Get Cold Email Audit</button>
            {ready && <button type="button" className="linklike ce-return" onClick={() => go(() => { setError(''); setAt('companies'); })}>Back to {site.name}</button>}
          </form>
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      )}

      {!busy && at === 'why' && (
        <div className={view} key="why">
          <form className="card ce-site" onSubmit={chooseField}>
            <h2>{asking.title}</h2>
            <p>{asking.why}</p>
            <h3>Tell us what your company does, and we will continue</h3>
            <div className="two">
              <label>Company name<input name="name" defaultValue={site.name} required maxLength={60} /></label>
              <label>Your field<select name="sector" required defaultValue=""><option value="" disabled>Choose</option>{sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            </div>
            <label>What you sell<input name="offer" placeholder="For example: water pumps" required maxLength={160} /></label>
            <button>Continue</button>
          </form>
        </div>
      )}

      {!busy && at === 'companies' && (
        <div className={view} key="companies">
          {error && <p className="error" role="alert">{error}</p>}
          <section className="card ce-site">
            <h2>{site.name}</h2>
            {!site.sure && <p className="muted small">We are not fully sure about your field. Please change it if it is wrong.</p>}
            <form className="ce-field" onSubmit={(e) => e.preventDefault()}>
              <label>Your field<select value={site.sector} onChange={(e) => start({ url: site.url, name: site.name, sector: e.target.value, offer, ...known() })}>{sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              <label>What you sell<input value={offer} maxLength={160} onChange={(e) => change(setOffer)(e.target.value)} /></label>
            </form>
            <h3>Companies similar to you</h3>
            <ul className="ce-chips">{site.similar.map((c) => <li key={c.id}>{c.name}</li>)}</ul>
            <h3>Who usually buys from you</h3>
            <ul className="ce-chips">{site.buyers.map((id) => <li key={id}>{sectors.find((s) => s.id === id)?.name}</li>)}</ul>
            {site.clients?.length > 0 && <><h3>Already on your website, so we left them out</h3><ul className="ce-chips">{site.clients.map((c) => <li key={c.id}>{c.name}</li>)}</ul></>}
          </section>

          {!site.companies.length ? (
            <section className="card ce-companies">
              <h2>Our team will prepare your list</h2>
              <p>Your website already names every company we have for this field. Call or write to us for more.</p>
              <div className="talk-actions"><a className="button" href={telOf(phone)}>Call {phone}</a><a className="button" href={`mailto:${email}?subject=${encodeURIComponent(`New company list for ${site.name}`)}`}>Email {email}</a></div>
            </section>
          ) : (
            <section className="card ce-companies">
              <fieldset>
                <legend><h2>Who should we write to?</h2></legend>
                <p className="muted small">Choose one or more job titles.</p>
                <div className="ce-roles">{roles.map((r) => <label key={r.id} className={wanted.includes(r.id) ? 'on' : ''}><input type="checkbox" checked={wanted.includes(r.id)} onChange={() => toggle(wanted, setWanted)(r.id)} />{r.name}</label>)}</div>
              </fieldset>
              <fieldset>
                <legend><h2>We picked {site.companies.length} {site.companies.length === 1 ? 'company' : 'companies'} for you</h2></legend>
                <p className="muted small">Choose up to {MOST_PICKED}. <b>{picked.length} chosen.</b></p>
                <ul className="ce-list">
                  {site.companies.map((c) => {
                    const on = picked.includes(c.id);
                    return <li key={c.id}><label className={on ? 'on' : ''}><input type="checkbox" checked={on} disabled={!on && picked.length >= MOST_PICKED} onChange={() => toggle(picked, setPicked, MOST_PICKED)(c.id)} /><span><strong>{c.name}</strong><small>{c.industry}, {c.city}</small></span></label></li>;
                  })}
                </ul>
              </fieldset>
              <button type="button" disabled={!picked.length || !wanted.length || !offer.trim()} onClick={people}>Find the right people</button>
            </section>
          )}
        </div>
      )}

      {!busy && at === 'people' && (
        <div className={view} key="people">
          {peopleCard}
          <section className="card ce-plan">
            <h2>Plan your campaign</h2>
            <div className="ce-field">
              <label>Country<select value={plan.country} onChange={(e) => replan({ country: e.target.value })}>{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select></label>
              <label>Emails a month: <b>{number(plan.emails)}</b><input type="range" min={PLAN.least} max={PLAN.most} step={PLAN.step} value={plan.emails} onChange={(e) => replan({ emails: Number(e.target.value) })} /></label>
            </div>
            <button type="button" onClick={askFor}>Get my proposal</button>
          </section>
        </div>
      )}

      {/* Kept on the page while hidden, so that what was typed is still there after looking at an earlier step. */}
      {asked && result && !sent && (
        <div className={view} key="unlock" hidden={Boolean(busy) || at !== 'proposal'}>
          <Unlock {...{ campaign, company, email, phone }} total={result.people.length + result.more} onSent={(form, data) => go(() => { setOpened(data); setSent(form); })} />
        </div>
      )}
      {!busy && at === 'proposal' && sent && <div className={view} key="received"><Received lead={sent} name={site.name} {...{ company, email, phone }} />{peopleCard}</div>}
    </div>
  );
}
