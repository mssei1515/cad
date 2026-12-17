const playwright = require("@playwright/test");

const EXPECTED_CONSOLE_ERRORS = new Set([]);
const test = playwright.test.extend({
  page: async ({ page }, use) => {
    const runtimeErrors = [];

    page.on("pageerror", (error) => {
      runtimeErrors.push(`pageerror: ${error.stack || error.message}`);
    });
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const text = message.text();
      if (!EXPECTED_CONSOLE_ERRORS.has(text)) runtimeErrors.push(`console.error: ${text}`);
    });
    await page.addInitScript(() => {
      window.addEventListener("unhandledrejection", (event) => {
        const reason = event.reason;
        const detail = reason instanceof Error ? reason.stack || reason.message : String(reason);
        console.error(`[unhandledrejection] ${detail}`);
      });
    });

    await use(page);
    playwright.expect(runtimeErrors, runtimeErrors.join("\n")).toEqual([]);
  },
});

async function openTestDocument(page) {
  await page.goto("/index.html?test=1");
  await page.waitForFunction(() => window.__jot2dTest);
}

// Imported documents open in overview. Editing scenarios must enter their sketch explicitly.
async function importForEditing(page, data, fileName) {
  const result = await page.evaluate(({ data, fileName }) => window.__jot2dTest.importDocumentNameFixture(data, fileName), { data, fileName });
  playwright.expect(result.success).toBe(true);
  const id = data.activeSketchId || "S1";
  await page.locator(`.sketch-item[data-id="${id}"] .sketchActivateBtn`).dblclick();
  await page.mouse.move(0, 0);
  await page.keyboard.press("Escape");
  return result;
}

async function completeBlockEdit(page) {
  await page.click("#completeBlockEditBtn");
  const dialog = page.locator("#choiceDialog");
  if (await dialog.isVisible()) await dialog.locator('[data-choice-value="true"]').click();
}

async function revealToolbarTool(page, selector) {
  const button = page.locator(selector);
  if (await button.isVisible()) return;
  const menuId = await button.evaluate(element => element.closest('[data-flyout-menu]')?.id);
  if (menuId) await page.locator('[data-flyout-toggle][aria-controls="' + menuId + '"]').click();
}

module.exports = { revealToolbarTool, test, expect: playwright.expect, openTestDocument, importForEditing, completeBlockEdit };
