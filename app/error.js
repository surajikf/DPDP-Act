'use client';
import { useEffect } from 'react';

// Shown if part of the page fails to render. The visitor can retry without losing the site.
export default function Error({ error, reset }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <section className="card not-found" role="alert">
      <p className="eyebrow-dark">Something went wrong</p>
      <h1>We could not show this page</h1>
      <p>Please try again. If it keeps happening, call us and we will check your website for you.</p>
      <button type="button" onClick={() => reset()}>Try again</button>
    </section>
  );
}
