const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const sandbox = { window: {} };
vm.createContext(sandbox);
for (const file of ["src/geometry/geometry_kernel.js", "src/geometry/spline_geometry.js", "src/solver/constraint_solver.js", "src/document/appearance.js", "src/document/sketch_hierarchy.js", "src/editing/workspace.js", "src/editing/sketch_context.js"]) {
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, "../..", file), "utf8"), sandbox, { filename: file });
}
const { Point, Line, Circle, Spline } = sandbox.window.GeometrySolver;
const create = sandbox.window.SketchContext.create;
const scope = name => ({ sketches: [{ id: "S1", name, parentSketchId: "ROOT" }], activeSketchId: "S1" });

test('operand relations retain hierarchy and null results separately from display fallback and inactive labels', () => {
  const document = scope('Parent'); document.sketches.push({ id: 'S2', parentSketchId: 'S1' }, { id: 'S3', parentSketchId: 'ROOT' }, { id: 'S4', parentSketchId: 'S2' });
  document.activeSketchId = 'S2'; let reads = 0;
  const context = create({ currentScope: () => { reads++; return document; }, constraintGraphNodes: () => [] });
  assert.equal(reads, 0);
  for (const [id, expected] of [['S2', 'active'], ['S1', 'reference'], ['S4', 'descendant'], ['S3', null], ['ROOT', null], ['missing', null]]) {
    assert.equal(context.operandRelationForSketch(id), expected); assert.equal(context.sketchRelationToActive(id), expected || 'inactive');
  }
  for (const id of [undefined, null, '', false, 0]) { assert.equal(context.operandRelationForSketch(id), null); assert.equal(context.sketchRelationToActive(id), 'active'); }
  context.sketchById('S1').locked = true; context.sketchById('S4').appearance.visible = false; context.ensureSketchState();
  const before = JSON.stringify(document);
  assert.equal(context.operandRelationForSketch('S1'), 'reference'); assert.equal(context.operandRelationForSketch('S4'), 'descendant');
  assert.equal(context.canEditSketch('S1', 'constraint'), false); assert.equal(JSON.stringify(document), before);
});

test('operand and display relations follow current Document or Block scope and hierarchy changes and propagate scope failures', () => {
  const document = scope('Document'); document.sketches.push({ id: 'S2', parentSketchId: 'S1' }); document.activeSketchId = 'S2';
  const block = scope('Block'); block.sketches.push({ id: 'S2', parentSketchId: 'S1' });
  const workspace = sandbox.window.EditingWorkspace.create(document); let failure = null;
  const context = create({ currentScope: () => { if (failure) throw failure; return workspace.current(); }, constraintGraphNodes: () => [] });
  assert.equal(context.operandRelationForSketch('S1'), 'reference'); const before = JSON.stringify(document);
  workspace.activate(block); assert.equal(context.operandRelationForSketch('S1'), 'active'); assert.equal(context.operandRelationForSketch('S2'), 'descendant');
  assert.equal(context.sketchRelationToActive('S2'), 'descendant'); assert.equal(JSON.stringify(document), before);
  workspace.activate(document); assert.equal(context.operandRelationForSketch('S2'), 'active');
  context.sketchById('S2').parentSketchId = 'ROOT'; assert.equal(context.operandRelationForSketch('S1'), null); assert.equal(context.sketchRelationToActive('S1'), 'inactive');
  const failedState = JSON.stringify(document), error = new Error('scope lookup failed'); failure = error;
  for (const invoke of [() => context.operandRelationForSketch('S2'), () => context.operandRelationForSketch(), () => context.sketchRelationToActive('S2'), () => context.sketchRelationToActive()]) assert.throws(invoke, value => value === error);
  assert.equal(JSON.stringify(document), failedState);
});

test("Sketch context follows explicit scope changes even when Document and Block reuse IDs", () => {
  const document = scope("Document Sketch"), block = scope("Block Sketch");
  const workspace = sandbox.window.EditingWorkspace.create(document);
  const context = create({ currentScope: workspace.current, constraintGraphNodes: () => [] });
  assert.equal(context.activeSketch().name, "Document Sketch");
  const before = JSON.stringify(document);
  workspace.activate(block);
  assert.equal(context.sketchName("S1"), "Block Sketch");
  assert.equal(context.activeSketch(), block.sketches[1]);
  assert.equal(JSON.stringify(document), before);
  workspace.activate(document);
  assert.equal(context.activeSketch().name, "Document Sketch");
});

test("membership keeps explicit ownership and falls back through constituent geometry", () => {
  const document = scope("Sketch");
  const context = create({ currentScope: () => document, constraintGraphNodes: () => [] });
  const p = new Point("P1", 0, 0), q = new Point("P2", 10, 0), r = new Point("P3", 10, 10);
  p.sketchId = "S2";
  q.sketchId = "S3";
  const line = new Line("L1", p, q);
  assert.equal(context.elementSketchId(line), "S2");
  line.sketchId = "S4";
  assert.equal(context.elementSketchId(line), "S4");
  assert.equal(context.elementSketchId(new Circle("C1", q, 3)), "S3");
  assert.equal(context.elementSketchId(new Spline("SP1", [r, p, q])), "S2");
  assert.equal(context.elementSketchId(null), "S1");
  context.assignSketchId(r, "ROOT");
  assert.equal(r.sketchId, "S1");
  assert.equal(context.sameSketchElements([r, null], "S1"), true);
});

test("active, ancestor reference, descendant and unrelated Sketches remain distinct", () => {
  const document = scope("Parent");
  document.sketches.push({ id: "S2", name: "Active", parentSketchId: "S1" }, { id: "S3", name: "Sibling", parentSketchId: "ROOT" }, { id: "S4", name: "Child", parentSketchId: "S2" });
  document.activeSketchId = "S2";
  const context = create({ currentScope: () => document, constraintGraphNodes: () => [] });
  assert.equal(context.sketchRelationToActive("S2"), "active");
  assert.equal(context.sketchRelationToActive("S1"), "reference");
  assert.equal(context.sketchRelationToActive("S4"), "descendant");
  assert.equal(context.sketchRelationToActive("S3"), "inactive");
  assert.equal(context.wouldCreateSketchCycle("S1", "S4"), true);
  assert.equal(context.isEditableSketchId("S1"), false);
  assert.equal(context.isEditableSketchId("S2"), true);
});

test("constraint ownership and editing targets distinguish intrinsic source dependencies", () => {
  const document = scope("Sketch");
  const local = { sketchId: "S1" }, source = { sketchId: "SOURCE" };
  const context = create({
    currentScope: () => document,
    constraintGraphNodes: (_constraint, options) => options?.includeIntrinsicDependencies === false ? [local] : [local, source],
  });
  assert.equal(context.constraintSketchId({}), "S1");
  assert.equal(context.constraintSketchId({ sketchId: "EXPLICIT" }), "EXPLICIT");
  assert.equal(context.constraintTargetsAreActive({}), true);
  assert.equal(context.constraintReferencesSketch({}, "SOURCE"), true);
});

test("overview allows dragging unlocked geometry without granting general editing permission", () => {
  const document = scope("Source");
  document.sketches.push({ id: "S2", name: "Locked", parentSketchId: "ROOT", locked: true });
  document.activeSketchId = "ROOT";
  const context = create({ currentScope: () => document, constraintGraphNodes: () => [] });
  assert.equal(context.isOverview(), true);
  assert.equal(context.canEditSketch("S1", "drag"), true);
  assert.equal(context.canEditSketch("S2", "drag"), false);
  assert.equal(context.canEditSketch("ROOT", "drag"), false);
  for (const operation of ["edit", "create", "constraint", "structure", "delete", "appearance"]) {
    assert.equal(context.canEditSketch("S1", operation), false);
  }
  assert.equal(context.activeSketchId(), "ROOT");
});

test("manual editing policy separates ownership, destination and lock without changing active state", () => {
  const document = scope("Source");
  document.sketches.push({ id: "S2", name: "Other", parentSketchId: "ROOT" });
  const context = create({ currentScope: () => document, constraintGraphNodes: () => [] });
  for (const id of ["S1", "S2"]) for (const locked of [false, true]) {
    context.sketchById(id).locked = locked;
    for (const operation of ["edit", "drag", "rename", "create", "constraint", "structure", "inspect", "reference"]) {
      const expected = ["inspect", "reference"].includes(operation) || !locked && (operation === "rename" || id === "S1");
      assert.equal(context.canEditSketch(id, operation), expected, id + ":" + locked + ":" + operation);
      assert.equal(document.activeSketchId, "S1");
    }
  }
  assert.equal(context.canEditSketch("ROOT", "create"), false);
});


test('membership query reuses normalized ownership rules without rereading scope for each item', () => {
  let document = scope('Document'), reads = 0;
  const context = create({ currentScope: () => { reads++; return document; }, constraintGraphNodes: () => [] });
  const p = new Point('P1', 0, 0), q = new Point('P2', 10, 0), r = new Point('P3', 10, 10);
  q.sketchId = 'S2';
  const line = new Line('L1', p, q), circle = new Circle('C1', q, 3), spline = new Spline('SP1', [p, q, r]);
  const items = [null, p, q, line, circle, spline, {}];
  const expected = items.map(item => context.elementSketchId(item));
  const query = context.membershipQuery(), initialReads = reads, before = JSON.stringify(document);
  assert.equal(Object.isFrozen(query), true); assert.equal(query.activeSketchId, 'S1');
  assert.deepEqual(items.map(query.elementSketchId), expected);
  assert.equal(reads, initialReads); assert.equal(JSON.stringify(document), before);
  document = { sketches: [{ id: 'S2', name: 'Block', parentSketchId: 'ROOT' }], activeSketchId: 'S2' };
  const next = context.membershipQuery();
  assert.equal(next.activeSketchId, 'S2'); assert.equal(next.elementSketchId(p), 'S2');
  assert.equal(query.elementSketchId(p), 'S1'); assert.equal(context.elementSketchId(p), 'S2');
  line.sketchId = 'explicit'; assert.equal(next.elementSketchId(line), 'explicit');
});
