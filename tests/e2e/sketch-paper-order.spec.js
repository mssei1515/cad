const { test, expect, openTestDocument } = require("./test-fixture");

test("paper drag reorders only siblings, keeps descendants and survives history and reload", async ({ page }) => {
  await openTestDocument(page);
  await page.evaluate(() => window.__jot2dTest.resetForHatchTest());
  for (const button of ["addSketchBtn", "addChildSketchBtn", "addSketchBtn", "addChildSketchBtn"]) {
    await page.locator("#" + button).click();
  }
  await page.locator("#finishSketchBtn").click();
  const paper = id => page.locator(`[data-paper-id="${id}"]`);
  const grip = id => paper(id).locator(":scope > .sketch-grip");
  const row = id => paper(id).locator(":scope > .sketch-item");
  const ids = () => page.locator(".sketch-paper").evaluateAll(nodes => nodes.map(node => node.dataset.paperId));
  const drag = (a, b) => grip(a).dragTo(row(b), { targetPosition: { x: 90, y: 4 } });
  const original = ["S1", "S2", "S3", "S4", "S5"];
  expect(await ids()).toEqual(original);
  await expect(page.locator(".sketch-item .tree-segment")).toHaveCount(0);
  const name = row("S4").locator(".sketchActivateBtn");
  await page.mouse.move(900, 800);
  const beforeHover = await name.boundingBox();
  await name.hover();
  await expect(row("S4").locator(".sketchEditBtn")).toBeVisible();
  expect(await name.boundingBox()).toEqual(beforeHover);
  expect((await row("S4").boundingBox()).height).toBe(21);
  await drag("S4", "S1");
  expect(await ids()).toEqual(original);
  await drag("S4", "S3");
  expect(await ids()).toEqual(["S1", "S2", "S4", "S5", "S3"]);
  await drag("S2", "S1");
  const reordered = ["S2", "S4", "S5", "S3", "S1"];
  expect(await ids()).toEqual(reordered);
  await page.keyboard.press("Control+z");
  expect(await ids()).toEqual(["S1", "S2", "S4", "S5", "S3"]);
  await page.keyboard.press("Control+y");
  expect(await ids()).toEqual(reordered);
  await page.evaluate(() => {
    const api = window.__jot2dTest;
    return api.loadDocumentFixtureForDragTest(api.sketchMoveStateForTest().serialized, "papers.jot2d");
  });
  expect(await ids()).toEqual(reordered);
  await grip("S2").press("ArrowDown");
  expect(await ids()).toEqual(["S1", "S2", "S4", "S5", "S3"]);
});
