const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, "../../src/document/appearance.js"), "utf8"), sandbox);
const appearance = sandbox.window.Appearance;
const plain = (value) => JSON.parse(JSON.stringify(value));

test("annotation display settings preserve legacy sizes and capture OFF baselines once", () => {
  const { CSS_PX_PER_MM: px, applyAnnotationDisplaySetting: apply, annotationDisplayFactor: factor } = appearance;
  const owner = {};
  assert.equal(factor(owner, px * 1.5), 1);
  apply(owner, "fixedDisplaySize", false, px * 1.5);
  assert.equal(owner.displayScale, 1.5);
  assert.equal(factor(owner, px * 1.5), 1);
  assert.equal(factor(owner, px * 3), 2);
  apply(owner, "fixedDisplaySize", false, px * 3);
  assert.equal(owner.displayScale, 1.5);
  apply(owner, "displayScale", "300", px * 3);
  assert.equal(owner.displayScale, 3);
  assert.equal(factor(owner, px * 3), 1);
  assert.equal(apply(owner, "displayScale", "0", px), false);
  assert.equal(owner.displayScale, 3);
  for (const normalize of [appearance.normalizeAnnotationStyle, appearance.normalizeDimensionAppearance]) {
    assert.equal(normalize(owner).displayScale, 3);
    assert.equal(normalize({ fixedDisplaySize: false, displayScale: -1 }).displayScale, 1);
    assert.equal(Object.hasOwn(normalize({ fixedDisplaySize: true, displayScale: 3 }), "displayScale"), false);
  }
  apply(owner, "fixedDisplaySize", true, px * 3);
  assert.equal(Object.hasOwn(owner, "displayScale"), false);
  assert.equal(factor(owner, px * 3), 1);
});

test("partial appearance preserves inheritance and full defaults are independent values", () => {
  for (const normalize of [appearance.normalizeAppearance, appearance.normalizeConstructionAppearance, appearance.normalizeDimensionAppearance]) {
    assert.deepEqual(plain(normalize(null)), {});
    assert.deepEqual(plain(normalize([])), {});
    const full = normalize({}, { partial: false });
    full.color = "#abcdef";
    assert.notEqual(normalize({}, { partial: false }).color, full.color);
  }
  assert.deepEqual(plain(appearance.normalizeAppearance({ visible: false, color: "#ABCDEF", lineWidthPx: 99, lineType: "dashdotdot", endpointMarkers: false })), {
    visible: false, color: "#abcdef", lineWidth: 10, lineType: "dashdotdot", endpointMarkers: false,
  });
  assert.deepEqual(plain(appearance.normalizeAppearance({ color: "red", lineType: "unknown", lineWidth: -1 })), { lineWidth: 0.5 });
});

test("dimension appearance keeps precision, tolerance and numeric limits", () => {
  assert.deepEqual(plain(appearance.normalizeDimensionAppearance({
    precision: 12, toleranceUpper: "", toleranceLower: "-0.02", prefix: "R", suffix: " mm",
    terminatorType: "dot", terminatorSize: 0, arrowheadAngle: 200, dimensionTextGap: -4,
    extensionLineOvershoot: "", extensionLineOriginGap: null,
  })), {
    precision: 10, prefix: "R", suffix: " mm", toleranceUpper: null, toleranceLower: -0.02,
    terminatorType: "dot", terminatorSize: 0.1, arrowheadAngle: 179, dimensionTextGap: 0,
  });
  assert.equal(appearance.normalizeDimensionAppearance({ precision: "" }).precision, null);
});

test("legacy dimension lengths migrate once without modifying their source", () => {
  const old = Object.freeze({ arrowheadLength: 12, dimensionTextHeight: 18, extensionLineOriginGap: 6, arrows: false, extensionLines: false });
  const migrated = appearance.loadedDimensionAppearance(old, 11);
  assert.equal(migrated.terminatorSize, 12 / (96 / 25.4));
  assert.equal(migrated.dimensionTextHeight, 18 / (96 / 25.4));
  assert.equal(migrated.extensionLineOriginGap, 6 / (96 / 25.4));
  assert.equal("arrows" in migrated, false);
  assert.equal("arrowheadLength" in migrated, false);
  assert.deepEqual(plain(appearance.loadedDimensionAppearance(migrated, 22)), plain(migrated));
  assert.equal(appearance.loadedDimensionAppearance({ terminatorSize: 9, arrowheadLength: 12 }, 12).terminatorSize, 9);
});

test("annotation legacy font style and hatch defaults preserve their separate policies", () => {
  const style = appearance.normalizeAnnotationStyle(Object.freeze({ fontSize: 19.2, fontWeight: "600", fontStyle: "italic", textAlign: "right", terminatorType: "none" }));
  assert.equal(style.textHeight, 19.2 / (96 / 25.4));
  assert.equal(style.bold, true);
  assert.equal(style.italic, true);
  assert.equal(style.terminatorType, "none");
  assert.deepEqual(plain(appearance.normalizeHatchAppearance({})), plain(appearance.DEFAULT_HATCH_APPEARANCE));
  assert.equal(appearance.DEFAULT_HATCH_APPEARANCE.patternType, "solid");
  assert.equal(appearance.DEFAULT_HATCH_APPEARANCE.opacity, 0.5);
  const hatch = appearance.normalizeHatchAppearance({ opacity: -1, spacing: 0, angle: 5000, patternType: "bad" });
  assert.equal(hatch.opacity, 0);
  assert.equal(hatch.spacing, 0.25);
  assert.equal(hatch.angle, 3600);
  assert.equal(hatch.patternType, "solid");
});

test("block appearance resolves explicit layers and inner-to-outer overrides without mutation", () => {
  const defaults = Object.freeze({ color: "#111111", lineWidth: 2 });
  const sketch = Object.freeze({ color: "#222222", lineType: "dotted" });
  const definition = Object.freeze({ lineWidth: 3 });
  const local = Object.freeze({ color: "#333333" });
  const result = appearance.resolveGeometryAppearance({
    defaults, sketchAppearance: sketch, definitionSketchAppearance: definition, elementAppearance: local,
    overrides: [Object.freeze({ color: "#444444", lineWidth: 4 }), Object.freeze({ color: "#555555" })],
  });
  assert.deepEqual(plain(result), { visible: true, color: "#555555", lineWidth: 4, lineType: "dotted" });
  assert.equal(defaults.lineWidth, 2);
  assert.equal(local.color, "#333333");
});

test("construction, derived and dimension layers do not inherit unrelated appearance", () => {
  const construction = appearance.resolveGeometryAppearance({ construction: true });
  assert.equal(construction.color, "#000000");
  assert.equal(appearance.resolveDimensionAppearance().color, "#000000");
  assert.equal(appearance.resolveGeometryAppearance({ construction: true, sketchAppearance: { endpointMarkers: true } }).endpointMarkers, true);
  assert.equal(construction.lineType, "dashdot");
  assert.equal(construction.lineWidth, 1);
  assert.equal(construction.endpointMarkers, false);
  assert.equal(construction.endpointOverhang, true);
  const derived = appearance.resolveGeometryAppearance({ sketchAppearance: { color: "#123456" }, overrides: [{ lineWidth: 4 }] });
  assert.equal(derived.color, "#123456");
  assert.equal(derived.lineWidth, 4);
  const dimension = appearance.resolveDimensionAppearance({ precision: 3, color: "#123456" }, { prefix: "R" }, { precision: 0 });
  assert.equal(dimension.precision, 0);
  assert.equal(dimension.prefix, "R");
  assert.equal(dimension.color, "#123456");
});

test("leader hierarchy keeps sparse overrides, shared terminal defaults and legacy complete values", () => {
  const { resolveLeaderAppearance: resolve, annotationStoredStyle: stored, normalizeTerminator } = appearance;
  assert.deepEqual(plain(normalizeTerminator(null, { partial: false })), { terminatorType: "arrow", terminatorSize: 4, arrowheadAngle: 30 });
  const defaults = { color: "#123456", textHeight: 8, fixedDisplaySize: false, displayScale: 2 };
  const terminal = { terminatorType: "filledArrow", terminatorSize: 6, arrowheadAngle: 40 };
  const sketch = { textHeight: 9, arrowheadAngle: 50 };
  const direct = { textHeight: 10, terminatorType: "none", displayScale: 3 };
  const result = resolve(defaults, terminal, sketch, direct);
  assert.equal(result.textHeight, 10); assert.equal(result.arrowheadAngle, 50);
  assert.equal(result.terminatorSize, 6); assert.equal(result.terminatorType, "none"); assert.equal(result.displayScale, 3);
  assert.equal(resolve(defaults, terminal, sketch, {}).textHeight, 9);
  assert.equal(resolve(defaults, terminal, {}, {}).textHeight, 8);
  assert.deepEqual(plain(stored({ type: "leader", appearanceInheritance: true, style: {} })), {});
  const legacy = stored({ type: "leader", style: {} });
  assert.equal(legacy.terminatorType, "filledArrow"); assert.equal(legacy.arrowheadAngle, 27);
  assert.equal(legacy.terminatorSize, 10 / appearance.CSS_PX_PER_MM);
  assert.equal(resolve({}, terminal, {}, legacy).arrowheadAngle, 27);
});
