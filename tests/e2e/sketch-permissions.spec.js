const { test, expect, openTestDocument } = require('./test-fixture');

function fixture(active = 'S2', locked = false) {
  return { version: 11, documentName: 'Sketch permissions', activeSketchId: active,
    sketches: [{ id: 'ROOT', name: 'Root Sketch', kind: 'root', parentSketchId: null },
      { id: 'S1', name: 'Source', kind: 'sketch', parentSketchId: 'ROOT', locked },
      { id: 'S2', name: 'Destination', kind: 'sketch', parentSketchId: 'ROOT' }],
    points: [{ id: 'P1', x: -60, y: 0, kind: 'endpoint', sketchId: 'S1' },
      { id: 'P2', x: 60, y: 0, kind: 'endpoint', sketchId: 'S1' },
      { id: 'P3', x: -40, y: 60, kind: 'endpoint', sketchId: 'S2' },
      { id: 'P4', x: 40, y: 60, kind: 'endpoint', sketchId: 'S2' }],
    lines: [{ id: 'L1', p1: 'P1', p2: 'P2', sketchId: 'S1' }, { id: 'L2', p1: 'P3', p2: 'P4', sketchId: 'S2' }],
    constraints: [{ type: 'distance', p1: 'P1', p2: 'P2', target: 120, expression: '120', parameterName: 'd1', sketchId: 'S1', enabled: true,
      dimension: { kind: 'aligned', offset: 25 } }],
    circles: [], arcs: [], splines: [], annotations: [], hatches: [], referenceImages: [],
    blockDefinitions: [], blockInstances: [], parameters: [], nextDimensionParameterIndex: 2 };
}
async function setup(page, data) {
  await openTestDocument(page);
  const result = await page.evaluate(data => window.__jot2dTest.loadDocumentFixtureForDragTest(data), data);
  expect(result.success).toBe(true);
  await page.evaluate(() => window.__jot2dTest.fitAllGeometryForTest());
}
const state = page => page.evaluate(() => {
  const { savedAt, ...model } = window.__jot2dTest.serializedModelForTest();
  return model;
});
const position = (page, x, y) => page.evaluate(p => window.__jot2dTest.worldClientPositionForTest(p), { x, y });
async function selectLine(page) { const p = await position(page, 0, 0); await page.mouse.click(p.x, p.y); return p; }
async function group(page, category) {
  const row = page.locator('.sketch-item[data-id="S1"]');
  const expand = row.locator('.sketchExpandBtn');
  if (await expand.getAttribute('aria-expanded') !== 'true') await expand.click();
  const g = page.locator(`.sketch-group-row[data-sketch-id="S1"][data-category="${category}"]`);
  if (await g.getAttribute('aria-expanded') !== 'true') await g.click();
}

for (const active of ['S1', 'S2']) for (const locked of [false, true]) {
  test(`existing edits preserve owner and drawing sketch: drawing=${active}, locked=${locked}`, async ({ page }) => {
    await setup(page, fixture(active, locked));
    const before = await state(page);
    const p = await selectLine(page);
    if (active !== 'S1') {
      expect((await page.evaluate(() => window.__jot2dTest.selectedGeometryIdsForTest())).lines).toEqual([]);
      await page.keyboard.down('Alt'); await selectLine(page); await page.keyboard.up('Alt');
      await expect(page.locator('#propertiesPanel .properties-read-only')).toBeVisible();
      await page.keyboard.press('Delete');
      expect(await state(page)).toEqual(before);
    }
    const editable = active === 'S1' && !locked;
    await group(page, 'line');
    await expect(page.locator('.sketch-object-row[data-id="L1"]')).toHaveClass(/selected/);
    const construction = page.locator('#propertiesPanel [data-property="construction"]');
    if (!editable) await expect(construction).toBeDisabled(); else await expect(construction).toBeEnabled();
    await construction.evaluate(input => { input.checked = true; input.dispatchEvent(new Event('change', { bubbles: true })); });
    expect((await state(page)).lines.find(l => l.id === 'L1').construction).toBe(editable);
    await page.mouse.move(p.x, p.y); await page.mouse.down();
    await page.mouse.move(p.x + 25, p.y - 20, { steps: 5 }); await page.mouse.up();
    const moved = await state(page);
    expect(moved.activeSketchId).toBe(active);
    expect(moved.points.filter(p => p.sketchId === 'S2')).toEqual(before.points.filter(p => p.sketchId === 'S2'));
    if (!editable) expect(moved.points).toEqual(before.points);
    else {
      expect(moved.points).not.toEqual(before.points);
      const [a,b] = moved.points.filter(p => p.sketchId === 'S1');
      expect(Math.hypot(a.x-b.x,a.y-b.y)).toBeCloseTo(120, 3);
    }
    await page.keyboard.press('Delete');
    expect((await state(page)).lines.some(l => l.id === 'L1')).toBe(!editable);
    expect((await state(page)).activeSketchId).toBe(active);
  });
}

test('inactive dimension is read only in tree and parameters until explicit activation', async ({ page }) => {
  await setup(page, fixture());
  const before = await state(page);
  await group(page, 'dimension');
  const row = page.locator('.sketch-object-row[data-sketch-id="S1"][data-object-kind="constraint"]');
  await row.click();
  const expression = page.locator('#propertiesPanel [data-property="constraint-expression"]');
  await expect(expression).toBeDisabled();
  await page.locator('.app-menu > summary').first().click();
  await page.locator('#parametersBtn').click();
  await expect(page.locator('[data-dimension-field="name"]')).toBeDisabled();
  await expect(page.locator('[data-dimension-field="expression"]')).toBeDisabled();
  await page.locator('#parametersCloseBtn').click();
  expect(await state(page)).toEqual(before);
  await page.locator('.sketchActivateBtn[data-id="S1"]').dblclick();
  await row.click();
  await expect(expression).toBeEnabled();
  await expression.fill('150'); await expression.press('Tab');
  const after = await state(page);
  expect(after.constraints[0].target).toBeCloseTo(150, 3);
  expect(after.activeSketchId).toBe('S1');
  expect(after.points.filter(p => p.sketchId === 'S2')).toEqual(before.points.filter(p => p.sketchId === 'S2'));
});

test('shared parameter rename and value changes still propagate to inactive dimensions', async ({ page }) => {
  const data = fixture();
  data.parameters = [{ name: 'width', expression: '120' }];
  data.constraints[0].expression = '"width"';
  await setup(page, data);
  await page.locator('.app-menu > summary').first().click();
  await page.locator('#parametersBtn').click();
  const name = page.locator('[data-parameter-field="name"]');
  await name.fill('span'); await name.press('Tab');
  const expression = page.locator('[data-parameter-field="expression"]');
  await expression.fill('150'); await expression.press('Tab');
  await expect(page.locator('[data-dimension-field="expression"]')).toBeDisabled();
  await page.locator('#applyParametersBtn').click();
  await expect(page.locator('#parameterDialogError')).toBeHidden();
  const after = await state(page);
  expect(after.activeSketchId).toBe('S2');
  expect(after.constraints[0]).toMatchObject({ sketchId: 'S1', expression: '"span"', target: 150 });
  const [a, b] = after.points.filter(point => point.sketchId === 'S1');
  expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(150, 3);
});

test('overlapping lines use active selection and Alt inspection independently', async ({ page }) => {
  const data = fixture();
  data.points.forEach(point => { point.y = 0; });
  await setup(page, data);
  const before = await state(page);
  const p = await selectLine(page);
  await expect(page.locator('#propertiesPanel')).toContainText('L2');
  await page.keyboard.down('Alt'); await page.mouse.click(p.x, p.y); await page.keyboard.up('Alt');
  await expect(page.locator('#propertiesPanel')).toContainText('L1');
  await expect(page.locator('#propertiesPanel [data-property="construction"]')).toBeDisabled();
  await page.keyboard.press('Delete');
  expect(await state(page)).toEqual(before);
});

test('lock persists through reload and undo; locked destination rejects creation and paste', async ({ page }) => {
  await setup(page, fixture('S1'));
  await selectLine(page); await page.keyboard.press('Control+c');
  const lock = page.locator('.sketchLockBtn[data-id="S1"]');
  await lock.click(); await expect(lock).toHaveAttribute('aria-pressed', 'true');
  const before = await state(page);
  await page.keyboard.press('Control+v'); await page.locator('#toolLine').click();
  const p = await position(page, 0, 40); await page.mouse.click(p.x,p.y);
  expect((await state(page)).lines).toEqual(before.lines);
  expect((await state(page)).activeSketchId).toBe('S1');
  await page.keyboard.press('Escape'); await page.locator('#undoBtn').click();
  expect((await state(page)).sketches.find(s => s.id === 'S1').locked).toBe(false);
  await setup(page, before); await expect(lock).toHaveAttribute('aria-pressed', 'true');
  await group(page, 'dimension'); await page.locator('.sketch-object-row[data-object-kind="constraint"]').click();
  await expect(page.locator('#propertiesPanel [data-property="constraint-expression"]')).toBeDisabled();
});

test('selection does not redirect paste or new drawing and additive selection stays in one sketch', async ({ page }) => {
  await setup(page, fixture()); await selectLine(page);
  const other = await position(page, 0,60);
  await page.keyboard.down('Control'); await page.mouse.click(other.x,other.y); await page.keyboard.up('Control');
  expect((await page.evaluate(() => window.__jot2dTest.selectedGeometryIdsForTest())).lines).toEqual(['L2']);
  await page.keyboard.press('Control+c'); await page.keyboard.press('Control+v');
  let data=await state(page);
  expect(data.activeSketchId).toBe('S2'); expect(data.lines.filter(l=>l.sketchId==='S1')).toHaveLength(1);
  expect(data.lines.filter(l=>l.sketchId==='S2')).toHaveLength(2);
  await page.keyboard.press('Escape'); await page.locator('#toolLine').click();
  for(const xy of [[-20,30],[30,30]]) { const p=await position(page,...xy); await page.mouse.click(p.x,p.y); }
  await page.keyboard.press('Escape'); data=await state(page);
  expect(data.lines.filter(l=>l.sketchId==='S1')).toHaveLength(1);
  expect(data.lines.filter(l=>l.sketchId==='S2')).toHaveLength(3);
});

test('sketch row orders visibility, lock and delete controls without a rename button', async ({ page }) => {
  await setup(page, fixture());
  for (const id of ['S1', 'S2']) {
    const row = page.locator(`.sketch-item[data-id="${id}"]`);
    const boxes = await Promise.all(['.sketchVisibilityBtn', '.sketchLockBtn', '.sketchDeleteBtn'].map(selector => row.locator(selector).boundingBox()));
    for (const box of boxes) expect(Math.abs(box.y - boxes[0].y)).toBeLessThan(2);
    expect(boxes[1].x).toBeGreaterThan(boxes[0].x);
    expect(boxes[2].x).toBeGreaterThan(boxes[1].x);
    await expect(row.locator(".sketchDeleteBtn")).toBeVisible();
    await expect(row.locator(".sketchRenameBtn")).toHaveCount(0);
    await expect(row.locator(".sketchLockBtn svg")).toBeVisible();
    const bounds = await row.boundingBox();
    expect(Math.abs(boxes[2].x + boxes[2].width - bounds.x - bounds.width)).toBeLessThan(2);
  }
  await expect(page.locator('.sketch-item[data-id="ROOT"] .sketchDeleteBtn')).toHaveCount(0);
});

test('locked sketch visibility can change without unlocking or changing drawing destination', async ({ page }) => {
  await setup(page, fixture('S2', true));
  const visibility = page.locator('.sketch-item[data-id="S1"] .sketchVisibilityBtn');
  const style = () => visibility.evaluate(button => ({ background: getComputedStyle(button).backgroundColor, shadow: getComputedStyle(button).boxShadow }));
  await page.mouse.move(900, 400);
  const before = await style();
  await visibility.click();
  await page.mouse.move(900, 400);
  await expect(visibility).toHaveAttribute('aria-pressed', 'false');
  expect(await style()).toEqual(before);
  expect((await state(page)).sketches.find(sketch => sketch.id === 'S1').locked).toBe(true);
  await visibility.click();
  await expect(visibility).toHaveAttribute('aria-pressed', 'true');
  expect((await state(page)).activeSketchId).toBe('S2');
  await expect(page.locator('.sketch-item[data-id="S2"] .sketchVisibilityBtn')).toBeDisabled();
});

test('sketch rename lives in the context menu and does not change drawing destination', async ({ page }) => {
  await setup(page, fixture());
  const row = page.locator('.sketch-item[data-id="S1"]');
  await row.locator('.sketchActivateBtn').click({ button: 'right' });
  await expect(page.locator('#sketchContextMenu [data-context-action="sketch-edit"]')).toHaveText('編集');
  page.once('dialog', dialog => dialog.accept('Renamed source'));
  await page.locator('#sketchContextMenu [data-context-action="sketch-rename"]').click();
  expect((await state(page)).activeSketchId).toBe('S2');
  expect((await state(page)).sketches.find(s=>s.id==='S1').name).toBe('Renamed source');
});

test('locked projected sketch follows source dimension changes and remains locked after reload', async ({ page }) => {
  const data = fixture('S1');
  data.sketches.find(s => s.id === 'S2').parentSketchId = 'S1';
  data.sketches.find(s => s.id === 'S2').locked = true;
  data.geometryInstances = [{ id: 'SPI1', type: 'sketchProjection', sketchId: 'S2', sources: [{ kind: 'line', path: ['L1'] }] }];
  await setup(page, data);
  const projected = () => page.evaluate(() => window.__jot2dTest.derivedInstanceStateForTest().instances.find(i => i.id === 'SPI1'));
  const before = await projected(); expect(before.valid).toBe(true);
  await group(page, 'dimension'); await page.locator('.sketch-object-row[data-object-kind="constraint"]').click();
  const input = page.locator('#propertiesPanel [data-property="constraint-expression"]');
  await input.fill('180'); await input.press('Tab');
  const after = await projected();
  const line = after.lines[0];
  expect(Math.hypot(line.p2.x-line.p1.x,line.p2.y-line.p1.y)).toBeCloseTo(180,3);
  expect(after.lines).not.toEqual(before.lines);
  const saved = await state(page);
  expect(saved.sketches.find(s=>s.id==='S2').locked).toBe(true);
  expect(saved.activeSketchId).toBe('S1');
  await setup(page, saved); expect((await projected()).lines).toEqual(after.lines);
});

async function dragWorld(page, x, y, dx, dy) {
  const start = await position(page, x, y), end = await position(page, x + dx, y + dy);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
}

test('blank double click in Select finishes the sketch and object double click reopens it', async ({ page }) => {
  await setup(page, fixture('S1'));
  const before = await state(page);
  const blank = await position(page, 0, 40);
  const line = await selectLine(page);
  await page.mouse.click(blank.x, blank.y);
  expect((await state(page)).activeSketchId).toBe('S1');
  await page.mouse.dblclick(line.x, line.y);
  expect((await state(page)).activeSketchId).toBe('S1');
  const other = await position(page, 0, 60);
  await page.mouse.dblclick(other.x, other.y);
  expect((await state(page)).activeSketchId).toBe('S1');
  await selectLine(page);
  await page.mouse.dblclick(blank.x, blank.y);
  await expect(page.locator('#activeSketchLabel')).toHaveText('全体表示');
  expect((await page.evaluate(() => window.__jot2dTest.selectedGeometryIdsForTest())).lines).toEqual([]);
  expect(await state(page)).toEqual({ ...before, activeSketchId: 'ROOT' });
  await page.mouse.dblclick(blank.x, blank.y);
  expect((await state(page)).activeSketchId).toBe('ROOT');
  await page.mouse.dblclick(line.x, line.y);
  expect(await state(page)).toEqual(before);
  expect((await page.evaluate(() => window.__jot2dTest.selectedGeometryIdsForTest())).lines).toEqual(['L1']);
});

test('blank double click can leave a locked sketch, but a selection drag stays in the sketch', async ({ page }) => {
  await setup(page, fixture('S1', true));
  await page.evaluate(() => window.__jot2dTest.focusWorldForTest({ x: 0, y: 30 }, 3));
  const blank = await position(page, -75, -12);
  await page.mouse.click(blank.x, blank.y);
  await dragWorld(page, -75, -12, 150, 24);
  expect((await state(page)).activeSketchId).toBe('S1');
  expect((await page.evaluate(() => window.__jot2dTest.selectedGeometryIdsForTest())).lines).toEqual(['L1']);
  const empty = await position(page, 0, 40);
  await page.mouse.dblclick(empty.x, empty.y);
  const result = await state(page);
  expect(result.activeSketchId).toBe('ROOT');
  expect(result.sketches.find(s => s.id === 'S1').locked).toBe(true);
});

test('overview hover previews a locked line without selecting it and clears on blank space or leaving the canvas', async ({ page }) => {
  await setup(page, fixture('S2', true));
  await page.click('#finishSketchBtn');
  const before = await state(page);
  const line = await position(page, 0, 0);
  const blank = await position(page, 0, 40);
  const pixel = async () => page.evaluate(point => {
    const canvas = document.querySelector('#canvas');
    const rect = canvas.getBoundingClientRect();
    return [...canvas.getContext('2d').getImageData((point.x - rect.left) * canvas.width / rect.width,
      (point.y - rect.top) * canvas.height / rect.height, 1, 1).data];
  }, await position(page, 23, 0));
  await page.mouse.move(blank.x, blank.y);
  const normal = await pixel();
  for (const exit of [blank, { x: 0, y: 0 }]) {
    await page.mouse.move(line.x, line.y);
    await expect.poll(pixel).toEqual([59, 130, 246, 255]);
    await expect(page.locator('#propertiesPanel .properties-read-only')).toHaveCount(0);
    expect((await page.evaluate(() => window.__jot2dTest.selectedGeometryIdsForTest())).lines).toEqual([]);
    await page.mouse.move(exit.x, exit.y);
    await expect.poll(pixel).toEqual(normal);
  }
  expect(await state(page)).toEqual(before);
});

test('overview inspects a line, clears on blank click, and opens only the double-clicked owner and line', async ({ page }) => {
  await setup(page, fixture());
  await page.click('#finishSketchBtn');
  const before = await state(page);
  const panel = page.locator('#propertiesPanel');
  const selected = () => page.evaluate(() => window.__jot2dTest.selectedGeometryIdsForTest());
  const p = await selectLine(page);
  await expect(panel.locator('.properties-sketch-ownership')).toContainText('Source (S1)');
  await expect(panel.locator('.properties-read-only')).toContainText('ダブルクリック');
  await expect(panel.locator('[data-property="construction"]')).toBeDisabled();
  expect((await selected()).lines).toEqual([]);
  await page.keyboard.press('Delete');
  expect(await state(page)).toEqual(before);
  const blank = await position(page, 0, 40);
  await page.mouse.click(blank.x, blank.y);
  await expect(panel.locator('.properties-read-only')).toHaveCount(0);
  await page.mouse.dblclick(p.x, p.y);
  expect((await state(page)).activeSketchId).toBe('S1');
  expect((await selected()).lines).toEqual(['L1']);
  await expect(panel.locator('[data-property="construction"]')).toBeEnabled();
});

test('overview rectangle inspects multiple owners without editing or dragging them as a group', async ({ page }) => {
  await setup(page, fixture());
  await page.evaluate(() => window.__jot2dTest.focusWorldForTest({ x: 0, y: 30 }, 3));
  await page.click('#finishSketchBtn');
  const before = await state(page);
  const panel = page.locator('#propertiesPanel');
  await dragWorld(page, -75, -12, 150, 22);
  await expect(panel.locator('[data-property="construction"]')).toBeDisabled();
  await page.keyboard.down('Shift');
  await dragWorld(page, -75, 43, 150, 29);
  await page.keyboard.up('Shift');
  await expect(panel.locator('.property-heading')).toContainText('2 個');
  await dragWorld(page, -75, -12, 150, 84);
  await expect(panel.locator('.property-heading')).toContainText('3 個');
  for (const name of ['Source (S1)', 'Destination (S2)']) await expect(panel.locator('.properties-sketch-ownership')).toContainText(name);
  await expect(panel.locator('.properties-read-only')).toBeVisible();
  await expect(panel.locator('input:enabled, select:enabled, button:enabled')).toHaveCount(0);
  await page.keyboard.press('Delete');
  expect(await state(page)).toEqual(before);
  await dragWorld(page, 12, -10, -24, 80);
  await expect(panel.locator('.property-heading')).toContainText('3 個');
  await dragWorld(page, 0, 60, 0, 8);
  const moved = await state(page);
  expect(moved.points.slice(0, 2)).toEqual(before.points.slice(0, 2));
  expect(moved.points.slice(2)).not.toEqual(before.points.slice(2));
  await dragWorld(page, -75, -12, 150, 94);
  const p = await position(page, 0, 0);
  await page.mouse.dblclick(p.x, p.y);
  expect((await state(page)).activeSketchId).toBe('S1');
  expect((await page.evaluate(() => window.__jot2dTest.selectedGeometryIdsForTest())).lines).toEqual(['L1']);
  await expect(panel.locator('[data-property="construction"]')).toBeEnabled();
});

test('overview rectangle skips hidden sketches and double-click preserves locks', async ({ page }) => {
  const data = fixture('S2', true);
  await setup(page, data);
  await page.click('#finishSketchBtn');
  await page.locator('.sketchVisibilityBtn[data-id="S2"]').click();
  await page.evaluate(() => window.__jot2dTest.focusWorldForTest({ x: 0, y: 30 }, 3));
  await dragWorld(page, -75, -12, 150, 84);
  await expect(page.locator('#propertiesPanel .property-heading')).toContainText('2 個');
  await expect(page.locator('.properties-sketch-ownership')).not.toContainText('Destination');
  const p = await position(page, 0, 0);
  await page.mouse.dblclick(p.x, p.y);
  expect((await state(page)).activeSketchId).toBe('S1');
  await expect(page.locator('#propertiesPanel [data-property="construction"]')).toBeDisabled();
  await page.keyboard.press('Delete');
  expect((await state(page)).lines).toHaveLength(2);
});

test('finish sketch restores full opacity without changing the dim preference or granting edit access', async ({ page }) => {
  const data = fixture();
  data.lines[0].appearance = { color: '#ff0000', lineWidth: 4 };
  await setup(page, data);
  const linePixel = async () => page.evaluate(point => {
    const canvas = document.querySelector('#canvas');
    const rect = canvas.getBoundingClientRect();
    const x = (point.x - rect.left) * canvas.width / rect.width;
    const y = (point.y - rect.top) * canvas.height / rect.height;
    return [...canvas.getContext('2d').getImageData(x, y, 1, 1).data];
  }, await position(page, 23, 0));
  const dimmed = await linePixel();
  expect(Math.abs(dimmed[3] - 255 * 0.3)).toBeLessThanOrEqual(0.5);
  await page.click('#constraintStatusViewBtn');
  await expect.poll(linePixel).toEqual(dimmed);
  await page.click('#constraintStatusViewBtn');
  await page.click('#finishSketchBtn');
  await expect(page.locator('#activeSketchLabel')).toHaveText('全体表示');
  await expect(page.locator('.sketch-item.active')).toHaveCount(0);
  await expect(page.locator('#propertiesPanel .property-row').filter({ hasText: 'アクティブ' })).toContainText('いいえ');
  await expect(page.locator('#viewDimInactiveSketchesInput')).toBeChecked();
  await expect.poll(linePixel).toEqual([255, 0, 0, 255]);
  const before = await state(page);
  const p = await selectLine(page);
  await page.keyboard.press('Delete');
  await page.keyboard.down('Alt'); await page.mouse.click(p.x, p.y); await page.keyboard.up('Alt');
  await expect(page.locator('#propertiesPanel [data-property="construction"]')).toBeDisabled();
  await expect(page.locator('#propertiesPanel')).toContainText('全体表示');
  await page.keyboard.press('Delete');
  await page.click('#toolPoint');
  await expect(page.locator('#drawingSketchStatus')).toHaveCount(0);
  await expect(page.locator('#choiceDialog')).toBeHidden();
  const hint = page.locator('body > .sketch-tool-hint');
  await expect(hint).toHaveText('「点」を使うスケッチを選択');
  await expect(hint).toHaveCSS('pointer-events', 'none');
  await expect(page.locator('#sketchOverlay')).toHaveCSS('outline-style', 'dashed');
  const { width, height } = page.viewportSize();
  await page.mouse.move(width - 2, height - 2);
  const bounds = await hint.boundingBox();
  expect(bounds.x + bounds.width).toBeLessThan(width - 2);
  expect(bounds.y + bounds.height).toBeLessThan(height - 2);
  await page.mouse.move(50, 50);
  const moved = await hint.boundingBox();
  expect(moved.x).toBeGreaterThan(50);
  expect(moved.x).toBeLessThan(90);
  await page.keyboard.press('Escape');
  await expect(page.locator('.sketch-tool-panel')).toHaveCount(0);
  await expect(page.locator('.sketch-tool-hint')).toHaveCount(0);
  await expect(page.locator('#sketchOverlay')).not.toHaveCSS('outline-style', 'dashed');
  expect(await state(page)).toEqual(before);
  const row = page.locator('.sketch-item[data-id="S2"]');
  await row.locator('.sketchActivateBtn').click();
  await expect(row.locator('.sketchEditBtn')).toHaveText('編集');
  await row.locator('.sketchEditBtn').click();
  await page.mouse.move(1000, 600);
  await expect(row).toHaveClass(/active/);
  await expect.poll(linePixel).toEqual(dimmed);
});

test('overview starts the requested drawing tool in the chosen unlocked sketch', async ({ page }) => {
  const data = fixture('ROOT', true);
  data.sketches[2].parentSketchId = 'S1';
  await setup(page, data);
  await page.click('#toolPoint');
  const list = page.locator('#sketchList');
  await expect(list.locator('.sketchActivateBtn[data-id="ROOT"]')).toBeDisabled();
  await expect(list.locator('.sketchActivateBtn[data-id="S1"]')).toBeDisabled();
  await list.locator('.sketchActivateBtn[data-id="S2"]').click();
  await expect(page.locator('.sketch-tool-hint')).toHaveCount(0);
  await expect(page.locator('#sketchOverlay')).not.toHaveCSS('outline-style', 'dashed');
  await expect(page.locator('#activeSketchLabel')).toContainText('Destination');
  await expect(page.locator('#toolPoint')).toHaveAttribute('aria-pressed', 'true');
  const free = await position(page, 0, 35);
  await page.mouse.click(free.x, free.y);
  const result = await state(page);
  expect(result.activeSketchId).toBe('S2');
  expect(result.points).toHaveLength(data.points.length + 1);
  expect(result.points.at(-1).sketchId).toBe('S2');
});

for (const selector of ['[data-constraint="horizontal"]', '[data-constraint="distance"]', '#fixPointBtn']) {
  test(`overview waits for a sketch before starting ${selector}`, async ({ page }) => {
    await setup(page, fixture('ROOT'));
    await selectLine(page);
    const before = await state(page);
    const control = page.locator(selector);
    await control.click();
    await expect(page.locator('#sketchList .sketch-tool-panel')).toBeVisible();
    await expect(control).toHaveAttribute('aria-pressed', 'false');
    await page.click('[data-sketch-tool-action="cancel"]');
    expect(await state(page)).toEqual(before);
    await control.click();
    await page.locator('.sketchActivateBtn[data-id="S2"]').press('Enter');
    await expect(control).toHaveAttribute('aria-pressed', 'true');
    expect((await state(page)).activeSketchId).toBe('S2');
  });
}

test('overview drags a shared crank joint from its source and persists the solved position with one undo', async ({ page }) => {
  const data = fixture('S1');
  data.sketches[2].parentSketchId = 'S1';
  data.points = [[-30, 0, true], [0, 40], [0, 40], [75, 0], [15, 0, true], [125, 0, true]]
    .map(([x, y, fixed = false], i) => ({ id: 'P' + (i + 1), x, y, fixed, kind: 'endpoint', sketchId: i < 2 ? 'S1' : 'S2' }));
  data.lines.push({ id: 'L3', p1: 'P5', p2: 'P6', sketchId: 'S2', construction: true });
  data.constraints = [
    { type: 'coincident', p1: 'P3', p2: 'P2', sketchId: 'S2', enabled: true, reference: true, referenceSketchId: 'S1' },
    { type: 'distance', p1: 'P1', p2: 'P2', target: 50, expression: '50', sketchId: 'S1', enabled: true, parameterName: 'd1' },
    { type: 'distance', p1: 'P3', p2: 'P4', target: 85, expression: '85', sketchId: 'S2', enabled: true, parameterName: 'd2' },
    { type: 'pointOnLine', point: 'P4', line: 'L3', sketchId: 'S2', enabled: true },
  ];
  data.nextDimensionParameterIndex = 3;
  await openTestDocument(page);
  await expect(page.locator('.sketch-item.active')).toHaveAttribute('data-id', 'S1');
  await page.evaluate(data => {
    window.savedDrawing = JSON.stringify(data);
    const handle = {
      name: 'crank.jot2d',
      getFile: async () => new File([window.savedDrawing], 'crank.jot2d', { type: 'application/json' }),
      createWritable: async () => ({ write: async text => { window.savedDrawing = text; }, close: async () => {} }),
    };
    window.showOpenFilePicker = async () => [handle];
  }, data);
  await page.click('#importBtn');
  await expect(page.locator('#activeSketchLabel')).toHaveText('全体表示');
  await page.evaluate(() => window.__jot2dTest.focusWorldForTest({ x: 35, y: 20 }, 4));
  const before = await state(page);
  await dragWorld(page, 0, 40, 10, -10);
  const moved = await state(page);
  expect(moved.activeSketchId).toBe('ROOT');
  const [pivot, source, joint, slider] = moved.points;
  expect(pivot).toEqual(before.points[0]);
  expect(source.x).toBeCloseTo(10, 0);
  expect(joint.x).toBeCloseTo(source.x, 3); expect(joint.y).toBeCloseTo(source.y, 3);
  expect(Math.hypot(joint.x - slider.x, joint.y - slider.y)).toBeCloseTo(85, 3);
  expect(slider.x).toBeGreaterThan(88); expect(slider.y).toBeCloseTo(0, 3);
  await page.click('#undoBtn');
  expect((await state(page)).points).toEqual(before.points);
  await expect(page.locator('#undoBtn')).toBeDisabled();
  await expect(page.locator('#activeSketchLabel')).toHaveText('全体表示');
  await page.click('#redoBtn');
  expect((await state(page)).points).toEqual(moved.points);
  await page.keyboard.press('Control+s');
  await expect.poll(() => page.evaluate(() => JSON.parse(window.savedDrawing).points)).toEqual(moved.points);
  await page.click('#importBtn');
  await expect(page.locator('#undoBtn')).toBeDisabled();
  expect((await state(page)).points).toEqual(moved.points);
  await expect(page.locator('.sketch-item.active')).toHaveCount(0);
});

test('overview protects dimensions, text, images and hidden geometry from dragging', async ({ page }) => {
  const data = fixture('S1');
  data.sketches[2].appearance = { visible: false };
  data.annotations = [{ id: 'AN1', type: 'text', text: 'Note', x: 0, y: 40, sketchId: 'S1', visible: true, style: {} }];
  await openTestDocument(page);
  await page.evaluate(data => {
    const api = window.__jot2dTest;
    const image = document.createElement('canvas');
    image.width = image.height = 20;
    data.referenceImages = [{ id: 'IMG1', name: 'Image', sketchId: 'S1', mimeType: 'image/png', dataUrl: image.toDataURL(),
      pixelWidth: 20, pixelHeight: 20, scale: 1, x: 40, y: 40, rotation: 0, opacity: 1, visible: true, locked: false }];
    const result = api.loadDocumentFixtureForDragTest(data, 'view.jot2d', { resetLoadedHistory: true });
    if (!result.success) throw new Error(result.error);
    api.focusWorldForTest({ x: 0, y: 20 }, 4);
  }, data);
  await page.click('#finishSketchBtn');
  const before = await state(page);
  for (const [x, y] of [[0, 25], [5, 40], [40, 40], [0, 60]]) await dragWorld(page, x, y, 5, 8);
  expect(await state(page)).toEqual(before);
  await expect(page.locator('#undoBtn')).toBeDisabled();
  await expect(page.locator('.sketchVisibilityBtn[data-id="S2"]')).toHaveAttribute('aria-pressed', 'false');
});

test('overview respects locks and fixed points, and keeps undo in overview after leaving a sketch', async ({ page }) => {
  const data = fixture('S1', true);
  data.points[2].fixed = true;
  await openTestDocument(page);
  await page.evaluate(data => {
    const api = window.__jot2dTest;
    api.loadDocumentFixtureForDragTest(data, 'overview.jot2d', { resetLoadedHistory: true });
    api.focusWorldForTest({ x: 0, y: 30 }, 3);
  }, data);
  await page.click('#finishSketchBtn');
  const before = await state(page);
  await dragWorld(page, 0, 0, 0, 12);
  await dragWorld(page, -40, 60, 10, -10);
  expect(await state(page)).toEqual(before);
  await dragWorld(page, 0, 60, 4, 12);
  const moved = await state(page);
  expect(moved.points[2]).toEqual(before.points[2]);
  expect(moved.points[3]).not.toEqual(before.points[3]);
  await page.click('#undoBtn');
  expect((await state(page)).activeSketchId).toBe('ROOT');
  expect((await state(page)).points).toEqual(before.points);
});
