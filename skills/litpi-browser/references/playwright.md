# Driving a page with Playwright

Use this when the project already lists Playwright and you have no browser tool of your own.

## Where the script goes and how it runs

Node looks for `playwright` from the script's own folder upward. A script in `/tmp` never finds the project's copy. Save
the script as a throwaway file inside the project (for example `./.browser-check.mjs`) and run it with
`node ./.browser-check.mjs <address> <picture folder>`. Delete it at the end, and never `git add` it.

Use the package the project lists: `playwright` or `playwright-core`. If it lists only `@playwright/test`, import
`chromium` from that package instead.

If the launch fails with a message that an executable does not exist, the browser files were never downloaded. Fetching
them (`npx playwright install chromium`) is an install: ask the user first, with one yes-or-no question.

## A script that works

```js
import { chromium } from 'playwright';

const [, , url, shots] = process.argv; // shots: a temporary folder you made, so no picture lands in the project
const found = [];
const browser = await chromium.launch(); // headless, a new profile every time
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error') found.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => found.push(`exception: ${e.message}`));
page.on('requestfailed', (r) => found.push(`failed: ${r.url()} ${r.failure()?.errorText}`));
page.on('response', (r) => { if (r.status() >= 400) found.push(`${r.status()}: ${r.url()}`); });
try {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.screenshot({ path: `${shots}/before.png`, fullPage: true });
  await page.getByLabel('Email').fill('test@example.com');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Saved').waitFor(); // a sign, not a pause
  console.log(page.url(), await page.title());
  await page.screenshot({ path: `${shots}/after.png`, fullPage: true });
} finally {
  console.log(found.join('\n') || 'no console errors or failed requests');
  await browser.close(); // always, also after a failure
}
```

Change the lines in the middle to the task. Keep the listeners and the `finally`.

## How to find things

- By role and name: `getByRole('button', { name: 'Save' })`, `getByRole('link', ...)`, `getByRole('textbox', ...)`.
  By label: `getByLabel('Email')`. By text: `getByText('Saved')`. Add `exact: true` when one name contains another.
- To read what is on the page when you do not know it yet, use `page.locator('body').ariaSnapshot()` if your version has
  it. Otherwise list controls with `page.getByRole('button').allInnerTexts()` and the same for links and textboxes.
- Open shadow roots are searched by role and text locators. Content in an iframe needs
  `page.frameLocator('iframe[name="x"]')` first.

## Errors that mislead

- `strict mode violation`: the locator matched more than one element. Make the name exact or narrow it to a region.
  Take `.first()` only when you know which one is meant.
- `element intercepts pointer events`: an overlay (cookie banner, modal, sticky header) covers it. Look at a picture and
  close the overlay the way a person would.
- `Timeout ... waiting for`: the sign never came. Take a picture now. The page may show an error, a login, or other
  text than you expected.
- `net::ERR_CONNECTION_REFUSED`: the server is not up, or listens on another address. Check what it printed.
- `Executable doesn't exist`: the browser was not downloaded. Ask the user before installing.

## Other things you will need

- **A new tab:** `const [popup] = await Promise.all([context.waitForEvent('page'), link.click()])`.
- **A download:** `const [file] = await Promise.all([page.waitForEvent('download'), button.click()])`, then
  `await file.saveAs('out/name.pdf')`.
- **An upload:** `await page.getByLabel('File').setInputFiles('path/to/test-file.txt')`. A test file you made, not the
  user's files, unless they named one.
- **A dialog:** `alert` and `confirm` are dismissed on their own unless a listener answers. Accept one with
  `page.on('dialog', (d) => d.accept())` only for an action the user approved.
- **A failing request on purpose:** `await page.route('**/api/save', (r) => r.abort())`, then check the page shows an
  error and does not lose the typed input.
- **Narrow, dark, Korean:** pass these to `browser.newContext`:
  `{ viewport: { width: 390, height: 844 }, colorScheme: 'dark', locale: 'ko-KR' }`.
- **A login:** a test account the user names, entered by the user. Do not read a saved session of theirs.

Wait for something visible. `waitForLoadState('networkidle')` times out on a page that polls and returns too early on
one that loads late.
