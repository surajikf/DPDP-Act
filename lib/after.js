// Sends queued sheet rows and emails after the response has gone to the visitor.
// On Vercel the function is frozen once it responds, so `after` keeps it alive until the
// sending is done. On a normal server the queue would be sent anyway; this just starts it.
import { after } from 'next/server';
import { flush } from './sheet.js';

// Runs work after the response has gone (sheet row, emails), then sends the queue.
export function later(task) {
  const run = () => Promise.resolve().then(task).catch((error) => console.error('After response:', error.message))
    .then(() => flush()).catch((error) => console.error('Sheet sync:', error.message));
  try { after(run); } catch { run(); }
}

export function sendAfter() {
  try {
    after(() => flush().catch((error) => console.error('Sheet sync:', error.message)));
  } catch {
    flush().catch((error) => console.error('Sheet sync:', error.message));
  }
}
