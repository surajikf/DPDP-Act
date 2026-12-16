// Talks to Instantly, which sends our cold emails (API v2: https://developer.instantly.ai).
// The key needs these permissions: leads read and update, emails read, campaigns read, accounts read.
// Reading emails is limited to 20 requests a minute for the whole account, so lib/cold.js
// keeps copies instead of asking again.
const BASE = 'https://api.instantly.ai/api/v2';
const key = () => (process.env.INSTANTLY_API_KEY || '').trim();
export const instantlyOn = () => Boolean(key());

async function call(method, path, body) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${key()}`, ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const why = { 401: 'it did not accept the key', 403: 'the key is missing a permission', 429: 'too many requests, it will work again in a minute' }[response.status] || `error ${response.status}`;
    throw Object.assign(new Error(`Instantly: ${why}`), { status: response.status });
  }
  return response.json();
}

// Follows the pages of a list. next is what Instantly returns to ask for the page after.
async function pages(ask, most) {
  const items = [];
  let next;
  for (let i = 0; i < most; i += 1) {
    const page = await ask(next);
    items.push(...(page.items || []));
    next = page.next_starting_after;
    if (!next || !page.items?.length) break;
  }
  return items;
}

const POSITIVE = ['FILTER_LEAD_INTERESTED', 'FILTER_LEAD_MEETING_BOOKED', 'FILTER_LEAD_MEETING_COMPLETED', 'FILTER_LEAD_CLOSED', 'FILTER_LEAD_CUSTOM_LABEL_POSITIVE'];
const leads = (filter) => pages((next) => call('POST', '/leads/list', { ...filter, limit: 100, ...(next && { starting_after: next }) }), 20);
export const positiveLeads = async () => (await Promise.all(POSITIVE.map((filter) => leads({ filter })))).flat();
export async function leadsByEmail(emails) {
  const found = [];
  for (let i = 0; i < emails.length; i += 100) found.push(...await leads({ contacts: emails.slice(i, i + 100) }));
  return found;
}

export const campaigns = () => pages((next) => call('GET', `/campaigns?${new URLSearchParams({ limit: 100, ...(next && { starting_after: next }) })}`), 5);

// The inboxes our cold emails go out from.
export const accounts = () => pages((next) => call('GET', `/accounts?${new URLSearchParams({ limit: 100, ...(next && { starting_after: next }) })}`), 10);

const emails = (query, most) => pages((next) => call('GET', `/emails?${new URLSearchParams({ limit: 100, ...query, ...(next && { starting_after: next }) })}`), most);
export const repliesSince = (since) => emails({ email_type: 'received', min_timestamp_created: since }, 5);
export const emailsWith = (lead) => emails({ lead }, 1);

// Emails sent and people who replied, for each campaign still in Instantly, and for each day
// with every campaign counted. Both days are included, as 2026-12-15.
export const dailyNumbers = (from, to) => call('GET', `/campaigns/analytics/daily?${new URLSearchParams({ start_date: from, end_date: to })}`);
export const campaignNumbers = (from, to) => call('GET', `/campaigns/analytics?${new URLSearchParams({ start_date: from, end_date: to, exclude_total_leads_count: 'true' })}`);

// 1 interested, 2 meeting booked, 3 meeting done, 4 won, -1 not interested, -3 lost.
export const setInterest = (email, value, campaign) => call('POST', '/leads/update-interest-status', { lead_email: email, interest_value: value, ...(campaign && { campaign_id: campaign }) });
