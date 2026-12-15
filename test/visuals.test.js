import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finesHtml, glance, growthHtml, hero, visitHtml } from '../lib/visuals.js';

const f = (status, area = 'Forms', penaltyCrore = 50) => ({ id: status, area, status, weight: 3, penaltyCrore });
const findings = [f('fail'), f('review'), f('pass'), f('na', 'Children', 200), f('review', 'Security', 250)];

test('the charts count the real checks', () => {
  const html = glance({ findings });
  assert.equal(html.split('<div class="key">')[0].match(/class="m /g).length, 4);
  assert.doesNotMatch(html, /Children/);
  assert.match(hero({ score: 40, findings }), /stroke-dasharray="40 200"/);
});

test('charts with nothing to show are left out', () => {
  assert.equal(visitHtml({}), '');
  assert.equal(growthHtml({ score: 100 }), '');
  assert.doesNotMatch(growthHtml({ score: 40 }), /quick|undefined|NaN/);
});

test('only fines for problems we found are picked out', () => {
  const html = finesHtml(findings);
  assert.equal(html.match(/Covers problems we found/g).length, 1);
  assert.match(html, /Only points to check here/);
  assert.match(html, /not what a company will have to pay/);
});
