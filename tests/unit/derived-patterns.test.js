const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ctx = vm.createContext({ window: {}, structuredClone });
for (const file of ['geometry/geometry_kernel', 'geometry/block_transform', 'geometry/geometry_ref', 'geometry/spline_geometry', 'solver/constraint_solver', 'geometry/pattern_instance_model', 'geometry/objects', 'document/annotation_anchor_data', 'geometry/instance_projection', 'commands/geometry_instance_command', 'commands/derived_instance_editing', 'commands/instance_transform_command', 'commands/instance_source_command', 'editing/selection', 'application/derived_instance_feature']) vm.runInContext(fs.readFileSync(`src/${file}.js`, 'utf8'), ctx);
const M = ctx.window.PatternInstanceModel, G = ctx.window.GeometrySolver;
const ref = (kind, id) => ({ kind, path: id.split('@') });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
function fixture() {
  const p = Object.assign(new G.Point('P1', 20, 10), { sketchId: 'S1' });
  const q = Object.assign(new G.Point('P2', 40, 10), { sketchId: 'S1' });
  const line = Object.assign(new G.Line('L1', p, q), { sketchId: 'S1' });
  const values = new Map([p, q, line].map(item => [item.id, item]));
  const resolve = r => r && values.get(r.path.join('@'));
  const instance = M.createDraft({ id: 'FI1', sketchId: 'S1', sources: [ref('line', 'L1')], appearanceOverride: {} });
  instance.anchor.relation = { kind: 'lineMidpoint', target: ref('line', 'L1') }; instance.x = 30; instance.y = 40;
  return { instance, resolve, p, q, line };
}
test('linear count includes source, accepts zero offset, and anchor edits recalculate every copy', () => {
  const f = fixture(), i = f.instance; M.resize(i, 3);
  near(M.transform(i, f.p, 1, f.resolve).y, 40); near(M.transform(i, f.p, 2, f.resolve).y, 70);
  i.anchor.relation = { kind: 'point', target: ref('point', 'P1') };
  near(M.transform(i, f.p, 1, f.resolve).x, 30); near(M.transform(i, f.p, 2, f.resolve).x, 40);
  i.x = f.p.x; i.y = f.p.y; assert.equal(M.error(i, f.resolve), ''); near(M.transform(i, f.q, 2, f.resolve).x, 40);
  assert.equal(f.p.x, 20); assert.equal(f.q.x, 40);
});
test('source point relation is limited to copied elements, including their defining points', () => {
  const f = fixture(); assert.ok(M.sourceContains(f.instance, ref('point', 'P1'), f.resolve));
  const circle = new G.Circle('C1', f.p, 5), circular = { ...f.instance, sources: [ref('circle', 'C1')] };
  const resolveCircle = r => r?.kind === 'circle' ? circle : f.resolve(r);
  assert.equal(M.sourceContains(circular, ref('point', 'P1'), resolveCircle), false);
  circular.sources.push(ref('point', 'P1'));
  assert.equal(M.sourceContains(circular, ref('point', 'P1'), resolveCircle), true);
  assert.equal(M.relationFromSnap(f.instance, { data: { point: new G.Point('P9', 0, 0) } }, item => ref('point', item.id), f.resolve), null);
  const relation = M.relationFromSnap(f.instance, { data: { line: f.line, midpoint: true } }, item => ref('line', item.id), f.resolve);
  assert.equal(relation.kind, 'lineMidpoint');
  f.q.x = 80; near(M.anchorPoint(f.instance, f.resolve).x, 50); assert.equal(f.p.x, 20);
});
test('circular positive angles turn counterclockwise on screen and rotate the shape', () => {
  const f = fixture(), i = f.instance; i.anchor.relation = { kind: 'point', target: ref('point', 'P1') };
  i.placement = { kind: 'circular', angleStep: Math.PI / 2, angleMode: 'numeric', angleSign: 1 }; M.resize(i, 6);
  const a = M.transform(i, f.q, 1, f.resolve); near(a.x, 20); near(a.y, -10);
  const b = M.transform(i, f.q, 4, f.resolve); near(b.x, f.q.x); near(b.y, f.q.y);
  near(M.transform(i, f.q, 5, f.resolve).y, -10);
  i.placement.angleStep = -Math.PI / 2; i.placement.angleSign = -1; near(M.transform(i, f.q, 1, f.resolve).y, 30);
});
test('forward and inverse mapping preserve reflected rotated shapes for both patterns', () => {
  for (const kind of ['linear', 'circular']) for (const reflected of [false, true]) {
    const f = fixture(), i = f.instance; i.reflected = reflected; i.rotation = 0.7;
    if (kind === 'circular') i.placement = { kind, angleStep: -0.8, angleMode: 'constraint', angleSign: -1 };
    for (const n of [1, 2, 7]) { const p = M.transform(i, f.q, n, f.resolve), q = M.transform(i, p, n, f.resolve, true); near(q.x, f.q.x); near(q.y, f.q.y); }
  }
});
test('obsolete synchronized format is rejected', () => { assert.throws(() => M.normalize({ type: 'free' }), /同期インスタンス/); });
test('copy keys survive growth/shrink and circular angles are always solver variables', () => {
  const f = fixture(), i = f.instance; i.occurrences = ['']; M.resize(i, 4); assert.deepEqual([...i.occurrences], ['', '1', '2']); M.resize(i, 3); assert.deepEqual([...i.occurrences], ['', '1']);
  assert.deepEqual(Array.from(M.variables(i), v => v.prop).sort(), ['x', 'y']); i.rotationLocked = false; assert.ok(M.variables(i).some(v => v.prop === 'rotation'));
  i.placement = { kind: 'circular', angleStep: -.5, angleMode: 'numeric', angleSign: -1 }; assert.equal(M.variables(i).length, 1);
  i.placement.angleMode = 'constraint'; const v = M.variables(i).find(v => v.prop === 'angleStep'); assert.ok(v.max < 0); assert.ok(v.min > -2 * Math.PI);
});
test('midpoint constraints stay live and interval constraints use the shared scalar', () => {
  const f = fixture(), p = new G.Point('P3', 30, 10), c = new G.LineMidpointCoincidentConstraint(p, f.line);
  assert.deepEqual([...c.rawError()], [0, 0]); f.q.x = 60; assert.deepEqual([...c.rawError()], [-10, 0]);
  f.instance.type = 'circularPattern'; f.instance.placement = { kind: 'circular', angleStep: .6, angleMode: 'constraint', angleSign: 1 };
  const anchor = { id: 'FI1@anchor', derivedInstance: f.instance }, interval = new G.InstanceAngleIntervalConstraint(anchor, .6);
  near(interval.rawError(), 0); f.instance.placement.angleStep = .8; near(interval.rawError(), .2);
});
test('new draft requires a source anchor, permits circular completion without a destination, and cancel leaves no model mutation', () => {
  const f = fixture(); let mode = 'select', history = 0; const scope = { geometryInstances: [] };
  const command = ctx.window.GeometryInstanceCommand.create({ selectedItemsForGeometryInstance: () => [f.line], cancelConstraintTargetCommand() {}, cancelPendingCommand() {}, canCreateInActiveSketch: () => true,
    geometryRefForItem: item => ref(item instanceof G.Point ? 'point' : 'line', item.id), geometryRefsEqual: M.sameRef, elementSketchId: item => item.sketchId, isVisibleSketchElement: () => true,
    clearSelection() {}, previewFreeId: () => 'FI1', nextInstanceId: () => 'FI1', activeSketchId: () => 'S1', getMode: () => mode, setMode: v => mode = v,
    updateToolbar() {}, updateUI() {}, draw() {}, setHint() {}, applicationText: s => s, currentScope: () => scope, recordHistory: () => history++, canvasSelection: { set() {} }, resolveGeometryRef: f.resolve });
  command.start("circularPattern"); assert.equal(command.canFinish(), false); assert.equal(command.placeFree({ x: 0, y: 0 }, null), false);
  command.placeFree({ x: 30, y: 10 }, { data: { line: f.line, midpoint: true } }); assert.equal(command.canFinish(), true);
  command.cancel(); assert.equal(history, 0); assert.equal(scope.geometryInstances.length, 0);
  command.start("circularPattern"); command.placeFree({ x: 30, y: 10 }, { data: { line: f.line, midpoint: true } }); assert.equal(command.finish(), true); assert.equal(history, 1);
});
function editor(success = true, build = options => ctx.window.DerivedInstanceEditing.create(options)) {
  const f = fixture(); f.instance.placementPointDefined = true; M.resize(f.instance, 3);
  const scope = { points: [f.p, f.q], lines: [f.line], circles: [], arcs: [], splines: [], geometryInstances: [f.instance], constraints: [], annotations: [], hatches: [] };
  const projection = ctx.window.InstanceProjection.create({ elementSketchId: item => item.sketchId, applicationText: s => s });
  let histories = 0, restored = 0;
  const editing = build({ currentScope: () => scope,
    snapshotModelState: () => structuredClone(f.instance), restoreModelState: snapshot => { Object.assign(f.instance, snapshot); restored++; },
    geometryInstanceBundle: instance => projection.geometryInstanceBundlesForScope(scope).find(bundle => bundle.instance === instance),
    geometryInstanceBundlesForScope: projection.geometryInstanceBundlesForScope, blockProjectionBundles: () => [],
    serializeModel: () => ({ ...scope, constraints: scope.constraints.map(c => ({ line: c.line?.id || c.line })) }),
    geometryInstanceSourceObjects: () => new Set([f.p, f.q, f.line]), resolveGeometryRef: f.resolve, rebind() {}, addPointSnapConstraints() {},
    stabilize: (_id, options) => { assert.equal(options.variableAllowed({ object: f.p, prop: 'x' }), false); return { success, result: { errorNorm: success ? 0 : 1 } }; },
    acceptError: 1e-5, setHint() {}, recordHistory: () => histories++, updateUI() {}, draw() {} }, f);
  return { ...f, scope, editing, histories: () => histories, restored: () => restored };
}
test('referenced copy reduction is rejected atomically; surviving keys persist after an unreferenced reduction', () => {
  const f = editor(), before = structuredClone(f.instance); f.scope.constraints.push({ line: 'FI1@2@L1' });
  assert.equal(f.editing.change(f.instance, 'count', '2'), false); assert.deepEqual(structuredClone(f.instance), before); assert.equal(f.histories(), 0);
  f.scope.constraints.length = 0; assert.equal(f.editing.change(f.instance, 'count', '2'), true); assert.deepEqual([...f.instance.occurrences], ['1']); assert.equal(f.histories(), 1);
});
test('failed unified property edits restore the complete model and record no history', () => {
  const f = editor(false), before = structuredClone(f.instance);
  assert.equal(f.editing.change(f.instance, 'rotation', '25'), false); assert.deepEqual(structuredClone(f.instance), before); assert.equal(f.histories(), 0); assert.equal(f.restored(), 1);
});
test('linear lock edits preserve angles and obsolete circular mode edits are refused', () => {
  const f = editor(); f.instance.rotation = .4;
  assert.equal(f.editing.change(f.instance, 'rotationLocked', false), true); near(f.instance.rotation, .4);
  f.instance.type = 'circularPattern'; f.instance.placement = { kind: 'circular', angleStep: -.7, angleMode: 'numeric', angleSign: -1 };
  assert.equal(f.editing.change(f.instance, 'angleMode', 'constraint'), false); near(f.instance.placement.angleStep, -.7);
});

test('linear occurrence angles accumulate while the placement vector stays constant', () => {
  const f = fixture(), i = f.instance; i.anchor.relation = { kind: 'point', target: ref('point','P1') };
  i.x = 50; i.y = 10; i.rotation = Math.PI / 6; M.resize(i,4);
  for (const n of [1,2,3]) {
    const anchor = M.transform(i,f.p,n,f.resolve), output = M.transform(i,f.q,n,f.resolve);
    near(anchor.x,20+n*30); near(anchor.y,10);
    near(output.x,anchor.x+20*Math.cos(n*Math.PI/6)); near(output.y,10+20*Math.sin(n*Math.PI/6));
    const inverse=M.transform(i,output,n,f.resolve,true); near(inverse.x,f.q.x); near(inverse.y,f.q.y);
  }
  near(f.q.x,40); near(f.q.y,10);
});
test('anchor descriptions retain nested canonical references and relation roles', () => {
  const i = fixture().instance;
  i.anchor.relation = {kind:'lineEndpoint',target:ref('line','BI7@SPI5@L52'),endpoint:'end'};
  assert.equal(M.anchorLabel(i),'線の端点: BI7@SPI5@L52');
  i.anchor.relation.kind='lineMidpoint'; assert.equal(M.anchorLabel(i),'線の中点: BI7@SPI5@L52');
});

test('circular interval alone determines posture with fixed sources', () => {
 const f=fixture(), i=M.createDraft({id:'PI9',type:'circularPattern',sketchId:'S1',sources:[ref('line','L1')]});
 i.anchor.relation={kind:'point',target:ref('point','P1')}; f.p.fixed=f.q.fixed=true;
 const scope={points:[f.p,f.q],lines:[f.line],circles:[],arcs:[],splines:[],geometryInstances:[i],constraints:[]};
 const provider=ctx.window.InstanceProjection.create({elementSketchId:item=>item.sketchId,applicationText:ja=>ja});
 const bundle=provider.geometryInstanceBundlesForScope(scope)[0];
 scope.constraints=[new G.InstanceAngleIntervalConstraint(bundle.controlPoints[0],Math.PI/3)];
 const before={px:f.p.x,py:f.p.y,qx:f.q.x,qy:f.q.y};
 const result=new G.ConstraintSolver(scope).solve(); assert.equal(result.success,true);
 assert.ok(Math.abs(i.placement.angleStep-Math.PI/3)<1e-6);
 assert.equal("rotation" in i,false);
 assert.ok(Math.abs(Math.atan2(bundle.lines[0].dy(),bundle.lines[0].dx())+Math.PI/3)<1e-6);
 assert.deepEqual({px:f.p.x,py:f.p.y,qx:f.q.x,qy:f.q.y},before);
 assert.equal('rotationLocked' in i,false); assert.equal('angleMode' in i.placement,false);
});

test('old circular posture is discarded while retaining interval and source references', () => {
 const i=M.createDraft({id:'PI7',type:'circularPattern',sources:[ref('line','L1')]});
 i.rotation=.4; i.rotationLocked=true; i.placement.angleMode='numeric'; i.placement.angleStep=.7;
 const normalized=M.normalize(i);
 assert.equal("rotation" in normalized,false); assert.equal(normalized.placement.angleStep,.7);
 assert.deepEqual(normalized.sources,i.sources); assert.equal('rotationLocked' in normalized,false); assert.equal('angleMode' in normalized.placement,false);
 assert.deepEqual(Array.from(M.variables(normalized),v=>v.prop),['angleStep']);
});

test('circular placement cannot compensate inconsistent interval constraints with a hidden posture angle', () => {
 const f=fixture(), i=M.createDraft({id:'PI8',type:'circularPattern',sketchId:'S1',sources:[ref('line','L1')]});
 i.anchor.relation={kind:'point',target:ref('point','P1')}; f.p.fixed=f.q.fixed=true;
 const scope={points:[f.p,f.q],lines:[f.line],circles:[],arcs:[],splines:[],geometryInstances:[i],constraints:[]};
 const provider=ctx.window.InstanceProjection.create({elementSketchId:item=>item.sketchId,applicationText:ja=>ja});
 const bundle=provider.geometryInstanceBundlesForScope(scope)[0];
 scope.constraints=[new G.HorizontalConstraint(bundle.lines[0]),new G.InstanceAngleIntervalConstraint(bundle.controlPoints[0],Math.PI/3)];
 assert.equal(new G.ConstraintSolver(scope).solve().success,false);
 assert.equal('rotation' in i,false); assert.deepEqual(Array.from(M.variables(i),v=>v.prop),['angleStep']);
});

function featureFixture(success = true, buildFeature = (placement, source) => {
  const feature = ctx.window.DerivedInstanceFeature.create(placement); return { feature, sources: feature.createSourceCommand(source) };
}) {
  const shared = { ready:false, mode:'select', scopeReads:0 }, selection=ctx.window.CanvasSelection.create(); let api;
  const f = editor(success, (options, geometry) => {
    const currentScope=()=>{assert.equal(shared.ready,true);shared.scopeReads++;return options.currentScope();};
    const placement={currentScope,resolveGeometryRef:options.resolveGeometryRef,
      setHint:options.setHint,recordHistory:options.recordHistory,updateUI:options.updateUI,draw:options.draw,
      cancelConstraintTargetCommand() {},cancelPendingCommand() {},canCreateInActiveSketch:()=>true,rejectRootSketchCreation() {},
      selectedItemsForGeometryInstance:()=>[geometry.line],geometryRefForItem:item=>ref(item instanceof G.Line?'line':'point',item.id),
      geometryRefsEqual:M.sameRef,isVisibleSketchElement:()=>true,clearSelection:selection.clear,canvasSelection:selection,
      previewFreeId:()=> 'preview',nextInstanceId:()=> 'next',activeSketchId:()=> 'S1',getMode:()=>shared.mode,setMode:value=>{shared.mode=value;},
      updateToolbar() {},applicationText:ja=>ja,Line:G.Line,lineHasDirection:ctx.window.GeometryKernel.lineHasDirection,elementSketchId:item=>item.sketchId,
      createGeometryInstanceBundle:instance=>options.geometryInstanceBundlesForScope({...options.currentScope(),geometryInstances:[instance]},[])[0],
      commitDraft:(...args)=>synchronizedInstanceEditing.commit(...args)};
    const source={guardSketchEdit:()=>true,exitDrawMode(){},updatePropertiesUI(){},
      sketchProjectionEntryFromItem(){},sketchProjectionSourceIsCovered:()=>false,
      geometryInstanceBundlesForScope:options.geometryInstanceBundlesForScope,blockProjectionBundles:options.blockProjectionBundles,
      geometryElementKey:item=>item.id,geometryInstanceBundle:options.geometryInstanceBundle,constraintGraphNodes:()=>[],
      guardDimensionSymbolDeletion:()=>true,annotationReferencesRemovedGeometry:()=>false,clearSketchSolveState(){}};
    const built=buildFeature(placement,source,{shared,selection,options,geometry}),{feature,sources}=built;
    const {editing:synchronizedInstanceEditing,changeProperty,transform}=built.createEditing ? built.createEditing(options) : feature.createEditing(options);
    api={...built,feature,command:feature.command,sources,changeProperty,transform};return synchronizedInstanceEditing;
  });
  assert.equal(shared.scopeReads,0);shared.ready=true;
  return{...f,...api,shared,selection};
}

test('derived feature shares placement and source sessions while property changes route by exact instance identity',()=>{
  const f=featureFixture(), before=JSON.stringify(f.instance);
  f.sources.startForInstance(f.instance);assert.equal(f.command.editing,f.instance);assert.equal(f.command.activeInput,'sources');assert.equal(f.sources.current,null);
  const draft=f.command.pending;assert.notEqual(draft,f.instance);assert.equal(f.changeProperty(draft,'count',4),true);
  assert.equal(f.command.pending,draft);assert.equal(draft.count,4);assert.equal(JSON.stringify(f.instance),before);assert.equal(f.histories(),0);
  assert.equal(f.command.cancel(),true);assert.equal(f.command.pending,null);assert.equal(JSON.stringify(f.instance),before);
  assert.equal(f.changeProperty(f.instance,'count',5),true);assert.equal(f.instance.count,5);assert.equal(f.scope.geometryInstances[0],f.instance);assert.equal(f.histories(),1);
  assert.equal(f.p.x,20);assert.equal(f.q.x,40);
});

test('derived feature preserves committed edit rollback and pending settings remain outside model history',()=>{
  const f=featureFixture(false), before=JSON.stringify(f.instance);f.selection.set('lines',[f.line]);
  assert.equal(f.changeProperty(f.instance,'count',6),false);assert.equal(JSON.stringify(f.instance),before);assert.equal(f.histories(),0);assert.equal(f.restored(),1);assert.equal(f.selection.lines[0],f.line);
  f.sources.startForInstance(f.instance);const draft=f.command.pending;
  assert.equal(f.changeProperty(draft,'count',4),true);assert.equal(draft.count,4);assert.equal(JSON.stringify(f.instance),before);assert.equal(f.histories(),0);
  const copy=structuredClone(draft);assert.equal(f.changeProperty(copy,'count',5),false);assert.equal(f.command.pending,draft);assert.equal(draft.count,4);
  assert.equal(f.command.finish(),false);assert.equal(f.command.pending,draft);assert.equal(JSON.stringify(f.instance),before);assert.equal(f.histories(),0);
  f.command.cancel();assert.equal(f.shared.mode,'select');assert.equal(f.command.pending,null);assert.equal(JSON.stringify(f.instance),before);
});

function stagedFeatureFixture(composed, success = true, probe = {}) {
  const w = ctx.window; probe.order = []; probe.ports = {}; probe.results = {};
  return featureFixture(success, (placement, source, { shared, selection, options, geometry }) => {
    const ready = () => assert.equal(shared.ready, true); shared.active = 'S1'; shared.queryEvents = [];
    placement.activeSketchId = () => { ready(); return shared.active; };
    placement.getMode = () => { ready(); return shared.mode; }; placement.setMode = value => { ready(); shared.mode = value; };
    const currentScope = placement.currentScope; placement.currentScope = () => shared.workspace || currentScope();
    placement.geometryRefForItem = w.GeometryObjects.geometryRefForItem; placement.geometryRefsEqual = w.GeometryRef.equals;
    source.geometryElementKey = w.GeometryObjects.geometryKeyForItem; source.annotationReferencesRemovedGeometry = w.AnnotationAnchorData.referencesRemovedGeometry;
    if (probe.rebindingOwner) {
      const readBlocks = source.blockProjectionBundles;
      source.blockProjectionBundles = function () {
        'use strict'; ready(); if (probe.checkBare) assert.equal(this, undefined); assert.equal(arguments.length, 0);
        shared.queryEvents.push('blocks'); if (probe.failRebindAt === 'blocks') throw probe.error;
        return probe.blocks || readBlocks();
      };
    }
    const ids = { peek(kind) { assert.equal(this, ids); ready(); shared.queryEvents.push(['peek', kind]); return kind === 'mirror' ? 3 : 5; },
      allocate(kind) { assert.equal(this, ids); ready(); shared.queryEvents.push(['allocate', kind]); return kind === 'mirror' ? 'MI3' : 'PI5'; } };
    const projector = w.InstanceProjection.create({ elementSketchId: placement.elementSketchId, applicationText: placement.applicationText });
    const owners = { documentWorkspace: { workspace: { current: placement.currentScope }, sketches: { activeSketchId: placement.activeSketchId, elementSketchId: placement.elementSketchId }, documentIds: ids },
      readServices: { instances: { geometryInstanceSourcePoints: projector.geometryInstanceSourcePoints, createGeometryInstanceBundle: placement.createGeometryInstanceBundle, geometryInstanceBundlesForScope: source.geometryInstanceBundlesForScope },
        reads: { resolveGeometryRef: placement.resolveGeometryRef, geometryInstanceBundle: source.geometryInstanceBundle, blockProjectionBundles: source.blockProjectionBundles },
        projections: { blockProjectionBundle: () => { ready(); return shared.blockBundle; } }, geometryAppearance: { isVisibleSketchElement: placement.isVisibleSketchElement } },
      references: { geometryInstanceDependencyRefs: item => item.sources, constraintGraphNodes: source.constraintGraphNodes },
      interaction: { selection, access: { canCreateInActiveSketch: placement.canCreateInActiveSketch, rejectRootSketchCreation: placement.rejectRootSketchCreation, guardSketchEdit: source.guardSketchEdit }, lifecycle: { readMode: placement.getMode, setMode: placement.setMode, exit: source.exitDrawMode } },
      editingScope: { get current() { ready(); shared.queryEvents.push('bound'); return shared.bound || options.currentScope(); } },
      presentation: { settings: { applicationText: placement.applicationText }, updateUI: placement.updateUI, draw: placement.draw, setHint: placement.setHint, updatePropertiesUI: source.updatePropertiesUI } };
    if (probe.rebindingOwner) owners.readServices.reads.geometryInstanceBundles = function () {
      'use strict'; ready(); assert.equal(this, undefined); assert.equal(arguments.length, 0);
      shared.queryEvents.push('instances'); if (probe.failRebindAt === 'instances') throw probe.error;
      return probe.instances || [];
    };
    placement.previewFreeId = type => type === 'mirror' ? 'MI' + ids.peek('mirror') : 'PI' + ids.peek('pattern');
    placement.nextInstanceId = type => type === 'mirror' ? ids.allocate('mirror') : ids.allocate('pattern');
    const originals = new Map();
    for (const [namespace, method, name] of [['InstanceProjection', 'createDragSourceQuery', 'drag'], ['InstanceProjection', 'createSourceSelection', 'selection'], ['GeometryInstanceCommand', 'create', 'placement'], ['InstanceSourceCommand', 'create', 'source']]) {
      if (!originals.has(namespace)) { originals.set(namespace, w[namespace]); w[namespace] = { ...w[namespace] }; }
      const factory = originals.get(namespace)[method];
      w[namespace][method] = input => { probe.order.push(name); probe.ports[name] = input; if (probe.failAt === name) throw probe.error; return probe.results[name] = factory(input); };
    }
    try {
      let stage;
      if (composed) stage = w.DerivedInstanceFeature.createForEditing(owners);
      else {
        const dragSources = w.InstanceProjection.createDragSourceQuery({ geometryInstanceSourcePoints: owners.readServices.instances.geometryInstanceSourcePoints, geometryInstanceDependencyRefs: owners.references.geometryInstanceDependencyRefs, resolveGeometryRef: placement.resolveGeometryRef });
        const sourceSelection = w.InstanceProjection.createSourceSelection({ currentScope: () => owners.editingScope.current, selectedGeometryItems: selection.selectedGeometryItems, canvasSelection: selection,
          blockProjectionBundle: owners.readServices.projections.blockProjectionBundle, geometryInstanceBundle: source.geometryInstanceBundle,
          elementSketchId: placement.elementSketchId, activeSketchId: placement.activeSketchId, geometryRefForItem: placement.geometryRefForItem });
        stage = { dragSources, sourceSelection };
      }
      assert.deepEqual(probe.order, ['drag', 'selection']); assert.equal(shared.scopeReads, 0); assert.deepEqual(shared.queryEvents, []);
      placement.selectedItemsForGeometryInstance = () => stage.sourceSelection.read(); options.geometryInstanceSourceObjects = stage.dragSources.sourceObjects;
      const commandOptions = { cancelConstraintTargetCommand: placement.cancelConstraintTargetCommand, cancelPendingCommand: placement.cancelPendingCommand, clearSelection: placement.clearSelection,
        normalizeGeometryInstance: placement.normalizeGeometryInstance, commitDraft: placement.commitDraft, updateToolbar: placement.updateToolbar, recordHistory: placement.recordHistory,
        projectionSources: { sketchProjectionEntryFromItem: source.sketchProjectionEntryFromItem, sketchProjectionSourceIsCovered: source.sketchProjectionSourceIsCovered },
        guardDimensionSymbolDeletion: source.guardDimensionSymbolDeletion, solveState: { clearSketchSolveState: source.clearSketchSolveState } };
      if (probe.ownedCommit) {
        Object.assign(owners.interaction, { cancelPendingCommand: placement.cancelPendingCommand, clearSelection: placement.clearSelection });
        owners.presentation.updateToolbar = placement.updateToolbar;
        for (const key of ['cancelPendingCommand','clearSelection','updateToolbar','commitDraft']) delete commandOptions[key];
      }
      probe.commandOptions = commandOptions;
      let feature, sources;
      if (composed) { feature = stage.createCommands(commandOptions); sources = feature.sources; }
      else { feature = w.DerivedInstanceFeature.create(placement); sources = feature.createSourceCommand(source); }
      if (probe.beforeEditing) probe.beforeEditing();
      function createEditing(options) {
        if (!probe.transforms) return feature.createEditing(options);
        const events = shared.transformEvents = [], block = shared.block = { id: 'B1', definitionId: 'D1', sketchId: 'S1', x: 10, y: 20, rotation: 0, rotationLocked: true };
        options.currentScope().blockInstances = [block];
        const snapshotModelState = () => { ready(); events.push('snapshot'); return { derived: options.snapshotModelState(), block: { ...block } }; };
        const restoreModelState = snapshot => { ready(); events.push('restore'); options.restoreModelState(snapshot.derived); Object.assign(block, snapshot.block); };
        const blockDefinitionById = () => { ready(); return { name: 'Part' }; }, blockInstanceEnabledSketchSet = () => { ready(); return new Set(['S1']); };
        const blockWorldPoint = (item, point) => { ready(); return { x: item.x + point.x * Math.cos(item.rotation) - point.y * Math.sin(item.rotation), y: item.y + point.x * Math.sin(item.rotation) + point.y * Math.cos(item.rotation) }; };
        const invalidateBlockProjectionCache = id => { ready(); events.push(['invalidate', id]); };
        owners.readServices.catalog = { blockDefinitionById, blockInstanceEnabledSketchSet };
        Object.assign(owners.readServices.projections, { blockWorldPoint, invalidateBlockProjectionCache });
        const checkpoint = { captureValues: snapshotModelState, restoreValues: restoreModelState };
        const parameters = { stabilize: options.stabilize }, scopeQuery = { sketchSolveVariables: () => [], sketchSolveConstraints: () => [], sketchSolveLines: () => [] };
        const solver = { solveSubset() { throw Error('unexpected subset'); } }, solveState = { clearSketchSolveState: source.clearSketchSolveState };
        const blockLayout = { blockLocalGeometryBounds: () => { ready(); return { center: { x: 2, y: 3 } }; }, snappedBlockRotation: angle => { ready(); return Math.round(angle / (Math.PI / 2)) * Math.PI / 2; } };
        const solving = { solveSketchAndDependents: id => { ready(); events.push(['solve', id]); if (probe.solveError) throw probe.solveError; return { success: probe.blockSuccess !== false }; } };
        const updateBlockUI = () => events.push('blockUI'), refreshConstraintAnalysis = () => events.push('analysis');
        const input = { checkpoint, serializeModel: options.serializeModel, addPointSnapConstraints: options.addPointSnapConstraints, rebind: options.rebind,
          parameters, acceptError: options.acceptError, scopeQuery, solver, solveState, blockLayout, solving, updateBlockUI, refreshConstraintAnalysis };
        if (probe.rebindingOwner) {
          input.rebinding = probe.rebindingOwner;
          input.rebind = Object.hasOwn(probe, 'rebindOverride') ? probe.rebindOverride : undefined;
          const { blockProjectionBundles } = source, { geometryInstanceBundles } = owners.readServices.reads;
          options.rebind = input.rebind === undefined
            ? () => probe.rebindingOwner.rebuildDocument(owners.editingScope.current, [...blockProjectionBundles(), ...geometryInstanceBundles()])
            : input.rebind;
        }
        probe.editingInput = input;
        const originals = new Map();
        for (const [namespace, name] of [['DerivedInstanceEditing', 'editing'], ['InstanceTransformCommand', 'transform']]) {
          const original = w[namespace]; originals.set(namespace, original); w[namespace] = { ...original, create(ports) {
            probe.order.push(name); probe.ports[name] = ports; if (probe.failEditAt === name) throw probe.error;
            return probe.results[name] = original.create(ports);
          } };
        }
        try {
          if (composed) return feature.createEditingWithTransforms(input);
          const edits = feature.createEditing({ ...options, snapshotModelState, restoreModelState });
          const transform = w.InstanceTransformCommand.create({ isPlacing: feature.command.isPlacing, currentScope: placement.currentScope,
            snapshotModelState, restoreModelState, geometryInstanceSourceObjects: stage.dragSources.sourceObjects, ...scopeQuery, solver, acceptError: options.acceptError,
            stabilizeActiveParameterNamespace: parameters.stabilize, clearSketchSolveState: solveState.clearSketchSolveState,
            applicationText: placement.applicationText, setHint: placement.setHint, recordHistory: placement.recordHistory,
            blockDefinitionById, blockInstanceEnabledSketchSet, blockWorldPoint, invalidateBlockProjectionCache, ...blockLayout,
            updateBlockUI, refreshConstraintAnalysis, updateUI: placement.updateUI, draw: placement.draw,
            solveSketchAndDependents: solving.solveSketchAndDependents, updatePropertiesUI: source.updatePropertiesUI });
          return { ...edits, transform };
        } finally { for (const [namespace, original] of originals) w[namespace] = original; }
      }
      return { feature, sources, stage, owners, probe, createEditing };
    } finally { for (const [namespace, original] of originals) w[namespace] = original; }
  });
}

test('derived editing stage builds actual queries early and placement/source commands later without model, mode or ID reads', () => {
  for (const composed of [false, true]) {
    const f = stagedFeatureFixture(composed), { ports, results, order } = f.probe;
    assert.deepEqual(order, ['drag', 'selection', 'placement', 'source']); assert.equal(f.shared.scopeReads, 0); assert.deepEqual(f.shared.queryEvents, []);
    assert.equal(f.stage.dragSources, results.drag); assert.equal(f.stage.sourceSelection, results.selection); assert.equal(f.command, results.placement); assert.equal(f.sources, results.source);
    assert.equal(ports.source.placementCommand, f.command); assert.equal(ports.placement.canvasSelection, f.selection); assert.equal(ports.selection.canvasSelection, f.selection);
    assert.equal(ports.placement.currentScope, f.owners.documentWorkspace.workspace.current); assert.equal(ports.source.currentScope, ports.placement.currentScope);
    assert.equal(ports.source.constraintGraphNodes, f.owners.references.constraintGraphNodes);
    f.selection.set('lines', [f.line]); f.command.start('mirror'); assert.equal(f.command.pending.id, 'MI3'); assert.equal(f.command.sources[0].path[0], f.line.id);
    f.command.cancel(); f.selection.set('lines', [f.line]); f.command.start('pattern'); assert.equal(f.command.pending.id, 'PI5');
    assert.equal(f.shared.queryEvents.some(event => event[0] === 'allocate'), false); assert.equal(f.histories(), 0); f.command.cancel();
  }
});

test('derived source selection and inverse dragging keep bound reads separate from the Workspace model and preserve Geometry identity', () => {
  for (const composed of [false, true]) {
    const f = stagedFeatureFixture(composed), hatch = { id: 'H1', boundaryLoops: [], seed: { x: 0, y: 0 }, sketchId: 'S1' }, other = { ...hatch, id: 'H2' };
    f.shared.bound = { hatches: [hatch] }; f.selection.set('hatches', [hatch, other]); f.selection.set('lines', [f.line]);
    assert.deepEqual(Array.from(f.stage.sourceSelection.read()), [f.line, hatch]); f.shared.bound = { hatches: [other] };
    assert.deepEqual(Array.from(f.stage.sourceSelection.read()), [f.line, other]); assert.equal(f.scope.hatches.length, 0);
    f.shared.active = 'S2'; assert.equal(f.stage.sourceSelection.read().length, 0); f.shared.active = 'S1';
    const seen = f.stage.dragSources.sourceObjects(f.instance); assert.equal(seen.has(f.line), true); assert.equal(seen.has(f.p), true); assert.equal(seen.has(f.q), true);
    const projection = { derivedProjection: true, sourceElement: f.line, derivedInversePoint: point => ({ x: point.x - 3, y: point.y + 4 }) };
    const hit = f.stage.dragSources.resolve({ item: projection }, { x: 10, y: 20 }); assert.equal(hit.item, f.line); assert.deepEqual({ ...hit.pointer }, { x: 7, y: 24 });
    const marker = new Error('inverse'); projection.derivedInversePoint = () => { throw marker; }; assert.throws(() => f.stage.dragSources.resolve({ item: projection }, { x: 0, y: 0 }), error => error === marker);
    assert.equal(f.scope.geometryInstances[0], f.instance); assert.equal(f.histories(), 0);
  }
});

test('derived staged commands keep existing draft routing, committed rollback and original source-construction failures', () => {
  for (const composed of [false, true]) {
    const f = stagedFeatureFixture(composed, false), before = JSON.stringify(f.instance); f.selection.set('lines', [f.line]);
    assert.equal(f.changeProperty(f.instance, 'count', 6), false); assert.equal(JSON.stringify(f.instance), before); assert.equal(f.histories(), 0); assert.equal(f.restored(), 1);
    f.sources.startForInstance(f.instance); const draft = f.command.pending; assert.notEqual(draft, f.instance);
    assert.equal(f.changeProperty(draft, 'count', 4), true); assert.equal(draft.count, 4); assert.equal(JSON.stringify(f.instance), before);
    f.command.cancel(); assert.equal(f.shared.mode, 'select'); assert.equal(f.command.pending, null);
    const marker = new Error('source construction'), probe = { failAt: 'source', error: marker };
    assert.throws(() => stagedFeatureFixture(composed, true, probe), error => error === marker); assert.deepEqual(probe.order, ['drag', 'selection', 'placement', 'source']);
  }
});


test('committed instance editing and transforms share actual queries, checkpoints and solve capabilities without eager reads', () => {
  for (const composed of [false, true]) {
    const f = stagedFeatureFixture(composed, true, { transforms: true }), { ports, results, editingInput: input } = f.probe;
    assert.deepEqual(f.probe.order, ['drag', 'selection', 'placement', 'source', 'editing', 'transform']);
    assert.deepEqual(f.shared.transformEvents, []); assert.equal(f.shared.scopeReads, 0); assert.equal(f.editing, results.editing); assert.equal(f.transform, results.transform);
    assert.equal(ports.editing.snapshotModelState, input.checkpoint.captureValues); assert.equal(ports.transform.snapshotModelState, ports.editing.snapshotModelState);
    assert.equal(ports.transform.restoreModelState, ports.editing.restoreModelState); assert.equal(ports.transform.currentScope, ports.placement.currentScope);
    assert.equal(ports.transform.geometryInstanceSourceObjects, ports.editing.geometryInstanceSourceObjects); assert.equal(ports.transform.isPlacing, f.command.isPlacing);
    assert.equal(ports.transform.stabilizeActiveParameterNamespace, ports.editing.stabilize); assert.equal(ports.transform.solver, input.solver);
    assert.equal(ports.transform.blockWorldPoint, f.owners.readServices.projections.blockWorldPoint);
    f.sources.startForInstance(f.instance); const draft = f.command.pending;
    assert.equal(f.changeProperty(draft, 'count', 4), true); assert.equal(draft.count, 4); assert.equal(f.histories(), 0); f.command.cancel();
  }
});

test('composed instance transform preserves Block display center, live Workspace scope and fixed-operation rejection', () => {
  for (const composed of [false, true]) {
    const f = stagedFeatureFixture(composed, true, { transforms: true }), block = f.shared.block, original = JSON.stringify(f.instance);
    assert.equal(f.transform.setBlockInstanceOrthogonalRotation(block, Math.PI / 2), true);
    near(block.x, 15); near(block.y, 21); assert.equal(f.histories(), 1); assert.equal(JSON.stringify(f.instance), original);
    block.fixed = true; assert.equal(f.transform.setBlockInstanceRotationLocked(block, false), false); assert.equal(block.rotationLocked, true);
    block.fixed = false; assert.equal(f.transform.setBlockInstanceRotationLocked(block, false), true); assert.equal(block.rotationLocked, false); assert.equal(f.histories(), 2);
    f.shared.workspace = { ...f.scope, blockInstances: [] }; assert.equal(f.transform.setBlockInstanceRotationLocked(block, true), false); assert.equal(block.rotationLocked, false);
  }
});

test('composed instance editing keeps failed solve restoration and transform construction or runtime failures at the original boundary', () => {
  for (const composed of [false, true]) {
    const probe = { transforms: true, blockSuccess: false }, f = stagedFeatureFixture(composed, false, probe), block = f.shared.block;
    const before = JSON.stringify(f.instance), blockBefore = JSON.stringify(block);
    assert.equal(f.changeProperty(f.instance, 'count', 6), false); assert.equal(JSON.stringify(f.instance), before); assert.equal(f.histories(), 0);
    assert.equal(f.transform.setBlockInstanceOrthogonalRotation(block, Math.PI / 2), false); assert.equal(JSON.stringify(block), blockBefore); assert.equal(f.histories(), 0);
    assert.equal(f.shared.transformEvents.filter(event => Array.isArray(event) && event[0] === 'solve').length, 2);
    probe.solveError = new Error('solve exception'); assert.throws(() => f.transform.setBlockInstanceOrthogonalRotation(block, Math.PI / 2), error => error === probe.solveError);
    near(block.x, 15); near(block.y, 21); assert.equal(f.histories(), 0);
    for (const failEditAt of ['editing', 'transform']) {
      const error = new Error(failEditAt), broken = { transforms: true, failEditAt, error };
      assert.throws(() => stagedFeatureFixture(composed, true, broken), value => value === error);
      assert.deepEqual(broken.order, ['drag', 'selection', 'placement', 'source', 'editing', ...(failEditAt === 'transform' ? ['transform'] : [])]);
    }
  }
});

test('derived rebinding uses the live bound scope, ordered projection references and original member return without early reads', () => {
  for (const composed of [false, true]) {
    const marker = {}, calls = [], owner = { rebuildDocument(scope, bundles) { assert.equal(this, owner); assert.equal(arguments.length, 2); calls.push([scope, bundles]); return marker; } };
    const block = {}, instance = {}, probe = { transforms: true, rebindingOwner: owner, blocks: [block], instances: [instance], checkBare: true };
    const f = stagedFeatureFixture(composed, true, probe);
    assert.deepEqual(f.shared.queryEvents, []); assert.deepEqual(calls, []);
    for (const scope of [{ name: 'first bound scope' }, { name: 'next bound scope' }]) {
      f.shared.bound = scope; f.shared.workspace = { name: 'different Workspace' }; f.shared.queryEvents.length = 0;
      assert.equal(probe.ports.editing.rebind(), marker); assert.deepEqual(f.shared.queryEvents, ['bound', 'blocks', 'instances']);
      assert.equal(calls.at(-1)[0], scope); assert.equal(calls.at(-1)[1][0], block); assert.equal(calls.at(-1)[1][1], instance);
      assert.notEqual(calls.at(-1)[1], probe.blocks); assert.notEqual(calls.at(-1)[1], probe.instances);
    }
    assert.notEqual(calls[0][1], calls[1][1]); assert.equal(f.histories(), 0);
  }
});

test('derived rebinding preserves query failure order and the same exception before later work', () => {
  for (const composed of [false, true]) for (const failure of ['scope', 'blocks', 'instances', 'rebuild']) {
    const marker = new Error(failure), owner = { rebuildDocument() { throw marker; } };
    const probe = { transforms: true, rebindingOwner: owner, failRebindAt: failure, error: marker };
    const f = stagedFeatureFixture(composed, true, probe), before = JSON.stringify(f.instance);
    if (failure === 'scope') Object.defineProperty(f.owners.editingScope, 'current', { get() { throw marker; } });
    assert.throws(() => probe.ports.editing.rebind(), error => error === marker);
    assert.deepEqual(f.shared.queryEvents, failure === 'scope' ? [] : failure === 'blocks' ? ['bound', 'blocks'] : ['bound', 'blocks', 'instances']);
    assert.equal(JSON.stringify(f.instance), before); assert.equal(f.histories(), 0);
  }
});

test('derived edits retain commit history and rollback when the owned rebinding fails', () => {
  for (const composed of [false, true]) for (const failure of [false, true]) {
    let calls = 0; const marker = new Error('rebind failed'), owner = { rebuildDocument() { calls++; if (failure) throw marker; } };
    const probe = { transforms: true, rebindingOwner: owner }, f = stagedFeatureFixture(composed, true, probe), before = JSON.stringify(f.instance);
    assert.equal(f.changeProperty(f.instance, 'count', 5), !failure); assert.equal(calls, 1);
    assert.equal(f.scope.geometryInstances[0], f.instance); assert.equal(f.histories(), failure ? 0 : 1);
    if (failure) assert.equal(JSON.stringify(f.instance), before); else assert.equal(f.instance.count, 5);
    assert.equal(f.p.x, 20); assert.equal(f.q.x, 40);
  }
});

test('explicit derived rebinding callbacks and null keep precedence over the supplied owner', () => {
  for (const rebindOverride of [null, function () { return 'explicit'; }]) {
    const owner = { rebuildDocument() { assert.fail('owner must not be invoked'); } }, probe = { transforms: true, rebindingOwner: owner, rebindOverride };
    const f = stagedFeatureFixture(true, true, probe); assert.equal(probe.ports.editing.rebind, rebindOverride);
    if (rebindOverride) assert.equal(probe.ports.editing.rebind(), 'explicit');
    assert.deepEqual(f.shared.queryEvents, []); assert.equal(f.histories(), 0);
  }
});


test('owned derived draft commit preserves native acceptance/rollback and the original initialization guard with shared UI owners',()=>{
 for(const success of [true,false]){
  const results=[];
  for(const ownedCommit of [false,true]){
   const probe={transforms:true,ownedCommit};
   probe.beforeEditing=()=>assert.throws(()=>probe.ports.placement.commitDraft(),e=>e.name==='ReferenceError'&&e.message==="Cannot access 'synchronizedInstanceEditing' before initialization");
   const f=stagedFeatureFixture(true,success,probe),before=JSON.stringify(f.instance);
   assert.deepEqual(probe.order,['drag','selection','placement','source','editing','transform']);
   if(ownedCommit){assert.equal(probe.ports.placement.cancelPendingCommand,f.owners.interaction.cancelPendingCommand);
    assert.equal(probe.ports.placement.clearSelection,f.owners.interaction.clearSelection);assert.equal(probe.ports.placement.updateToolbar,f.owners.presentation.updateToolbar);}
   assert.equal(probe.ports.source.cancelPendingCommand,probe.ports.placement.cancelPendingCommand);
   assert.equal(probe.ports.source.clearSelection,probe.ports.placement.clearSelection);assert.equal(probe.ports.source.updateToolbar,probe.ports.placement.updateToolbar);
   f.sources.startForInstance(f.instance);const draft=f.command.pending;assert.equal(f.changeProperty(draft,'count',4),true);
   assert.equal(f.command.finish(),success);assert.equal(f.scope.geometryInstances[0],f.instance);
   assert.equal(f.histories(),success?1:0);if(!success)assert.equal(JSON.stringify(f.instance),before);
   results.push({instance:JSON.stringify(f.instance),history:f.histories(),restored:f.restored(),pending:f.command.pending===null});
  }
  assert.deepEqual(results[1],results[0]);
 }
});

test('owned derived commit publishes only after transforms and keeps the actual editing receiver, variadic results/errors and prior completed owner',()=>{
 const w=ctx.window,originals={editing:w.DerivedInstanceEditing,transform:w.InstanceTransformCommand},calls=[],state={value:{},error:null},marker=new Error('construction');
 let probe;
 w.DerivedInstanceEditing={...originals.editing,create(options){const native=originals.editing.create(options);let owner;
  owner=Object.freeze({...native,commit(...args){assert.equal(this,owner);calls.push({owner,args});if(state.error)throw state.error;return state.value;}});return owner;}};
 w.InstanceTransformCommand={...originals.transform,create(options){assert.throws(()=>probe.ports.placement.commitDraft(),e=>e.name==='ReferenceError'&&e.message==="Cannot access 'synchronizedInstanceEditing' before initialization");return originals.transform.create(options);}};
 try{
  probe={transforms:true,ownedCommit:true};const f=stagedFeatureFixture(true,true,probe),commit=probe.ports.placement.commitDraft,args=[undefined,null,{},'extra'];
  assert.equal(commit(...args),state.value);assert.equal(calls.at(-1).owner,f.editing);assert.deepEqual(calls.at(-1).args,args);
  const actionError=new Error('commit');state.error=actionError;assert.throws(()=>commit(...args),e=>e===actionError);state.error=null;
  for(const name of ['DerivedInstanceEditing','InstanceTransformCommand']){
   const original=w[name];w[name]={...original,create(){throw marker;}};
   try{assert.throws(()=>f.feature.createEditingWithTransforms(probe.editingInput),e=>e===marker);assert.equal(commit('retained'),state.value);assert.equal(calls.at(-1).owner,f.editing);}
   finally{w[name]=original;}
  }
  w.InstanceTransformCommand=originals.transform;
  const next=f.feature.createEditingWithTransforms(probe.editingInput);assert.notEqual(next.editing,f.editing);
  assert.equal(commit('next'),state.value);assert.equal(calls.at(-1).owner,next.editing);
  const placement=w.GeometryInstanceCommand;let independentCommit;
  w.GeometryInstanceCommand={...placement,create(options){independentCommit=options.commitDraft;return placement.create(options);}};
  try{f.stage.createCommands(probe.commandOptions);}finally{w.GeometryInstanceCommand=placement;}
  assert.throws(independentCommit,e=>e.name==='ReferenceError'&&e.message==="Cannot access 'synchronizedInstanceEditing' before initialization");
  for(const invalid of [undefined,null]){
   w.DerivedInstanceEditing={...originals.editing,create(){return invalid;}};
   const completed=f.feature.createEditingWithTransforms(probe.editingInput);assert.equal(completed.editing,invalid);
   assert.throws(commit,e=>e.name==='TypeError');
  }
 }finally{w.DerivedInstanceEditing=originals.editing;w.InstanceTransformCommand=originals.transform;}
});

test('derived command defaults preserve own/inherited overrides and skip owner getters for explicit values',()=>{
 const w=ctx.window,probe={transforms:true,ownedCommit:true},f=stagedFeatureFixture(true,true,probe),original=w.GeometryInstanceCommand,marker=new Error('owner getter');let ports,creates=0;
 w.GeometryInstanceCommand={...original,create(options){creates++;ports=options;return original.create(options);}};
 try{
  for(const inherited of [false,true])for(const key of ['cancelPendingCommand','clearSelection','updateToolbar','commitDraft'])for(const value of [undefined,null,()=>true]){
   const input={...probe.commandOptions};if(inherited)Object.setPrototypeOf(input,{[key]:value});else input[key]=value;
   f.stage.createCommands(input);assert.equal(ports[key],value);
  }
  for(const[owner,key]of [[f.owners.interaction,'cancelPendingCommand'],[f.owners.interaction,'clearSelection'],[f.owners.presentation,'updateToolbar']]){
   const descriptor=Object.getOwnPropertyDescriptor(owner,key);Object.defineProperty(owner,key,{configurable:true,get(){throw marker;}});
   try{creates=0;assert.throws(()=>f.stage.createCommands(probe.commandOptions),e=>e===marker);assert.equal(creates,0);
    f.stage.createCommands({...probe.commandOptions,[key]:descriptor.value});assert.equal(ports[key],descriptor.value);
   }finally{Object.defineProperty(owner,key,descriptor);}
  }
 }finally{w.GeometryInstanceCommand=original;}
});
