'use client';
import { useState } from 'react';

import { withBase } from '../../lib/base.js';
export default function DataRequest() {
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    setBusy(true); setMessage('');
    try {
      const response = await fetch(withBase('/api/data-request'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        setSent(true);
        form.reset();
        setMessage('We have received your request and will reply by email within 90 days.');
      } else {
        setMessage(data.error || (response.status >= 500 ? 'Something went wrong on our side. Please try again in a minute.' : 'Please check the form and try again.'));
      }
    } catch {
      setMessage('We could not reach our server. Check your internet connection and try again.');
    }
    setBusy(false);
  }

  return (
    <>
      <h1>Data requests and grievances</h1>
      <form onSubmit={submit} className="card">
        <p>We use these details only to answer your request, within 90 days. See our <a href={withBase('/privacy')}>Privacy Policy</a>.</p>
        <label>Email (the one you gave us)<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
        <label>Request
          <select name="type">
            <option value="access">See my data</option>
            <option value="correct">Correct my data</option>
            <option value="erase">Erase my data</option>
            <option value="withdraw">Withdraw consent</option>
            <option value="nominate">Nominate someone to act for me</option>
            <option value="grievance">Raise a grievance</option>
          </select>
        </label>
        <label>Details<textarea name="message" rows={4} maxLength={2000} /></label>
        <button disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
        {message && <p role="status" className={sent ? 'note-ok' : 'error'}>{message}</p>}
      </form>
    </>
  );
}
