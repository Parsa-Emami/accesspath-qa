import { readFile } from 'node:fs/promises';
import axe from 'axe-core';

const reviewed = { 'image-alt': ['1.1.1'], 'button-name': ['4.1.2'], label: ['4.1.2'] };

export function evidence(rule) {
  const tags = rule.tags.filter(tag => /^wcag\d+$/.test(tag));
  const wcag22 = (reviewed[rule.id] ?? []).filter(sc => tags.includes('wcag' + sc.replaceAll('.', '')));
  return { id: rule.id, impact: rule.impact, tags, wcag22, targets: rule.nodes.map(node => node.target) };
}

export function hasFindings(journey) {
  return journey.focus.some(step => step.expected !== step.actual)
    || journey.states.some(state => !state.expectedView || state.violations.length > 0 || state.incomplete.length > 0);
}

const journeys = {
  async search({ page, press, scan }) {
    await press('Tab', 'query');
    await page.keyboard.type('elm');
    await press('Enter', 'query');
    await scan('filtered', () => document.querySelector('li:not([hidden])')?.textContent === 'Elm Street'
      && document.querySelector('[role=status]').textContent === '1 stop');
    await press('Tab', 'search');
    await press('Tab', 'clear');
    await press('Enter', 'query');
    await scan('cleared', () => !document.querySelector('#query').value
      && document.querySelectorAll('li:not([hidden])').length === 2);
  },
  async recovery({ page, press, scan }) {
    await press('Tab', 'email');
    await press('Tab', 'subscribe');
    await press('Enter', 'email');
    await scan('invalid', () => document.querySelector('#email').getAttribute('aria-invalid') === 'true'
      && document.querySelector('#hint').textContent.includes('reader@example.test'));
    await page.keyboard.type('reader@example.test');
    await press('Tab', 'subscribe');
    await press('Enter', 'subscribe');
    await scan('corrected', () => !document.querySelector('#hint').textContent
      && document.querySelector('#email').getAttribute('aria-invalid') === 'false'
      && document.querySelector('[role=status]').textContent === 'Subscription saved.');
  },
  async preferences({ press, scan }) {
    await press('Tab', 'options');
    await press('Enter', 'options');
    await press('Tab', 'large');
    await press('Space', 'large');
    await scan('expanded', () => document.querySelector('#options').getAttribute('aria-expanded') === 'true'
      && document.querySelector('#large').checked && !document.querySelector('#panel').hidden);
    await press('Shift+Tab', 'options');
    await press('Enter', 'options');
    await press('Tab', 'skip');
    await scan('collapsed', () => document.querySelector('#panel').hidden
      && document.querySelector('#options').getAttribute('aria-expanded') === 'false');
  },
  async confirmation({ press, scan }) {
    await press('Tab', 'review');
    await press('Enter', 'cancel');
    await scan('open', () => document.querySelector('dialog').open);
    await press('Escape', 'review');
    await scan('dismissed', () => !document.querySelector('dialog').open
      && document.querySelector('[role=status]').textContent === 'No route confirmed.');
    await press('Enter', 'cancel');
    await press('Tab', 'confirm');
    await press('Shift+Tab', 'cancel');
    await press('Tab', 'confirm');
    await press('Enter', 'review');
    await scan('confirmed', () => !document.querySelector('dialog').open
      && document.querySelector('[role=status]').textContent === 'Elm Street confirmed.');
  },
  async gallery({ page, press, scan, regressions }) {
    await press('Tab', 'next');
    if (regressions) {
      await page.evaluate(() => {
        const next = document.querySelector('#next');
        next.addEventListener('click', () => {
          document.querySelector('#sign').removeAttribute('alt');
          next.textContent = '';
          next.blur();
        });
      });
    }
    await press('Enter', 'next');
    await page.locator('#sign').evaluate(image => image.decode());
    await scan('second-sign', () => document.querySelector('#sign').naturalWidth > 0
      && document.querySelector('[role=status]').textContent === 'Sign 2 of 2');
  },
};

export async function runJourney(browser, id, regressions) {
  if (!Object.hasOwn(journeys, id)) throw Error('Unknown local journey');
  const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
  try {
    let fixtureError = false;
    await context.route('**/*', route => {
      fixtureError = true;
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', () => { fixtureError = true; });
    const html = await readFile(new URL('fixtures/' + id + '.html', import.meta.url), 'utf8');
    await page.setContent(html);
    await page.addScriptTag({ content: axe.source });
    const focus = [];
    const states = [];
    async function press(key, expected) {
      await page.keyboard.press(key);
      const actual = await page.evaluate(() => document.activeElement?.id || null);
      focus.push({ key, expected, actual });
    }
    async function scan(name, check = () => true) {
      const expectedView = await page.evaluate(check);
      const results = await page.evaluate(async () => {
        const { passes, violations, incomplete } = await window.axe.run(document);
        return { passedRules: passes.length, violations, incomplete };
      });
      states.push({ name, expectedView, passedRules: results.passedRules,
        violations: results.violations.map(evidence), incomplete: results.incomplete.map(evidence) });
    }
    await scan('initial');
    await journeys[id]({ page, press, scan, regressions });
    if (fixtureError) throw Error('Fixture failed or attempted a resource request');
    return { id, focus, states, screenReader: 'not_run', manualReview: 'not_run' };
  } finally {
    await context.close();
  }
}

export const journeyIds = Object.keys(journeys);
