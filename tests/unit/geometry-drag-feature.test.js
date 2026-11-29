const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const sandbox = { window: {} }; vm.createContext(sandbox);
for (const file of ['src/geometry/geometry_kernel.js', 'src/geometry/spline_geometry.js', 'src/solver/constraint_solver.js',
  'src/constraints/dimension_queries.js', 'src/constraints/references.js', 'src/editing/geometry_drag_plan.js', 'src/solver/geometry_drag_solver.js',
  'src/editing/geometry_drag_editing.js', 'src/commands/geometry_drag.js', 'src/application/geometry_drag_feature.js',
  'src/diagnostics/interaction_profiler.js', 'src/ui/canvas_input_binding.js', 'src/commands/dimension_drag.js']) {
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
}
const w = sandbox.window, { Point, hypot2 } = w.GeometrySolver;
const ok = () => ({ success: true, errorNorm: 0 });
function fixture(buildFeature = ports => w.GeometryDragFeature.create(ports)) {
  const point = Object.assign(new Point('P1', 0, 0), { sketchId: 'S1' });
  const state = { scope: { points: [point], lines: [], constraints: [], splines: [], blockInstances: [] },
    active: 'S1', scale: 1, ready: false, reads: 0, allowed: true, profile: false, lockedProjection: false, finish: ok };
  const events = [], hints = [], selection = { geometryInstances: [], instanceGeometry: null,
    set(kind, value) { this[kind] = value; } };
  const variables = () => state.scope.points.flatMap(object => ['x', 'y'].map(prop => ({ object, prop })));
  const clone = entries => entries.map(v => ({ ...v, value: v.object[v.prop] }));
  const restore = entries => { for (const v of entries) v.object[v.prop] = v.value; };
  const solver = { getVariables: variables, clone, restore,
    computeErrorVectorForConstraints: () => [], maxIterations: 20 };
  const feature = buildFeature({ solver,
    currentScope: () => { assert.equal(state.ready, true); state.reads++; return state.scope; },
    activeSketchId: () => state.active, sketchSolveVariables: variables, sketchSolveConstraints: () => [],
    solveSketchById: id => { events.push(['solve', id]); return state.finish(); },
    viewScale: () => state.scale, arcEndpointPoint() {}, acceptError: 1e-4, previewMaxModelError: 0.125,
    elementSketchId: item => item.sketchId, isEditableSketchId: id => id === state.active,
    blockDefinitionById() {}, blockLocalGeometryBounds() {}, blockInstanceEnabledSketchSet() {}, blockWorldPoint() {},
    pointLockedByLineFixed: () => false, findLineFixedConstraint: () => null, findArcEndpointFixedConstraint: () => null,
    arcEndpointDragValue() {}, hypot2, minimumLength: 1e-6,
    contextFromSeeds: (seeds, id) => { state.seeds = seeds; state.preparedSketch = id;
      return { variables: variables(), constraints: [], lines: [], component: new Set(state.scope.points) }; },
    projectionConstraintsForItems: () => state.lockedProjection ? [{}] : [], captureValues: () => clone(variables()),
    enforceMinimumLineLengths: () => ({ changed: 0, failed: false }), normalizeArcSweeps: () => events.push('normalize'),
    invalidateBlockProjectionCache: () => events.push('invalidate'), projectionBlockedMessage: () => 'projection blocked',
    profileSolve: work => { if (!state.profile) return work(); events.push('profile-start');
      try { return work(); } finally { events.push('profile-end'); } },
    canEdit: () => state.allowed, beginPointer: id => events.push(['begin', id]), endPointer: id => events.push(['end', id]),
    canvasSelection: selection, restoreModelState: snapshot => { events.push('restore'); restore(snapshot); },
    solveReferenceDependentSketches: () => ({ success: true }), clearSketchSolveState: id => events.push(['clear', id]),
    stabilizeActiveParameterNamespace: () => ({ success: true, result: ok(), dependent: { success: true } }),
    refreshConstraintAnalysis: () => ({ analysis: { stable: true } }), applicationText: (_ja, en) => en,
    setHint: (...args) => hints.push(args), updateUI: () => events.push('ui'),
    updateGeometrySelectionUI: () => events.push('selection-ui'), draw: () => events.push('draw'), recordHistory: () => events.push('history'),
    geometryInstanceSourceObjects: () => new Set(), clearSelection: () => { selection.geometryInstances = []; selection.instanceGeometry = null; },
    geometryInstanceSourcePoints: item => [item], resolveDerivedDragSource: () => state.resolved,
  });
  return { feature, point, state, events, hints, selection };
}

test('drag composition defers reads and shares current plans, preparation and target observation without model copies', () => {
  const f = fixture(); assert.equal(f.state.reads, 0); assert.deepEqual(f.events, []); f.state.ready = true;
  const plan = f.feature.build('point', f.point, { x: 0, y: 0 });
  assert.equal(plan.points[0].point, f.point); assert.equal(f.feature.prepare(plan), plan);
  assert.equal(plan.local.variables[0].object, f.point); assert.equal(f.state.preparedSketch, 'S1');
  assert.equal(f.feature.targetConstraintCount(plan), 0);
  const replacement = Object.assign(new Point('P2', 20, 30), { sketchId: 'S2' });
  f.state.scope = { ...f.state.scope, points: [replacement] }; f.state.active = 'S2';
  const next = f.feature.build('point', replacement, { x: 20, y: 30 }); f.feature.prepare(next);
  assert.equal(next.local.variables[0].object, replacement); assert.equal(f.state.preparedSketch, 'S2');
  assert.equal(f.feature.build('point', f.point, { x: 0, y: 0 }), null);
});

test('real plan, editing, numeric solver and lifecycle move one object and commit one history step', () => {
  const f = fixture(); f.state.ready = true;
  const plan = f.feature.build('point', f.point, { x: 0, y: 0 });
  assert.equal(f.feature.command.begin({ pointerId: 7 }, plan), true);
  f.feature.command.update({ x: 2, y: 0 }); assert.equal(f.point.x, 0);
  f.state.scale = 2; f.state.profile = true;
  f.feature.command.update({ x: 4, y: 6 }); assert.equal(f.point.x, 4); assert.equal(f.point.y, 6);
  assert.equal(f.feature.command.finish({ pointerId: 7, type: 'pointerup' }), true);
  assert.equal(f.events.filter(e => e === 'history').length, 1);
  assert.equal(f.events.filter(e => e === 'profile-start').length, 2);
  assert.equal(f.events.filter(e => e === 'profile-end').length, 2);
  assert.equal(f.events.some(e => Array.isArray(e) && e[0] === 'end' && e[1] === 7), true);
  assert.equal(f.feature.command.active, false);
});

test('failed final solve restores the initial snapshot, releases pointer and ends the session without history', () => {
  const f = fixture(); f.state.ready = true;
  const plan = f.feature.build('point', f.point, { x: 0, y: 0 }); plan.onEnd = () => f.events.push('on-end');
  f.feature.command.begin({ pointerId: 2 }, plan); f.feature.command.update({ x: 12, y: 9 });
  f.state.finish = () => ({ success: false, errorNorm: 1 });
  f.feature.command.finish({ pointerId: 2, type: 'pointerup' });
  assert.equal(f.point.x, 0); assert.equal(f.point.y, 0); assert.equal(f.events.includes('restore'), true);
  assert.equal(f.events.includes('history'), false); assert.equal(f.events.at(-1), 'on-end');
  assert.equal(f.feature.command.active, false); assert.equal(f.hints.at(-1)[1], 'error');
});

test('edit permissions and legacy projection lock prevent edits; derived entry uses the same lifecycle and pointer map', () => {
  const f = fixture(); f.state.ready = true;
  const plan = f.feature.build('point', f.point, { x: 0, y: 0 }); f.state.allowed = false;
  assert.equal(f.feature.command.begin({ pointerId: 1 }, plan), false); assert.equal(f.state.reads, 0);
  f.state.allowed = true; f.state.lockedProjection = true; f.feature.command.begin({ pointerId: 1 }, plan);
  f.feature.command.update({ x: 10, y: 0 }); f.feature.command.finish({ pointerId: 1, type: 'pointerup' });
  assert.equal(f.point.x, 0); assert.equal(f.events.includes('history'), false); assert.equal(f.hints.at(-1)[0], 'projection blocked');
  f.state.lockedProjection = false;
  const instance = { id: 'SPI1', type: 'sketchProjection', sketchId: 'S1' };
  f.state.resolved = { item: f.point, pointer: { x: 0, y: 0 }, mapPointer: p => ({ x: p.x - 100, y: p.y }) };
  f.feature.beginDerived({ pointerId: 8 }, { instance, item: f.point, kind: 'point' }, { x: 100, y: 0 });
  assert.equal(f.feature.command.active, true); assert.equal(f.selection.geometryInstances[0], instance);
  f.feature.command.update({ x: 110, y: 5 }); assert.equal(f.point.x, 10); assert.equal(f.point.y, 5);
  f.feature.command.finish({ pointerId: 8, type: 'pointerup' }); assert.equal(f.events.filter(e => e === 'history').length, 1);
});

test('profile wrapper preserves thrown solve errors and lifecycle cleanup', () => {
  const f = fixture(); f.state.ready = true; f.state.profile = true;
  const plan = f.feature.build('point', f.point, { x: 0, y: 0 }); plan.onEnd = () => f.events.push('on-end');
  f.feature.command.begin({ pointerId: 3 }, plan); f.feature.command.update({ x: 10, y: 0 });
  const failure = new Error('solve failed'); f.state.finish = () => { throw failure; };
  assert.throws(() => f.feature.command.finish({ pointerId: 3 }), error => error === failure);
  assert.equal(f.events.at(-2), 'profile-end'); assert.equal(f.events.at(-1), 'on-end');
  assert.equal(f.feature.command.active, false); assert.equal(f.events.includes('history'), false);
});

test('late Block entry shares the actual drag plan and selection while fixed and rotation-locked refusals stay unchanged',()=>{
  const f=fixture(),entry=f.feature.createBlockEntry();assert.equal(f.state.reads,0);assert.deepEqual(f.events,[]);f.state.ready=true;
  const instance={id:'BI1',sketchId:'S1',fixed:true},event={pointerId:5},pointer={x:2,y:3};
  entry.begin(event,instance,pointer);assert.equal(f.selection.blockInstances[0],instance);assert.equal(f.hints.at(-1)[1],'error');assert.deepEqual(f.events,['draw']);
  instance.fixed=false;instance.rotationLocked=true;f.events.length=0;entry.begin(event,instance,pointer,true);
  assert.equal(f.selection.blockInstances[0],instance);assert.equal(f.hints.at(-1)[0],'回転がロックされたブロックインスタンスです');assert.deepEqual(f.events,['draw']);assert.equal(f.state.reads,0);
});

function editingFixture(buildFeature = options => w.GeometryDragFeature.createForEditing(options)) {
  let scaleReads = 0, time = 0;
  const profiler = w.InteractionProfiler.create(() => ++time), pointerEvents = [];
  const pointer = w.CanvasInputBinding.createDragPointer({ canvas: {
    classList: { add: name => pointerEvents.push(['add', name]), remove: name => pointerEvents.push(['remove', name]) },
    setPointerCapture: id => pointerEvents.push(['capture', id]), releasePointerCapture: id => pointerEvents.push(['release', id]),
  } });
  const f = fixture(ports => buildFeature({
    currentScope: ports.currentScope, solver: ports.solver,
    sketches: { activeSketchId: ports.activeSketchId, elementSketchId: ports.elementSketchId, isEditableSketchId: ports.isEditableSketchId },
    scopeQuery: { sketchSolveVariables: ports.sketchSolveVariables, sketchSolveConstraints: ports.sketchSolveConstraints,
      localSolveContextFromSeeds: ports.contextFromSeeds },
    solving: { solveSketchById: ports.solveSketchById, solveReferenceDependentSketches: ports.solveReferenceDependentSketches,
      clearSketchSolveState: ports.clearSketchSolveState },
    checkpoint: { captureValues: ports.captureValues, restoreValues: ports.restoreModelState },
    geometry: { enforceMinimumLineLengths: ports.enforceMinimumLineLengths, normalizeArcSweeps: ports.normalizeArcSweeps },
    readServices: { catalog: { blockDefinitionById: ports.blockDefinitionById, blockInstanceEnabledSketchSet: ports.blockInstanceEnabledSketchSet },
      projections: { invalidateBlockProjectionCache: ports.invalidateBlockProjectionCache }, instances: { geometryInstanceSourcePoints: ports.geometryInstanceSourcePoints } },
    viewport: { get scale() { scaleReads++; return ports.viewScale(); } }, pointer, profiler,
    acceptError: ports.acceptError, previewMaxModelError: ports.previewMaxModelError, minimumLength: ports.minimumLength,
    blockLocalGeometryBounds: ports.blockLocalGeometryBounds, blockWorldPoint: ports.blockWorldPoint,
    pointLockedByLineFixed: ports.pointLockedByLineFixed, findLineFixedConstraint: ports.findLineFixedConstraint,
    findArcEndpointFixedConstraint: ports.findArcEndpointFixedConstraint, projectionConstraintsForItems: ports.projectionConstraintsForItems,
    projectionBlockedMessage: ports.projectionBlockedMessage, canEdit: ports.canEdit, canvasSelection: ports.canvasSelection,
    stabilizeActiveParameterNamespace: ports.stabilizeActiveParameterNamespace, refreshConstraintAnalysis: ports.refreshConstraintAnalysis,
    applicationText: ports.applicationText, setHint: ports.setHint, updateUI: ports.updateUI,
    updateGeometrySelectionUI: ports.updateGeometrySelectionUI, draw: ports.draw, recordHistory: ports.recordHistory,
    geometryInstanceSourceObjects: ports.geometryInstanceSourceObjects, clearSelection: ports.clearSelection,
    resolveDerivedDragSource: ports.resolveDerivedDragSource,
  }));
  return { ...f, profiler, pointerEvents, scaleReads: () => scaleReads };
}

test('editing composition shares live scope and viewport with actual pointer capture and opt-in solve profiling', () => {
  const f = editingFixture();
  assert.equal(f.state.reads, 0); assert.equal(f.scaleReads(), 0); assert.deepEqual(f.pointerEvents, []); assert.deepEqual(f.events, []);
  f.state.ready = true;
  const plan = f.feature.build('point', f.point, { x: 0, y: 0 });
  assert.equal(f.feature.command.begin({ pointerId: 21 }, plan), true);
  assert.deepEqual(f.pointerEvents, [['add', 'is-dragging'], ['capture', 21]]);
  f.feature.command.update({ x: 2, y: 1 }); assert.equal(f.point.x, 0);
  f.state.scale = 2; f.profiler.start();
  f.profiler.phase('move', () => f.feature.command.update({ x: 2, y: 1 }));
  assert.equal(f.point.x, 2); assert.equal(f.point.y, 1);
  f.profiler.phase('commit', () => f.feature.command.finish({ pointerId: 21, type: 'pointerup' }));
  const profile = f.profiler.stop();
  assert.equal(profile.move.work.solve.calls, 1); assert.equal(profile.commit.work.solve.calls, 1);
  assert.deepEqual(f.pointerEvents.slice(-2), [['remove', 'is-dragging'], ['release', 21]]);
  assert.equal(f.events.filter(e => e === 'history').length, 1); assert.equal(f.feature.command.active, false);
  assert.equal(f.state.scope.points[0], f.point);
  const next = Object.assign(new Point('P2', 40, 50), { sketchId: 'S2' });
  f.state.scope = { ...f.state.scope, points: [next] }; f.state.active = 'S2';
  const nextPlan = f.feature.build('point', next, { x: 40, y: 50 }); f.feature.prepare(nextPlan);
  assert.equal(nextPlan.local.variables[0].object, next); assert.equal(f.state.preparedSketch, 'S2');
  assert.equal(f.feature.build('point', f.point, { x: 2, y: 1 }), null);
});

test('editing composition retains checkpoint restoration and thrown solve errors without history or pointer leaks', () => {
  const f = editingFixture(); f.state.ready = true;
  const plan = f.feature.build('point', f.point, { x: 0, y: 0 });
  f.feature.command.begin({ pointerId: 22 }, plan); f.feature.command.update({ x: 12, y: 9 });
  f.state.finish = () => ({ success: false, errorNorm: 1 });
  f.feature.command.finish({ pointerId: 22, type: 'pointerup' });
  assert.equal(f.point.x, 0); assert.equal(f.point.y, 0); assert.equal(f.state.scope.points[0], f.point);
  assert.equal(f.events.filter(e => e === 'restore').length, 1); assert.equal(f.events.includes('history'), false);
  assert.deepEqual(f.pointerEvents.slice(-2), [['remove', 'is-dragging'], ['release', 22]]);
  const failure = new Error('editing solve failure'), next = f.feature.build('point', f.point, { x: 0, y: 0 });
  next.onEnd = () => f.events.push('on-end'); f.state.finish = () => { throw failure; };
  f.feature.command.begin({ pointerId: 23 }, next); f.feature.command.update({ x: 12, y: 9 }); f.profiler.start();
  assert.throws(() => f.profiler.phase('commit', () => f.feature.command.finish({ pointerId: 23 })), error => error === failure);
  assert.equal(f.profiler.active, false); assert.equal(f.profiler.stop().commit.work.solve.calls, 1);
  assert.equal(f.feature.command.active, false); assert.equal(f.events.at(-1), 'on-end'); assert.equal(f.events.includes('history'), false);
  assert.deepEqual(f.pointerEvents.slice(-2), [['remove', 'is-dragging'], ['release', 23]]);
});

function workspaceFixture(composed, probe = {}) {
  probe.clears = 0;
  return editingFixture(options => {
    const clear = options.clearSelection;
    options.clearSelection = () => { probe.clears++; probe.highlight = null; clear(); };
    const input = {
      documentWorkspace: { workspace: { current: options.currentScope }, sketches: options.sketches },
      interaction: { access: { guardSketchEdit: options.canEdit }, selection: options.canvasSelection },
      presentation: { profiler: options.profiler, settings: { applicationText: options.applicationText }, setHint: options.setHint,
        updateUI: options.updateUI, updateGeometrySelectionUI: options.updateGeometrySelectionUI, draw: options.draw },
      sourceQueries: { sourceObjects: options.geometryInstanceSourceObjects, resolve: options.resolveDerivedDragSource },
      projectionQueries: { sketchProjectionConstraintsAffectingItems: options.projectionConstraintsForItems },
      solver: options.solver, scopeQuery: options.scopeQuery, solving: options.solving, checkpoint: options.checkpoint,
      geometry: options.geometry, readServices: options.readServices, viewport: options.viewport, pointer: options.pointer,
      acceptError: options.acceptError, previewMaxModelError: options.previewMaxModelError, minimumLength: options.minimumLength,
      blockLocalGeometryBounds: options.blockLocalGeometryBounds, blockWorldPoint: options.blockWorldPoint,
      pointLockedByLineFixed: options.pointLockedByLineFixed, findLineFixedConstraint: options.findLineFixedConstraint,
      findArcEndpointFixedConstraint: options.findArcEndpointFixedConstraint, projectionBlockedMessage: options.projectionBlockedMessage,
      stabilizeActiveParameterNamespace: options.stabilizeActiveParameterNamespace, refreshConstraintAnalysis: options.refreshConstraintAnalysis,
      recordHistory: options.recordHistory, clearSelection: options.clearSelection,
    };
    probe.input = input;
    if (probe.configure) probe.configure(input, options);
    if (composed === 'prepared' || composed === 'prepared-projection' || composed === 'prepared-input') {
      probe.preparation = w.GeometryDragFeature.prepare();
      if (composed === 'prepared-input') { probe.cohort=probe.preparation.createWithConstraintInputForWorkspace(input); return probe.cohort.geometry; }
      if (composed === 'prepared-projection') return probe.preparation.createForWorkspaceWithProjection(input);
      return probe.preparation.createForWorkspace(input);
    }
    return composed ? w.GeometryDragFeature.createForWorkspace(input) : w.GeometryDragFeature.createForEditing(options);
  });
}

test('Workspace drag composition retains cold owners, live scope and scale, actual pointer capture and one history step', () => {
  for (const composed of [false, true, 'prepared']) {
    const probe = {}, f = workspaceFixture(composed, probe);
    assert.equal(f.state.reads, 0); assert.equal(f.scaleReads(), 0); assert.equal(probe.clears, 0);
    assert.deepEqual(f.events, []); assert.deepEqual(f.pointerEvents, []); assert.equal(Object.isFrozen(f.feature), true);
    assert.equal(probe.input.interaction.selection, f.selection); f.state.ready = true;
    const plan = f.feature.build('point', f.point, { x: 0, y: 0 }); assert.equal(plan.points[0].point, f.point);
    f.feature.command.begin({ pointerId: 31 }, plan); f.state.scale = 2; f.profiler.start();
    f.profiler.phase('move', () => f.feature.command.update({ x: 6, y: 8 }));
    f.profiler.phase('commit', () => f.feature.command.finish({ pointerId: 31 }));
    assert.equal(f.point.x, 6); assert.equal(f.point.y, 8); assert.equal(f.state.scope.points[0], f.point);
    assert.equal(f.events.filter(e => e === 'history').length, 1); assert.equal(f.profiler.stop().move.work.solve.calls, 1);
    assert.deepEqual(f.pointerEvents, [['add', 'is-dragging'], ['capture', 31], ['remove', 'is-dragging'], ['release', 31]]);
    const next = Object.assign(new Point('P2', 40, 50), { sketchId: 'S2' });
    f.state.scope = { ...f.state.scope, points: [next] }; f.state.active = 'S2';
    const nextPlan = f.feature.build('point', next, { x: 40, y: 50 }); f.feature.prepare(nextPlan);
    assert.equal(nextPlan.local.variables[0].object, next); assert.equal(f.feature.build('point', f.point, { x: 6, y: 8 }), null);
  }
});

test('Workspace drag keeps supplied selection clearing, derived mapping, late Block refusals and failed/throwing solve cleanup', () => {
  for (const composed of [false, true, 'prepared']) {
    const probe = { highlight: {} }, f = workspaceFixture(composed, probe); f.state.ready = true;
    const instance = { id: 'SPI1', type: 'sketchProjection', sketchId: 'S1' };
    f.state.resolved = { item: f.point, pointer: { x: 0, y: 0 }, mapPointer: p => ({ x: p.x - 100, y: p.y }) };
    f.feature.beginDerived({ pointerId: 32 }, { instance, item: f.point, kind: 'point' }, { x: 100, y: 0 });
    assert.equal(probe.clears, 1); assert.equal(probe.highlight, null); assert.equal(f.selection.geometryInstances[0], instance);
    f.feature.command.update({ x: 110, y: 5 }); assert.equal(f.point.x, 10); assert.equal(f.point.y, 5);
    f.state.finish = () => ({ success: false, errorNorm: 1 }); f.feature.command.finish({ pointerId: 32 });
    assert.equal(f.point.x, 0); assert.equal(f.point.y, 0); assert.equal(f.events.includes('history'), false);
    const entry = f.feature.createBlockEntry(); assert.equal(probe.clears, 1);
    const block = { id: 'BI1', sketchId: 'S1', fixed: true }; probe.highlight = {};
    entry.begin({ pointerId: 33 }, block, { x: 2, y: 3 });
    assert.equal(probe.clears, 2); assert.equal(probe.highlight, null); assert.equal(f.selection.blockInstances[0], block);
    assert.equal(f.hints.at(-1)[1], 'error'); assert.equal(f.feature.command.active, false);
    const error = new Error('Workspace drag solve failed'); f.state.finish = () => { throw error; };
    const plan = f.feature.build('point', f.point, { x: 0, y: 0 }); f.feature.command.begin({ pointerId: 34 }, plan);
    f.feature.command.update({ x: 8, y: 9 }); assert.throws(() => f.feature.command.finish({ pointerId: 34 }), e => e === error);
    assert.equal(f.feature.command.active, false); assert.equal(f.events.includes('history'), false);
    assert.deepEqual(f.pointerEvents.slice(-2), [['remove', 'is-dragging'], ['release', 34]]);
  }
});

test('Workspace drag shares actual fixed queries across current scopes and uses the projection owner for Block pivots',()=>{
 const pivots=[],probe={configure(input,options){
  input.fixedState=w.ConstraintReferences.createFixedState({currentScope:options.currentScope,sameConstraintDisplayElement:(a,b)=>a===b});
  for(const name of ['pointLockedByLineFixed','findLineFixedConstraint','findArcEndpointFixedConstraint','blockWorldPoint'])delete input[name];
  input.readServices.catalog.blockDefinitionById=()=>({origin:{x:4,y:5}});input.readServices.catalog.blockInstanceEnabledSketchSet=()=>new Set(['S1']);
  input.readServices.projections.blockWorldPoint=function(instance,point){"use strict";assert.equal(this,undefined);pivots.push([instance,point]);return{x:instance.x+point.x,y:instance.y+point.y};};
 }};
 const f=workspaceFixture(true,probe),G=w.GeometrySolver;assert.equal(f.state.reads,0);assert.deepEqual(pivots,[]);f.state.ready=true;
 const q=Object.assign(new G.Point('P2',10,0),{sketchId:'S1'}),line=Object.assign(new G.Line('L1',f.point,q),{sketchId:'S1'}),fixed=new G.LineFixedConstraint(line,0,0,10,0);
 f.state.scope.constraints=[fixed];assert.equal(f.feature.build('point',f.point,{x:0,y:0}),null);assert.equal(f.feature.build('line',line,{x:0,y:0}),null);
 fixed.enabled=false;assert.ok(f.feature.build('point',f.point,{x:0,y:0}));fixed.enabled=true;
 const arc=Object.assign(new G.Arc('A1',f.point,5,0,Math.PI),{sketchId:'S1'});f.state.scope.constraints=[new G.ArcEndpointFixedConstraint(arc,'start',5,0)];
 assert.equal(f.feature.build('arc-endpoint',{arc,endpoint:'start'},{x:5,y:0}),null);
 f.state.scope={...f.state.scope,constraints:[]};assert.ok(f.feature.build('arc-endpoint',{arc,endpoint:'start'},{x:5,y:0}));
 const instance={id:'BI1',sketchId:'S1',definitionId:'B1',x:20,y:30,rotation:0};const plan=f.feature.build('block',instance,{x:0,y:0});
 assert.equal(pivots[0][0],instance);assert.equal(plan.rotationPivot.x,24);assert.equal(plan.rotationPivot.y,35);assert.equal(f.state.scope.constraints.length,0);
});

test('Workspace drag retains explicit callbacks including null without reading fallback query owners',()=>{
 const error=new Error('unexpected default'),probe={configure(input){input.fixedState=new Proxy({},{get(){throw error;}});
  Object.defineProperty(input.readServices.projections,'blockWorldPoint',{get(){throw error;}});input.pointLockedByLineFixed=null;}};
 const f=workspaceFixture(true,probe);assert.equal(f.state.reads,0);f.state.ready=true;
 assert.throws(()=>f.feature.build('point',f.point,{x:0,y:0}),/not a function/);
});
test('prepared drag operations are cold, guarded and share the actual point session with rendering queries and reset',()=>{
 const p=w.GeometryDragFeature.prepare(),point={};
 for(const run of [()=>p.build('point',point,point),()=>p.begin({},{}),p.reset,()=>p.queries.isDraggingPoint(point),()=>p.queries.isDraggingCenter(point),()=>p.queries.isDraggingArcEndpoint(point,'start')])
  assert.throws(run,e=>e.name==='ReferenceError');
 const probe={},f=workspaceFixture('prepared',probe),ready=probe.preparation;assert.equal(f.state.reads,0);assert.equal(f.scaleReads(),0);assert.deepEqual(f.events,[]);assert.deepEqual(f.pointerEvents,[]);
 f.state.ready=true;const plan=ready.build('point',f.point,{x:0,y:0});let ended=0;plan.onEnd=()=>ended++;
 assert.equal(plan.points[0].point,f.point);assert.equal(ready.queries.isDraggingPoint(f.point),false);assert.equal(ready.begin({pointerId:41},plan),true);
 assert.equal(ready.queries.isDraggingPoint(f.point),true);assert.equal(ready.queries.isDraggingPoint({...f.point}),false);
 assert.equal(ready.queries.isDraggingCenter(f.point),false);assert.equal(ready.queries.isDraggingArcEndpoint(f.point,'start'),false);
 assert.equal(ready.reset('ignored'),undefined);assert.equal(ready.queries.isDraggingPoint(f.point),false);assert.equal(f.feature.command.active,false);assert.equal(ended,1);
 assert.equal(f.state.scope.points[0],f.point);assert.equal(f.point.x,0);assert.equal(f.point.y,0);assert.equal(f.events.includes('history'),false);
});

test('prepared drag keeps bare plan calls, command receivers, exact arguments, results and original exceptions',()=>{
 const oldCommand=w.GeometryDrag,oldPlan=w.GeometryDragPlan,marker=new Error('drag failed'),result={},calls=[];let fail=false;
 const command=Object.freeze(Object.fromEntries(['begin','reset','isArcEndpoint','isPoint','isCenter'].map(name=>[name,function(...args){assert.equal(this,command);calls.push([name,args]);if(fail)throw marker;return result;}])));
 w.GeometryDrag={...oldCommand,create:()=>command};
 w.GeometryDragPlan={create(options){const plan=oldPlan.create(options);return {...plan,build:function(){'use strict';assert.equal(this,undefined);calls.push(['build',Array.from(arguments)]);if(fail)throw marker;return result;}};}};
 let f,probe={};try{f=workspaceFixture('prepared',probe);}finally{w.GeometryDrag=oldCommand;w.GeometryDragPlan=oldPlan;}
 const p=probe.preparation,a={},b={},c={};assert.equal(f.feature.command,command);assert.deepEqual(calls,[]);
 assert.equal(p.build(a,b,c,null),result);assert.equal(p.begin(a,b,c),result);assert.equal(p.reset(a),result);
 assert.equal(p.queries.isDraggingArcEndpoint(a,b,c),result);assert.equal(p.queries.isDraggingPoint(a,b),result);assert.equal(p.queries.isDraggingCenter(a,b),result);
 assert.deepEqual(calls,[['build',[a,b,c,null]],['begin',[a,b]],['reset',[]],['isArcEndpoint',[a,b]],['isPoint',[a]],['isCenter',[a]]]);
 fail=true;for(const run of [()=>p.build(a),()=>p.begin(a,b),p.reset,()=>p.queries.isDraggingArcEndpoint(a,b),()=>p.queries.isDraggingPoint(a),()=>p.queries.isDraggingCenter(a)])assert.throws(run,e=>e===marker);
});

test('prepared drag publishes only completed features and preserves the prior session after construction failure',()=>{
 const probe={},f=workspaceFixture('prepared',probe),p=probe.preparation,unready=w.GeometryDragFeature.prepare(),old=w.GeometryDrag,marker=new Error('constructor failed');f.state.ready=true;
 const plan=p.build('point',f.point,{x:0,y:0});p.begin({pointerId:42},plan);assert.equal(p.queries.isDraggingPoint(f.point),true);
 w.GeometryDrag={...old,create(){throw marker;}};
 try{assert.throws(()=>p.createForWorkspace(probe.input),e=>e===marker);assert.throws(()=>unready.createForWorkspace(probe.input),e=>e===marker);}finally{w.GeometryDrag=old;}
 assert.equal(p.queries.isDraggingPoint(f.point),true);assert.throws(unready.reset,e=>e.name==='ReferenceError');p.reset();assert.equal(f.feature.command.active,false);
 const next=p.createForWorkspace(probe.input);assert.notEqual(next,f.feature);assert.equal(next.command.active,false);
 const nextPlan=p.build('point',f.point,{x:0,y:0});p.begin({pointerId:43},nextPlan);assert.equal(next.command.active,true);assert.equal(f.feature.command.active,false);p.reset();assert.equal(next.command.active,false);
});

function projectionDragProbe(overrides) {
  'use strict';
  const trace = [], marker = new Error('projection inputs'), state = { fail: false, message: 'projection blocked' };
  const probe = { configure(input) {
    const queries = input.projectionQueries;
    function projectionBlockedMessage() { assert.equal(this, undefined); assert.equal(arguments.length, 0); trace.push('message'); return state.message; }
    const projection = { createDragInputs() { assert.equal(this, projection); assert.equal(arguments.length, 0); trace.push('inputs'); if (state.fail) throw marker; return Object.freeze({ projectionQueries: queries, projectionBlockedMessage }); } };
    delete input.projectionQueries; delete input.projectionBlockedMessage; input.projection = projection; if (overrides) Object.assign(input, overrides);
  } };
  return { probe, trace, marker, state };
}

test('prepared projection drag connects native editing and command, refuses legacy locks without mutation and publishes only completed features', () => {
  const p = projectionDragProbe(), f = workspaceFixture('prepared-projection', p.probe), ready = p.probe.preparation;
  assert.deepEqual(p.trace, ['inputs']); assert.equal(f.state.reads, 0); assert.equal(f.scaleReads(), 0); assert.deepEqual(f.events, []);
  f.state.ready = true; f.state.lockedProjection = true; p.state.message = 'live reason';
  const plan = ready.build('point', f.point, { x: 0, y: 0 }); assert.equal(plan.points[0].point, f.point);
  ready.begin({ pointerId: 61 }, plan); f.feature.command.update({ x: 12, y: 9 });
  assert.equal(f.point.x, 0); assert.equal(f.point.y, 0); assert.equal(f.hints.at(-1)[0], 'live reason'); assert.equal(f.events.includes('history'), false);
  p.state.fail = true; assert.throws(() => ready.createForWorkspaceWithProjection(p.probe.input), error => error === p.marker);
  assert.equal(ready.queries.isDraggingPoint(f.point), true); ready.reset(); assert.equal(f.feature.command.active, false);
  const unready = w.GeometryDragFeature.prepare(); assert.throws(() => unready.createForWorkspaceWithProjection(p.probe.input), error => error === p.marker);
  assert.throws(unready.reset, error => error.name === 'ReferenceError');
});

test('projection drag defaults retain explicit message overrides and undefined or null query overrides rather than replacing them', () => {
  for (const value of [undefined, null]) {
    const p = projectionDragProbe({ projectionBlockedMessage: value }), f = workspaceFixture('prepared-projection', p.probe);
    f.state.ready = true; f.state.lockedProjection = true; const plan = f.feature.build('point', f.point, { x: 0, y: 0 }); f.feature.prepare(plan);
    assert.throws(() => f.feature.preview(plan, { x: 5, y: 0 }), error => error.name === 'TypeError'); assert.deepEqual(p.trace, ['inputs']); assert.equal(f.point.x, 0);
    const q = projectionDragProbe({ projectionQueries: value }); assert.throws(() => workspaceFixture('prepared-projection', q.probe), error => error.name === 'TypeError');
    assert.throws(q.probe.preparation.reset, error => error.name === 'ReferenceError');
  }
  const custom = () => 'custom reason', p = projectionDragProbe({ projectionBlockedMessage: custom }), f = workspaceFixture('prepared-projection', p.probe);
  f.state.ready = true; f.state.lockedProjection = true; const plan = f.feature.build('point', f.point, { x: 0, y: 0 }); f.feature.prepare(plan);
  assert.equal(f.feature.preview(plan, { x: 2, y: 0 }).reason, 'custom reason'); assert.deepEqual(p.trace, ['inputs']); assert.equal(f.point.x, 0);
});


test('drag input composition publishes native Geometry first and passes the same pointer and history to a bare input factory',()=>{
  const p=projectionDragProbe(),trace=[],input=Object.freeze({dimension:{}}),dragging=Object.freeze({command:{}});let factoryOptions;
  const configure=p.probe.configure;
  p.probe.configure=function(options,legacy){configure(options,legacy);options.clearSnap=()=>trace.push('clear');options.createConstraintInput=function(received){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,1);factoryOptions=received;
    assert.equal(p.probe.preparation.queries.isDraggingPoint({}),false);trace.push('factory');return{get input(){trace.push('input');return input;},get dragging(){trace.push('dragging');return dragging;}};};};
  const f=workspaceFixture('prepared-input',p.probe),cohort=p.probe.cohort;assert.ok(Object.isFrozen(cohort));assert.equal(cohort.geometry,f.feature);assert.equal(cohort.command,f.feature.command);assert.equal(cohort.input,input);assert.equal(cohort.dragging,dragging);
  assert.deepEqual(Object.keys(factoryOptions),['pointer','clearSnap','recordHistory']);assert.equal(factoryOptions.pointer,p.probe.input.pointer);assert.equal(factoryOptions.clearSnap,p.probe.input.clearSnap);assert.equal(factoryOptions.recordHistory,p.probe.input.recordHistory);
  assert.deepEqual(trace,['factory','input','dragging']);assert.equal(f.state.reads,0);assert.equal(f.scaleReads(),0);assert.deepEqual(f.events,[]);assert.deepEqual(f.pointerEvents,[]);
  f.state.ready=true;const plan=p.probe.preparation.build('point',f.point,{x:0,y:0});p.probe.preparation.begin({pointerId:71},plan);assert.equal(cohort.command.active,true);assert.equal(p.probe.preparation.queries.isDraggingPoint(f.point),true);cohort.command.update({x:6,y:4});assert.equal(f.point.x,6);assert.equal(f.point.y,4);cohort.command.finish({pointerId:71});assert.equal(f.events.filter(e=>e==='history').length,1);
});

test('drag input failures retain the completed Geometry publication and original pending point session without rollback',()=>{
  for(const failAt of ['factory','input','dragging']){
    const p=projectionDragProbe(),f=workspaceFixture('prepared-projection',p.probe),ready=p.probe.preparation,marker=new Error(failAt),trace=[];f.state.ready=true;
    const plan=ready.build('point',f.point,{x:0,y:0});ready.begin({pointerId:72},plan);assert.equal(f.feature.command.active,true);const before=[f.point.x,f.point.y],events=f.events.slice();
    assert.throws(()=>ready.createWithConstraintInputForWorkspace({...p.probe.input,clearSnap(){},createConstraintInput(){'use strict';assert.equal(this,undefined);trace.push('factory');assert.equal(ready.queries.isDraggingPoint(f.point),false);if(failAt==='factory')throw marker;return{get input(){trace.push('input');if(failAt==='input')throw marker;return{};},get dragging(){trace.push('dragging');throw marker;}};}}),error=>error===marker);
    assert.deepEqual(trace,['factory','input','dragging'].slice(0,['factory','input','dragging'].indexOf(failAt)+1));assert.equal(ready.queries.isDraggingPoint(f.point),false);assert.equal(f.feature.command.active,true);assert.deepEqual([f.point.x,f.point.y],before);assert.deepEqual(f.events,events);f.feature.command.reset();
  }
});

test('drag input composition does not construct input after a native Geometry constructor failure and preserves the previous prepared owner',()=>{
  const p=projectionDragProbe(),f=workspaceFixture('prepared-projection',p.probe),ready=p.probe.preparation,original=w.GeometryDragPlan,marker=new Error('Geometry plan failed');let calls=0;f.state.ready=true;
  const plan=ready.build('point',f.point,{x:0,y:0});ready.begin({pointerId:73},plan);
  w.GeometryDragPlan={...original,create(){throw marker;}};
  try{assert.throws(()=>ready.createWithConstraintInputForWorkspace({...p.probe.input,createConstraintInput(){calls++;}}),error=>error===marker);}finally{w.GeometryDragPlan=original;}
  assert.equal(calls,0);assert.equal(ready.queries.isDraggingPoint(f.point),true);ready.reset();assert.equal(f.feature.command.active,false);
});

test('Workspace drag takes Kernel orientation only when missing and preserves native point drag and explicit inherited thresholds', () => {
  const kernel = w.GeometryKernel, planFactory = w.GeometryDragPlan, value = kernel.MIN_ORIENTATION_LENGTH;
  const results = []; let captured, reads = 0;
  w.GeometryKernel = { ...kernel, get MIN_ORIENTATION_LENGTH() { reads++; return value; } };
  w.GeometryDragPlan = { ...planFactory, create(input) { captured = input; return planFactory.create(input); } };
  try {
    for (const omitted of [false, true]) {
      const f = workspaceFixture(true, { configure(input) { if (omitted) delete input.minimumLength; else input.minimumLength = value; } });
      assert.equal(captured.minimumLength, value); assert.equal(f.state.reads, 0); assert.equal(f.scaleReads(), 0);
      f.state.ready = true;
      const plan = f.feature.build('point', f.point, { x: 0, y: 0 });
      f.feature.command.begin({ pointerId: 71 }, plan); f.feature.command.update({ x: 6, y: 4 });
      f.feature.command.finish({ pointerId: 71, type: 'pointerup' });
      assert.equal(f.state.scope.points[0], f.point);
      results.push(JSON.stringify({ x: f.point.x, y: f.point.y, events: f.events, pointer: f.pointerEvents }));
    }
    assert.equal(reads, 1); assert.equal(results[1], results[0]);
    for (const inherited of [false, true]) for (const explicit of [undefined, null, 0, 0.25]) {
      workspaceFixture(true, { configure(input) {
        delete input.minimumLength;
        if (inherited) Object.setPrototypeOf(input, { minimumLength: explicit }); else input.minimumLength = explicit;
      } });
      assert.equal(captured.minimumLength, explicit);
    }
    assert.equal(reads, 1);
  } finally { w.GeometryKernel = kernel; w.GeometryDragPlan = planFactory; }
});

function pointerEntriesRun(composed, failure) {
  const p = projectionDragProbe(), f = workspaceFixture('prepared-projection', p.probe), ready = p.probe.preparation;
  const trace = [], marker = new Error('pointer entries'), raw = w.GeometryDrag, dimensionEvents = [];
  const step = name => {
    trace.push(name);
    if (composed) for (const read of [ready.readDraggedDimension, ready.resetDimensionDrag])
      assert.throws(read, error => error.name === 'ReferenceError' && error.message === "Cannot access 'dimensionDrag' before initialization");
    if (failure === name) throw marker;
  };
  f.state.ready = true;
  ready.begin({ pointerId: 80 }, ready.build('point', f.point, { x: 0, y: 0 }));
  const priorEvents = f.events.slice(), priorPointers = f.pointerEvents.slice(); f.state.ready = false;
  let geometryCommand, dimensionCommand, blockEntry;
  const clearSnap = () => dimensionEvents.push('clear-snap');
  const options = { ...p.probe.input, clearSnap, createConstraintInput(input) {
    'use strict'; assert.equal(this, undefined); assert.equal(arguments.length, 1); step('input-factory');
    assert.equal(input.pointer, options.pointer); assert.equal(input.clearSnap, clearSnap); assert.equal(input.recordHistory, options.recordHistory);
    assert.equal(ready.queries.isDraggingPoint(f.point), false, 'Geometry is published before constraint input construction');
    dimensionCommand = w.DimensionDrag.create({ dimensionAnchor: () => ({ x: 0, y: 0 }), migrateAngleDimensionLabelPlacement: () => {},
      canvasSelection: options.interaction.selection, viewScale: () => options.viewport.scale, isDimensionConstraintCommandActive: () => false,
      beginPointer: input.pointer.captureThenMark, endPointer: input.pointer.release, setHint: value => dimensionEvents.push(value),
      clearSnap: input.clearSnap, hypot2, dimensionFromAnchor: (_target, anchor) => ({ offset: anchor.y }), syncAngleConstraintFromDimension: () => {},
      draw: options.presentation.draw, updateUI: options.presentation.updateUI, updateGeometrySelectionUI: options.presentation.updateGeometrySelectionUI,
      syncDimensionValueInput: () => dimensionEvents.push('sync-input'), recordHistory: input.recordHistory });
    return { get input() { step('input'); return Object.freeze({}); }, get dragging() { step('dragging'); return Object.freeze({ get command() { step('dimension-command'); return dimensionCommand; } }); } };
  } };
  w.GeometryDrag = { ...raw, create(input) { step('geometry'); return geometryCommand = raw.create(input); }, createBlockEntry(input) {
    step('block-entry'); assert.equal(input.geometryDrag, geometryCommand); return blockEntry = raw.createBlockEntry(input);
  } };
  let result;
  try {
    function build() {
      if (composed) return ready.createPointerEntriesForWorkspace(options);
      const feature = ready.createWithConstraintInputForWorkspace(options), { command: dimensionCommand } = feature.dragging;
      const blockDragging = feature.geometry.createBlockEntry(); return { ...feature, dimensionCommand, blockDragging };
    }
    if (failure) assert.throws(build, error => error === marker); else result = build();
    assert.deepEqual(f.events, priorEvents); assert.deepEqual(f.pointerEvents, priorPointers);
    assert.equal(f.feature.command.active, true, 'already active prior command is not rolled back');
    assert.equal(ready.queries.isDraggingPoint(f.point), failure === 'geometry');
    assert.equal(f.point.x, 0); assert.equal(f.point.y, 0); f.state.ready = true; f.feature.command.reset();
    if (failure) return { trace };
    assert.equal(result.command, geometryCommand); assert.equal(result.dimensionCommand, dimensionCommand); assert.equal(result.blockDragging, blockEntry);
    if (composed) assert.ok(Object.isFrozen(result));
    f.events.length = 0; f.pointerEvents.length = 0;
    ready.begin({ pointerId: 81 }, ready.build('point', f.point, { x: 0, y: 0 })); result.command.update({ x: 6, y: 4 });
    assert.equal(ready.queries.isDraggingPoint(f.point), true); result.command.finish({ pointerId: 81 });
    assert.equal(f.point.x, 6); assert.equal(f.point.y, 4); assert.equal(result.command.active, false);
    const constraint = { id: 'C1', sketchId: 'S1' }, display = { color: '#123456' };
    result.dimensionCommand.begin({ pointerId: 82 }, { constraint, target: { kind: 'line' }, dimension: { labelOffsetU: 7, display } }, { x: 1, y: 2 });
    assert.equal(result.dimensionCommand.constraint, constraint); if (composed) assert.equal(ready.readDraggedDimension(), constraint); assert.equal(result.dimensionCommand.active, true); assert.equal(result.command.active, false);
    result.dimensionCommand.update({ x: 6, y: 10 }); result.dimensionCommand.finish({ pointerId: 82 });
    assert.equal(result.dimensionCommand.active, false); if (composed) { assert.equal(ready.readDraggedDimension(), result.dimensionCommand.constraint); assert.equal(ready.resetDimensionDrag(), result.dimensionCommand.reset()); } assert.equal(constraint.dimension.offset, 8); assert.equal(constraint.dimension.labelOffsetU, 7);
    assert.deepEqual({ ...constraint.dimension.display }, display); assert.equal(f.events.filter(e => e === 'history').length, 2);
    const block = { id: 'BI1', sketchId: 'S1', fixed: true }; result.blockDragging.begin({ pointerId: 83 }, block, { x: 0, y: 0 });
    assert.equal(f.selection.blockInstances[0], block); assert.equal(f.hints.at(-1)[1], 'error'); assert.equal(result.command.active, false);
    assert.equal(f.events.filter(e => e === 'history').length, 2);
    return JSON.parse(JSON.stringify({ trace, point: f.point, dimension: constraint.dimension, events: f.events, pointers: f.pointerEvents, dimensionEvents }));
  } finally { w.GeometryDrag = raw; f.state.ready = true; f.feature.command.reset(); ready.reset(); }
}

test('pointer entry assembly shares native Geometry, Dimension and Block commands with independent sessions and pointer/history routing', () => {
  const result = pointerEntriesRun(true); assert.deepEqual(result, pointerEntriesRun(false));
  assert.deepEqual(result.trace, ['geometry', 'input-factory', 'input', 'dragging', 'dimension-command', 'block-entry']);
});

test('pointer entry assembly preserves publication and prior active sessions at Geometry, input, command getter and Block entry failures', () => {
  for (const failure of ['geometry', 'input-factory', 'input', 'dragging', 'dimension-command', 'block-entry']) {
    assert.deepEqual(pointerEntriesRun(true, failure), pointerEntriesRun(false, failure), failure);
  }
});


test('dimension publication retains live command receiver, zero arguments, results and exceptions until the complete next cohort is ready', () => {
  const p = projectionDragProbe(), f = workspaceFixture('prepared-projection', p.probe), ready = p.probe.preparation;
  const raw = w.GeometryDrag, calls = [], marker = new Error('construction'), actionError = new Error('dimension action');
  const state = { value: {}, error: null, fail: false, command: null };
  const options = { ...p.probe.input, createConstraintInput() {
    if (state.fail === 'input') throw marker;
    return { input: {}, dragging: { get command() { if (state.fail === 'command') throw marker; return state.command; } } };
  } };
  function command() {
    const owner = { get constraint() { assert.equal(this, owner); calls.push(['read', owner]); if (state.error) throw state.error; return state.value; },
      reset() { assert.equal(this, owner); assert.equal(arguments.length, 0); calls.push(['reset', owner]); if (state.error) throw state.error; return state.value; } };
    return owner;
  }
  const first = command(); state.command = first;
  const assertOwner = owner => { assert.equal(ready.readDraggedDimension('ignored'), state.value); assert.equal(calls.at(-1)[1], owner);
    assert.equal(ready.resetDimensionDrag('ignored'), state.value); assert.equal(calls.at(-1)[1], owner); };
  for (const read of [ready.readDraggedDimension, ready.resetDimensionDrag]) assert.throws(read, e => e.name === 'ReferenceError');
  w.GeometryDrag = { ...raw, createBlockEntry(input) {
    if (!calls.length) for (const read of [ready.readDraggedDimension, ready.resetDimensionDrag]) assert.throws(read, e => e.name === 'ReferenceError');
    else assertOwner(first);
    if (state.fail === 'block') throw marker;
    return raw.createBlockEntry(input);
  } };
  try {
    const initial = ready.createPointerEntriesForWorkspace(options); assert.equal(initial.dimensionCommand, first); assertOwner(first);
    state.value = {}; assertOwner(first); state.error = actionError;
    for (const read of [ready.readDraggedDimension, ready.resetDimensionDrag]) assert.throws(read, e => e === actionError);
    state.error = null;
    for (const failure of ['input', 'command', 'block']) { state.fail = failure; state.command = command();
      assert.throws(() => ready.createPointerEntriesForWorkspace(options), e => e === marker); assertOwner(first); }
    state.fail = false; state.command = command(); const next = ready.createPointerEntriesForWorkspace(options);
    assert.equal(next.dimensionCommand, state.command); assertOwner(next.dimensionCommand);
    const independent = w.GeometryDragFeature.prepare();
    for (const read of [independent.readDraggedDimension, independent.resetDimensionDrag]) assert.throws(read, e => e.name === 'ReferenceError');
    w.GeometryDrag = raw;
    for (const value of [undefined, null]) { state.command = value; ready.createPointerEntriesForWorkspace(options);
      for (const read of [ready.readDraggedDimension, ready.resetDimensionDrag]) assert.throws(read, e => e.name === 'TypeError'); }
  } finally { w.GeometryDrag = raw; }
});
