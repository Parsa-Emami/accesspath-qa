import { createRequire } from 'node:module';

async function main(args) {
  if (args.length && !(args.length === 1 && args[0] === '--regressions')) {
    return { status: 'invalid_input' };
  }
  const { chromium } = await import('playwright-core');
  const { default: axe } = await import('axe-core');
  const { hasFindings, journeyIds, runJourney } = await import('./engine.mjs');
  const browser = await chromium.launch({ executablePath: process.env.ACCESSPATH_CHROMIUM });
  try {
    const journeys = [];
    for (const id of journeyIds) journeys.push(await runJourney(browser, id, args.length === 1));
    return {
      schema: 1, status: journeys.some(hasFindings) ? 'findings' : 'ok',
      mode: args.length ? 'regressions' : 'baseline',
      tools: { chromium: browser.version(), playwright: createRequire(import.meta.url)('playwright-core/package.json').version, axe: axe.version },
      journeys,
    };
  } finally {
    await browser.close();
  }
}

const report = await main(process.argv.slice(2)).catch(() => ({ status: 'run_error' }));
console.log(JSON.stringify(report));
process.exitCode = report.status === 'ok' ? 0 : report.status === 'findings' ? 1 : 2;
