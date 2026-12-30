// The page limits of the two reports: 3 for the summary, at most 14 for the detailed one.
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
    if (kind === 'summary') assert.equal(pages, 3, `summary, ${name}`); else assert.ok(pages >= 6 && pages <= 14, `detailed, ${name}: ${pages}`);
  })));
});

test('nothing odd is printed, and what is missing is said to be missing', () => {
  for (const [name, [result, fast]] of Object.entries(CASES)) for (const kind of KINDS) assert.doesNotMatch(textOf(reportHtml(result, NOW, { kind, speed: fast })), /undefined|null|NaN|\[object|Invalid Date/, `${kind}, ${name}`);
  const [short, long] = KINDS.map((kind) => textOf(reportHtml(old, NOW, { kind })));
  assert.match(short, /not measured the technology and the speed of this website yet/);
  assert.match(long, /speed of this website has not been measured yet[\s\S]*|technology of this website was not read/i);
  for (const text of [short, long]) assert.doesNotMatch(text, /Google PageSpeed/);
});

test('the summary says what is wrong, and leaves how to fix it to the detailed report', () => {
  const short = textOf(reportHtml(sample, NOW, { kind: 'summary', speed }));
  const long = textOf(reportHtml(sample, NOW, { speed }));
  for (const text of [short, long]) for (const part of ['38', '₹250 crore', 'upper limits, not automatic charges', 'not legal advice']) assert.ok(text.includes(part), part);
  for (const fix of ['Resize the pictures', 'Create a sitemap', 'What to correct', 'add the missing settings', 'Score by area']) { assert.ok(long.includes(fix), fix); assert.ok(!short.includes(fix), fix); }
  for (const text of [short, long]) assert.match(text, /What your website is built with[\s\S]*WordPress[\s\S]*Google Analytics/);
  assert.match(short, /Technical check: \d+ of \d+ points are good/);
  assert.match(long, /Records which pages people open and what they click\./, 'each kind of tool is explained');
  assert.ok(!short.includes('The policy does not list'), 'no detail about a policy that does not exist');
});

test('the summary names five problems, counts the others without giving them away, and makes nothing up', () => {
  const html = reportHtml(sample, NOW, { kind: 'summary', speed });
  const text = textOf(html);
  const count = (status) => sample.findings.filter((f) => f.status === status).length;
  const bad = sample.tech.checks.filter((c) => c.state === 'bad' && !sample.findings.some((f) => f.id === c.id && f.status === 'fail')).length;
  const total = count('fail') + bad + speed.mobile.causes.length;
  assert.match(text, /136 days? left/);
  assert.match(text, new RegExp(`${total} problems on your website`));
  const second = html.split('<section')[2];
  assert.equal((second.match(/<div><h3>/g) || []).length, 5);
  assert.match(text, new RegExp(`${total - 5} more problems found`));
  assert.match(text, /in the detailed report\. Talk to our team/);
  const kinds = text.match(/more problems found (.*?)\. They are/)[1].match(/\d+/g).map(Number);
  assert.equal(kinds.reduce((a, b) => a + b, 0), total - 5, 'the parts add up');
  for (const c of speed.mobile.causes) assert.ok(!html.includes(c.wrong), `${c.wrong}: not even under the blur`);
  const few = { ...sample, tech: undefined, findings: sample.findings.map((f) => ({ ...f, status: ['form-notice', 'https'].includes(f.id) ? 'fail' : 'pass' })) };
  assert.match(textOf(reportHtml(few, NOW, { kind: 'summary' })), /2 problems on your website/);
  assert.doesNotMatch(reportHtml(few, NOW, { kind: 'summary' }), /class="locked"|Here are 5/, 'nothing is hidden when all are named');
  const fine = textOf(reportHtml(every('pass', 100), NOW, { kind: 'summary', speed: null }));
  assert.doesNotMatch(fine, /not ready|privacy gap/, 'a good website is not called bad');
  const late = textOf(reportHtml(sample, Date.parse('2027-06-01T10:00:00+05:30'), { kind: 'summary', speed }));
  assert.match(late, /The law already applies/);
  assert.doesNotMatch(late, /days? left|only about/);
});

test('both reports count, name and number the same problems', () => {
  const few = { ...sample, findings: sample.findings.map((f) => ({ ...f, status: ['form-notice', 'https'].includes(f.id) ? 'fail' : 'pass' })) };
  const clean = { ...sample, findings: sample.findings.map((f) => ({ ...f, status: 'pass' })) };
  for (const [name, [result, fast]] of Object.entries({ ...CASES, few: [few, speed], clean: [clean, speed] })) {
    const [short, long] = KINDS.map((kind) => reportHtml(result, NOW, { kind, speed: fast }));
    const total = (html) => textOf(html).match(/(\d+) problems? on the website(: [^.]*?(?=\s+\d+ ))?/)?.slice(1).join('');
    assert.equal(total(short), total(long), `${name}: the same total and parts`);
    const numbered = [...long.split('<h2>The plan')[0].matchAll(/<(?:h3|b)>(\d+)\. ([^<]+)</g)].map(([, n, text]) => [Number(n), text]);
    assert.deepEqual(numbered.map(([n]) => n), numbered.map((_, i) => i + 1), `${name}: every number once, in order`);
    assert.equal(numbered.length, Number.parseInt(total(long), 10), `${name}: every problem is in the detailed report`);
    const named = [...short.matchAll(/<h3>(\d+)\. ([^<]+)</g)].map(([, n, text]) => [Number(n), text]);
    assert.equal(named.length, Math.min(5, numbered.length), name);
    assert.deepEqual(named, numbered.slice(0, named.length), `${name}: the same names and numbers`);
  }
});

test('names from a website cannot become part of the page', () => {
  const nasty = { ...sample, tech: { ...sample.tech, tools: [{ group: 'site', name: '<script>x</script>' }], checks: [{ id: 'versions', name: 'Versions', state: 'bad', text: '<img src=x>' }] } };
  for (const kind of KINDS) assert.doesNotMatch(reportHtml(nasty, NOW, { kind, speed }), /<script>x|<img src=x/);
});
