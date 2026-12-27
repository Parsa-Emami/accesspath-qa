import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { evidence, hasFindings, runJourney } from './engine.mjs';
import { fileURLToPath } from 'node:url';

function run(args, exit, env = {}) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('run.mjs', import.meta.url)), ...args], {
    encoding: 'utf8', timeout: 90_000, env: { ...process.env, ...env },
  });
  assert.equal(result.status, exit, result.stderr || result.stdout.slice(0, 500));
  return JSON.parse(result.stdout);
}

test('five offline keyboard journeys inspect each state without claiming human review', () => {
  const report = run([], 0);
  assert.equal(report.status, 'ok');
  assert.deepEqual(report.journeys.map(j => j.id), ['search', 'recovery', 'preferences', 'confirmation', 'gallery']);
  for (const journey of report.journeys) {
    assert.equal(journey.screenReader, 'not_run');
    assert.equal(journey.manualReview, 'not_run');
    assert.ok(journey.focus.length >= 2);
    for (const step of journey.focus) assert.equal(step.actual, step.expected);
    assert.ok(journey.states.length >= 2);
    for (const state of journey.states) {
      assert.ok(state.passedRules > 0);
      assert.deepEqual(state.violations, []);
      assert.ok(Array.isArray(state.incomplete));
    }
  }
});

test('a broken final state exposes image, button and focus regressions separately', () => {
  const report = run(['--regressions'], 1);
  assert.equal(report.status, 'findings');
  const gallery = report.journeys.at(-1);
  assert.equal(gallery.focus.at(-1).expected, 'next');
  assert.notEqual(gallery.focus.at(-1).actual, 'next');
  const violations = gallery.states.at(-1).violations;
  for (const [id, criterion] of [['image-alt', '1.1.1'], ['button-name', '4.1.2']]) {
    const finding = violations.find(rule => rule.id === id);
    assert.deepEqual(finding.wcag22, [criterion]);
    assert.equal(finding.targets.length, 1);
  }
  assert.equal(gallery.screenReader, 'not_run');
});

test('arbitrary input and unavailable browsers fail closed without leaking arguments', () => {
  assert.deepEqual(run(['https://example.invalid/'], 2), { status: 'invalid_input' });
  assert.deepEqual(run([], 2, { ACCESSPATH_CHROMIUM: '/missing/chromium' }), { status: 'run_error' });
});

test('unknown tags stay unmapped and incomplete checks require review', async () => {
  const rule = { id: 'unreviewed', tags: ['wcag2a', 'wcag111'], nodes: [] };
  assert.deepEqual(evidence(rule).wcag22, []);
  assert.deepEqual(evidence({ ...rule, id: 'button-name' }).wcag22, []);
  const clean = { expectedView: true, violations: [], incomplete: [] };
  assert.equal(hasFindings({ focus: [], states: [{ ...clean, incomplete: [rule] }] }), true);
  assert.equal(hasFindings({ focus: [], states: [{ ...clean, expectedView: false }] }), true);
  const focus = [{ expected: 'next', actual: null }];
  assert.equal(hasFindings({ focus, states: [clean] }), true);
  await assert.rejects(runJourney(null, '../untrusted'), /Unknown local journey/);
});
