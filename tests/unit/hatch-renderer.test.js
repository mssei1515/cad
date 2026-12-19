const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const sandbox = { window: {} }; vm.createContext(sandbox);
for (const file of ["src/geometry/geometry_kernel.js", "src/geometry/hatch_region.js", "src/document/appearance.js", "src/rendering/hatch_renderer.js"]) vm.runInContext(fs.readFileSync(path.resolve(__dirname, "../..", file), "utf8"), sandbox, { filename: file });
const loop = (x1, y1, x2, y2) => ({ points: [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }] });
const resolved = { ok: true, loops: [loop(0, 0, 20, 20), { ...loop(5, 5, 10, 10), role: "hole" }] };
function harness(scale = sandbox.window.Appearance.CSS_PX_PER_MM, bounds = { x1: 0, y1: 0, x2: 20, y2: 20 }, isVisibleValue) {
  const calls = [], ctx = {}, viewport = { scale, dpr: 1 };
  for (const name of ["save", "restore", "beginPath", "moveTo", "lineTo", "closePath", "clip", "fill", "stroke", "setLineDash"]) ctx[name] = (...args) => calls.push([name, ...args]);
  const renderer = sandbox.window.HatchRenderer.create({ isVisibleValue, viewport, readPixelRatio: () => viewport.dpr, visibleWorldBounds: () => bounds, canvasThemeColor: color => `theme:${color}` });
  const appearance = { ...sandbox.window.Appearance.DEFAULT_HATCH_APPEARANCE, patternType: "parallel", angle: 0, spacing: 2 };
  return { calls, ctx, viewport, appearance, draw: (region = resolved, style = appearance, origin = { x: 0, y: 0 }, state) => renderer.drawResolvedHatchContent(ctx, region, style, origin, state) };
}
test("resolved loop bounds include holes and disconnected loops without a canvas", () => {
  assert.equal(sandbox.window.HatchRegionEngine.resolvedLoopBounds(null), null);
  assert.equal(sandbox.window.HatchRegionEngine.resolvedLoopBounds({ loops: [] }), null);
  const region = { loops: [loop(-5, 2, 3, 8), loop(10, -4, 12, 6)] };
  assert.deepEqual(JSON.parse(JSON.stringify(sandbox.window.HatchRegionEngine.resolvedLoopBounds(region))), { x1: -5, y1: -4, x2: 12, y2: 8 });
});
test("selection and hover only outline the fill and holes, leaving color, opacity and pattern width intact", () => {
  for (const patternType of ["solid", "parallel", "cross"]) for (const selected of [true, false]) {
    const h = harness(2);
    const paints = [];
    h.ctx.fill = rule => paints.push([rule, h.ctx.fillStyle, h.ctx.globalAlpha]);
    h.ctx.stroke = () => paints.push(["stroke", h.ctx.strokeStyle, h.ctx.globalAlpha, h.ctx.lineWidth]);
    h.draw(resolved, { ...h.appearance, patternType, color: "#953422", lineWidth: 1, opacity: 0.4 },
      undefined, { selected, hovered: true, alpha: 0.5 });
    assert.deepEqual(h.calls.find(call => call[0] === "clip"), ["clip", "evenodd"]);
    assert.deepEqual(paints, [
      patternType === "solid" ? ["evenodd", "theme:#953422", 0.2] : ["stroke", "theme:#953422", 0.5, 0.5],
      ["stroke", selected ? "theme:#1565e8" : "theme:#0ea5e9", 0.5, selected ? 0.625 : 2],
    ]);
    assert.equal(h.ctx.shadowBlur, selected ? 3 : undefined);
    assert.equal(h.calls.filter(call => call[0] === "closePath").length, patternType === "solid" ? 6 : 4);
    assert.equal(h.calls.at(-1)[0], "restore");
  }
});
test("solid selection outlines stay inset at different zooms and windings, with pixel-ratio scaled glow", () => {
  for (const scale of [2, 4]) for (const reverse of [true, false]) {
    const h = harness(scale);
    h.viewport.dpr = 2;
    const region = structuredClone(resolved);
    if (reverse) for (const contour of region.loops) contour.points.reverse();
    const before = structuredClone(region);
    h.draw(region, h.appearance, undefined, { selected: true, focused: true });
    const inset = 3.5 / scale;
    const moves = patternSegments(h).filter(call => call[0] === "moveTo");
    assert.deepEqual(moves, [
      ["moveTo", inset, reverse ? 20 - inset : inset],
      ["moveTo", 5 - inset, reverse ? 10 + inset : 5 - inset],
    ]);
    assert.equal(h.calls.some(call => call[0] === "setLineDash" && call[1].length), false);
    assert.equal(h.ctx.lineWidth, 1.75 / scale);
    assert.equal(h.ctx.shadowBlur, 6);
    assert.equal(h.ctx.shadowColor, "rgba(21, 101, 232, 0.25)");
    assert.deepEqual(region, before);
  }
});
test("a thin ring limits its inset independently of a disconnected face", () => {
  const h = harness(1);
  const region = { ok: true, loops: [loop(0, 0, 30, 30), { ...loop(6, 6, 24, 24), role: "hole" }, loop(40, 0, 80, 40)] };
  h.draw(region, h.appearance, undefined, { selected: true });
  const moves = patternSegments(h).filter(call => call[0] === "moveTo");
  assert.deepEqual(moves, [["moveTo", 2, 2], ["moveTo", 4, 4], ["moveTo", 43.5, 3.5]]);
});
test("a candidate outlines the region without adding ink to its interior", () => {
  const h = harness();
  h.draw(resolved, { ...h.appearance, patternType: "solid" }, undefined, { hovered: true, outlineOnly: true });
  assert.equal(h.calls.filter(call => call[0] === "fill").length, 0);
  assert.equal(h.calls.filter(call => call[0] === "stroke").length, 1);
  assert.equal(h.calls.some(call => call[0] === "setLineDash"), false);
  assert.equal(h.ctx.strokeStyle, "theme:#0ea5e9");
});
function patternSegments(h) {
  const start = h.calls.findLastIndex(call => call[0] === "beginPath");
  return h.calls.slice(start + 1).filter(call => call[0] === "moveTo" || call[0] === "lineTo");
}
test("pattern spacing follows screen scale and origin sets phase; cross adds an orthogonal family", () => {
  const h = harness(); h.draw(resolved, h.appearance, { x: 0, y: 1 });
  const moves = patternSegments(h).filter(call => call[0] === "moveTo");
  assert.equal(moves[1][2] - moves[0][2], 2); assert.ok(moves.every(call => Math.abs(call[2] % 2) === 1));
  h.calls.length = 0; h.viewport.scale *= 2; h.draw();
  const zoomed = patternSegments(h).filter(call => call[0] === "moveTo");
  assert.equal(zoomed[1][2] - zoomed[0][2], 1);
  const cross = harness(); cross.draw(resolved, { ...cross.appearance, patternType: "cross" });
  const segments = patternSegments(cross);
  assert.ok(segments.some((call, i) => call[0] === "moveTo" && Math.abs(call[1] - segments[i + 1][1]) < 1e-10));
  assert.ok(segments.some((call, i) => call[0] === "moveTo" && call[2] === segments[i + 1][2]));
});
test("invalid, hidden and offscreen hatches do not touch the canvas; preview remains clipped", () => {
  const h = harness(); h.draw({ ...resolved, ok: false }); h.draw(resolved, { ...h.appearance, visible: false }); h.draw({ ok: true, loops: [] });
  assert.equal(h.calls.length, 0);
  const off = harness(1, { x1: 30, y1: 30, x2: 40, y2: 40 }); off.draw(); assert.equal(off.calls.length, 0);
  h.draw(resolved, h.appearance, undefined, { preview: true });
  assert.ok(h.calls.findIndex(call => call[0] === "clip") < h.calls.findIndex(call => call[0] === "fill"));
  assert.equal(h.ctx.strokeStyle, "theme:#0ea5e9"); assert.equal(h.calls.at(-1)[0], "restore");
});

test("show hidden override paints without changing appearance and restores when switched off", () => {
  let showHidden = false;
  const h = harness(undefined, undefined, visible => showHidden || visible !== false);
  const appearance = { ...h.appearance, visible: false, patternType: "solid" };
  h.draw(resolved, appearance); assert.equal(h.calls.length, 0);
  showHidden = true; h.draw(resolved, appearance); assert.ok(h.calls.some(call => call[0] === "fill"));
  assert.equal(appearance.visible, false);
  h.calls.length = 0; showHidden = false; h.draw(resolved, appearance); assert.equal(h.calls.length, 0);
});

function layerHarness() {
  const calls = [], ctx = {}, selected = new Set();
  const selection = { inspectionContains: item => selected.has(item), geometryInstances: [], blockInstances: [], hatches: [] };
  const state = { exporting: false, mode: "select", hover: {}, command: { regions: [], preview: null }, all: [] };
  class Line {} class Circle {} class Arc {} class Spline {}
  const boundaryItems = [new Spline(), new Arc(), new Line(), new Circle()];
  const layer = sandbox.window.HatchRenderer.createLayer({
    ctx, drawResolvedHatchContent: (...args) => calls.push(["content", ...args]),
    hatchBoundaryGeometryItems: () => boundaryItems,
    boundaryPainters: [Line, Circle, Arc, Spline].map(type => ({ type, draw: (items, options) => calls.push([type.name, ...items, options]) })),
    allHatches: () => state.all, isVisibleSketchId: id => id !== "hidden",
    isSidebarHighlightedElement: item => item.sketchId === state.hoveredSketchId,
    hatchAppearanceForDisplay: item => item.appearance, isConstraintOperandSelected: item => Boolean(item.operand),
    canvasSelection: selection, activeSketchId: () => "active", readHover: () => state.hover,
    resolvedHatchBoundary: item => item.resolved, hatchPatternOrigin: item => item.origin,
    isExporting: () => state.exporting, sketchAlpha: () => 0.5, readMode: () => state.mode, readCommand: () => state.command,
  });
  const hatch = { sketchId: "active", appearance: {}, resolved, origin: { x: 2, y: 3 } };
  return { layer, calls, ctx, state, hatch, selection, selected, boundaryItems };
}

test("hatch layer paints content before ordered boundary overlays and omits overlays for previews", () => {
  const h = layerHarness(); h.layer.drawResolvedHatch(resolved, {}, undefined, { hatch: h.hatch });
  assert.deepEqual(h.calls.map(call => call[0]), ["content", "Line", "Circle", "Arc", "Spline"]);
  assert.equal(h.calls[0][1], h.ctx);
  assert.equal(h.calls[1][1], h.boundaryItems[2]);
  assert.ok(h.calls.slice(1).every(call => call.at(-1).selectionGlow === false));
  h.calls.length = 0; h.layer.drawResolvedHatch(resolved, {}, undefined, { hatch: h.hatch, preview: true });
  assert.deepEqual(h.calls.map(call => call[0]), ["content"]);
});

test("hatch layer preserves inspection and direct, Block and derived selection and hover", () => {
  const h = layerHarness();
  for (const kind of ["direct", "block", "derived", "inspection", "operand"]) {
    h.calls.length = 0; h.selection.hatches.length = h.selection.blockInstances.length = h.selection.geometryInstances.length = 0;
    const hatch = { ...h.hatch };
    h.state.hover = {};
    if (kind === "direct") { h.selection.hatches.push(hatch); h.state.hover.hatch = hatch; }
    if (kind === "block") { hatch.blockProjection = true; hatch.blockInstance = {}; h.selection.blockInstances.push(hatch.blockInstance); h.state.hover.block = hatch.blockInstance; }
    if (kind === "derived") { hatch.derivedProjection = true; hatch.derivedInstance = {}; h.selection.geometryInstances.push(hatch.derivedInstance); h.state.hover.geometryInstance = hatch.derivedInstance; }
    if (kind === "inspection") { hatch.sketchId = "other"; h.selected.add(hatch); }
    if (kind === "operand") hatch.operand = true;
    h.layer.drawHatches([hatch]);
    const call = h.calls[0]; assert.equal(call[2], resolved); assert.equal(call[3], hatch.appearance); assert.equal(call[4], hatch.origin);
    assert.equal(call[5].selected, true); assert.equal(call[5].hovered, ["direct", "block", "derived"].includes(kind)); assert.equal(call[5].alpha, 0.5);
  }
});

test("sketch row hover outlines only its direct and projected hatches and is suppressed in exports", () => {
  const h = layerHarness();
  const items = [h.hatch, { ...h.hatch, sketchId: "other" },
    { ...h.hatch, sketchId: "other", blockProjection: true, blockInstance: {} },
    { ...h.hatch, sketchId: "other", derivedProjection: true, derivedInstance: {} }];
  const outlines = () => {
    h.calls.length = 0;
    h.layer.drawHatches(items);
    return h.calls.filter(call => call[0] === "content").map(call => call[5].hovered);
  };
  h.state.hoveredSketchId = "other";
  assert.deepEqual(outlines(), [false, true, true, true]);
  h.state.exporting = true;
  assert.deepEqual(outlines(), [false, false, false, false]);
  h.state.exporting = false;
  h.state.hoveredSketchId = null;
  assert.deepEqual(outlines(), [false, false, false, false]);
});

test("hatch layer reads live draft state, skips hidden Sketches and suppresses preview in export", () => {
  const h = layerHarness(); h.state.all = [{ ...h.hatch, sketchId: "hidden" }, h.hatch]; h.selection.hatches.push(h.hatch); h.state.hover.hatch = h.hatch;
  const region = { resolved, selected: true }; h.state.mode = "hatch-repair";
  h.state.command = { regions: [region], preview: { pointer: { x: 2, y: 2 }, result: { ok: true, resolved } } };
  h.layer.drawHatches();
  const calls = h.calls.filter(call => call[0] === "content");
  assert.equal(calls.length, 2);
  assert.equal(calls[1][2], resolved);
  assert.equal(calls[1][5].focused, true);
  assert.equal(calls[1][5].selected, true);
  h.calls.length = 0; h.state.command.repairTarget = h.hatch; h.layer.drawHatches();
  const drafts = h.calls.filter(call => call[0] === "content");
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0][3], h.hatch.appearance);
  assert.equal(drafts[0][4], h.hatch.origin);
  h.calls.length = 0; h.state.exporting = true; h.layer.drawHatches();
  assert.equal(h.calls.filter(call => call[0] === "content").length, 1);
  assert.equal(h.calls[0][5].selected, false); assert.equal(h.calls[0][5].hovered, false);
  h.calls.length = 0; h.state.exporting = false; h.layer.drawHatches([], { includePreview: false }); assert.equal(h.calls.length, 0);
});
