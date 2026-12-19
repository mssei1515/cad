const { test, expect, openTestDocument } = require("./test-fixture");

function centerlineFixture() {
  return {
    version: 8,
    documentName: "Centerline fixture",
    sketches: [
      { id: "ROOT", name: "Root Sketch", parentSketchId: null, kind: "root" },
      { id: "S1", name: "Sketch-1", parentSketchId: "ROOT", kind: "sketch" },
    ],
    activeSketchId: "S1",
    blockDefinitions: [],
    blockInstances: [],
    points: [
      { id: "P1", x: -100, y: -50, fixed: true, kind: "endpoint", sketchId: "S1" },
      { id: "P2", x: 100, y: -50, fixed: true, kind: "endpoint", sketchId: "S1" },
      { id: "P3", x: -100, y: 50, fixed: true, kind: "endpoint", sketchId: "S1" },
      { id: "P4", x: 100, y: 50, fixed: true, kind: "endpoint", sketchId: "S1" },
      { id: "P5", x: 0, y: -50, fixed: false, kind: "explicit", sketchId: "S1" },
      { id: "P6", x: -60, y: 120, fixed: true, kind: "explicit", sketchId: "S1" },
      { id: "P7", x: 60, y: 120, fixed: true, kind: "explicit", sketchId: "S1" },
      { id: "P8", x: -75, y: -30, fixed: true, kind: "endpoint", sketchId: "S1" },
      { id: "P9", x: -75, y: 30, fixed: true, kind: "endpoint", sketchId: "S1" },
      { id: "P10", x: 65, y: -30, fixed: true, kind: "endpoint", sketchId: "S1" },
      { id: "P11", x: 65, y: 30, fixed: true, kind: "endpoint", sketchId: "S1" },
      { id: "P12", x: 150, y: 110, fixed: true, kind: "center", sketchId: "S1" },
      { id: "P13", x: 150, y: 180, fixed: true, kind: "center", sketchId: "S1" },
    ],
    lines: [
      { id: "L1", p1: "P1", p2: "P2", construction: false, sketchId: "S1" },
      { id: "L2", p1: "P3", p2: "P4", construction: false, sketchId: "S1" },
      { id: "L3", p1: "P8", p2: "P9", construction: false, sketchId: "S1" },
      { id: "L4", p1: "P10", p2: "P11", construction: false, sketchId: "S1" },
    ],
    circles: [
      { id: "C1", center: "P12", radius: 30, construction: false, sketchId: "S1" },
      { id: "C2", center: "P13", radius: 20, construction: false, sketchId: "S1" },
    ],
    arcs: [],
    constraints: [
      { type: "pointOnLineMidpoint", point: "P5", line: "L1", enabled: true, sketchId: "S1" },
    ],
  };
}

async function openFixture(page) {
  await openTestDocument(page);
  const loaded = await page.evaluate((fixture) => {
    const result = window.__jot2dTest.loadDocumentFixtureForDragTest(fixture, "centerline-v8.json");
    const viewport = window.__jot2dTest.focusWorldForTest({ x: 0, y: 35 }, 2);
    return { result, viewport };
  }, centerlineFixture());
  expect(loaded.result.success).toBe(true);
  return loaded.viewport;
}

async function clickWorld(page, point) {
  const client = await page.evaluate((value) => window.__jot2dTest.worldClientPositionForTest(value), point);
  await page.mouse.click(client.x, client.y);
}

test("legacy midpoint rules remain unchanged while new midpoint snapping is offered", async ({ page }) => {
  await openFixture(page);
  let serialized = await page.evaluate(() => window.__jot2dTest.serializedModelForTest());
  expect(serialized.version).toBe(26);
  expect(serialized.constraints.some((constraint) => constraint.type === "pointOnLineMidpoint")).toBe(false);

  await page.click("#toolPoint");
  const snapLabels = await page.evaluate(() => window.__jot2dTest.snapLabelsAtWorldForTest({ x: 0, y: -50 }));
  expect(snapLabels).toContain("中点");
  await clickWorld(page, { x: 0, y: -50 });
  serialized = await page.evaluate(() => window.__jot2dTest.serializedModelForTest());
  expect(serialized.constraints.some((constraint) => constraint.type === "pointOnLineMidpoint")).toBe(false);

  const compatibility = await page.evaluate(() => {
    const current = window.__jot2dTest.serializedModelForTest();
    const oldConstraint = { type: "pointOnLineMidpoint", point: "P5", line: "L1", enabled: true, sketchId: "S1" };
    const legacy = structuredClone(current);
    legacy.version = 15;
    legacy.constraints.push(oldConstraint);
    const legacyResult = window.__jot2dTest.loadDocumentFixtureForDragTest(legacy, "legacy-centerline-v15.jot2d");
    const migrated = window.__jot2dTest.serializedModelForTest();
    const invalidCurrent = structuredClone(migrated);
    invalidCurrent.documentName = "Rejected current midpoint";
    invalidCurrent.constraints.push(oldConstraint);
    const invalidResult = window.__jot2dTest.loadDocumentFixtureForDragTest(invalidCurrent, "invalid-centerline-v17.jot2d");
    const afterRejected = window.__jot2dTest.serializedModelForTest();
    const invalidBlock = structuredClone(migrated);
    invalidBlock.documentName = "Rejected block midpoint";
    invalidBlock.blockDefinitions = [{
      id: "B1",
      name: "Invalid midpoint block",
      parentDefinitionId: null,
      revision: 0,
      origin: { x: 0, y: 0 },
      sketches: [
        { id: "ROOT", name: "Root Sketch", parentSketchId: null, kind: "root", appearance: {}, constructionAppearance: {}, dimensionAppearance: {} },
        { id: "S1", name: "Sketch-1", parentSketchId: "ROOT", kind: "sketch", appearance: {}, constructionAppearance: {}, dimensionAppearance: {} },
      ],
      activeSketchId: "S1",
      parameters: [],
      nextDimensionParameterIndex: 1,
      points: [
        { id: "BP1", x: -10, y: 0, fixed: false, kind: "endpoint", sketchId: "S1", appearance: {} },
        { id: "BP2", x: 10, y: 0, fixed: false, kind: "endpoint", sketchId: "S1", appearance: {} },
        { id: "BP3", x: 0, y: 0, fixed: false, kind: "explicit", sketchId: "S1", appearance: {} },
      ],
      lines: [{ id: "BL1", p1: "BP1", p2: "BP2", construction: false, sketchId: "S1", appearance: {} }],
      circles: [], arcs: [], splines: [], annotations: [], hatches: [], nextHatchIndex: 1, blockInstances: [],
      constraints: [{ type: "pointOnLineMidpoint", point: "BP3", line: "BL1", enabled: true, sketchId: "S1" }],
    }];
    const invalidBlockResult = window.__jot2dTest.loadDocumentFixtureForDragTest(invalidBlock, "invalid-block-centerline-v17.jot2d");
    return { legacyResult, migrated, invalidResult, afterRejected, invalidBlockResult, afterBlockRejected: window.__jot2dTest.serializedModelForTest() };
  });
  expect(compatibility.legacyResult).toEqual(expect.objectContaining({ success: true }));
  expect(compatibility.migrated.constraints.some((constraint) => constraint.type === "pointOnLineMidpoint")).toBe(false);
  expect(compatibility.invalidResult).toEqual(expect.objectContaining({ success: false }));
  expect(compatibility.afterRejected.documentName).toBe(compatibility.migrated.documentName);
  expect(compatibility.invalidBlockResult).toEqual(expect.objectContaining({ success: false }));
  expect(compatibility.afterBlockRejected.documentName).toBe(compatibility.migrated.documentName);
});

test("centerline command creates an associative line between two parallel support lines", async ({ page }) => {
  await openFixture(page);
  await expect(page.locator("#toolCenterline")).toBeVisible();
  await expect(page.locator("#toolCenterline svg path").first()).toHaveAttribute("d", "M6 5v14M18 5v14");
  await page.click("#toolCenterline");
  await clickWorld(page, { x: -25, y: -50 });
  await clickWorld(page, { x: -75, y: 0 });
  expect((await page.evaluate(() => window.__jot2dTest.authoringStateForTest())).centerlineTargetIds).toEqual(["L1"]);
  await clickWorld(page, { x: 25, y: 50 });
  expect((await page.evaluate(() => window.__jot2dTest.authoringStateForTest())).centerlineTargetIds).toEqual(["L1", "L2"]);
  await clickWorld(page, { x: -75, y: 0 });
  await clickWorld(page, { x: 65, y: 0 });

  const state = await page.evaluate(() => ({
    authoring: window.__jot2dTest.authoringStateForTest(),
    model: window.__jot2dTest.serializedModelForTest(),
  }));
  expect(state.authoring.mode).toBe("select");
  expect(state.authoring.lastLine).toEqual(expect.objectContaining({ construction: true }));
  expect(state.authoring.lastConstraint).toMatchObject({ type: "parallelLinesCenterline", line1: "L1", line2: "L2" });
  const centerline = state.model.lines.find((line) => line.id === state.authoring.lastLine.id);
  const points = new Map(state.model.points.map((point) => [point.id, point]));
  expect(points.get(centerline.p1).y).toBeCloseTo(0, 6);
  expect(points.get(centerline.p2).y).toBeCloseTo(0, 6);
  expect(state.model.constraints).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: "lineMidpointCoincident", point: centerline.p1, line: "L3" }),
    expect.objectContaining({ type: "lineMidpointCoincident", point: centerline.p2, line: "L4" }),
  ]));
  expect(await page.evaluate((data) => window.__jot2dTest.loadDocumentFixtureForDragTest(data, "centerline-roundtrip.jot2d"), state.model)).toEqual(expect.objectContaining({ success: true }));
  expect((await page.evaluate(() => window.__jot2dTest.serializedModelForTest())).constraints).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: "parallelLinesCenterline", line1: "L1", line2: "L2", centerline: centerline.id }),
  ]));
});

test("centerline command creates a mouse-sized perpendicular bisector from two points", async ({ page }) => {
  await openFixture(page);
  await page.evaluate(() => window.__jot2dTest.selectGeometryIdsForTest({ points: ["P6", "P7"] }));
  await page.click("#toolCenterline");
  await clickWorld(page, { x: 18, y: 70 });
  await clickWorld(page, { x: -20, y: 180 });

  const state = await page.evaluate(() => ({
    authoring: window.__jot2dTest.authoringStateForTest(),
    model: window.__jot2dTest.serializedModelForTest(),
  }));
  expect(state.authoring.lastConstraint).toMatchObject({ type: "pointPairCenterline", p1: "P6", p2: "P7" });
  const centerline = state.model.lines.find((line) => line.id === state.authoring.lastLine.id);
  const points = new Map(state.model.points.map((point) => [point.id, point]));
  expect(points.get(centerline.p1).x).toBeCloseTo(0, 6);
  expect(points.get(centerline.p2).x).toBeCloseTo(0, 6);
  expect(Math.abs(points.get(centerline.p2).y - points.get(centerline.p1).y)).toBeGreaterThan(100);
});

test("circle center cross command creates two constrained construction lines as one undoable operation", async ({ page }) => {
  await openFixture(page);
  await expect(page.locator("#toolCircleCenterCross")).toBeVisible();
  await expect(page.locator("#toolCircleCenterCross svg circle")).toHaveAttribute("r", "7");
  await page.click("#toolCircleCenterCross");
  expect((await page.evaluate(() => window.__jot2dTest.authoringStateForTest())).mode).toBe("circle-center-cross");
  await clickWorld(page, { x: 180, y: 110 });

  const state = await page.evaluate(() => ({
    authoring: window.__jot2dTest.authoringStateForTest(),
    model: window.__jot2dTest.serializedModelForTest(),
  }));
  expect(state.authoring.mode).toBe("circle-center-cross");
  expect(state.authoring.selected.lines).toHaveLength(2);
  const createdLineIds = state.authoring.selected.lines;
  const createdLines = state.model.lines.filter((line) => createdLineIds.includes(line.id));
  expect(createdLines).toHaveLength(2);
  expect(createdLines.every((line) => line.construction)).toBe(true);

  const points = new Map(state.model.points.map((point) => [point.id, point]));
  const vertical = createdLines.find((line) => Math.abs(points.get(line.p1).x - points.get(line.p2).x) < 1e-6);
  const horizontal = createdLines.find((line) => Math.abs(points.get(line.p1).y - points.get(line.p2).y) < 1e-6);
  expect(vertical).toBeTruthy();
  expect(horizontal).toBeTruthy();
  for (const line of createdLines) {
    for (const endpointId of [line.p1, line.p2]) {
      const endpoint = points.get(endpointId);
      expect(Math.hypot(endpoint.x - 150, endpoint.y - 110)).toBeCloseTo(30, 6);
      expect(state.model.constraints).toContainEqual(expect.objectContaining({ type: "pointOnCircle", point: endpointId, primitive: "C1" }));
    }
    expect(state.model.constraints).toContainEqual(expect.objectContaining({ type: "pointOnLine", point: "P12", line: line.id }));
  }
  expect(state.model.constraints).toContainEqual(expect.objectContaining({ type: "vertical", line: vertical.id }));
  expect(state.model.constraints).toContainEqual(expect.objectContaining({ type: "horizontal", line: horizontal.id }));
  expect(state.model.constraints).toHaveLength(8);

  await page.click("#undoBtn");
  let afterHistory = await page.evaluate(() => window.__jot2dTest.serializedModelForTest());
  expect(afterHistory.lines.filter((line) => createdLineIds.includes(line.id))).toHaveLength(0);
  expect(afterHistory.constraints).toHaveLength(0);
  await page.click("#redoBtn");
  afterHistory = await page.evaluate(() => window.__jot2dTest.serializedModelForTest());
  expect(afterHistory.lines.filter((line) => createdLineIds.includes(line.id))).toHaveLength(2);
  expect(afterHistory.constraints).toHaveLength(8);

  expect(await page.evaluate((data) => window.__jot2dTest.loadDocumentFixtureForDragTest(data, "circle-center-cross-roundtrip.jot2d"), state.model)).toEqual(expect.objectContaining({ success: true }));
  expect((await page.evaluate(() => window.__jot2dTest.serializedModelForTest())).constraints).toHaveLength(8);
});

test("circle center crosses repeat until Escape and undo one circle at a time", async ({ page }) => {
  await openFixture(page);
  await page.click("#toolCircleCenterCross");
  await clickWorld(page, { x: 180, y: 110 });
  await clickWorld(page, { x: 170, y: 180 });
  const authoring = () => page.evaluate(() => window.__jot2dTest.authoringStateForTest());
  const model = () => page.evaluate(() => window.__jot2dTest.serializedModelForTest());
  expect((await authoring()).mode).toBe("circle-center-cross");
  await page.keyboard.press("Escape");
  expect((await authoring()).mode).toBe("select");
  const both = await model();
  expect(both.lines.filter(line => line.construction)).toHaveLength(4);
  expect(both.constraints).toHaveLength(16);
  await page.click("#undoBtn");
  const first = await model();
  expect(first.lines.filter(line => line.construction)).toHaveLength(2);
  expect(first.constraints).toHaveLength(8);
  expect(first.constraints.filter(c => c.type === "pointOnCircle" && c.primitive === "C1")).toHaveLength(4);
  await page.click("#undoBtn");
  expect((await model()).constraints).toHaveLength(0);
});

test("circle center cross command accepts multiple preselected circles as one operation", async ({ page }) => {
  await openFixture(page);
  await page.evaluate(() => window.__jot2dTest.selectGeometryIdsForTest({ circles: ["C1", "C2"] }));
  await page.click("#toolCircleCenterCross");

  const state = await page.evaluate(() => ({
    authoring: window.__jot2dTest.authoringStateForTest(),
    model: window.__jot2dTest.serializedModelForTest(),
  }));
  expect(state.authoring.mode).toBe("select");
  expect(state.authoring.selected.lines).toHaveLength(4);
  expect(state.model.constraints).toHaveLength(16);
  expect(state.model.constraints.filter((constraint) => constraint.type === "pointOnCircle" && constraint.primitive === "C1")).toHaveLength(4);
  expect(state.model.constraints.filter((constraint) => constraint.type === "pointOnCircle" && constraint.primitive === "C2")).toHaveLength(4);

  const createdLineIds = state.authoring.selected.lines;
  await page.click("#undoBtn");
  let afterHistory = await page.evaluate(() => window.__jot2dTest.serializedModelForTest());
  expect(afterHistory.lines.filter((line) => createdLineIds.includes(line.id))).toHaveLength(0);
  await page.click("#redoBtn");
  afterHistory = await page.evaluate(() => window.__jot2dTest.serializedModelForTest());
  expect(afterHistory.lines.filter((line) => createdLineIds.includes(line.id))).toHaveLength(4);
  expect(afterHistory.constraints).toHaveLength(16);
});

test("centerline creation is one undo step and endpoint cancellation does not alter completed geometry", async ({ page }) => {
  await openFixture(page);
  const before = await page.evaluate(() => window.__jot2dTest.serializedModelForTest());
  await page.evaluate(() => window.__jot2dTest.selectGeometryIdsForTest({ points: ["P6", "P7"] }));
  await page.click("#toolCenterline");
  await clickWorld(page, { x: 18, y: 70 });
  await clickWorld(page, { x: -20, y: 180 });
  const completed = await page.evaluate(() => window.__jot2dTest.serializedModelForTest());
  const created = completed.lines.find(line => !before.lines.some(old => old.id === line.id));
  expect(created).toBeTruthy();
  expect(completed.points).toHaveLength(before.points.length + 2);
  await page.click("#undoBtn");
  const undone = await page.evaluate(() => window.__jot2dTest.serializedModelForTest());
  expect(undone.lines).toEqual(before.lines);
  expect(undone.points).toHaveLength(before.points.length);
  expect(undone.constraints).toEqual(before.constraints);
  await page.click("#redoBtn");
  const redone = await page.evaluate(() => window.__jot2dTest.serializedModelForTest());
  expect(redone.lines).toEqual(completed.lines);
  expect(redone.constraints).toEqual(completed.constraints);
  await page.evaluate(() => window.__jot2dTest.selectGeometryIdsForTest({ points: ["P6", "P7"] }));
  await page.click("#toolCenterline");
  await clickWorld(page, { x: 20, y: 60 });
  expect((await page.evaluate(() => window.__jot2dTest.authoringStateForTest())).centerlineFirstPoint).not.toBeNull();
  await page.keyboard.press("Escape");
  const cancelled = await page.evaluate(() => ({ state: window.__jot2dTest.authoringStateForTest(), model: window.__jot2dTest.serializedModelForTest() }));
  expect(cancelled.state.centerlineTargetIds).toEqual([]);
  expect(cancelled.state.centerlineFirstPoint).toBeNull();
  expect(cancelled.model.lines).toEqual(redone.lines);
  expect(cancelled.model.points).toEqual(redone.points);
  expect(cancelled.model.constraints).toEqual(redone.constraints);
});
