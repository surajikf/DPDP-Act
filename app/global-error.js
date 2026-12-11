'use client';

// Last resort if the whole layout fails. Kept plain so it cannot fail itself.
export default function GlobalError({ reset }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', textAlign: 'center', padding: '64px 16px', color: '#25242a' }}>
        <h1 style={{ color: '#17008a' }}>Something went wrong</h1>
        <p>Please try again in a moment.</p>
        <button type="button" onClick={() => reset()} style={{ padding: '12px 24px', borderRadius: 99, border: 0, background: '#17008a', color: '#fff', fontSize: 16 }}>Try again</button>
      </body>
    </html>
  );
}
