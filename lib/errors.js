// Only messages written for visitors are ever shown to them. Any other error,
// whatever its text, is logged and replaced with a friendly fallback, so new or
// unexpected system errors (DNS codes, stack traces, library text) never leak.
// review: true means the site itself could not be checked, so the visitor is offered a
// manual review instead of a dead end.
export class VisitorError extends Error {
  // kind and preview drive the "what we saw" panel: kind is dns, notfound, unreachable,
  // timeout, http, empty or robot; guard is the security service that stopped us, when it says its
  // name; preview is a screenshot when the site showed something.
  constructor(message, { review = false, reason = '', kind = '', preview = '', status = 0, guard = '' } = {}) {
    super(message);
    this.visitor = true;
    this.review = review;
    this.reason = reason;
    this.kind = kind;
    this.preview = preview;
    this.status = status;
    this.guard = guard;
  }
}

export const visitorError = (message, options) => new VisitorError(message, options);

// Short reason for the sales team, e.g. "site not responding".
export const reasonOf = (error) => (error?.visitor ? error.reason || 'site could not be checked' : 'checker error');

export function publicMessage(error, fallback = 'Our checker hit a problem. Please try again in a minute.') {
  if (error?.visitor === true && error.message) return error.message;
  console.error('Internal error:', error);
  return fallback;
}

export function serverError(error, message = 'Something went wrong on our side. Please try again in a minute.') {
  console.error(error);
  return Response.json({ error: message }, { status: 500 });
}
