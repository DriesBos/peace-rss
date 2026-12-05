import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';

/**
 * Screenshot baselines for the Sass -> Tailwind migration.
 * API responses are recorded once (VISUAL_RECORD=1) and replayed afterwards,
 * feed images are swapped for a flat placeholder and the clock is frozen, so
 * only styling changes show up as diffs.
 */
const RECORD = process.env.VISUAL_RECORD === '1';
const NOW = new Date('2026-12-05T15:00:00Z');
const PLACEHOLDER_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#b4b4b4"/></svg>';

type Prefs = { theme?: 'light' | 'dark' | 'night'; font?: 'sans-serif' | 'serif'; size?: 'default' | 'larger' };

const VARIANTS: Record<string, Prefs> = {
  light: {},
  dark: { theme: 'dark' },
  night: { theme: 'night' },
  serif: { font: 'serif' },
  larger: { size: 'larger' },
};

async function prepare(page: Page, name: string, prefs: Prefs) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript((p) => {
    localStorage.setItem('peace-rss-theme', p.theme ?? 'light');
    localStorage.setItem('peace-rss-font-family', p.font ?? 'sans-serif');
    localStorage.setItem('peace-rss-type-size', p.size ?? 'default');
  }, prefs);
  // Feed images: a flat placeholder keeps layout without depending on remote hosts.
  await page.route(/^https?:\/\/(?!localhost)/, (route) =>
    route.request().resourceType() === 'image'
      ? route.fulfill({ contentType: 'image/svg+xml', body: PLACEHOLDER_SVG })
      : route.abort(),
  );
  await page.routeFromHAR(path.join(__dirname, '.local/har', `${name}.har`), {
    url: /\/api\/(?!auth\/)/,
    update: RECORD,
    updateContent: 'embed',
    notFound: 'fallback',
  });
  // Never write to the real account: opening an entry would mark it read.
  await page.route(/\/api\/(?!auth\/|bootstrap)/, (route) =>
    route.request().method() === 'GET'
      ? route.fallback()
      : route.fulfill({ contentType: 'application/json', body: '{"ok":true}' }),
  );
}

async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

const entryCards = (page: Page) =>
  page.getByRole('main').getByRole('button').filter({ has: page.getByRole('heading', { level: 1 }) });

async function openReader(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Menu', exact: true }).first()).toBeVisible();
  await entryCards(page).first().waitFor();
  await settle(page);
}

const readerScreens: Record<string, (page: Page) => Promise<void>> = {
  list: async () => {},
  tags: async (page) => {
    await page.getByRole('button', { name: 'Toggle tags' }).click();
  },
  search: async (page) => {
    await page.getByRole('button', { name: 'Open search' }).click();
  },
  menu: async (page) => {
    await page.getByRole('button', { name: 'Menu', exact: true }).first().click();
  },
  entry: async (page) => {
    await entryCards(page).first().getByRole('heading').click();
  },
  'entry-body': async (page) => {
    await entryCards(page).first().getByRole('heading').click();
    await settle(page);
    await page.evaluate(() => {
      const panel = document.querySelector('[aria-label="Entry details"]');
      const scroller = [panel, ...(panel?.querySelectorAll('*') ?? [])].find(
        (el) => el && el.scrollHeight > el.clientHeight + 10 && getComputedStyle(el).overflowY !== 'visible',
      );
      scroller?.scrollBy(0, 700);
    });
  },
  stack: async (page) => {
    await page.getByRole('button', { name: /^Show all \d+ posts/ }).first().click();
  },
};

const VARIANT_SCREENS = new Set(['list', 'menu', 'entry', 'entry-body']);

test.describe('reader', () => {
  for (const [screen, act] of Object.entries(readerScreens)) {
    for (const [variant, prefs] of Object.entries(VARIANTS)) {
      if (variant !== 'light' && !VARIANT_SCREENS.has(screen)) continue;
      test(`${screen} ${variant}`, async ({ page }) => {
        await prepare(page, `reader-${screen}-${variant}`, prefs);
        await openReader(page);
        await act(page);
        await settle(page);
        await expect(page).toHaveScreenshot(`reader-${screen}-${variant}.png`);
      });
    }
  }
});

test.describe('signed out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const route of ['/', '/about', '/tips', '/updates', '/notifications']) {
    const name = route === '/' ? 'landing' : route.slice(1);
    test(name, async ({ page }) => {
      await prepare(page, `public-${name}`, {});
      await page.goto(route);
      await settle(page);
      await expect(page).toHaveScreenshot(`public-${name}.png`, { fullPage: true });
    });
  }
});

test.describe('dev pages', () => {
  for (const pageName of ['type', 'components', 'styles']) {
    for (const [variant, prefs] of Object.entries(VARIANTS)) {
      if (variant !== 'light' && pageName === 'styles') continue;
      test(`${pageName} ${variant}`, async ({ page }) => {
        await prepare(page, `dev-${pageName}-${variant}`, prefs);
        await page.goto(`/dev/${pageName}`);
        await settle(page);
        await expect(page).toHaveScreenshot(`dev-${pageName}-${variant}.png`, { fullPage: true });
      });
    }
  }
});
