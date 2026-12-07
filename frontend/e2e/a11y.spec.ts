import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * Accessibility scan (axe-core) of the main screens: `pnpm a11y`.
 * Needs `pnpm dev` running, like `pnpm visual`. Writes are stubbed, so opening
 * a post doesn't mark it read on the real account.
 *
 * color-contrast is off: the muted and faint text colours are a design choice
 * (Dries, Dec 2026) and fail AA on purpose.
 */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const DISABLED_RULES = ['color-contrast'];

async function stubWrites(page: Page) {
  await page.route(/\/api\/(?!auth\/|bootstrap)/, (route) =>
    route.request().method() === 'GET'
      ? route.fallback()
      : route.fulfill({ contentType: 'application/json', body: '{"ok":true}' }),
  );
}

async function scan(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(400);
  const { violations } = await new AxeBuilder({ page })
    .withTags(TAGS)
    .disableRules(DISABLED_RULES)
    .analyze();
  const summary = violations.map((v) => ({
    rule: v.id,
    impact: v.impact,
    help: v.help,
    targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
  }));
  expect(summary, JSON.stringify(summary, null, 2)).toEqual([]);
}

const posts = (page: Page) => page.getByRole('region', { name: 'Posts' }).getByRole('article');

async function openReader(page: Page) {
  await stubWrites(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
  await posts(page).first().waitFor();
}

const readerScreens: Record<string, (page: Page) => Promise<void>> = {
  list: async () => {},
  menu: async (page) => {
    await page.getByRole('button', { name: 'Open menu' }).click();
  },
  organize: async (page) => {
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.getByRole('button', { name: /^Organize/ }).click();
  },
  settings: async (page) => {
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
  },
  search: async (page) => {
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.getByRole('searchbox', { name: 'Search posts' }).fill('the');
  },
  entry: async (page) => {
    await posts(page).first().getByRole('heading').getByRole('button').click();
  },
};

test.describe('reader', () => {
  for (const [name, act] of Object.entries(readerScreens)) {
    test(name, async ({ page }) => {
      await openReader(page);
      await act(page);
      await scan(page);
    });
  }

  test('closing the menu with Escape returns focus to the menu button', async ({ page }) => {
    await openReader(page);
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();
  });

  test('Cmd/Ctrl+A does not mark the page read', async ({ page }) => {
    const writes: string[] = [];
    page.on('request', (request) => {
      if (request.method() !== 'GET' && request.url().includes('/api/entries')) {
        writes.push(request.url());
      }
    });
    await openReader(page);
    await page.keyboard.press('ControlOrMeta+a');
    await page.waitForTimeout(300);
    expect(writes).toEqual([]);
  });
});

test.describe('signed out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const route of ['/', '/about', '/tips', '/updates', '/notifications']) {
    test(route === '/' ? 'landing' : route.slice(1), async ({ page }) => {
      await page.goto(route);
      await scan(page);
    });
  }
});
