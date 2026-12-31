// Storage for checks, leads, data requests, the outbox, rate limits and one-time codes.
//
// Three drivers, chosen by the settings present (the same SQL runs on all of them):
//   - SUPABASE_DB_URL (or POSTGRES_URL / DATABASE_URL): a Postgres database such as Supabase.
//   - TURSO_DATABASE_URL: an online SQLite database (Turso).
//   - otherwise: a local SQLite file in DATA_DIR (default ./data). Right for a VPS.
// On Vercel one of the first two is needed, because its disk is wiped between requests.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { BRAND } from './brand.js';

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS scans (id TEXT PRIMARY KEY, url TEXT, score INTEGER, result TEXT, created TEXT)',
  `CREATE TABLE IF NOT EXISTS leads (id INTEGER PRIMARY KEY, token TEXT UNIQUE, scan_id TEXT, name TEXT, email TEXT,
    phone TEXT, marketing INTEGER, consent_text TEXT, url TEXT, score INTEGER, result TEXT, created TEXT)`,
  'CREATE TABLE IF NOT EXISTS requests (id INTEGER PRIMARY KEY, email TEXT, type TEXT, message TEXT, created TEXT)',
  // Emails waiting to be sent. Kept until confirmed.
  `CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, lead_id INTEGER, payload TEXT, attempts INTEGER DEFAULT 0,
    next_try TEXT, created TEXT)`,
  // Rate limits and one-time codes live here, not in memory, because a serverless host
  // runs many separate copies of the app.
  'CREATE TABLE IF NOT EXISTS hits (key TEXT, t INTEGER)',
  'CREATE INDEX IF NOT EXISTS hits_key ON hits (key, t)',
  'CREATE TABLE IF NOT EXISTS codes (key TEXT PRIMARY KEY, hash TEXT, expires INTEGER, tries INTEGER DEFAULT 0)',
  // A copy of each email about an enquiry, so the team can see what was sent and when.
  `CREATE TABLE IF NOT EXISTS mail_log (id TEXT PRIMARY KEY, lead_id INTEGER, recipient TEXT, subject TEXT, html TEXT,
    status TEXT, error TEXT, send_at TEXT, sent_at TEXT, created TEXT)`,
  'CREATE INDEX IF NOT EXISTS mail_log_lead ON mail_log (lead_id)',
  // Where sales has got to with each website, and their notes.
  'CREATE TABLE IF NOT EXISTS followups (host TEXT PRIMARY KEY, status TEXT, next_call TEXT, updated TEXT)',
  'CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, host TEXT, body TEXT, created TEXT)',
  // People the team found or added, apart from those who filled in the form.
  `CREATE TABLE IF NOT EXISTS contacts (id INTEGER PRIMARY KEY, host TEXT, name TEXT, role TEXT, email TEXT, phone TEXT,
    author TEXT, created TEXT)`,
  // Who asked to use the admin, and the owner's answer: waiting, approved or refused.
  'CREATE TABLE IF NOT EXISTS team (email TEXT PRIMARY KEY, name TEXT, status TEXT, created TEXT, decided_at TEXT, decided_by TEXT)',
  // People who replied well to our cold emails (lib/cold.js). thread holds the emails as JSON.
  `CREATE TABLE IF NOT EXISTS cold_leads (email TEXT PRIMARY KEY, name TEXT, company TEXT, role TEXT, phone TEXT, phone_from TEXT, host TEXT,
    research TEXT, campaign_id TEXT, campaign TEXT, service TEXT, mailbox TEXT, remote INTEGER, replied TEXT, contacted TEXT, positive TEXT,
    reply_text TEXT, reply_at TEXT, thread TEXT, thread_at TEXT, status TEXT, next_call TEXT, owner TEXT, value INTEGER, touched TEXT,
    updated TEXT, push INTEGER DEFAULT 0, removed INTEGER DEFAULT 0, created TEXT)`,
  'CREATE TABLE IF NOT EXISTS cold_state (id TEXT PRIMARY KEY, state TEXT)',
  // What the owner chose on the Settings page (lib/settings.js). value is JSON.
  'CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY, value TEXT, updated TEXT, updated_by TEXT)',
  // The newest speed test of each website (lib/speed.js). result is JSON.
  'CREATE TABLE IF NOT EXISTS speed (host TEXT PRIMARY KEY, result TEXT, created TEXT)',
  // Pictures of each website for the reports (lib/shots.js). result is JSON.
  'CREATE TABLE IF NOT EXISTS shots (host TEXT PRIMARY KEY, result TEXT, created TEXT)',
  // Companies the cold email page has already suggested to each website (lib/outreach/engine.js). result is JSON.
  'CREATE TABLE IF NOT EXISTS shown (host TEXT PRIMARY KEY, result TEXT, created TEXT)',
  // Visits that leave no other record: DPDP checks that could not open the website (kind dpdp), and every
  // cold email audit (kind cold). result is JSON.
  'CREATE TABLE IF NOT EXISTS visits (id TEXT PRIMARY KEY, kind TEXT, host TEXT, result TEXT, created TEXT)',
  'CREATE INDEX IF NOT EXISTS visits_kind ON visits (kind, created)',
];

// The same tables for Postgres, with every column from the start. Row Level Security is
// switched on with no policies, so Supabase's public API cannot read them; the app connects
// as the database owner, which is not affected.
const PG_TABLES = ['scans', 'leads', 'requests', 'outbox', 'hits', 'codes', 'mail_log', 'followups', 'notes', 'contacts', 'team', 'cold_leads', 'cold_state', 'settings', 'speed', 'shots', 'shown', 'visits'];
const PG_SCHEMA = [
  'CREATE TABLE IF NOT EXISTS scans (id TEXT PRIMARY KEY, url TEXT, score INTEGER, result TEXT, created TEXT)',
  `CREATE TABLE IF NOT EXISTS leads (id BIGSERIAL PRIMARY KEY, token TEXT UNIQUE, scan_id TEXT, name TEXT, email TEXT,
    phone TEXT, marketing INTEGER, consent_text TEXT, url TEXT, score INTEGER, result TEXT, created TEXT,
    wants_full INTEGER DEFAULT 0, kind TEXT DEFAULT 'report', reason TEXT)`,
  'CREATE TABLE IF NOT EXISTS requests (id BIGSERIAL PRIMARY KEY, email TEXT, type TEXT, message TEXT, created TEXT)',
  `CREATE TABLE IF NOT EXISTS outbox (id BIGSERIAL PRIMARY KEY, lead_id BIGINT, payload TEXT, attempts INTEGER DEFAULT 0,
    next_try TEXT, created TEXT, channel TEXT DEFAULT 'sheet', expires TEXT)`,
  'CREATE TABLE IF NOT EXISTS hits (key TEXT, t BIGINT)',
  'CREATE INDEX IF NOT EXISTS hits_key ON hits (key, t)',
  'CREATE TABLE IF NOT EXISTS codes (key TEXT PRIMARY KEY, hash TEXT, expires BIGINT, tries INTEGER DEFAULT 0)',
  'ALTER TABLE scans ADD COLUMN IF NOT EXISTS host TEXT',
  'CREATE INDEX IF NOT EXISTS scans_host ON scans (host, created)',
  `CREATE TABLE IF NOT EXISTS mail_log (id TEXT PRIMARY KEY, lead_id BIGINT, recipient TEXT, subject TEXT, html TEXT,
    status TEXT, error TEXT, send_at TEXT, sent_at TEXT, created TEXT)`,
  'CREATE INDEX IF NOT EXISTS mail_log_lead ON mail_log (lead_id)',
  'CREATE TABLE IF NOT EXISTS followups (host TEXT PRIMARY KEY, status TEXT, next_call TEXT, updated TEXT)',
  'CREATE TABLE IF NOT EXISTS notes (id BIGSERIAL PRIMARY KEY, host TEXT, body TEXT, created TEXT)',
  `CREATE TABLE IF NOT EXISTS contacts (id BIGSERIAL PRIMARY KEY, host TEXT, name TEXT, role TEXT, email TEXT, phone TEXT,
    author TEXT, created TEXT)`,
  'CREATE TABLE IF NOT EXISTS team (email TEXT PRIMARY KEY, name TEXT, status TEXT, created TEXT, decided_at TEXT, decided_by TEXT)',
  // People who replied well to our cold emails (lib/cold.js). thread holds the emails as JSON.
  `CREATE TABLE IF NOT EXISTS cold_leads (email TEXT PRIMARY KEY, name TEXT, company TEXT, role TEXT, phone TEXT, phone_from TEXT, host TEXT,
    research TEXT, campaign_id TEXT, campaign TEXT, service TEXT, mailbox TEXT, remote INTEGER, replied TEXT, contacted TEXT, positive TEXT,
    reply_text TEXT, reply_at TEXT, thread TEXT, thread_at TEXT, status TEXT, next_call TEXT, owner TEXT, value INTEGER, touched TEXT,
    updated TEXT, push INTEGER DEFAULT 0, removed INTEGER DEFAULT 0, created TEXT)`,
  'CREATE TABLE IF NOT EXISTS cold_state (id TEXT PRIMARY KEY, state TEXT)',
  // What the owner chose on the Settings page (lib/settings.js). value is JSON.
  'CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY, value TEXT, updated TEXT, updated_by TEXT)',
  // The newest speed test of each website (lib/speed.js). result is JSON.
  'CREATE TABLE IF NOT EXISTS speed (host TEXT PRIMARY KEY, result TEXT, created TEXT)',
  // Pictures of each website for the reports (lib/shots.js). result is JSON.
  'CREATE TABLE IF NOT EXISTS shots (host TEXT PRIMARY KEY, result TEXT, created TEXT)',
  // Companies the cold email page has already suggested to each website (lib/outreach/engine.js). result is JSON.
  'CREATE TABLE IF NOT EXISTS shown (host TEXT PRIMARY KEY, result TEXT, created TEXT)',
  // Visits that leave no other record: DPDP checks that could not open the website (kind dpdp), and every
  // cold email audit (kind cold). result is JSON.
  'CREATE TABLE IF NOT EXISTS visits (id TEXT PRIMARY KEY, kind TEXT, host TEXT, result TEXT, created TEXT)',
  'CREATE INDEX IF NOT EXISTS visits_kind ON visits (kind, created)',
  'ALTER TABLE followups ADD COLUMN IF NOT EXISTS owner TEXT',
  'ALTER TABLE notes ADD COLUMN IF NOT EXISTS author TEXT',
  'ALTER TABLE notes ADD COLUMN IF NOT EXISTS kind TEXT',
  'ALTER TABLE requests ADD COLUMN IF NOT EXISTS done_at TEXT',
  'ALTER TABLE requests ADD COLUMN IF NOT EXISTS done_by TEXT',
  // When the person first wrote, when we first answered, and when a meeting or a sale happened.
  'ALTER TABLE cold_leads ADD COLUMN IF NOT EXISTS first_reply TEXT',
  'ALTER TABLE cold_leads ADD COLUMN IF NOT EXISTS answered_at TEXT',
  'ALTER TABLE cold_leads ADD COLUMN IF NOT EXISTS meeting_at TEXT',
  'ALTER TABLE cold_leads ADD COLUMN IF NOT EXISTS won_at TEXT',
  // Read from the emails themselves: when they last wrote, we last wrote to them, and we last passed it to a colleague.
  'ALTER TABLE cold_leads ADD COLUMN IF NOT EXISTS wrote_at TEXT',
  'ALTER TABLE cold_leads ADD COLUMN IF NOT EXISTS our_at TEXT',
  'ALTER TABLE cold_leads ADD COLUMN IF NOT EXISTS passed_at TEXT',
  // Their last words the sales team got an email about.
  'ALTER TABLE cold_leads ADD COLUMN IF NOT EXISTS alerted TEXT',
  ...PG_TABLES.map((t) => `ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`),
];

// Columns added after launch (SQLite only). Each runs once; later runs fail harmlessly.
const MIGRATIONS = [
  'ALTER TABLE leads ADD COLUMN wants_full INTEGER DEFAULT 0', // asked for the complete report
  "ALTER TABLE leads ADD COLUMN kind TEXT DEFAULT 'report'", // 'report', or 'review' when the check failed
  'ALTER TABLE leads ADD COLUMN reason TEXT', // why the check failed, for review requests
  "ALTER TABLE outbox ADD COLUMN channel TEXT DEFAULT 'sheet'", // always 'mail' now; 'sheet' rows are left over from the old Google Sheet
  'ALTER TABLE outbox ADD COLUMN expires TEXT', // emails not sent by then are dropped
  'ALTER TABLE scans ADD COLUMN host TEXT', // the site, to compare with its last check
  'CREATE INDEX IF NOT EXISTS scans_host ON scans (host, created)',
  'ALTER TABLE followups ADD COLUMN owner TEXT', // who in the team looks after this website
  'ALTER TABLE notes ADD COLUMN author TEXT',
  'ALTER TABLE notes ADD COLUMN kind TEXT', // 'log' for lines the app writes itself
  'ALTER TABLE requests ADD COLUMN done_at TEXT', // when a data request was answered
  'ALTER TABLE requests ADD COLUMN done_by TEXT',
  'ALTER TABLE cold_leads ADD COLUMN first_reply TEXT',
  'ALTER TABLE cold_leads ADD COLUMN answered_at TEXT',
  'ALTER TABLE cold_leads ADD COLUMN meeting_at TEXT',
  'ALTER TABLE cold_leads ADD COLUMN won_at TEXT',
  'ALTER TABLE cold_leads ADD COLUMN wrote_at TEXT',
  'ALTER TABLE cold_leads ADD COLUMN our_at TEXT',
  'ALTER TABLE cold_leads ADD COLUMN passed_at TEXT',
  'ALTER TABLE cold_leads ADD COLUMN alerted TEXT',
];

const serverlessHost = () => Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const pgUrl = () => process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL || '';
export const usingOnlineDb = () => Boolean(pgUrl() || process.env.TURSO_DATABASE_URL);
// On a serverless host without an online database, records only last until the next cold start.
export const storageWarning = () => (!usingOnlineDb() && serverlessHost()
  ? 'No online database is set (SUPABASE_DB_URL or TURSO_DATABASE_URL), so leads on this host are temporary and will be lost.' : '');

const plain = (value) => (typeof value === 'bigint' ? Number(value) : value);
const clean = (args) => args.map((a) => (a === undefined ? null : typeof a === 'boolean' ? (a ? 1 : 0) : a));

// Postgres speaks a slightly different SQL. The app's queries are written to suit both;
// this adapter only renumbers placeholders (? to $1, $2…), returns new ids, and turns the
// big-number columns Postgres sends as text back into numbers.
const NUMBER_COLUMNS = new Set(['id', 'lead_id', 'score', 'attempts', 'marketing', 'wants_full', 't', 'tries', 'expires', 'n', 'total', 'below']);
const WITH_ID = /^\s*INSERT INTO (leads|requests|outbox|contacts)\b/i;

export function postgresAdapter(exec) {
  const translate = (sql) => {
    let i = 0;
    const text = sql.replace(/\?/g, () => `$${++i}`);
    return WITH_ID.test(text) ? `${text} RETURNING id` : text;
  };
  const numbers = (row) => {
    for (const key of Object.keys(row)) {
      if (NUMBER_COLUMNS.has(key) && typeof row[key] === 'string' && /^-?\d+$/.test(row[key])) row[key] = Number(row[key]);
    }
    return row;
  };
  const query = async (sql, args = []) => exec(translate(sql), clean(args));
  return {
    dialect: 'postgres',
    all: async (sql, args) => (await query(sql, args)).rows.map(numbers),
    get: async (sql, args) => (await query(sql, args)).rows.map(numbers)[0],
    run: async (sql, args) => {
      const result = await query(sql, args);
      const id = result.rows[0]?.id;
      return { lastInsertRowid: id == null ? null : Number(id), changes: result.count };
    },
  };
}

// No query should take long. A query that does is usually stuck on a connection that died
// while idle; on serverless hosts there is only one connection, so every later query would
// queue behind it until the host stops the function. Writes and table setup get longer:
// giving up on a write that then commits makes the app report a failure that did not happen.
const READ_LIMIT_MS = 15_000;
const WRITE_LIMIT_MS = 45_000;

export async function postgresDriver() {
  const { default: postgres } = await import('postgres');
  const url = new URL(pgUrl());
  // Keep only settings Postgres itself understands (hosting integrations add their own).
  for (const key of [...url.searchParams.keys()]) if (key !== 'sslmode') url.searchParams.delete(key);
  const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  const single = serverlessHost();
  const connect = () => postgres(url.href, {
    prepare: false, // required by Supabase's connection pooler
    max_pipeline: 1, // the pooler gets stuck when a second query is sent before the first is answered
    max: single ? 1 : 5,
    idle_timeout: 20,
    connect_timeout: 10,
    ssl: local ? false : 'require',
    onnotice: false,
  });
  let sql = connect();
  return postgresAdapter(async (text, args) => {
    const current = sql;
    const query = current.unsafe(text, args);
    const ms = /^\s*select\b/i.test(text) ? READ_LIMIT_MS : WRITE_LIMIT_MS;
    let timer;
    const limit = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error('Database query took too long'), { slow: true })), ms);
    });
    try {
      const rows = await Promise.race([query, limit]);
      return { rows: [...rows], count: rows.count ?? 0 };
    } catch (error) {
      if (error.slow) {
        console.error(`Database query took over ${ms / 1000} seconds:`, text.slice(0, 60));
        if (single && sql === current) {
          // The only connection is stuck and every later query waits behind it: drop it,
          // and the next query opens a fresh one.
          sql = connect();
          current.end({ timeout: 0 }).catch(() => {});
        } else if (!single) {
          // With a pool, other requests' queries share it: cancel just this one.
          Promise.resolve().then(() => query.cancel?.()).catch(() => {});
        }
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  });
}

async function onlineDriver() {
  const { createClient } = await import('@libsql/client/web');
  const client = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  const execute = (sql, args = []) => client.execute({ sql, args: clean(args) });
  const rows = (rs) => rs.rows.map((row) => Object.fromEntries(rs.columns.map((c, i) => [c, plain(row[i])])));
  return {
    all: async (sql, args) => rows(await execute(sql, args)),
    get: async (sql, args) => rows(await execute(sql, args))[0],
    run: async (sql, args) => {
      const rs = await execute(sql, args);
      return { lastInsertRowid: plain(rs.lastInsertRowid), changes: rs.rowsAffected };
    },
  };
}

async function fileDriver() {
  const { DatabaseSync } = await import('node:sqlite');
  const dir = process.env.DATA_DIR || (serverlessHost() ? '/tmp/dpdp-data' : path.join(process.cwd(), 'data'));
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, 'app.db'));
  db.exec('PRAGMA busy_timeout = 5000;');
  const toPlain = (row) => (row ? Object.fromEntries(Object.entries(row).map(([k, v]) => [k, plain(v)])) : row);
  return {
    all: async (sql, args = []) => db.prepare(sql).all(...clean(args)).map(toPlain),
    get: async (sql, args = []) => toPlain(db.prepare(sql).get(...clean(args))),
    run: async (sql, args = []) => {
      const r = db.prepare(sql).run(...clean(args));
      return { lastInsertRowid: plain(r.lastInsertRowid), changes: Number(r.changes) };
    },
  };
}

async function prepare(driver) {
  if (driver.dialect === 'postgres') {
    for (const sql of PG_SCHEMA) await driver.run(sql);
  } else {
    for (const sql of SCHEMA) await driver.run(sql);
    for (const sql of MIGRATIONS) await driver.run(sql).catch(() => { /* already there */ });
  }
  return driver;
}

// Tests can run the app's queries against a real Postgres held in memory.
let testDriver;
export function useDriverForTests(driver) {
  testDriver = driver;
  ready = undefined;
}

let ready;
function open() {
  if (!ready) {
    const starting = (async () => {
      if (testDriver) return prepare(testDriver);
      const driver = pgUrl() ? await postgresDriver() : process.env.TURSO_DATABASE_URL ? await onlineDriver() : await fileDriver();
      return prepare(driver);
    })();
    ready = starting;
    // A failed start (bad Turso URL, network) is retried on the next call instead of sticking.
    starting.catch(() => { if (ready === starting) ready = undefined; });
  }
  return ready;
}

// Opens the database ahead of time, so the next real query does not pay for connecting.
export const warmUp = () => open().then(() => undefined);

const all = async (sql, args) => (await open()).all(sql, args);
const get = async (sql, args) => (await open()).get(sql, args);
const run = async (sql, args) => (await open()).run(sql, args);

const newId = () => crypto.randomBytes(24).toString('base64url');
const now = () => new Date().toISOString();

let lastPurge = 0;
export async function purgeOld() {
  // At most once an hour per copy of the app: it is a sweep, not a per-request job.
  if (Date.now() - lastPurge < 3_600_000) return;
  lastPurge = Date.now();
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - BRAND.leadRetentionMonths);
  for (const table of ['leads', 'scans', 'requests', 'outbox', 'mail_log', 'notes', 'contacts', 'speed', 'shots', 'shown', 'visits']) {
    await run(`DELETE FROM ${table} WHERE created < ?`, [cutoff.toISOString()]);
  }
  await run('DELETE FROM followups WHERE updated < ?', [cutoff.toISOString()]);
  await run('DELETE FROM cold_leads WHERE removed = 0 AND COALESCE(NULLIF(replied, \'\'), created) < ?', [cutoff.toISOString()]);
  await run("DELETE FROM team WHERE status <> 'approved' AND created < ?", [cutoff.toISOString()]);
  await run('DELETE FROM hits WHERE t < ?', [Date.now() - 86_400_000]);
  await run('DELETE FROM codes WHERE expires < ?', [Date.now()]);
}

// The site a check belongs to: www.example.in, example.in and https://example.in/page are one site.
export function siteKey(url) {
  try {
    const text = String(url || '').trim();
    return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`).hostname.toLowerCase().replace(/^www\./, '');
  } catch { return ''; }
}

// A deleted website goes to the Archive: only its status changes, to 'archived:' and the status it
// had, so nothing else is lost and it can come back as it was.
const ARCHIVED = 'archived:';
export const isArchived = (status) => String(status || '').startsWith(ARCHIVED);
export const statusBefore = (status) => (isArchived(status) ? status.slice(ARCHIVED.length) : status || 'new');
export async function archiveSite({ host, status, nextCall, owner, leadIds, by }) {
  await saveFollowup({ host, status: ARCHIVED + status, nextCall, owner });
  await addNote(host, 'Deleted. Moved to the Archive.', { author: by, kind: 'log' });
  // Nobody gets an email from us about a website the team has deleted. Alerts to the team still go.
  for (const id of leadIds) {
    for (const row of await all('SELECT id, payload FROM outbox WHERE lead_id = ?', [id])) {
      const mail = JSON.parse(row.payload);
      if (!mail.to) continue;
      await run('DELETE FROM outbox WHERE id = ?', [row.id]);
      await mailDropped(mail.mailId);
    }
  }
}
// Out of the Archive again. why is written in the history. Returns false when it was not there.
// A website that was ignored comes back as new, or it would stay hidden. When it comes back by
// itself, a day planned long ago no longer means anything.
export async function unarchiveSite(host, why, { by = '', keepDay = false } = {}) {
  const f = host && await followupOf(host);
  if (!f || !isArchived(f.status)) return false;
  const before = statusBefore(f.status);
  await run(`UPDATE followups SET status = ?, next_call = ? WHERE host = ? AND status = ?`, [before === 'ignore' ? 'new' : before, keepDay ? f.next_call : '', host, f.status]);
  await addNote(host, `Back from the Archive: ${why}.`, { author: by, kind: 'log' });
  return true;
}
// A visitor is here again. Never a reason to fail what the visitor is doing.
const wake = (host, why) => unarchiveSite(host, why).catch((error) => console.error('Archive:', error.message.split('\n')[0]));

export async function saveScan(result) {
  await purgeOld();
  const id = newId();
  try {
    await run('INSERT INTO scans (id, url, score, result, created, host) VALUES (?, ?, ?, ?, ?, ?)',
      [id, result.finalUrl, result.score, JSON.stringify(result), now(), siteKey(result.finalUrl)]);
    await wake(siteKey(result.finalUrl), 'the website was checked again');
  } catch (error) {
    // A save that answered too late may still have gone through: check before calling it
    // a failure, so the visitor gets their result and a retry does not save it twice.
    if (error.slow && await get('SELECT id FROM scans WHERE id = ?', [id]).catch(() => null)) return id;
    throw error;
  }
  return id;
}

// The most recent earlier check of the same site, if any.
export async function lastScan(host) {
  if (!host) return null;
  const row = await get('SELECT result, created FROM scans WHERE host = ? ORDER BY created DESC LIMIT 1', [host]);
  return row ? { result: JSON.parse(row.result), created: row.created } : null;
}

// Every saved check of one site, newest first: enough to list, not the full results.
export async function scanHistory(host, limit = 30) {
  if (!host) return [];
  const rows = await all('SELECT id, score, created FROM scans WHERE host = ? ORDER BY created DESC LIMIT ?', [host, limit]);
  return rows.map((r) => ({ id: r.id, score: Number(r.score), created: r.created }));
}

export async function getScan(id) {
  const row = await get('SELECT result FROM scans WHERE id = ?', [id]);
  return row ? JSON.parse(row.result) : null;
}

export async function saveLead({ scanId, name, email, phone, marketing, consentText, result, kind = 'report', reason = null }) {
  const token = newId();
  const created = now();
  const { lastInsertRowid } = await run(`INSERT INTO leads (token, scan_id, name, email, phone, marketing, consent_text, url, score, result, created, kind, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [token, scanId ?? null, name, email, phone, marketing ? 1 : 0,
    consentText, result.finalUrl, result.score ?? null, JSON.stringify(result), created, kind, reason]);
  // Someone who plans a cold email campaign says nothing about a DPDP website in the Archive.
  if (kind !== 'campaign') await wake(siteKey(result.finalUrl), kind === 'review' ? 'someone asked for a manual review' : 'someone filled in the form');
  return { token, id: Number(lastInsertRowid), created };
}

export const getLead = (id) => get('SELECT * FROM leads WHERE id = ?', [id]);
export const getLeadByToken = (token) => get('SELECT * FROM leads WHERE token = ?', [token]);
export async function markWantsFull(id) {
  await run('UPDATE leads SET wants_full = 1 WHERE id = ?', [id]);
  const lead = await getLead(id);
  if (lead?.kind !== 'campaign') await wake(siteKey(lead?.url), 'they asked for the complete report');
}

export const listLeads = () => all('SELECT * FROM leads ORDER BY id DESC LIMIT 500');
export const listRequests = () => all('SELECT * FROM requests ORDER BY id DESC LIMIT 500');
export async function deleteLead(id) {
  await run('DELETE FROM leads WHERE id = ?', [id]);
  // Unsent emails about this lead must not reach anyone's inbox after it is erased here.
  await run('DELETE FROM outbox WHERE lead_id = ?', [id]);
  await run('DELETE FROM mail_log WHERE lead_id = ?', [id]);
}

// For the admin lists: every check and enquiry without the bulky results.
export const scanIndex = (limit = 3000) => all('SELECT id, host, url, score, created FROM scans ORDER BY created DESC LIMIT ?', [limit]);
export const leadIndex = (limit = 2000) => all(`SELECT id, token, scan_id, name, email, phone, marketing, url, score, created, kind, reason, wants_full
  FROM leads WHERE COALESCE(kind, 'report') <> 'campaign' ORDER BY id DESC LIMIT ?`, [limit]);
// People who planned a cold email campaign (lib/plans.js). Never part of the DPDP lists or results.
export const planLeads = (limit = 1000) => all("SELECT * FROM leads WHERE kind = 'campaign' ORDER BY id DESC LIMIT ?", [limit]);
export const forgetFollowup = (host) => run('DELETE FROM followups WHERE host = ?', [host]);

// For the monthly results: only what has to be counted.
export const countable = (since) => Promise.all([
  all('SELECT host, url, created FROM scans WHERE created >= ?', [since]),
  all("SELECT url, created FROM leads WHERE COALESCE(kind, 'report') <> 'campaign' AND created >= ?", [since]),
  all("SELECT host, body, created FROM notes WHERE kind = 'log' AND host NOT LIKE 'cold:%' AND created >= ? ORDER BY created", [since]),
  listFollowups(),
]);

export const listFollowups = () => all('SELECT * FROM followups', []);
export const followupOf = (host) => get('SELECT * FROM followups WHERE host = ?', [host]);
export const saveFollowup = ({ host, status, nextCall, owner = '' }) => run(`INSERT INTO followups (host, status, next_call, owner, updated) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT (host) DO UPDATE SET status = excluded.status, next_call = excluded.next_call, owner = excluded.owner, updated = excluded.updated`, [host, status, nextCall, owner, now()]);

export const notesFor = (host) => all('SELECT * FROM notes WHERE host = ? ORDER BY id DESC', [host]);
export const addNote = (host, body, { author = '', kind = 'note' } = {}) =>
  run('INSERT INTO notes (host, body, author, kind, created) VALUES (?, ?, ?, ?, ?)', [host, body, author, kind, now()]);
// Lines the app writes itself are a record of what happened, so they cannot be reworded.
export const updateNote = (id, host, body) => run("UPDATE notes SET body = ? WHERE id = ? AND host = ? AND COALESCE(kind, 'note') <> 'log'", [body, id, host]);
export const deleteNote = (id, host) => run('DELETE FROM notes WHERE id = ? AND host = ?', [id, host]);
export const deleteNotesFor = (host) => run('DELETE FROM notes WHERE host = ?', [host]);

export const listContacts = () => all('SELECT * FROM contacts ORDER BY id DESC LIMIT 3000', []);
export const addContact = ({ host, name, role, email, phone, author = '' }) =>
  run('INSERT INTO contacts (host, name, role, email, phone, author, created) VALUES (?, ?, ?, ?, ?, ?, ?)', [host, name, role, email, phone, author, now()]);
export const updateContact = (id, host, { name, role, email, phone }) =>
  run('UPDATE contacts SET name = ?, role = ?, email = ?, phone = ? WHERE id = ? AND host = ?', [name, role, email, phone, id, host]);
export async function deleteContact(id, host) {
  const { changes } = await run('DELETE FROM contacts WHERE id = ? AND host = ?', [id, host]);
  if (changes) await run('DELETE FROM mail_log WHERE id LIKE ?', [`${contactMail(id)}%`]);
}
export async function updateLead(id, { name, email, phone }) {
  const before = await getLead(id);
  await run('UPDATE leads SET name = ?, email = ?, phone = ? WHERE id = ?', [name, email, phone, id]);
  if (!before || before.email === email) return;
  // Emails still waiting must go to the corrected address, not the old one.
  for (const row of await all('SELECT id, payload FROM outbox WHERE lead_id = ?', [id])) {
    const mail = JSON.parse(row.payload);
    if (mail.to !== before.email) continue;
    await run('UPDATE outbox SET payload = ? WHERE id = ?', [JSON.stringify({ ...mail, to: email }), row.id]);
    await run('UPDATE mail_log SET recipient = ? WHERE id = ?', [email, mail.mailId]);
  }
}

// Everything about one website except its enquiries, which deleteLead removes with their emails.
export async function deleteSite(host, scanIds) {
  await run('DELETE FROM scans WHERE host = ?', [host]);
  for (const id of scanIds) await run('DELETE FROM scans WHERE id = ?', [id]);
  for (const table of ['contacts', 'notes', 'followups', 'speed', 'shots']) await run(`DELETE FROM ${table} WHERE host = ?`, [host]);
  await run("DELETE FROM visits WHERE host = ? AND kind = 'dpdp'", [host]);
}

// ---------- Speed tests ----------

export const getSpeed = async (host) => JSON.parse((await get('SELECT result FROM speed WHERE host = ?', [host]))?.result || 'null');
export const saveSpeed = (host, result) => run(`INSERT INTO speed (host, result, created) VALUES (?, ?, ?)
  ON CONFLICT (host) DO UPDATE SET result = excluded.result, created = excluded.created`, [host, JSON.stringify(result), now()]);

// ---------- Companies already suggested on the cold email page ----------

export const getShown = async (host) => JSON.parse((await get('SELECT result FROM shown WHERE host = ?', [host]))?.result || '[]');
export const saveShown = (host, ids) => run(`INSERT INTO shown (host, result, created) VALUES (?, ?, ?)
  ON CONFLICT (host) DO UPDATE SET result = excluded.result, created = excluded.created`, [host, JSON.stringify(ids), now()]);

// ---------- Visits without a form ----------

// Saving one is never a reason to fail what the visitor is doing: it gives '' when it did not work.
export async function saveVisit(kind, host, result) {
  if (!host) return '';
  const id = newId();
  try {
    await run('INSERT INTO visits (id, kind, host, result, created) VALUES (?, ?, ?, ?, ?)', [id, kind, host, JSON.stringify(result), now()]);
    if (kind === 'dpdp') await wake(host, 'someone tried to check the website again');
    return id;
  } catch (error) { console.error('Visit not saved:', error.message.split('\n')[0]); return ''; }
}
// The same visitor went on, so the same line is filled in further. Only the browser that started it knows its id.
export async function addToVisit(id, changes) {
  if (!/^[\w-]{20,60}$/.test(id || '')) return;
  try {
    const row = await get("SELECT result FROM visits WHERE id = ? AND kind = 'cold'", [id]);
    if (row) await run('UPDATE visits SET result = ? WHERE id = ?', [JSON.stringify({ ...JSON.parse(row.result), ...changes }), id]);
  } catch (error) { console.error('Visit not saved:', error.message.split('\n')[0]); }
}
export const listVisits = async (kind, limit = 3000) => (await all('SELECT id, host, result, created FROM visits WHERE kind = ? ORDER BY created DESC LIMIT ?', [kind, limit])).map((v) => ({ ...JSON.parse(v.result), id: v.id, host: v.host, created: v.created }));
// Everything the cold email page keeps about one website, except the enquiries.
export async function deleteAudited(host) {
  await run("DELETE FROM visits WHERE host = ? AND kind = 'cold'", [host]);
  await run('DELETE FROM shown WHERE host = ?', [host]);
}

// ---------- Pictures for the reports ----------

export const getShots = async (host) => JSON.parse((await get('SELECT result FROM shots WHERE host = ?', [host]))?.result || 'null');
export const saveShots = (host, result) => run(`INSERT INTO shots (host, result, created) VALUES (?, ?, ?)
  ON CONFLICT (host) DO UPDATE SET result = excluded.result, created = excluded.created`, [host, JSON.stringify(result), now()]);

// ---------- Emails about an enquiry ----------

// The record of emails about an enquiry. recipient '' means the sales team.
// status: 'waiting', 'sent', or 'dropped' when it could not be sent in time.
export const logMail = ({ id, leadId, to, subject, html, sendAt }) =>
  run("INSERT INTO mail_log (id, lead_id, recipient, subject, html, status, send_at, created) VALUES (?, ?, ?, ?, ?, 'waiting', ?, ?)",
    [id, leadId, to, subject, html, sendAt, now()]);
// The same record for an email the team sends by hand. False when this draft was sent before, so a
// second tap does nothing. leadId is empty for someone the team added: then no address is kept.
export const claimMail = async ({ id, leadId, to, subject, html }) => (await run("INSERT INTO mail_log (id, lead_id, recipient, subject, html, status, created) VALUES (?, ?, ?, ?, ?, 'waiting', ?) ON CONFLICT (id) DO NOTHING",
  leadId ? [id, leadId, to, subject, html, now()] : [id, null, '', 'Summary report', '', now()])).changes === 1;
// The start of the record's id for someone the team added.
export const contactMail = (id) => `summary-c${Number(id)}-`;
export const mailsForContact = (id) => all('SELECT * FROM mail_log WHERE id LIKE ? ORDER BY created, id', [`${contactMail(id)}%`]);
export const mailSent = (id) => run("UPDATE mail_log SET status = 'sent', sent_at = ?, error = NULL WHERE id = ?", [now(), id]);
export const mailFailed = (id, error) => run('UPDATE mail_log SET error = ? WHERE id = ?', [String(error).slice(0, 200), id]);
export const mailDropped = (id) => run("UPDATE mail_log SET status = 'dropped' WHERE id = ?", [id]);
export const mailsForLead = (leadId) => all('SELECT * FROM mail_log WHERE lead_id = ? ORDER BY created, id', [leadId]);
// Without the email bodies: enough for the list of enquiries.
export const salesMails = () => all("SELECT lead_id, status, error, sent_at FROM mail_log WHERE recipient = '' AND lead_id IS NOT NULL ORDER BY created");

// sendAt delays a row; expires drops an email that
// could not be sent in time, so nobody gets a stale message days later.
export async function enqueue(payload, leadId = null, { sendAt = null, expires = null } = {}) {
  await run("INSERT INTO outbox (lead_id, payload, next_try, created, channel, expires) VALUES (?, ?, ?, ?, 'mail', ?)",
    [leadId, JSON.stringify(payload), sendAt || now(), now(), expires]);
}

// Emails: each one on its own, so one failing email never holds up the others.
export async function dueMail(limit = 20) {
  const t = now();
  const expired = await all("SELECT payload FROM outbox WHERE channel = 'mail' AND expires IS NOT NULL AND expires < ?", [t]);
  if (expired.length) {
    console.error(`Dropping ${expired.length} email(s) that could not be sent in time.`);
    for (const row of expired) await mailDropped(JSON.parse(row.payload).mailId);
    await run("DELETE FROM outbox WHERE channel = 'mail' AND expires IS NOT NULL AND expires < ?", [t]);
  }
  return all("SELECT * FROM outbox WHERE channel = 'mail' AND next_try <= ? ORDER BY id LIMIT ?", [t, limit]);
}

// Emails that failed at least once. Emails booked for later are not counted.
export const mailFailing = async () => (await get("SELECT COUNT(*) AS n FROM outbox WHERE channel = 'mail' AND attempts > 0")).n;
export const mailScheduled = async () => (await get("SELECT COUNT(*) AS n FROM outbox WHERE channel = 'mail' AND attempts = 0 AND next_try > ?", [now()])).n;
export const removeOutbox = (id) => run('DELETE FROM outbox WHERE id = ?', [id]);

// Takes a row for sending. Only one copy of the app can win, so a row is never sent twice
// at the same time. If the sender dies mid-way, the claim lapses after two minutes.
export async function claimOutbox(row) {
  const until = new Date(Date.now() + 120_000).toISOString();
  const { changes } = await run('UPDATE outbox SET next_try = ? WHERE id = ? AND next_try = ?', [until, row.id, row.next_try]);
  return changes === 1;
}

export const FIRST_RETRY_MS = Number(process.env.MAIL_RETRY_MS || 20_000);
// Is an email waiting for its second try?
export const mailRetrying = async () => Number((await get("SELECT COUNT(*) AS n FROM outbox WHERE channel = 'mail' AND attempts = 1 AND next_try <= ?", [new Date(Date.now() + FIRST_RETRY_MS).toISOString()])).n) > 0;
export async function retryOutbox(id, attempts) {
  // Soon after the first failure, then 4, 8 … minutes between tries, at most an hour.
  const wait = attempts === 1 ? FIRST_RETRY_MS : Math.min(60, 2 ** attempts) * 60_000;
  await run('UPDATE outbox SET attempts = ?, next_try = ? WHERE id = ?', [attempts, new Date(Date.now() + wait).toISOString(), id]);
}
// ---------- Cold email leads ----------

const COLD_COLUMNS = ['name', 'company', 'role', 'phone', 'phone_from', 'host', 'research', 'campaign_id', 'campaign', 'service', 'mailbox', 'remote', 'replied', 'contacted', 'positive',
  'reply_text', 'reply_at', 'thread', 'thread_at', 'status', 'next_call', 'owner', 'value', 'touched', 'updated', 'push', 'removed', 'first_reply', 'answered_at', 'meeting_at', 'won_at', 'wrote_at', 'our_at', 'passed_at', 'alerted'];
// Without the emails, which are large. Removed people are only needed when copying from Instantly.
export const coldIndex = (removed = false) => all(`SELECT email, created, ${COLD_COLUMNS.filter((c) => c !== 'thread').join(', ')} FROM cold_leads${removed ? '' : ' WHERE removed = 0'}`, []);
export const getCold = (email) => get('SELECT * FROM cold_leads WHERE email = ? AND removed = 0', [email]);
export const insertCold = (l) => run(`INSERT INTO cold_leads (email, created, ${COLD_COLUMNS.join(', ')}) VALUES (?, ?, ${COLD_COLUMNS.map(() => '?').join(', ')}) ON CONFLICT (email) DO NOTHING`,
  [l.email, now(), ...COLD_COLUMNS.map((c) => l[c] ?? (c === 'push' || c === 'removed' ? 0 : c === 'value' || c === 'remote' ? null : ''))]);
export async function updateCold(email, changes) {
  const columns = Object.keys(changes).filter((c) => COLD_COLUMNS.includes(c));
  if (columns.length) await run(`UPDATE cold_leads SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE email = ?`, [...columns.map((c) => changes[c]), email]);
}
// True for one copy of the app only, so that two of them never send the same alert.
export const claimColdAlert = async (email, wroteAt) => (await run("UPDATE cold_leads SET alerted = ? WHERE email = ? AND COALESCE(alerted, '') < ?", [wroteAt, email, wroteAt])).changes === 1;
// Only the address stays, so that the next copy from Instantly does not bring the person back.
export async function removeCold(email) {
  await updateCold(email, Object.fromEntries(COLD_COLUMNS.map((c) => [c, c === 'removed' ? 1 : c === 'push' ? 0 : c === 'value' || c === 'remote' ? null : ''])));
  await deleteNotesFor(`cold:${email}`);
}
export const coldState = async () => JSON.parse((await get("SELECT state FROM cold_state WHERE id = 'sync'", []))?.state || '{}');
export const saveColdState = (state) => run("INSERT INTO cold_state (id, state) VALUES ('sync', ?) ON CONFLICT (id) DO UPDATE SET state = excluded.state", [JSON.stringify(state)]);

// ---------- Settings ----------

export const listSettings = () => all('SELECT * FROM settings', []);
export const saveSetting = (id, value, by) => run(`INSERT INTO settings (id, value, updated, updated_by) VALUES (?, ?, ?, ?)
  ON CONFLICT (id) DO UPDATE SET value = excluded.value, updated = excluded.updated, updated_by = excluded.updated_by`, [id, JSON.stringify(value), now(), by]);
export const deleteSetting = (id) => run('DELETE FROM settings WHERE id = ?', [id]);

// ---------- The team ----------

export const listTeam = () => all('SELECT * FROM team ORDER BY created DESC LIMIT 1000', []);
export const accessOf = async (email) => (await get('SELECT status FROM team WHERE email = ?', [email]))?.status;
// Puts someone on the waiting list, unless they already had an answer. Returns their status,
// or 'asked' when they have just been added.
export async function askAccess(email, name) {
  const known = await accessOf(email);
  if (known) return known;
  // Anyone with a Google account can ask, so the list cannot grow without end.
  const { n } = await get("SELECT COUNT(*) AS n FROM team WHERE status = 'waiting'", []);
  if (Number(n) >= 200) return 'full';
  const { changes } = await run("INSERT INTO team (email, name, status, created) VALUES (?, ?, 'waiting', ?) ON CONFLICT (email) DO NOTHING", [email, name, now()]);
  return changes === 1 ? 'asked' : accessOf(email);
}
export const decideAccess = (email, status, by) => run('UPDATE team SET status = ?, decided_at = ?, decided_by = ? WHERE email = ?', [status, now(), by, email]);

export const finishRequest = (id, by) => run('UPDATE requests SET done_at = ?, done_by = ? WHERE id = ?', [by ? now() : null, by || null, id]);
export const deleteRequest = (id) => run('DELETE FROM requests WHERE id = ?', [id]);

export async function saveRequest({ email, type, message }) {
  const created = now();
  const { lastInsertRowid } = await run('INSERT INTO requests (email, type, message, created) VALUES (?, ?, ?, ?)', [email, type, message, created]);
  return { id: Number(lastInsertRowid), created };
}

// Rate limiting: at most `max` hits per `windowMs` for this key.
export async function hit(key, max, windowMs) {
  const t = Date.now();
  const { n } = await get('SELECT COUNT(*) AS n FROM hits WHERE key = ? AND t > ?', [key, t - windowMs]);
  if (n >= max) return false;
  await run('INSERT INTO hits (key, t) VALUES (?, ?)', [key, t]);
  return true;
}

export async function countHits(key, windowMs) {
  return Number((await get('SELECT COUNT(*) AS n FROM hits WHERE key = ? AND t > ?', [key, Date.now() - windowMs])).n);
}

// One-time codes.
export const saveCode = (key, hash, expires) =>
  run(`INSERT INTO codes (key, hash, expires, tries) VALUES (?, ?, ?, 0)
    ON CONFLICT (key) DO UPDATE SET hash = excluded.hash, expires = excluded.expires, tries = 0`, [key, hash, expires]);
export const getCode = (key) => get('SELECT * FROM codes WHERE key = ?', [key]);
export const countTry = (key) => run('UPDATE codes SET tries = tries + 1 WHERE key = ?', [key]);
export const deleteCode = (key) => run('DELETE FROM codes WHERE key = ?', [key]);
