// Sends queued sheet rows and emails after the response has gone to the visitor.
// On Vercel the function is frozen once it responds, so `after` keeps it alive until the
// sending is done. On a normal server the queue would be sent anyway; this just starts it.
import { after } from 'next/server';
import { flush } from './sheet.js';

export function sendAfter() {
  try {
    after(() => flush().catch((error) => console.error('Sheet sync:', error.message)));
  } catch {
    flush().catch((error) => console.error('Sheet sync:', error.message));
  }
}
