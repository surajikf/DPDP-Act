// The page limits of the two reports: 4 for the summary, 8 for the detailed one.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeBrowser } from '../lib/browser.js';
import { KINDS, pagesIn, reportHtml, reportPdf } from '../lib/report.js';
import { sample, speed } from './samples.js';

after(closeBrowser);
const NOW = Date.parse('2026-12-28T10:00:00+05:30');
const textOf = (html) => html.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const every = (status, score) => ({ ...sample, score, findings: sample.findings.map((f) => ({ ...f, status })) });
const old = { ...sample, tech: undefined };
const worst = { ...every('fail', 0), tech: { ...sample.tech, checks: sample.tech.checks.map((c) => ({ ...c, state: 'bad' })) } };
const CASES = { 'some gaps': [sample, speed], 'the most gaps': [worst, speed], 'no gaps': [every('pass', 100), speed], 'only open points': [every('review', 60), null], 'no technology and speed': [old, null], 'no technology': [old, speed] };

test('both reports keep to their number of pages', async () => {
  await Promise.all(Object.entries(CASES).flatMap(([name, [result, fast]]) => KINDS.map(async (kind) => {
    const pages = pagesIn(await reportPdf(result, { kind, speed: fast }));
    if (kind === 'summary') assert.equal(pages, name === 'no technology and speed' ? 3 : 4, `summary, ${name}`); else assert.ok(pages >= 6 && pages <= 8, `detailed, ${name}: ${pages}`);
  })));
});

test('nothing odd is printed, and what is missing is said to be missing', () => {
  for (const [name, [result, fast]] of Object.entries(CASES)) for (const kind of KINDS) assert.doesNotMatch(textOf(reportHtml(result, NOW, { kind, speed: fast })), /undefined|null|NaN|\[object|Invalid Date/, `${kind}, ${name}`);
  for (const kind of KINDS) {
    const text = textOf(reportHtml(old, NOW, { kind }));
    assert.match(text, /speed ?(of this website has not been|: not) measured yet/i);
    assert.match(text, /technology of this website was not read/);
    assert.doesNotMatch(text, /Google PageSpeed/);
  }
});

test('the summary says what is wrong, and leaves how to fix it to the detailed report', () => {
  const short = textOf(reportHtml(sample, NOW, { kind: 'summary', speed }));
  const long = textOf(reportHtml(sample, NOW, { speed }));
  for (const text of [short, long]) for (const part of ['WordPress', '38', 'Pictures are larger than they need to be', 'Technical check: 5 of 9']) assert.ok(text.includes(part), part);
  for (const fix of ['Resize the pictures', 'Create a sitemap', 'What must change']) { assert.ok(long.includes(fix), fix); assert.ok(!short.includes(fix), fix); }
  assert.ok(!short.includes('The policy does not list'), 'no detail about a policy that does not exist');
});

test('the summary counts the problems, names every gap and has the whole technical check', () => {
  const text = textOf(reportHtml(sample, NOW, { kind: 'summary', speed }));
  const count = (status) => sample.findings.filter((f) => f.status === status).length;
  const bad = sample.tech.checks.filter((c) => c.state === 'bad').length;
  assert.match(text, new RegExp(`How many problems we found ${count('fail')} DPDP gaps? to close ${count('review')} DPDP points? your team should confirm ${bad} technical points? needs? work ${speed.mobile.causes.length} main causes? of slow loading`));
  for (const c of [...sample.tech.checks.map((x) => x.name), ...speed.mobile.causes.map((x) => x.wrong)]) assert.ok(text.includes(c), c);
  const html = reportHtml(sample, NOW, { kind: 'summary', speed });
  const named = (html.match(/class="found"/g) || []).length + [...html.matchAll(/class="names(?: brief)?">(.*?)<\/div><\/div>/g)].reduce((n, [, rows]) => n + (rows.match(/<b>/g) || []).length, 0);
  assert.equal(named, count('fail'));
});

test('names from a website cannot become part of the page', () => {
  const nasty = { ...sample, tech: { ...sample.tech, tools: [{ group: 'site', name: '<script>x</script>' }], checks: [{ id: 'versions', name: 'Versions', state: 'bad', text: '<img src=x>' }] } };
  for (const kind of KINDS) assert.doesNotMatch(reportHtml(nasty, NOW, { kind, speed }), /<script>x|<img src=x/);
});
