const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const sandbox = { structuredClone, window: {} }; vm.createContext(sandbox);
const sources = vm.runInNewContext(fs.readFileSync('index.html', 'utf8').match(/const sources = (\[[\s\S]*?\]);/)[1]);
for (const file of sources.filter(source => source.startsWith('src/'))) vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
const w = sandbox.window;
function fixture({ composed = false, configure = null, overrides = {}, activationMode = null } = {}) {
  const document = w.DocumentState.create(), workspace = w.EditingWorkspace.create(document), selection = w.CanvasSelection.create();
  const geometryIds = w.GeometryIds.create(), documentIds = w.DocumentIds.create(), calls = [];
  const point = new w.GeometrySolver.Point('P9', 1, 2);
  document.points.push(point); document.annotations.push({ id: 'AN9', text: 'keep until defaults' });
  document.hatches.push({ id: 'H9' }); document.referenceImages.push({ id: 'IMG9' });
  document.defaultAppearance = { color: '#123456' }; document.activeSketchId = 'S9';
  document.sketches.push({ id: 'S9' }); document.parameters.push({ name: 'n' });
  const blockScope = { points: [point] }; workspace.activate(blockScope); selection.set('points', [point]);
  geometryIds.reserve(document); documentIds.reserveAttachments(document); documentIds.allocate('annotation');
  const state = { ready: false, mode: 'line', performance: {}, pending: {}, constraint: {}, pointerQueued: true,
    observations: new Map(), failAt: null, failure: new Error('reset failed'), imageStages: [] };
  function effect(name) {
    assert.equal(state.ready, true); calls.push(name);
    if (state.failAt === name) throw state.failure;
    state.observations.get(name)?.();
  }
  const deps = { documentModel: document, geometryIds, documentIds,
    sketchMoveCommand: { reset: () => effect('sketchMove') },
    activateEditingScope: scope => { assert.equal(scope, document); effect('activate'); workspace.activate(scope); },
    flushPointerMoves: options => { assert.equal(options.discard, true); effect('flush'); state.pointerQueued = false; },
    selectMode: () => { effect('select'); state.mode = 'select'; }, clearAuthoringPerformance: () => { effect('performance'); state.performance = null; },
    invalidateBlockProjectionCache: () => effect('projection'),
    clearSelection: () => { effect('selection'); selection.clear(); },
    pendingCommandSession: { clear: () => { effect('pending'); state.pending = null; } },
    constraintTargetSession: { reset: () => { effect('constraint'); state.constraint = null; } },
    constructionCommand: { restore: value => { assert.equal(value, false); effect('construction'); } },
    referenceImageInteraction: { reset: () => { effect('imageInteraction'); state.imageStages.push(document.annotations); } },
  };
  for (const name of ['geometryDrag', 'dimensionDrag', 'canvasNavigation', 'documentCanvasReset', 'blockPlacementCommand', 'blockEditor', 'hatchCommand', 'sketchTreeView', 'annotationDrag']) deps[name] = { reset: () => effect(name) };
  deps.referenceImageRenderer = { clear: () => effect('imageCache') };
  deps.sketchSolving = { clearAll: () => effect('solveCache') };
  deps.referenceConstraintState = { clear: () => effect('referenceStatus') };
  deps.constraintAnalysis = { invalidate: () => effect('analysis') };
  deps.blankCanvasGesture = { clearSuppression: () => effect('gesture') };
  deps.drawOperationLifecycle = { resetForDocument: () => effect('drawing') };
  deps.hatchGeometryQuery = { clear: () => effect('hatchCache') };
  if (configure) configure(deps, state, calls);
  deps.drawOperationLifecycle.selectMode = deps.selectMode;
  const owners = { documentWorkspace: { document, geometryIds, documentIds },
    readServices: { projections: { invalidateBlockProjectionCache: deps.invalidateBlockProjectionCache }, hatches: deps.hatchGeometryQuery },
    interaction: { lifecycle: deps.drawOperationLifecycle }, sessions: { pending: deps.pendingCommandSession, targets: deps.constraintTargetSession },
    blocks: { session: deps.blockEditor }, constraints: { clearPerformance: deps.clearAuthoringPerformance } };
  let binding;
  if (activationMode) {
    binding = w.EditingScopeBinding.create({ workspace, Solver: w.GeometrySolver.ConstraintSolver,
      closeSketchContext: () => effect('activate'), resetSketchMove() {}, clearGeometryReads() {}, invalidateProjection() {} });
    owners.editingScope = binding; deps.activateEditingScope = (...args) => binding.activate(...args);
  }
  const input = { ...deps, ...overrides, ...owners };
  if (activationMode === 'owned' && !Object.hasOwn(overrides, 'activateEditingScope')) delete input.activateEditingScope;
  let loading;
  const preparation = composed === 'application' ? w.DocumentEditingReset.prepareApplication({ createApplication(options) { 'use strict'; assert.equal(this, undefined); loading = options; } }, {
    readSketchTree: () => assert.fail('Tree must remain cold during construction'),
  }) : composed === 'prepared' ? w.DocumentEditingReset.prepare() : null;
  const controller = preparation ? preparation.createForWorkspace(input) : composed ? w.DocumentEditingReset.createForWorkspace(input) : w.DocumentEditingReset.create({ ...deps, ...overrides });
  assert.deepEqual(calls, []); state.ready = true;
  return { document, workspace, blockScope, selection, geometryIds, documentIds, state, calls, controller, reset: loading ? loading.resetEditingState : preparation ? preparation.reset : () => controller.reset(), preparation, input, point, owners, deps, binding };
}

test('owned reset activation synchronizes real binding and Solver before clearing Document and preserves failure and explicit null', () => {
  for (const failAt of [null, 'activate']) {
    const outcomes = [];
    for (const activationMode of ['explicit', 'owned']) {
      const f = fixture({ composed: true, activationMode }); f.state.failAt = failAt;
      f.state.observations.set('flush', () => {
        assert.equal(f.binding.current, f.document); assert.equal(f.binding.solver.model, f.document); assert.equal(f.document.points[0], f.point);
      });
      if (failAt) {
        assert.throws(() => f.reset(), error => error === f.state.failure);
        assert.equal(f.binding.current, f.blockScope); assert.equal(f.document.points[0], f.point);
      } else { f.reset(); assert.equal(f.document.points.length, 0); assert.equal(f.binding.current, f.document); }
      assert.equal(f.binding.solver.model, f.workspace.current()); outcomes.push(JSON.stringify({ calls: f.calls, points: f.document.points.length }));
    }
    assert.equal(outcomes[1], outcomes[0]);
  }
  const f = fixture({ composed: true, activationMode: 'owned', overrides: { activateEditingScope: null } });
  assert.throws(() => f.reset(), error => error.name === 'TypeError'); assert.deepEqual(f.calls, ['sketchMove']);
  assert.equal(f.workspace.current(), f.blockScope); assert.equal(f.document.points[0], f.point);
});

test('reset returns to document ownership, discards queued input and preserves the two document reset phases', () => {
  const f = fixture(), points = f.document.points, sketches = f.document.sketches, annotations = f.document.annotations;
  const hatches = f.document.hatches, images = f.document.referenceImages;
  f.state.observations.set('sketchMove', () => assert.equal(f.workspace.current(), f.blockScope));
  f.state.observations.set('flush', () => { assert.equal(f.workspace.current(), f.document); assert.equal(points.length, 1); });
  f.state.observations.set('select', () => assert.equal(f.state.pointerQueued, false));
  f.state.observations.set('imageCache', () => {
    assert.equal(f.state.mode, 'select'); assert.equal(f.state.performance, null);
    assert.equal(f.document.points, points); assert.equal(points.length, 0); assert.equal(hatches.length, 0); assert.equal(images.length, 0);
    assert.equal(f.document.annotations, annotations); assert.equal(annotations.length, 1);
  });
  f.state.observations.set('blockEditor', () => {
    assert.equal(f.document.defaultAppearance.color, '#123456'); assert.equal(f.document.sketches, sketches); assert.equal(sketches.length, 3);
    assert.equal(f.state.pending, null); assert.equal(f.state.constraint, null); assert.equal(f.geometryIds.peek('point'), 1); assert.equal(f.documentIds.peek('annotation'), 1);
  });
  f.state.observations.set('hatchCommand', () => {
    assert.equal(f.document.sketches, sketches); assert.equal(sketches.length, 2);
    assert.notEqual(f.document.annotations, annotations); assert.notEqual(f.document.hatches, hatches); assert.notEqual(f.document.referenceImages, images);
    assert.equal(f.document.activeSketchId, w.SketchHierarchy.DEFAULT_SKETCH_ID);
    assert.equal(f.document.defaultAppearance.color, w.Appearance.DEFAULT_APPEARANCE.color);
  });
  f.reset();
  assert.equal(f.selection.selectedElementCount(), 0); assert.equal(f.blockScope.points[0], f.point);
  assert.equal(f.state.imageStages.length, 2); assert.equal(f.state.imageStages[0], annotations); assert.equal(f.state.imageStages[1], f.document.annotations);
  assert.equal(f.calls.at(-1), 'imageInteraction'); assert.equal(f.document.parameters.length, 0);
});

test('reset stops at the original failure boundary without swallowing errors or clearing later state', () => {
  for (const failAt of ['flush', 'imageCache', 'blockEditor']) {
    const f = fixture(); f.state.failAt = failAt;
    assert.throws(() => f.reset(), error => error === f.state.failure);
    assert.equal(f.workspace.current(), f.document); assert.equal(f.calls.at(-1), failAt);
    assert.equal(f.document.defaultAppearance.color, '#123456'); assert.equal(f.document.annotations.length, 1);
    assert.equal(f.calls.includes('hatchCommand'), false);
    if (failAt === 'flush') { assert.equal(f.document.points.length, 1); assert.equal(f.state.mode, 'line'); assert.equal(f.state.pointerQueued, true); }
    else assert.equal(f.document.points.length, 0);
    if (failAt !== 'blockEditor') assert.equal(f.selection.selectedElementCount(), 1);
  }
});

test('repeated resets keep model collections stable while IDs and sessions return to initial state each time', () => {
  const f = fixture(), points = f.document.points, sketches = f.document.sketches;
  f.reset(); f.document.points.push(f.point); f.selection.set('points', [f.point]);
  f.geometryIds.allocate('point'); f.documentIds.allocate('annotation'); f.state.mode = 'offset'; f.state.pending = {};
  f.calls.length = 0; f.reset();
  assert.equal(f.document.points, points); assert.equal(points.length, 0); assert.equal(f.document.sketches, sketches); assert.equal(sketches.length, 2);
  assert.equal(f.geometryIds.allocate('point'), 'P1'); assert.equal(f.documentIds.allocate('annotation'), 'AN1');
  assert.equal(f.state.mode, 'select'); assert.equal(f.state.pending, null); assert.equal(f.selection.selectedElementCount(), 0);
  assert.equal(f.calls.filter(call => call === 'imageInteraction').length, 2);
});


function resetResult(f) {
 return JSON.stringify({document:f.document,documentScope:f.workspace.current()===f.document,selection:f.selection.selectedElementCount(),
  geometryPoint:f.geometryIds.peek('point'),annotationId:f.documentIds.peek('annotation'),state:{mode:f.state.mode,performance:f.state.performance,
   pending:f.state.pending,constraint:f.state.constraint,pointerQueued:f.state.pointerQueued,imageStages:f.state.imageStages},calls:f.calls});
}

test('Workspace reset assembly retains Document and ID ownership, exact operation order, repeated reset and Block scope separation',()=>{
 const results=[];
 for(const composed of [false,true,'prepared','application']){
  const f=fixture({composed}),points=f.document.points,sketches=f.document.sketches;
  assert.equal(Object.isFrozen(f.controller),true);assert.equal(f.workspace.current(),f.blockScope);assert.deepEqual(f.calls,[]);
  assert.equal(f.reset(),undefined);assert.equal(f.workspace.current(),f.document);assert.equal(f.document.points,points);assert.equal(f.document.sketches,sketches);assert.equal(f.blockScope.points[0],f.point);
  assert.equal(f.state.imageStages.length,2);assert.notEqual(f.state.imageStages[0],f.state.imageStages[1]);
  f.document.points.push(f.point);f.geometryIds.allocate('point');f.documentIds.allocate('annotation');f.state.pending={type:'offset-value'};f.state.mode='offset';
  f.reset();assert.equal(f.document.points.length,0);assert.equal(f.geometryIds.peek('point'),1);assert.equal(f.documentIds.peek('annotation'),1);assert.equal(f.state.mode,'select');
  results.push(resetResult(f));
 }
 for (const result of results.slice(1)) assert.equal(result,results[0]);
});

test('Workspace reset assembly preserves every original effect failure boundary and the last image reset failure after defaults',()=>{
 const baseline=fixture();baseline.reset();
 for(const failAt of new Set(baseline.calls)){
  const results=[];
  for(const composed of [false,true,'prepared','application']){const f=fixture({composed});f.state.failAt=failAt;assert.throws(()=>f.reset(),error=>error===f.state.failure);assert.equal(f.calls.at(-1),failAt);results.push(resetResult(f));}
  for (const result of results.slice(1)) assert.equal(result,results[0],failAt);
 }
 const results=[];
 for(const composed of [false,true,'prepared','application']){
  const f=fixture({composed,configure(deps,state){const original=deps.referenceImageInteraction.reset;let count=0;deps.referenceImageInteraction.reset=function(){assert.equal(this,deps.referenceImageInteraction);if(++count===2)throw state.failure;return original();};}});
  assert.throws(()=>f.reset(),error=>error===f.state.failure);assert.equal(f.document.activeSketchId,w.SketchHierarchy.DEFAULT_SKETCH_ID);assert.equal(f.state.imageStages.length,1);results.push(resetResult(f));
 }
 for (const result of results.slice(1)) assert.equal(result,results[0]);
});

test('Workspace reset captures bare capabilities once, retains member receivers and ignores inconsistent lower-level overrides',()=>{
 const results=[];
 for(const composed of [false,true,'prepared','application']){
  const f=fixture({composed,configure(deps){
   for(const name of ['selectMode','clearAuthoringPerformance','invalidateBlockProjectionCache']){const original=deps[name];deps[name]=function(){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,0);return original();};}
   for(const [owner,name]of [[deps.referenceImageRenderer,'clear'],[deps.hatchGeometryQuery,'clear'],[deps.blockEditor,'reset'],[deps.pendingCommandSession,'clear'],[deps.constraintTargetSession,'reset']]){const original=owner[name];owner[name]=function(){assert.equal(this,owner);assert.equal(arguments.length,0);return original();};}
  }});
  f.owners.interaction.lifecycle.selectMode=()=>assert.fail('captured select method must not be replaced');
  f.owners.constraints.clearPerformance=()=>assert.fail('captured performance method must not be replaced');
  f.reset();results.push(resetResult(f));
 }
 for (const result of results.slice(1)) assert.equal(result,results[0]);
 const unexpected=()=>assert.fail('lower-level override must not replace its owner');
 const f=fixture({composed:true,overrides:{documentModel:{points:[{id:'wrong'}]},geometryIds:{reset:unexpected},documentIds:{reset:unexpected},
  drawOperationLifecycle:{resetForDocument:unexpected},selectMode:unexpected,clearAuthoringPerformance:unexpected,invalidateBlockProjectionCache:unexpected,
  pendingCommandSession:{clear:unexpected},constraintTargetSession:{reset:unexpected},blockEditor:{reset:unexpected},hatchGeometryQuery:{clear:unexpected}}});
 f.reset();assert.equal(f.workspace.current(),f.document);assert.equal(f.document.points.length,0);assert.equal(f.geometryIds.peek('point'),1);assert.equal(f.documentIds.peek('annotation'),1);
});


test('Document load preparation keeps reset guarded and reads the current Tree with native receivers only on use', () => {
  const events = [], marker = new Error('load boundary'), value = {}, snapshot = {};
  let ports, tree;
  const persistence = { createApplication(options) { 'use strict'; assert.equal(this, undefined); events.push('application'); ports = options; } };
  const readSketchTree = () => { events.push('tree'); if (!tree) throw marker; return tree; };
  const refreshReferenceConstraintValidity = () => {}, log = () => {};
  const prepared = w.DocumentEditingReset.prepareApplication(persistence, { readSketchTree, refreshReferenceConstraintValidity, log });
  assert.ok(Object.isFrozen(prepared)); assert.deepEqual(events, ['application']);
  assert.equal(ports.resetEditingState, prepared.reset); assert.equal(ports.refreshReferenceConstraintValidity, refreshReferenceConstraintValidity); assert.equal(ports.log, log);
  assert.throws(ports.resetEditingState, { name: 'ReferenceError', message: "Cannot access 'documentEditingReset' before initialization" });
  assert.throws(ports.sketchTreeView.capture, error => error === marker);
  for (const name of ['first', 'replacement']) {
    tree = { capture() { assert.equal(this, tree); assert.equal(arguments.length, 0); events.push(name); return snapshot; },
      restore(state) { assert.equal(this, tree); assert.equal(arguments.length, 1); assert.equal(state, snapshot); events.push(name); return value; } };
    assert.equal(ports.sketchTreeView.capture(), snapshot); assert.equal(ports.sketchTreeView.restore(snapshot), value);
  }
  tree = { capture() { throw marker; }, restore() { throw marker; } };
  assert.throws(ports.sketchTreeView.capture, error => error === marker); assert.throws(() => ports.sketchTreeView.restore(snapshot), error => error === marker);
  const f = fixture({ composed: true });
  prepared.createForWorkspace(f.input); prepared.reset(); assert.equal(f.document.points.length, 0); assert.equal(f.workspace.current(), f.document);
  const failedPersistence = { createApplication(options) { assert.throws(options.resetEditingState, { name: 'ReferenceError' }); throw marker; } };
  assert.throws(() => w.DocumentEditingReset.prepareApplication(failedPersistence, { readSketchTree }), error => error === marker);
  // An independent preparation must neither enable nor replace the earlier reset entry point.
  w.DocumentEditingReset.prepareApplication(persistence, { readSketchTree });
  assert.throws(ports.resetEditingState, { name: 'ReferenceError' }); prepared.reset();
});

test('prepared reset publishes only complete native actors and preserves method lookup, receiver, ignored arguments and failure identity', () => {
  const original = w.DocumentEditingReset, events = [], marker = new Error('reset boundary'), result = {}, input = {}, extra = {};
  let next, failBuild = false, failReset = false, failGet = false;
  const make = name => {
    const actor = Object.freeze(Object.defineProperty({}, 'reset', { get() {
      assert.equal(this, actor); events.push('get-' + name); if (failGet) throw marker;
      return function() { 'use strict'; assert.equal(this, actor); assert.equal(arguments.length, 0); events.push(name); if (failReset) throw marker; return result; };
    } })); return actor;
  };
  const a = make('A'), b = make('B');
  const namespace = { ...original, createForWorkspace: function() {
    'use strict'; assert.equal(this, namespace); assert.deepEqual([...arguments], [input, extra]); events.push('build');
    if (failBuild) throw marker; return next;
  } };
  w.DocumentEditingReset = namespace;
  try {
    const preparation = original.prepare(); assert.ok(Object.isFrozen(preparation)); assert.deepEqual(events, []);
    assert.equal(preparation.reset.name, 'resetModelState'); assert.equal(preparation.reset.length, 0); assert.ok(Object.hasOwn(preparation.reset, 'prototype'));
    const guard = { name: 'ReferenceError', message: "Cannot access 'documentEditingReset' before initialization" };
    assert.throws(preparation.reset, guard);
    failBuild = true; assert.throws(() => preparation.createForWorkspace(input, extra), error => error === marker); assert.throws(preparation.reset, guard);
    failBuild = false; next = a; assert.equal(preparation.createForWorkspace(input, extra), a); assert.equal(events.includes('get-A'), false);
    assert.equal(preparation.reset('ignored'), result); assert.deepEqual(events.slice(-2), ['get-A', 'A']);
    next = b; failBuild = true; assert.throws(() => preparation.createForWorkspace(input, extra), error => error === marker);
    assert.equal(preparation.reset(), result); assert.equal(events.at(-1), 'A');
    failBuild = false; assert.equal(preparation.createForWorkspace(input, extra), b); assert.equal(preparation.reset(), result); assert.equal(events.at(-1), 'B');
    failGet = true; assert.throws(preparation.reset, error => error === marker); failGet = false;
    failReset = true; assert.throws(preparation.reset, error => error === marker); failReset = false;
    assert.equal(preparation.reset(), result);
    const separate = original.prepare(); assert.throws(separate.reset, guard);
  } finally { w.DocumentEditingReset = original; }
});

test('completed undefined and null reset actors retain the original delegate TypeError rather than the initialization guard', () => {
  const original = w.DocumentEditingReset;
  try {
    for (const value of [undefined, null, Object.freeze({})]) {
      w.DocumentEditingReset = { ...original, createForWorkspace: () => value };
      const preparation = original.prepare(); assert.equal(preparation.createForWorkspace({}), value);
      const readError = fn => { try { fn(); assert.fail('reset must throw'); } catch (error) { return { name: error.name, message: error.message }; } };
      function legacy() { const documentEditingReset = value; return documentEditingReset.reset(); }
      assert.deepEqual(readError(preparation.reset), readError(legacy));
    }
  } finally { w.DocumentEditingReset = original; }
});
