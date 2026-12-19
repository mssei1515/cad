const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadEngine() {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  for (const fileName of ["src/geometry/spline_geometry.js", "src/geometry/hatch_region.js"]) {
    const source = fs.readFileSync(path.resolve(__dirname, `../../${fileName}`), "utf8");
    vm.runInContext(source, sandbox, { filename: fileName });
  }
  return sandbox.window.HatchRegionEngine;
}

const engine = loadEngine();
const line = (id, x1, y1, x2, y2) => ({ kind: "line", id, p1: { x: x1, y: y1 }, p2: { x: x2, y: y2 } });
const circle = (id, x, y, radius) => ({ kind: "circle", id, center: { x, y }, radius });
const arc = (id, x, y, radius, startAngle, endAngle) => ({ kind: "arc", id, center: { x, y }, radius, startAngle, endAngle });
const spline = (id, points, closed = false) => ({ kind: "spline", id, points, closed });
const rectangle = (prefix, x1, y1, x2, y2) => [
  line(`${prefix}1`, x1, y1, x2, y1),
  line(`${prefix}2`, x2, y1, x2, y2),
  line(`${prefix}3`, x2, y2, x1, y2),
  line(`${prefix}4`, x1, y2, x1, y1),
];

test("detects a rectangular closed face and serializes associative spans", () => {
  const result = engine.findFaceAtPoint(rectangle("L", 0, 0, 100, 60), { x: 20, y: 20 });
  assert.equal(result.ok, true);
  assert.equal(result.boundaryLoops.length, 1);
  assert.equal(result.boundaryLoops[0].role, "outer");
  assert.deepEqual(new Set(result.boundaryLoops[0].spans.map((span) => span.source.path[0])), new Set(["L1", "L2", "L3", "L4"]));
});

test("detects adjacent regions even when the divider is not pre-split", () => {
  const primitives = [...rectangle("L", 0, 0, 100, 60), line("L5", 50, -20, 50, 80)];
  const left = engine.findFaceAtPoint(primitives, { x: 20, y: 20 });
  const right = engine.findFaceAtPoint(primitives, { x: 80, y: 20 });
  assert.equal(left.ok, true);
  assert.equal(right.ok, true);
  assert.ok(left.boundaryLoops[0].spans.some((span) => span.source.path[0] === "L5"));
  assert.ok(right.boundaryLoops[0].spans.some((span) => span.source.path[0] === "L5"));

  const ordinary = primitives.slice(0, 4);
  const whole = engine.findFaceAtPoint(ordinary, { x: 20, y: 20 }).boundaryLoops;
  primitives[4].construction = true;
  for (const saved of [left.boundaryLoops, [...left.boundaryLoops, ...right.boundaryLoops], [...right.boundaryLoops, ...whole]]) {
    const rebuilt = engine.rebuildWithoutConstruction(saved, primitives);
    assert.equal(rebuilt.length, 1);
    assert.equal(engine.resolveBoundary(rebuilt, ordinary).area, 6000);
    assert.equal(engine.rebuildWithoutConstruction(rebuilt, primitives), null);
  }
});

test("treats a nested circle as a hole and its interior as a separate face", () => {
  const primitives = [...rectangle("L", 0, 0, 100, 100), circle("C1", 50, 50, 20)];
  const annulus = engine.findFaceAtPoint(primitives, { x: 15, y: 50 });
  assert.equal(annulus.ok, true);
  assert.equal(annulus.boundaryLoops.length, 2);
  assert.equal(annulus.boundaryLoops[1].role, "hole");
  assert.equal(annulus.boundaryLoops[1].spans[0].fullCircle, true);
  const center = engine.findFaceAtPoint(primitives, { x: 50, y: 50 });
  assert.equal(center.ok, true);
  assert.equal(center.boundaryLoops.length, 1);
  assert.equal(center.boundaryLoops[0].spans[0].source.path[0], "C1");
});

test("supports closed regions composed of lines and arcs", () => {
  const primitives = [line("L1", -30, 0, 30, 0), arc("A1", 0, 0, 30, 0, Math.PI)];
  const result = engine.findFaceAtPoint(primitives, { x: 0, y: 10 });
  assert.equal(result.ok, true);
  assert.deepEqual(new Set(result.boundaryLoops[0].spans.map((span) => span.source.path[0])), new Set(["L1", "A1"]));
});

test("joins adjacent same-support arcs into an annular-sector boundary", () => {
  const innerRadius = 20;
  const outerRadius = 30;
  const startAngle = 0.25;
  const joinAngle = 0.8;
  const endAngle = 1.35;
  const radialPoint = (radius, angle) => ({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
  const innerStart = radialPoint(innerRadius, startAngle);
  const outerStart = radialPoint(outerRadius, startAngle);
  const innerEnd = radialPoint(innerRadius, endAngle);
  const outerEnd = radialPoint(outerRadius, endAngle);
  const primitives = [
    line("L1", innerStart.x, innerStart.y, outerStart.x, outerStart.y),
    line("L2", innerEnd.x, innerEnd.y, outerEnd.x, outerEnd.y),
    arc("A1", 0, 0, innerRadius, startAngle, joinAngle),
    arc("A2", 0, 0, innerRadius, joinAngle, endAngle),
    arc("A3", 0, 0, outerRadius, startAngle, joinAngle),
    arc("A4", 0, 0, outerRadius, joinAngle, endAngle),
  ];
  const seed = radialPoint((innerRadius + outerRadius) / 2, joinAngle);
  const result = engine.findFaceAtPoint(primitives, seed);
  assert.equal(result.ok, true);
  assert.deepEqual(
    new Set(result.boundaryLoops[0].spans.map((span) => span.source.path[0])),
    new Set(["L1", "L2", "A1", "A2", "A3", "A4"]),
  );
  assert.equal(engine.resolveBoundary(result.boundaryLoops, primitives).ok, true);
});

test("rejects genuinely overlapping same-support arcs", () => {
  const primitives = [
    line("L1", -30, 0, 30, 0),
    arc("A1", 0, 0, 30, 0, Math.PI * 0.75),
    arc("A2", 0, 0, 30, Math.PI * 0.5, Math.PI),
  ];
  const result = engine.findFaceAtPoint(primitives, { x: 0, y: 10 });
  assert.equal(result.ok, false);
  assert.equal(result.code, "overlapping-boundary");
});

test("supports a closed cubic spline as an associative hatch boundary", () => {
  const boundary = spline("SP1", [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 80 }, { x: 0, y: 80 }], true);
  const result = engine.findFaceAtPoint([boundary], { x: 50, y: 40 });
  assert.equal(result.ok, true);
  assert.equal(result.boundaryLoops.length, 1);
  assert.equal(result.boundaryLoops[0].spans[0].source.kind, "spline");
  assert.equal(result.boundaryLoops[0].spans[0].fullLoop, true);
  const rebuilt = engine.resolveBoundary(result.boundaryLoops, [boundary]);
  assert.equal(rebuilt.ok, true);
  assert.equal(engine.containsPoint(rebuilt, { x: 50, y: 40 }), true);
});

test("dimensioned and point-on-line endpoints split a slanted boundary after solving", () => {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  for (const file of ["src/geometry/geometry_kernel.js", "src/solver/constraint_solver.js"]) {
    vm.runInContext(fs.readFileSync(path.resolve(__dirname, "../../", file), "utf8"), sandbox, { filename: file });
  }
  const { Point, Line, PointAxisDistanceConstraint, PointOnLineConstraint, ConstraintSolver } = sandbox.window.GeometrySolver;
  for (const direct of [false, true]) {
    const a = new Point("A", 0, 0, true);
    const b = new Point("B", 100, 0, true);
    const c = new Point("C", 100, 50, true);
    const d = new Point("D", 10, 0, true);
    const e = new Point("E", 90, direct ? 44.9 : 44.75);
    const lines = [new Line("base", a, b), new Line("slope", c, a), new Line("divider", d, e)];
    const constraints = [
      new PointAxisDistanceConstraint(a, e, 90, "x"),
      direct ? new PointOnLineConstraint(e, lines[1]) : new PointAxisDistanceConstraint(a, e, 45, "y"),
    ];
    const solver = new ConstraintSolver({ points: [a, b, c, d, e], lines, constraints });
    assert.ok(solver.solve().errorNorm <= solver.tolerance);
    const geometry = lines.map(item => ({ ...item, kind: "line" }));
    const before = JSON.stringify(geometry);
    for (const order of [geometry, [...geometry].reverse()]) {
      const seed = { x: 33, y: 15 };
      const face = engine.findFaceAtPoint(order, seed);
      assert.equal(face.ok, true, face.code);
      assert.ok(Math.abs(face.resolved.area - 225) < 1e-5);
      const closed = [...order, line("right", 100, 0, 100, 50)];
      const other = engine.findFaceAtPoint(closed, { x: 90, y: 10 });
      assert.ok(Math.abs(other.resolved.area - 2275) < 1e-5);
      const saved = JSON.parse(JSON.stringify(face.boundaryLoops));
      assert.equal(engine.resolveBoundary(saved, order).ok, true);
      const gap = order.map(item => item.id === "divider" ? line(item.id, 10, 0, 90, 44.99999) : item);
      assert.equal(engine.findFaceAtPoint(gap, seed).code, "open-region");
      assert.equal(engine.resolveBoundary(saved, gap).ok, false);
    }
    assert.equal(JSON.stringify(geometry), before);
  }
});

test("a split diagonal crossing a horizontal divider by a solver residual leaves four faces", () => {
  const geometry = [
    ...rectangle("L", -50, -50, 50, 50),
    line("H", -50, 0, 50, 0),
    line("U", -25, 50, 0, -3e-8),
    line("D", 25, -50, 0, 3e-8),
  ];
  for (const order of [geometry, [...geometry].reverse()]) {
    const index = engine.createRegionIndex(order);
    for (const x of [-35, 35]) for (const y of [-25, 25]) {
      const face = engine.findFaceInIndex(index, { x, y });
      assert.equal(face.ok, true, face.code);
      assert.ok(Math.abs(face.resolved.area - (x * y < 0 ? 1875 : 3125)) < 1e-5);
      assert.equal(face.boundaryLoops[0].spans.length, 4);
    }
  }
});

test("partitions a square at crosses, T junctions and partially split dividers", () => {
  const box = rectangle("L", -50, -50, 50, 50);
  const horizontal = line("H", -50, 0, 50, 0);
  const vertical = line("V", 0, -50, 0, 50);
  const diagonals = [line("A", -50, -50, 50, 50), line("B", -50, 50, 50, -50)];
  const quadrants = [[30, 15], [-15, 30], [-30, -15], [15, -30]];
  for (const [dividers, seeds, area] of [
    [[horizontal, vertical], quadrants, 2500],
    [[line("H", -60, 0, 60, 0), line("V", 0, 60, 0, -60)], quadrants, 2500],
    [[horizontal, line("U", 0, 0, 0, 50), line("D", 0, 0, 0, -50)], quadrants, 2500],
    [diagonals, quadrants, 2500],
    [[horizontal, vertical, ...diagonals], [...quadrants, ...quadrants.map(([x, y]) => [y, x])], 1250],
    [[horizontal, line("U", 0, 0, 0, 50)], [[30, 15], [-30, 15]], 2500],
    [[horizontal, line("U", 0, 0, 0, 50)], [[0, -15]], 5000],
    [[line("U", 0, 0, 0, 50)], [[30, 15]], 10000],
  ]) {
    const index = engine.createRegionIndex([...box, ...dividers]);
    const faces = seeds.map(([x, y]) => engine.findFaceInIndex(index, { x, y }));
    assert.equal(new Set(faces.map(face => face.boundaryLoops)).size, seeds.length);
    for (const face of faces) assert.equal(face.resolved?.area, area);
  }
});

test("an inscribed circle leaves four distinct corners regardless of drawing order and solver roundoff", () => {
  for (const radius of [50, 49.99999998125609, 50.00000001874391]) {
    const primitives = [...rectangle("L", -50, -50, 50, 50), circle("C", 0, 0, radius)];
    for (const geometry of [primitives, [...primitives].reverse()]) {
      const index = engine.createRegionIndex(geometry);
      const center = engine.findFaceInIndex(index, { x: 0, y: 0 });
      assert.equal(center.ok, true);
      assert.ok(Math.abs(center.resolved.area - Math.PI * radius ** 2) < 1e-6);
      const corners = new Set();
      for (const x of [-45, 45]) for (const y of [-45, 45]) {
        const face = engine.findFaceInIndex(index, { x, y });
        assert.equal(face.ok, true);
        corners.add(face.boundaryLoops);
        const restored = engine.resolveBoundary(face.boundaryLoops, geometry);
        assert.ok(Math.abs(restored.area - (10000 - center.resolved.area) / 4) < 1e-5);
      }
      assert.equal(corners.size, 4);
      assert.equal(engine.findFaceInIndex(index, { x: 50, y: 0 }).code, "point-on-boundary");
    }
  }
});

test("keeps tangent contacts from creating a false split face", () => {
  const primitives = [circle("C1", 0, 0, 20), circle("C2", 40, 0, 20)];
  const left = engine.findFaceAtPoint(primitives, { x: 0, y: 0 });
  const right = engine.findFaceAtPoint(primitives, { x: 40, y: 0 });
  assert.equal(left.ok, true);
  assert.equal(right.ok, true);
  assert.equal(left.boundaryLoops[0].spans[0].source.path[0], "C1");
  assert.equal(right.boundaryLoops[0].spans[0].source.path[0], "C2");
  assert.equal(engine.findFaceAtPoint(primitives, { x: 20, y: 0 }).code, "point-on-boundary");
});

test("rejects open boundaries and merges duplicate straight boundary intervals", () => {
  const open = rectangle("L", 0, 0, 100, 100).slice(0, 3);
  assert.equal(engine.findFaceAtPoint(open, { x: 50, y: 50 }).ok, false);
  const overlap = [...rectangle("L", 0, 0, 100, 100), line("L5", 0, 0, 100, 0)];
  const result = engine.findFaceAtPoint(overlap, { x: 50, y: 50 });
  assert.equal(result.ok, true);
  assert.equal(result.resolved.area, 10000);
});

test("detects the reported rectangles as two independent faces with a partial shared edge", () => {
  const data = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../fixtures/shared-edge-rectangles.jot2d'), 'utf8'));
  const points = new Map(data.points.map(point => [point.id, point]));
  const primitives = data.lines.map(item => ({ ...item, kind: 'line', p1: points.get(item.p1), p2: points.get(item.p2) }));
  const upper = engine.findFaceAtPoint(primitives, { x: 150, y: 60 });
  const lower = engine.findFaceAtPoint(primitives, { x: 150, y: 95 });
  for (const face of [upper, lower]) {
    assert.equal(face.ok, true);
    assert.equal(face.boundaryLoops.length, 1);
    const saved = JSON.parse(JSON.stringify(face.boundaryLoops));
    assert.equal(engine.resolveBoundary(saved, primitives).ok, true);
    const moved = primitives.map(item => ({ ...item,
      p1: { x: item.p1.x * 2 + 10, y: item.p1.y * 2 - 5 },
      p2: { x: item.p2.x * 2 + 10, y: item.p2.y * 2 - 5 } }));
    const resolved = engine.resolveBoundary(saved, moved);
    assert.equal(resolved.ok, true);
    assert.ok(Math.abs(resolved.area - face.resolved.area * 4) < 1e-6);
  }
  assert.equal(engine.containsPoint(upper.resolved, { x: 150, y: 95 }), false);
  assert.equal(engine.containsPoint(lower.resolved, { x: 150, y: 60 }), false);
  assert.ok(Math.abs(upper.resolved.area - (points.get('P2').x - points.get('P1').x) * (points.get('P3').y - points.get('P2').y)) < 1e-6);
  assert.ok(Math.abs(lower.resolved.area - (points.get('P6').x - points.get('P5').x) * (points.get('P7').y - points.get('P6').y)) < 1e-6);
});

test("shared straight intervals support reversed duplicates and preserve separate adjacent faces", () => {
  const primitives = [...rectangle('A', 0, 0, 100, 60), ...rectangle('B', 20, 60, 80, 100),
    line('duplicate', 80, 60, 20, 60)];
  for (const items of [primitives, primitives.slice().reverse()]) {
    for (const [seed, area] of [[{ x: 50, y: 30 }, 6000], [{ x: 50, y: 80 }, 2400]]) {
      const face = engine.findFaceAtPoint(items, seed);
      assert.equal(face.ok, true);
      assert.equal(face.boundaryLoops.length, 1);
      assert.equal(face.resolved.area, area);
      assert.equal(engine.resolveBoundary(face.boundaryLoops, items).ok, true);
    }
    assert.equal(engine.findFaceAtPoint(items, { x: 50, y: 60 }).code, 'point-on-boundary');
  }
  assert.equal(engine.findFaceAtPoint([line('a', 0, 0, 100, 0), line('b', 20, 0, 80, 0)], { x: 50, y: 10 }).ok, false);
});

test("rebuilds a stored boundary after geometry movement and reports missing geometry", () => {
  const original = rectangle("L", 0, 0, 100, 60);
  const created = engine.findFaceAtPoint(original, { x: 20, y: 20 });
  assert.equal(created.ok, true);
  const moved = rectangle("L", 25, 10, 125, 70);
  const resolved = engine.resolveBoundary(created.boundaryLoops, moved);
  assert.equal(resolved.ok, true);
  assert.equal(engine.containsPoint(resolved, { x: 50, y: 30 }), true);
  const missing = engine.resolveBoundary(created.boundaryLoops, moved.slice(0, 3));
  assert.equal(missing.ok, false);
  assert.equal(missing.code, "missing-boundary");
});

test("rewrites every source and intersection reference for copy and block creation", () => {
  const created = engine.findFaceAtPoint(rectangle("L", 0, 0, 100, 60), { x: 20, y: 20 });
  const rewritten = engine.rewriteBoundaryRefs(created.boundaryLoops, (ref) => ({ ...ref, path: [`N${ref.path[0]}`] }));
  assert.ok(rewritten);
  for (const loop of rewritten) {
    for (const span of loop.spans) {
      assert.match(span.source.path[0], /^NL/);
      for (const anchor of [span.start, span.end]) if (anchor?.type === "intersection") assert.match(anchor.other.path[0], /^NL/);
    }
  }
});

test("reuses a region index for repeated preview point queries", () => {
  const primitives = rectangle("L", 0, 0, 10, 10);
  const index = engine.createRegionIndex(primitives);
  assert.equal(engine.findFaceInIndex(index, { x: 5, y: 5 }).ok, true);
  assert.equal(engine.findFaceInIndex(index, { x: 25, y: 5 }).code, "open-region");
});


test("area uses exact circular integrals, subtracts holes and follows geometry changes", () => {
  const primitives = [circle("C1", 1000000, -1000000, 20), circle("C2", 1000000, -1000000, 5)];
  const face = engine.findFaceAtPoint(primitives, { x: 1000010, y: -1000000 });
  const resolved = engine.resolveBoundary(face.boundaryLoops, primitives);
  assert.equal(resolved.ok, true);
  assert.ok(Math.abs(resolved.area - Math.PI * 375) < 1e-8);
  primitives[0].radius = 30;
  assert.ok(Math.abs(engine.resolveBoundary(face.boundaryLoops, primitives).area - Math.PI * 875) < 1e-8);
  const semicircle = [line("L", -30, 0, 30, 0), arc("A", 0, 0, 30, 0, Math.PI)];
  const half = engine.findFaceAtPoint(semicircle, { x: 0, y: 10 }).resolved;
  assert.ok(Math.abs(half.area - Math.PI * 450) < 1e-8);
});

test("multiple outer boundaries preserve holes, hit each island and survive reference rewriting", () => {
  const primitives = [...rectangle("L", 0, 0, 100, 100), circle("C", 50, 50, 10), ...rectangle("R", 150, 0, 180, 40)];
  const left = engine.findFaceAtPoint(primitives, { x: 20, y: 20 });
  const right = engine.findFaceAtPoint(primitives, { x: 160, y: 20 });
  const loops = [...left.boundaryLoops, ...right.boundaryLoops];
  const resolved = engine.resolveBoundary(loops, primitives);
  assert.equal(resolved.ok, true);
  assert.deepEqual(Array.from(resolved.loops, loop => loop.role), ["outer", "hole", "outer"]);
  assert.ok(Math.abs(resolved.area - (11200 - Math.PI * 100)) < 1e-8);
  assert.equal(engine.containsPoint(resolved, { x: 20, y: 20 }), true);
  assert.equal(engine.containsPoint(resolved, { x: 160, y: 20 }), true);
  assert.equal(engine.containsPoint(resolved, { x: 50, y: 50 }), false);
  const filledHole = engine.findFaceAtPoint(primitives, { x: 50, y: 50 });
  const all = engine.resolveBoundary([...loops, ...filledHole.boundaryLoops], primitives);
  assert.equal(engine.containsPoint(all, { x: 50, y: 50 }), true);
  assert.ok(Math.abs(all.area - 11200) < 1e-8);
  const mapped = engine.rewriteBoundaryRefs(loops, ref => ({ ...ref, path: ["copy-" + ref.path[0]] }));
  assert.deepEqual(Array.from(mapped, loop => loop.role), ["outer", "hole", "outer"]);
  assert.equal(engine.resolveBoundary(mapped, primitives.map(item => ({ ...item, id: "copy-" + item.id }))).ok, true);
});

test("adjacent selected faces share references without excluding either interior", () => {
  const primitives = [...rectangle("L", 0, 0, 100, 60), line("D", 50, 0, 50, 60)];
  const loops = [{ x: 20, y: 20 }, { x: 80, y: 20 }].flatMap(point => engine.findFaceAtPoint(primitives, point).boundaryLoops);
  const resolved = engine.resolveBoundary(loops, primitives);
  assert.equal(resolved.ok, true); assert.equal(resolved.area, 6000);
  assert.equal(engine.containsPoint(resolved, { x: 20, y: 20 }), true);
  assert.equal(engine.containsPoint(resolved, { x: 80, y: 20 }), true);
});
