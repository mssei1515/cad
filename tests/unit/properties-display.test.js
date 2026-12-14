const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const sandbox = { structuredClone, window: {} }; vm.createContext(sandbox);
const sources = vm.runInNewContext(fs.readFileSync('index.html', 'utf8').match(/const sources = (\[[\s\S]*?\]);/)[1]);
for (const file of sources.filter(source => source.startsWith('src/'))) vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
const w = sandbox.window, { Point, Line } = w.GeometrySolver;
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
class Input {
  constructor(dataset, value, type = 'text') { Object.assign(this, { dataset, value, type, checked: false, validity: { valid: true } }); }
  closest() { return null; }
}
class TextArea extends Input {}
function fixture({ interactive = false, sharedScene = false, sharedOwners = false, featureComposition = false, operationBindings = false } = {}) {
  const model = w.DocumentState.create(), selection = w.CanvasSelection.create(), calls = [];
  const state = { ready: false, scope: model, operation: {}, controls: [{ disabled: false }], checkbox: {}, section: null };
  const panel = { innerHTML: '', querySelectorAll(selector) {
    if (selector === 'input, select, textarea, button') return state.controls;
    if (selector.includes('data-mixed')) return [state.checkbox];
    if (selector.includes('property-section-collapsible')) return state.section ? [state.section] : [];
    return [];
  }, insertAdjacentHTML(_where, html) { this.innerHTML = html + this.innerHTML; }, prepend(element) { state.ownership = element; } };
  state.panel = panel;
  const document = { getElementById: id => { assert.equal(state.ready, true); assert.equal(id, 'propertiesPanel'); return state.panel; },
    createElement: tag => { assert.equal(state.ready, true); assert.equal(tag, 'p'); return {}; } };
  const applicationText = (_ja, en) => en, activeSketchId = () => state.scope.activeSketchId;
  const sketchById = id => model.sketches.find(s => s.id === id), isRootSketch = sketch => sketch?.kind === 'root';
  const sketchName = id => sketchById(id)?.name || id;
  const sketchContext = { sketchName, sketchById, isRootSketch, activeSketchId, constraintSketchId: c => c.sketchId || activeSketchId() };
  const services = w.GeometryReadServices.create({ document: model, currentScope: () => { assert.equal(state.ready, true); return state.scope; },
    currentSketches: () => model.sketches, prepareBlocks() {}, elementSketchId: item => item?.sketchId,
    applicationText, hatchGeometryQuery: { resolvedHatchBoundary: () => ({ ok: false }), hatchPrimitivesFromElements: () => [], hatchPrimitivesForScope: () => [] },
    sketchById, isRootSketch, activeSketchId, showHiddenElements: () => false });
  const appearance = w.Appearance;
  const action = name => (...args) => { assert.equal(state.ready,true); calls.push([name,...args]); if(state.actionFailure)throw state.actionFailure; return name+'-result'; };
  const readOperation = key => { assert.equal(state.ready,true); (state.operationReads ||= []).push(key); if(state.operationFailure)throw state.operationFailure; return state.operation[key]; };
  const operations = { lifecycle: { get mode(){return readOperation('mode');} },
    sources: { get current(){return readOperation('instanceSourceEdit');},startForInstance:action('source-edit') },
    placement: { get pending(){return readOperation('freeInstancePlacement');},startEdit:action('placement-edit') },
    blocks: { get definitionId(){return readOperation('blockPlacementDefinitionId');},get enabledSketchIds(){return readOperation('blockPlacementEnabledSketchIds');},
      get rotationLocked(){return readOperation('blockPlacementRotationLocked');},setRotationLocked:action('placement-lock'),setEnabledSketchIds:action('placement-sketches') } };
  const editingActors = { access: { guardSketchEdit: function(id,mode){'use strict';assert.equal(this,undefined);calls.push(['guard',id,mode]);return state.structureAllowed!==false;} },
    instanceTransform: {setBlockInstanceRotationLocked:action('block-lock'),setBlockInstanceOrthogonalRotation:action('block-rotation')},
    blockConfiguration:{setEnabledSketchIds:action('block-sketches')},dimensionValues:{commitProperty:action('dimension-property')},
    dimensions:{startInstanceAngleDimension(instance){assert.equal(this,editingActors.dimensions);return action('angle-dimension')(instance);}},
    referenceImages:{startCalibration:action('image-calibrate')},hatch:{startHatchBoundaryRepair:action('hatch-repair')},
    splineEditing:{activate(spline){assert.equal(this,editingActors.splineEditing);return action('spline-edit')(spline);}} };
  sketchContext.elementSketchId = item => item.sketchId;
  const composition = featureComposition ? w.PropertiesDisplay.createFeature({ document, documentModel: model,
    currentScope: () => { assert.equal(state.ready,true); state.scopeReads = (state.scopeReads || 0) + 1; return state.scope; },
    canvasSelection: selection, readServices: services, sketchContext, hatchAppearanceForDisplay: item => appearance.normalizeHatchAppearance(item.appearance),
    ...(operationBindings ? { operations } : { selectionOperation: () => { assert.equal(state.ready,true); state.selectionReads = (state.selectionReads || 0) + 1; return state.selectionOperation || state.operation; } }) }) : null;
  const propertySelection = composition ? composition.selection : sharedScene ? w.PropertiesDisplay.createSelection({ canvasSelection: selection, getOperation: () => state.operation,
    documentModel: model, readServices: services, sketchContext, hatchAppearanceForDisplay: item => appearance.normalizeHatchAppearance(item.appearance) })
    : w.PropertySelection.create({ Point, Line, canvasSelection: selection, getOperation: () => state.operation,
    effectiveSelectedConstraint: selection.effectiveSelectedConstraint, selectedGeometryItems: selection.selectedGeometryItems,
    blockDefinitionById: services.catalog.blockDefinitionById, sketchById, sketchName, activeSketchId,
    blockProjectionBundle: services.projections.blockProjectionBundle, effectiveAppearanceForElement: services.geometryAppearance.effectiveAppearanceForElement,
    documentModel: model, normalizeAppearance: appearance.normalizeAppearance, hatchAppearanceForDisplay: item => appearance.normalizeHatchAppearance(item.appearance),
    normalizeAnnotationStyle: appearance.normalizeAnnotationStyle, effectiveAnnotationStyle: services.annotationAppearance.effectiveAnnotationStyle,
    effectiveDimensionAppearance: services.dimensionAppearance.effectiveDimensionAppearance, isRootSketch,
    isDimensionConstraint: w.DimensionQueries.isDimensionConstraint, geometryInstanceBundle: services.reads.geometryInstanceBundle,
    resolveGeometryAppearance: appearance.resolveGeometryAppearance });
  const controls = w.AppearanceControls.create({ applicationText, escapeHtml, formatDisplayNumber: w.NumberDisplay.formatDisplayNumber,
    normalizeAppearance: appearance.normalizeAppearance, normalizeDimensionAppearance: appearance.normalizeDimensionAppearance,
    dimensionLengthKeys: appearance.DIMENSION_APPEARANCE_LENGTH_KEYS, defaultDimensionAppearance: appearance.DEFAULT_DIMENSION_APPEARANCE });
  const controller = {};
  for (const name of ['input', 'change', 'click']) controller[name] = function(event) { assert.equal(this, panel); calls.push([name, event]); };
  const notify = name => (...args) => { calls.push([name, ...args]); };
  const propertyEditing = {
    appearance: { apply: (...args) => { calls.push(['appearance', ...args]); return true; } },
    geometry: { setConstruction: (...args) => { calls.push(['construction', ...args]); return { checked: false, refresh: 'properties' }; } },
    element: { annotation: notify('annotation'), referenceImage: notify('image'), geometryInstance: notify('instance') },
    applyMultiple: notify('multiple'),
  };
  const interactivePorts = { propertyEditing, appearanceUI: { controls, openPalette: notify('palette') },
    HTMLInputElement: Input, HTMLTextAreaElement: TextArea, canEditStructure: item => { calls.push(['guard', item]); return state.structureAllowed !== false; },
    updateUI: () => calls.push('ui'), updatePropertiesUI: () => calls.push('properties'), draw: () => calls.push('draw'),
    setPlacementRotationLocked: notify('placement-lock'), setPlacementSketchIds: notify('placement-sketches'),
    startInstancePlacementEdit: (...args) => { calls.push(['placement-edit', ...args]); return 'placement-result'; }, setHint: notify('hint') };
  const build = interactive ? w.PropertiesDisplay.createWithController : w.PropertiesDisplay.create;
  const presentationPorts = { applicationText, constraintStatusBadge: () => '',
    expressionInputValue: value => String(value || ''), numericDimensionExpression: c => String(c.target),
    localizedConstraintName: value => value, localizeApplicationUI: () => calls.push('localize') };
  const ownerPorts = sharedOwners ? {
    applicationSettings: { applicationText, localizeApplicationUI: presentationPorts.localizeApplicationUI },
    constraintFeedback: { constraintStatusBadge: presentationPorts.constraintStatusBadge, localizedConstraintName: presentationPorts.localizedConstraintName },
    parameterNamespace: { expressionInputValue: presentationPorts.expressionInputValue, numericDimensionExpression: presentationPorts.numericDimensionExpression },
    blockPlacement: { setRotationLocked: interactivePorts.setPlacementRotationLocked, setEnabledSketchIds: interactivePorts.setPlacementSketchIds },
  } : presentationPorts;
  if (sharedOwners) { delete interactivePorts.setPlacementRotationLocked; delete interactivePorts.setPlacementSketchIds; }
  const scenePorts = interactive && sharedScene ? { readServices: services, sketchContext } : {
    geometryAppearance: services.geometryAppearance, dimensionAppearance: services.dimensionAppearance, annotationAppearance: services.annotationAppearance,
    catalog: services.catalog, projections: services.projections, instances: services.instances, geometryReads: services.reads,
    sketchName, sketchById, isRootSketch, activeSketchId, constraintSketchId: sketchContext.constraintSketchId };
  const viewOptions = { document, documentModel: model, currentScope: () => state.scope, canvasSelection: selection,
    getOperation: () => { if(featureComposition) { assert.equal(state.ready,true); state.viewReads = (state.viewReads || 0) + 1; } return state.operation; }, propertySelection, ...scenePorts,
    appearanceControls: controls, controller, sketchProjectionConstraintForTarget: () => null,
    constraintGeometryId: item => item?.id, constraintStatusOf: () => 'stable',
    snappedBlockRotation: value => value, constraintDefiningGeometryEntries: () => [],
    hatchAppearanceForDisplay: item => appearance.normalizeHatchAppearance(item.appearance), resolvedHatchBoundary: () => ({ ok: false }),
    ...ownerPorts, escapeHtml, hatchRegionErrorText: () => '', geometryInstanceTypeLabel: value => value,
    installExpressionInputHighlights: () => calls.push('highlight'),
    ...(interactive ? interactivePorts : {}) };
  const editingOptions = composition ? { appearanceScope: () => { assert.equal(state.ready,true); return state.appearanceScope || state.scope; },
    viewport: { get scale() { assert.equal(state.ready,true); return 2; } }, checkpoint: { captureValues: () => ({}), restoreValues() {} },
    parameterStabilization: { stabilize: () => true }, guardSketchProjectionShapeEdit: () => true,
    synchronizeSketchProjectionMetadata() {}, materializeAnchor() {}, isGeometryMode: () => true, toggleSketchVisibility() {}, guardSelectionEdit: () => true,
    applicationSettings: ownerPorts.applicationSettings || { applicationText, localizeApplicationUI: presentationPorts.localizeApplicationUI }, escapeHtml,
    invalidateBlockProjectionCache: services.projections.invalidateBlockProjectionCache, recordHistory: notify('history'),
    updateUI: interactivePorts.updateUI, updatePropertiesUI: interactivePorts.updatePropertiesUI, draw: interactivePorts.draw } : null;
  const editor = composition ? composition.createEditing(editingOptions) : null;
  const view = editor ? operationBindings ? editor.createViewForEditing({ ...viewOptions, ...editingActors }) : editor.createView(viewOptions) : build(viewOptions);
  function point(id, x = 1) { const item = Object.assign(new Point(id, x, 2), { sketchId: activeSketchId() }); state.scope.points.push(item); return item; }
  return { model, state, panel, calls, controller, view, selection, propertySelection, point, services, sketchContext, composition, editor, operations, editingActors, document, viewOptions, editingOptions };
}

test('shared scene owners preserve mixed markup, current locks and interactive property routing without construction reads', () => {
  const results = [];
  for (const sharedScene of [false, true]) {
    const f = fixture({ interactive: true, sharedScene }); assert.deepEqual(f.calls, []); f.state.ready = true;
    const a = f.point('P1'), b = f.point('P2', 5); a.appearance = { color: '#123456' }; b.appearance = { color: '#abcdef' };
    const pending = { id: 'GI1', sketchId: a.sketchId }; f.state.operation = { freeInstancePlacement: pending };
    assert.equal(f.propertySelection.selectedPropertiesTarget().item, pending); f.state.operation = {};
    f.selection.set('points', [a, b]); const before = JSON.stringify(f.model);
    f.view.render(f.propertySelection.selectedDisplayTarget()); const mixedHTML = f.panel.innerHTML;
    assert.equal(JSON.stringify(f.model), before); f.calls.length = 0;
    f.panel.onchange({ target: new Input({ bulkProperty: 'color' }, ' #aabbcc ') });
    assert.equal(f.calls[0][1].items[0].item, a); assert.equal(f.calls[0][3], '#aabbcc');
    f.model.sketches.find(s => s.id === a.sketchId).locked = true;
    const target = f.propertySelection.selectedDisplayTarget(); assert.equal(target.readOnly, true);
    f.view.render(target); f.calls.length = 0;
    f.panel.onchange({ target: new Input({ appearanceKey: 'color' }, '#ffffff') }); assert.deepEqual(f.calls, []);
    results.push({ mixedHTML, lockedHTML: f.panel.innerHTML, ownership: f.state.ownership.textContent, model: JSON.stringify(f.model) });
  }
  assert.deepEqual(results[0], results[1]);
});

test('shared presentation owners preserve dimension markup, localization and placement actions', () => {
  const results = [];
  for (const sharedOwners of [false, true]) {
    const f = fixture({ interactive: true, sharedScene: true, sharedOwners });
    assert.deepEqual(f.calls, []); f.state.ready = true;
    const a = f.point('P1'), b = f.point('P2', 11);
    const constraint = new w.GeometrySolver.DistanceConstraint(a, b, 10);
    constraint.sketchId = a.sketchId; constraint.dimension = {};
    f.model.constraints.push(constraint);
    const before = JSON.stringify(f.model);
    f.view.render({ kind: 'constraint', item: constraint });
    assert.equal(JSON.stringify(f.model), before);
    const html = f.panel.innerHTML;
    assert.match(html, /10/); assert.ok(f.calls.includes('localize'));
    f.model.blockDefinitions.push({ id: 'BD1' });
    f.state.operation = { mode: 'block-place', blockPlacementDefinitionId: 'BD1' };
    f.calls.length = 0;
    f.panel.onchange({ target: new Input({ placementRotationMode: 'locked' }, '') });
    const input = new Input({ placementSketchId: 'S1' }, '');
    input.closest = () => ({ querySelectorAll: () => [{ dataset: { placementSketchId: 'S1' } }] });
    f.panel.onchange({ target: input });
    assert.deepEqual(JSON.parse(JSON.stringify(f.calls.filter(Array.isArray))), [['placement-lock', true],
      ['hint', 'Placement rotation is locked to 90° increments'], ['placement-sketches', ['S1']]]);
    results.push({ html, calls: f.calls });
  }
  assert.deepEqual(results[0], results[1]);
});

test('selection assembly defers owner queries, preserves receivers and arguments, and propagates appearance failures', () => {
  const f = fixture(), calls = [], marker = new Error('appearance failed'); let fail = false;
  const owner = name => ({ query() { assert.equal(this, owners[name]); const args = Array.from(arguments); calls.push([name, args]); if (fail) throw marker; return { color: '#123456' }; } });
  const owners = { geometry: owner('geometry'), annotation: owner('annotation'), dimension: owner('dimension') };
  owners.geometry.effectiveAppearanceForElement = owners.geometry.query;
  owners.annotation.effectiveAnnotationStyle = owners.annotation.query; owners.dimension.effectiveDimensionAppearance = owners.dimension.query;
  const query = w.PropertiesDisplay.createSelection({ canvasSelection: f.selection, getOperation: () => f.state.operation,
    documentModel: f.model, readServices: { ...f.services, geometryAppearance: owners.geometry, annotationAppearance: owners.annotation, dimensionAppearance: owners.dimension },
    sketchContext: f.sketchContext, hatchAppearanceForDisplay: () => ({}) });
  assert.deepEqual(calls, []); const item = { sketchId: 'S2', dimension: {} };
  query.multiplePropertyAppearance({ kind: 'geometry', item }); assert.equal(calls[0][1][0], item);
  query.multiplePropertyAppearance({ kind: 'annotation', item }); assert.deepEqual(calls[1][1], [item]);
  query.multiplePropertyAppearance({ kind: 'constraint', item }); assert.deepEqual(calls[2][1], [item.dimension, 'S2']);
  fail = true; assert.throws(() => query.multiplePropertyAppearance({ kind: 'geometry', item }), error => error === marker);
  assert.equal(item.sketchId, 'S2'); assert.equal(f.selection.points.length, 0);
});

test('Properties display construction defers DOM/data reads and uses live appearance without changing model data', () => {
  const f = fixture(); assert.deepEqual(f.calls, []); f.state.ready = true;
  const item = f.point('P<&>'), target = Object.freeze({ kind: 'geometry', item });
  const before = JSON.stringify(f.model); f.view.render(target);
  assert.match(f.panel.innerHTML, /P&lt;&amp;&gt;/); assert.match(f.panel.innerHTML, /X coordinate/);
  assert.equal(JSON.stringify(f.model), before); assert.equal(f.panel.oninput, f.controller.input);
  assert.equal(f.panel.onchange, f.controller.change); assert.equal(f.panel.onclick, f.controller.click);
  const event = {}; f.panel.oninput(event); assert.deepEqual(f.calls.at(-1), ['input', event]);
  f.model.defaultAppearance = { color: '#123456' }; f.view.render(target); assert.match(f.panel.innerHTML, /#123456/);
  const replacement = Object.assign(new Point('P<&>', 99, 2), { sketchId: item.sketchId });
  f.state.scope = { ...f.model, points: [replacement] }; f.view.render({ kind: 'geometry', item: replacement });
  assert.match(f.panel.innerHTML, /99/); assert.equal(item.x, 1);
});

test('the real mixed-value query and rows keep mixed controls and read-only state while rendering no model edits', () => {
  const f = fixture(); f.state.ready = true; const a = f.point('P1'), b = f.point('P2');
  a.appearance = { color: '#112233', visible: true }; b.appearance = { color: '#445566', visible: false };
  f.selection.set('points', [a, b]); const target = f.propertySelection.selectedPropertiesTarget(), before = JSON.stringify(f.model);
  f.view.render({ ...target, locked: true, readOnly: true });
  assert.match(f.panel.innerHTML, /Mixed/); assert.match(f.panel.innerHTML, /Locked/); assert.equal(f.state.checkbox.indeterminate, true);
  assert.equal(f.state.controls[0].disabled, true); assert.equal(f.calls.includes('highlight'), false);
  assert.equal(JSON.stringify(f.model), before);
});

test('section callbacks use the same View state across renders and missing DOM short-circuits content reads', () => {
  const f = fixture(); f.state.ready = true; const handlers = {};
  f.state.section = { dataset: { propertySection: 'general' }, open: false, isConnected: true,
    querySelector: () => ({ addEventListener: (name, handler) => { handlers[name] = handler; } }), addEventListener() {} };
  const item = f.model.sketches.find(s => !isRoot(s)); function isRoot(sketch) { return sketch.kind === 'root'; }
  f.view.render({ kind: 'sketch', item }); assert.doesNotMatch(f.panel.innerHTML, /data-property-section="general"[^>]*\bopen/);
  handlers.click(); f.view.render({ kind: 'sketch', item });
  assert.match(f.panel.innerHTML, /data-property-section="general"[^>]*\bopen/);
  f.state.panel = null; assert.doesNotThrow(() => f.view.render({ get item() { throw Error('content must not be read'); } }));
});


test('interactive Panel reads fresh selection and routes appearance preview, commit and geometry feedback through the supplied editing owner', () => {
  const f = fixture({ interactive: true }); assert.deepEqual(f.calls, []); f.state.ready = true;
  const a = f.point('P1'), b = f.point('P2'); f.selection.set('points', [a]); f.view.render({ kind: 'geometry', item: a }); f.calls.length = 0;
  const input = new Input({ appearanceKey: 'color' }, '#123456'); f.panel.oninput({ target: input });
  assert.equal(f.calls[0][0], 'appearance'); assert.equal(f.calls[0][1].item, a); assert.equal(f.calls[0][2].value, '#123456'); assert.equal(f.calls[0][3].commit, false);
  f.selection.set('points', [b]); f.calls.length = 0; f.panel.onchange({ target: input });
  assert.equal(f.calls[0][0], 'appearance'); assert.equal(f.calls[0][1].item, b); assert.equal(f.calls[0][3].commit, true);
  f.calls.length = 0; const construction = new Input({ property: 'construction' }, '', 'checkbox'); construction.checked = true;
  f.panel.onchange({ target: construction }); assert.deepEqual(f.calls, [['construction', b, true], 'properties', 'draw']); assert.equal(construction.checked, false);
});

test('interactive Panel shares element and multiple editing routes and blocks input, change and click when the owning Sketch is locked', () => {
  const f = fixture({ interactive: true }); f.state.ready = true; const a = f.point('P1'), b = f.point('P2');
  f.view.render({ kind: 'geometry', item: a }); f.calls.length = 0;
  const note = { id: 'AN1', type: 'text', sketchId: a.sketchId }; f.selection.set('annotations', [note]);
  f.panel.oninput({ target: new TextArea({ property: 'annotation-text' }, 'next\nline') });
  assert.equal(f.calls[0][0], 'annotation'); assert.equal(f.calls[0][1], note); assert.equal(f.calls[0][2], 'annotation-text'); assert.equal(f.calls[0][3], 'next\nline'); assert.equal(f.calls[0][4].commit, false);
  f.selection.set('annotations', []); f.selection.set('points', [a, b]); f.calls.length = 0;
  f.panel.onchange({ target: new Input({ bulkProperty: 'color' }, ' #abcdef ') });
  assert.equal(f.calls[0][0], 'multiple'); assert.equal(f.calls[0][1].items[0].item, a); assert.equal(f.calls[0][1].items[1].item, b); assert.equal(f.calls[0][3], '#abcdef');
  f.model.sketches.find(sketch => sketch.id === a.sketchId).locked = true; f.calls.length = 0;
  const input = new Input({ appearanceKey: 'color' }, '#123456'); f.panel.oninput({ target: input }); f.panel.onchange({ target: input });
  assert.equal(f.panel.onclick({ target: { closest() { throw Error('locked actions must short-circuit'); } } }), false); assert.deepEqual(f.calls, []);
});

test('interactive Panel uses late placement state, propagates action results and guards, and opens the existing shared palette', () => {
  const f = fixture({ interactive: true }); f.state.ready = true; const point = f.point('P1'); f.view.render({ kind: 'geometry', item: point }); f.calls.length = 0;
  f.model.blockDefinitions.push({ id: 'BD1' }); f.state.operation = { mode: 'block-place', blockPlacementDefinitionId: 'BD1' };
  f.panel.onchange({ target: new Input({ placementRotationMode: 'locked' }, '') }); assert.deepEqual(f.calls[0], ['placement-lock', true]); assert.equal(f.calls.at(-1), 'draw');
  const instance = { id: 'FI1', sketchId: point.sketchId }; f.state.operation = { freeInstancePlacement: instance }; f.calls.length = 0;
  const action = { closest: selector => selector === '[data-property-action]' ? { dataset: { propertyAction: 'instance-anchor' } } : null };
  assert.equal(f.panel.onclick({ target: action }), 'placement-result'); assert.deepEqual(f.calls, [['guard', instance], ['placement-edit', instance, 'origin']]);
  f.state.structureAllowed = false; f.calls.length = 0; assert.equal(f.panel.onclick({ target: action }), false); assert.deepEqual(f.calls, [['guard', instance]]);
  f.state.operation = {}; f.selection.set('points', [point]); f.calls.length = 0;
  const button = { closest: () => null }; f.panel.onclick({ target: { closest: selector => selector === '[data-appearance-palette-open]' ? button : null } });
  assert.deepEqual(f.calls, [['palette', button, 'properties']]);
});

test('Properties feature shares the real query, editing owners and View while preserving live selection, preview and commit', () => {
  const f = fixture({ interactive: true, sharedScene: true, sharedOwners: true, featureComposition: true });
  assert.deepEqual(f.calls, []); assert.equal(f.state.selectionReads || 0, 0); assert.equal(f.state.viewReads || 0, 0);
  assert.equal(f.composition.selection, f.propertySelection); f.state.ready = true;
  const a = f.point('P1'), b = f.point('P2', 11); f.selection.set('points',[a]); f.view.render(f.propertySelection.selectedDisplayTarget());
  f.calls.length = 0; f.panel.oninput({ target: new Input({ appearanceKey: 'color' }, '#135790') });
  assert.equal(a.appearance.color,'#135790'); assert.equal(f.calls.some(call => Array.isArray(call) && call[0] === 'history'),false);
  f.panel.onchange({ target: new Input({ appearanceKey: 'color' }, '#135790') });
  assert.equal(f.calls.filter(call => Array.isArray(call) && call[0] === 'history').length,1);
  f.selection.set('points',[b]); f.panel.onchange({ target: new Input({ appearanceKey: 'color' }, '#246801') });
  assert.equal(b.appearance.color,'#246801'); assert.equal(a.appearance.color,'#135790'); assert.equal(f.state.scope.points[1],b);
  f.model.sketches.find(sketch => sketch.id === b.sketchId).locked = true; f.calls.length = 0;
  f.panel.onchange({ target: new Input({ appearanceKey: 'color' }, '#ff0000') });
  assert.equal(b.appearance.color,'#246801'); assert.deepEqual(f.calls,[]);
});

test('Properties feature keeps selection operation and presentation operation distinct and forwards action results', () => {
  const f = fixture({ interactive: true, sharedScene: true, sharedOwners: true, featureComposition: true }); f.state.ready = true;
  const definition = { ...w.DocumentState.create(), id: 'BD1', name: 'Placed block' }; f.model.blockDefinitions.push(definition);
  f.state.selectionOperation = { mode: 'block-place', blockPlacementDefinitionId: definition.id };
  f.state.operation = { mode: 'block-place', blockPlacementEnabledSketchIds: [f.model.activeSketchId], blockPlacementRotationLocked: true };
  const target = f.propertySelection.selectedDisplayTarget(); assert.equal(target.item,definition); f.view.render(target);
  assert.match(f.panel.innerHTML,/data-placement-rotation-mode/); assert.ok(f.state.selectionReads > 0); assert.ok(f.state.viewReads > 0);
  f.calls.length = 0; f.panel.onchange({ target: new Input({ placementRotationMode: 'locked' }, '') });
  assert.deepEqual(f.calls[0],['placement-lock',true]);
  const instance = { id: 'FI1', sketchId: f.model.activeSketchId }; f.state.selectionOperation = { freeInstancePlacement: instance }; f.state.operation = {};
  f.calls.length = 0; const action = { closest: selector => selector === '[data-property-action]' ? { dataset: { propertyAction: 'instance-anchor' } } : null };
  assert.equal(f.panel.onclick({ target: action }),'placement-result'); assert.equal(f.calls[1][1],instance);
});

function operationsFixture(){return fixture({interactive:true,sharedScene:true,sharedOwners:true,featureComposition:true,operationBindings:true});}
function actionEvent(action){return {target:{closest:selector=>selector==='[data-property-action]'?{dataset:{propertyAction:action}}:null}};}

test('Properties operation owners defer reads and retain distinct live selection and presentation snapshots',()=>{
  const f=operationsFixture();assert.deepEqual(f.calls,[]);assert.equal(f.state.operationReads,undefined);f.state.ready=true;
  const definition={...w.DocumentState.create(),id:'BD-new',name:'New block'};f.model.blockDefinitions.push(definition);
  f.state.operation={mode:'block-place',blockPlacementDefinitionId:definition.id,blockPlacementEnabledSketchIds:[f.model.activeSketchId],blockPlacementRotationLocked:true};
  const target=f.propertySelection.selectedDisplayTarget();assert.equal(target.item,definition);
  assert.deepEqual(f.state.operationReads.slice(0,4),['mode','instanceSourceEdit','freeInstancePlacement','blockPlacementDefinitionId']);
  f.state.operationReads=[];f.view.render(target);assert.match(f.panel.innerHTML,/data-placement-rotation-mode/);
  assert.deepEqual(f.state.operationReads.slice(0,5),['mode','freeInstancePlacement','instanceSourceEdit','blockPlacementEnabledSketchIds','blockPlacementRotationLocked']);
  const instance={id:'pending-instance',sketchId:f.model.activeSketchId};f.state.operation={freeInstancePlacement:instance};assert.equal(f.propertySelection.selectedDisplayTarget().item,instance);
  const source={id:'source-instance'};f.state.operation={mode:'instance-sources',instanceSourceEdit:{instance:source},freeInstancePlacement:instance};assert.equal(f.propertySelection.selectedDisplayTarget().item,source);
  const marker=new Error('operation read');f.state.operationFailure=marker;assert.throws(()=>f.propertySelection.selectedDisplayTarget(),error=>error===marker);assert.equal(f.state.operation.freeInstancePlacement,instance);
});

test('Properties editing view routes live command actions with original guards, receivers, results and exceptions',()=>{
  const f=operationsFixture();f.state.ready=true;const point=f.point('initial');f.selection.set('points',[point]);f.view.render(f.propertySelection.selectedDisplayTarget());
  const instance={id:'instance',sketchId:f.model.activeSketchId};f.state.operation={freeInstancePlacement:instance};f.calls.length=0;
  assert.equal(f.panel.onclick(actionEvent('instance-anchor')),'placement-edit-result');assert.equal(f.calls[0][0],'guard');assert.equal(f.calls[0][1],instance.sketchId);assert.equal(f.calls[0][2],'structure');assert.equal(f.calls[1][1],instance);assert.equal(f.calls[1][2],'origin');
  assert.equal(f.panel.onclick(actionEvent('instance-angle-dimension')),'angle-dimension-result');assert.equal(f.calls.at(-1)[1],instance);
  assert.equal(f.panel.onclick(actionEvent('instance-sources')),'source-edit-result');
  f.state.structureAllowed=false;f.calls.length=0;assert.equal(f.panel.onclick(actionEvent('instance-anchor')),false);assert.equal(f.calls.length,1);
  f.state.structureAllowed=true;const marker=new Error('command failed');f.state.actionFailure=marker;
  assert.throws(()=>f.panel.onclick(actionEvent('instance-angle-dimension')),error=>error===marker);assert.equal(f.state.operation.freeInstancePlacement,instance);f.state.actionFailure=null;
  f.state.operation={};f.selection.clear();const image={id:'image',sketchId:f.model.activeSketchId};f.selection.set('referenceImages',[image]);assert.equal(f.panel.onclick(actionEvent('reference-image-calibrate')),'image-calibrate-result');assert.equal(f.calls.at(-1)[1],image);
  f.selection.clear();const hatch={id:'hatch',sketchId:f.model.activeSketchId};f.selection.set('hatches',[hatch]);assert.equal(f.panel.onclick(actionEvent('hatch-repair')),'hatch-repair-result');assert.equal(f.calls.at(-1)[1],hatch);
});

test('Properties editing view retains Block changes and dimension property callback arguments through the real Controller',()=>{
  const f=operationsFixture();f.state.ready=true;const point=f.point('initial');f.selection.set('points',[point]);f.view.render(f.propertySelection.selectedDisplayTarget());f.selection.clear();
  const block={id:'block',definitionId:'BD1',sketchId:f.model.activeSketchId};f.selection.set('blockInstances',[block]);f.calls.length=0;
  f.panel.onchange({target:new Input({blockRotationMode:'locked'},'')});assert.equal(f.calls[0][0],'block-lock');assert.equal(f.calls[0][1],block);assert.equal(f.calls[0][2],true);
  const input=new Input({blockSketchId:'S1'},'');input.closest=()=>({querySelectorAll:()=>[{dataset:{blockSketchId:'S1'}}]});f.panel.onchange({target:input});assert.equal(f.calls.at(-1)[0],'block-sketches');assert.equal(f.calls.at(-1)[1],block);assert.deepEqual(Array.from(f.calls.at(-1)[2]),['S1']);
  f.panel.onchange({target:new Input({property:'block-orthogonal-rotation'},'90')});assert.equal(f.calls.at(-1)[0],'block-rotation');assert.equal(f.calls.at(-1)[2],Math.PI/2);
  f.selection.clear();const constraint=new w.GeometrySolver.DistanceConstraint(point,f.point('P2',12),10);constraint.dimension={};f.selection.set('dimensionConstraint',constraint);f.calls.length=0;
  f.panel.onchange({target:new Input({property:'constraint-expression'},'=2+8')});assert.equal(f.calls[0][0],'dimension-property');assert.equal(f.calls[0][1],constraint);assert.deepEqual(f.calls[0].slice(2),['constraint-expression','=2+8']);assert.deepEqual(f.calls.slice(1),['ui','draw']);
});

function viewOwners(options) {
  const { snappedBlockRotation, hatchRegionErrorText, geometryInstanceTypeLabel, installExpressionInputHighlights, ...rest } = options;
  return { ...rest, layout: Object.freeze({ snappedBlockRotation }), feedback: Object.freeze({ hatchRegionErrorText, geometryInstanceTypeLabel }),
    parameterEditor: Object.freeze({ installExpressionInputHighlights }) };
}

function workspaceFixture(composed, onSelectionReady, probe) {
  const f = operationsFixture(), { viewOptions: v, editingOptions: e, operations } = f;
  const readServices = { ...f.services, hatches: { resolvedHatchBoundary: v.resolvedHatchBoundary } };
  const current = () => { assert.equal(f.state.ready, true); f.state.scopeReads = (f.state.scopeReads || 0) + 1; return f.state.scope; };
  const documentWorkspace = { document: f.model, workspace: { current }, sketches: f.sketchContext, parameters: v.parameterNamespace };
  const interaction = { selection: f.selection, lifecycle: operations.lifecycle,
    access: { ...f.editingActors.access, guardSelectionEdit: e.guardSelectionEdit } };
  const presentation = { settings: e.applicationSettings, constraintFeedback: v.constraintFeedback, setHint: v.setHint,
    updateUI: e.updateUI, updatePropertiesUI: e.updatePropertiesUI, draw: e.draw };
  const projection = { guardSketchProjectionShapeEdit: e.guardSketchProjectionShapeEdit,
    queries: { sketchProjectionConstraintForTarget: v.sketchProjectionConstraintForTarget } };
  const projectionEditing = { synchronizeSketchProjectionMetadata: e.synchronizeSketchProjectionMetadata };
  const annotationFeature = { materialize: e.materializeAnchor, command: { addLeader: item => { f.calls.push(['leader', item]); return 'leader-result'; } } };
  const inputs = { document: f.document, documentWorkspace, readServices, interaction, presentation,
    operations: { sources: operations.sources, placement: operations.placement, blocks: operations.blocks } };
  const owner = (composed === 'owned' || composed === 'presentation' || composed === 'browser') ? w.PropertiesDisplay.prepare() : null;
  if (owner && probe) probe.owner = owner;
  if (owner) probe?.beforeWorkspace?.(owner, f);
  const composition = owner ? owner.createForWorkspace(inputs) : composed ? w.PropertiesDisplay.createForWorkspace(inputs) : w.PropertiesDisplay.createFeature({
    document: f.document, documentModel: f.model, currentScope: current, canvasSelection: f.selection,
    readServices, sketchContext: f.sketchContext, hatchAppearanceForDisplay: w.HatchData.hatchAppearanceForDisplay, operations });
  if (onSelectionReady) onSelectionReady(composition.selection, f);
  const editingInputs = { editingScope: { get current() { assert.equal(f.state.ready, true); return f.state.appearanceScope || f.state.scope; } },
    viewport: e.viewport, checkpoint: e.checkpoint, parameters: e.parameterStabilization, projection, projectionEditing, annotationFeature,
    isGeometryMode: e.isGeometryMode, toggleSketchVisibility: e.toggleSketchVisibility, recordHistory: e.recordHistory, escapeHtml };
  const viewInputs = { analysis: { statusOf: v.constraintStatusOf }, selectionHighlight: { constraintDefiningGeometryEntries: v.constraintDefiningGeometryEntries },
    snappedBlockRotation: v.snappedBlockRotation, hatchRegionErrorText: v.hatchRegionErrorText, geometryInstanceTypeLabel: v.geometryInstanceTypeLabel,
    installExpressionInputHighlights: v.installExpressionInputHighlights, HTMLTextAreaElement: TextArea, HTMLInputElement: Input,
    changeFreeInstanceProperty: v.changeFreeInstanceProperty, commitAnnotationParameterEdit: v.commitAnnotationParameterEdit,
    ...f.editingActors };
  const originals = new Map();
  if (probe) {
    Object.assign(probe, { order: [], results: {}, inputs: {}, scene: f });
    for (const name of ['PropertyEditingFeature', 'AppearanceUI', 'PropertiesController', 'PropertyRows', 'PropertyPresentation', 'PropertiesContent', 'PropertiesView']) {
      const original = w[name]; originals.set(name, original);
      w[name] = { ...original, create(input) { probe.order.push(name); probe.inputs[name] = input;
        if (probe.failure === name) throw probe.error; return probe.results[name] = original.create(input); } };
    }
  }
  let editor, view;
  function readViewOptions() {
    'use strict'; assert.equal(this, undefined);
    if (probe) { probe.viewOptionsReads = (probe.viewOptionsReads || 0) + 1; probe.viewOptionsOrder = probe.order.slice();
      if (probe.failure === 'viewOptions') throw probe.error; }
    return viewInputs;
  }
  try {
    if (composed === 'browser') {
      delete viewInputs.HTMLTextAreaElement; delete viewInputs.HTMLInputElement;
      Object.defineProperty(f.document, 'defaultView', { get() {
        if (probe) { probe.browserReads = (probe.browserReads || 0) + 1; probe.browserOrder = probe.order.slice(); if (probe.failure === 'browserWindow') throw probe.error; }
        return { HTMLTextAreaElement: TextArea, HTMLInputElement: Input };
      } });
      probe?.configureBrowserOptions?.(viewInputs);
      editor = composition.createEditingWithViewForBrowser(editingInputs, () => viewOwners(readViewOptions())); view = editor.view;
    }
    else if (composed === 'presentation') { editor = composition.createEditingWithViewForPresentation(editingInputs, () => viewOwners(readViewOptions())); view = editor.view; }
    else if (composed === 'combined' || composed === 'owned') { editor = composition.createEditingWithViewForWorkspace(editingInputs, readViewOptions); view = editor.view; }
    else {
      editor = composed ? composition.createEditingForWorkspace(editingInputs) : composition.createEditing(e);
      view = composed ? editor.createViewForWorkspace(readViewOptions()) : editor.createViewForEditing({ ...v, ...f.editingActors,
        constraintGeometryId: w.GeometryObjects.geometryIdForItem, resolvedHatchBoundary: readServices.hatches.resolvedHatchBoundary,
        annotationCommand: annotationFeature.command });
    }
  } finally { for (const [name, original] of originals) w[name] = original; }
  assert.deepEqual(f.calls, []); assert.equal(f.state.operationReads, undefined); assert.equal(f.state.scopeReads, undefined);
  return { ...f, view, editor, composition, owner, workspaceInputs: inputs, editingInputs, viewInputs, readViewOptions, propertySelection: composition.selection,
    snapshot() { return JSON.parse(JSON.stringify({ calls: f.calls, model: f.model, html: f.panel.innerHTML,
      operationReads: f.state.operationReads, scopeReads: f.state.scopeReads })); } };
}

test('Properties workspace stages stay cold and preserve distinct selection and presentation read order and live scope', () => {
  const run = composed => {
    const f = workspaceFixture(composed); assert.ok(Object.isFrozen(f.composition)); assert.ok(Object.isFrozen(f.editor));
    f.state.ready = true;
    const definition = { ...w.DocumentState.create(), id: 'BD1', name: 'Block' }; f.model.blockDefinitions.push(definition);
    f.state.operation = { mode: 'block-place', blockPlacementDefinitionId: definition.id, blockPlacementEnabledSketchIds: ['S1'], blockPlacementRotationLocked: true };
    const target = f.propertySelection.selectedDisplayTarget(); assert.equal(target.item, definition);
    assert.deepEqual(f.state.operationReads.slice(0, 4), ['mode', 'instanceSourceEdit', 'freeInstancePlacement', 'blockPlacementDefinitionId']);
    f.state.operationReads = []; f.view.render(target);
    assert.deepEqual(f.state.operationReads.slice(0, 5), ['mode', 'freeInstancePlacement', 'instanceSourceEdit', 'blockPlacementEnabledSketchIds', 'blockPlacementRotationLocked']);
    f.state.operation = {}; f.state.scope = w.DocumentState.create();
    const point = f.point('replacement'); f.selection.set('points', [point]); f.view.render(f.propertySelection.selectedDisplayTarget());
    assert.equal(f.propertySelection.selectedDisplayTarget().item, point); return f.snapshot();
  };
  const legacy = run(false); assert.deepEqual(run(true), legacy); assert.deepEqual(run('combined'), legacy); assert.deepEqual(run('presentation'), legacy); assert.deepEqual(run('browser'), legacy);
});

test('Properties workspace stages preserve actual appearance edits, locks and selection identity', () => {
  const run = composed => {
    const f = workspaceFixture(composed); f.state.ready = true;
    const point = f.point('P1'); f.selection.set('points', [point]); f.view.render(f.propertySelection.selectedDisplayTarget());
    f.panel.onchange({ target: new Input({ appearanceKey: 'color' }, '#123456') });
    assert.equal(point.appearance.color, '#123456'); assert.equal(f.selection.points[0], point);
    f.model.sketches.find(s => s.id === point.sketchId).locked = true;
    const target = f.propertySelection.selectedDisplayTarget(); assert.equal(target.readOnly, true);
    f.view.render(target); const before = f.calls.length;
    f.panel.onchange({ target: new Input({ appearanceKey: 'color' }, '#abcdef') });
    assert.equal(point.appearance.color, '#123456'); assert.equal(f.calls.length, before); return f.snapshot();
  };
  const legacy = run(false); assert.deepEqual(run(true), legacy); assert.deepEqual(run('combined'), legacy); assert.deepEqual(run('presentation'), legacy); assert.deepEqual(run('browser'), legacy);
});

test('Properties workspace connection keeps guarded actions, member receivers, returns and partially rendered failures', () => {
  const run = composed => {
    const f = workspaceFixture(composed); f.state.ready = true;
    const point = f.point('P1'); f.selection.set('points', [point]);
    const displayTarget = f.propertySelection.selectedDisplayTarget(); f.view.render(displayTarget);
    const instance = { id: 'GI1', sketchId: point.sketchId }; f.state.operation = { freeInstancePlacement: instance };
    const instanceTarget = f.propertySelection.selectedDisplayTarget();
    assert.equal(f.panel.onclick(actionEvent('instance-angle-dimension')), 'angle-dimension-result');
    f.state.structureAllowed = false; assert.equal(f.panel.onclick(actionEvent('instance-anchor')), false); f.state.structureAllowed = true;
    const marker = new Error('same action failure'); f.state.actionFailure = marker;
    assert.throws(() => f.panel.onclick(actionEvent('instance-angle-dimension')), error => error === marker); f.state.actionFailure = null;
    f.state.operationFailure = marker;
    assert.throws(() => f.view.render(instanceTarget), error => error === marker); f.state.operationFailure = null;
    assert.equal(f.state.operation.freeInstancePlacement, instance);
    f.state.operation = {}; f.selection.clear();
    const block = { id: 'BI1', definitionId: 'BD1', sketchId: point.sketchId }; f.selection.set('blockInstances', [block]);
    f.panel.onchange({ target: new Input({ blockRotationMode: 'locked' }, '') });
    assert.equal(f.calls.at(-1)[0], 'block-lock'); assert.equal(f.calls.at(-1)[1], block);
    f.selection.clear(); const dimension = new w.GeometrySolver.DistanceConstraint(point, f.point('P2', 12), 10);
    dimension.dimension = {}; f.selection.set('dimensionConstraint', dimension);
    f.panel.onchange({ target: new Input({ property: 'constraint-expression' }, '=2+8') });
    assert.equal(f.calls.at(-3)[0], 'dimension-property'); assert.equal(f.calls.at(-3)[1], dimension);
    return f.snapshot();
  };
  const legacy = run(false); assert.deepEqual(run(true), legacy); assert.deepEqual(run('combined'), legacy); assert.deepEqual(run('presentation'), legacy); assert.deepEqual(run('browser'), legacy);
});

test('Properties selection capabilities feed a real Toolbar before later workspace editing and View creation', () => {
  const runs = [];
  for (const direct of [false, true]) {
    const events = []; let query, point;
    const f = workspaceFixture(true, (selection, scene) => {
      query = selection; assert.equal(Object.isFrozen(query), true); assert.equal(scene.state.ready, false);
      assert.equal(scene.state.operationReads, undefined); assert.equal(scene.panel.innerHTML, '');
      const callbacks = direct ? { selectedVisibilityTargets: query.visibilityTargets, selectionVisibilityIsHidden: query.visibilityIsHidden }
        : { selectedVisibilityTargets() { return query.visibilityTargets(); }, selectionVisibilityIsHidden(targets) { return query.visibilityIsHidden(targets); } };
      const button = { classList: { toggle(key, value) { events.push(['class', key, value]); } }, setAttribute(key, value) { events.push(['attribute', key, value]); } };
      const toolbar = w.ToolbarView.create({ document: { getElementById: id => id === 'selectionVisibilityBtn' ? button : null },
        isGeometryMode: () => true, constructionToggleState: () => ({ active: false }), readInteraction: () => ({ mode: 'select' }),
        updateHistoryButtons() {}, canEditTarget: () => true, syncFlyouts() {}, updateCursor() {}, ...callbacks });
      assert.deepEqual(events, []); scene.state.ready = true; point = scene.point('P1'); scene.selection.set('points', [point]);
      for (const visible of [true, false]) {
        point.appearance = { visible }; toolbar.update(); assert.equal(button.disabled, false);
        assert.equal(events.at(-1)[2], String(!visible));
        const target = direct ? query.selectedDisplayTarget.call({ unrelated: true }) : query.selectedDisplayTarget();
        assert.equal(target.item, point); assert.equal(target.kind, 'geometry');
      }
      scene.state.ready = false; delete scene.state.operationReads; delete scene.state.scopeReads; scene.calls.length = 0;
    });
    assert.equal(f.composition.selection, query); f.state.ready = true;
    assert.equal(query.visibilityTargets()[0].item, point); f.view.render(query.selectedDisplayTarget());
    runs.push({ events, snapshot: f.snapshot() });
  }
  assert.deepEqual(runs[1], runs[0]);
});

test('direct Properties query functions retain live operations and original failures before and after later stages', () => {
  const runs = [];
  for (const direct of [false, true]) {
    let selectedDisplayTarget, query;
    const f = workspaceFixture(true, (selection, scene) => {
      query = selection; selectedDisplayTarget = direct ? query.selectedDisplayTarget : () => query.selectedDisplayTarget();
      scene.state.ready = true;
      const instance = { id: 'FI1', sketchId: scene.sketchContext.activeSketchId() };
      scene.state.operation = { freeInstancePlacement: instance }; assert.equal(selectedDisplayTarget().item, instance);
      const marker = new Error('operation read'); scene.state.operationFailure = marker; scene.state.operationReads = [];
      assert.throws(() => selectedDisplayTarget(), error => error === marker); assert.deepEqual(scene.state.operationReads, ['mode']);
      scene.state.operationFailure = null; scene.state.operation = {}; scene.state.ready = false;
      delete scene.state.operationReads; delete scene.state.scopeReads; scene.calls.length = 0;
    });
    f.state.ready = true; const point = f.point('new selection'); f.selection.set('points', [point]);
    assert.equal(selectedDisplayTarget().item, point); assert.equal(f.composition.selection.selectedDisplayTarget, query.selectedDisplayTarget);
    runs.push(f.snapshot());
  }
  assert.deepEqual(runs[1], runs[0]);
});

test('combined Properties construction returns the real editing, Appearance UI and View in the same constructor order', () => {
  const expected = ['PropertyEditingFeature', 'AppearanceUI', 'PropertiesController', 'PropertyRows', 'PropertyPresentation', 'PropertiesContent', 'PropertiesView'];
  for (const composed of [true, 'combined', 'owned', 'presentation', 'browser']) {
    const probe = {}, f = workspaceFixture(composed, undefined, probe);
    assert.deepEqual(probe.order, expected); assert.deepEqual(f.calls, []); assert.equal(f.state.ready, false);
    assert.equal(probe.viewOptionsReads, 1); assert.deepEqual(probe.viewOptionsOrder, expected.slice(0, 2));
    assert.equal(f.editor.editing, probe.results.PropertyEditingFeature); assert.equal(f.editor.appearanceUI, probe.results.AppearanceUI);
    assert.equal(f.view, probe.results.PropertiesView); assert.equal(probe.inputs.AppearanceUI.appearanceEditing, f.editor.editing.appearanceEditing);
    assert.equal(probe.inputs.PropertiesController.selectedPropertiesTarget, f.composition.selection.selectedDisplayTarget);
    if (composed === 'combined' || composed === 'owned' || composed === 'presentation' || composed === 'browser') { assert.ok(Object.isFrozen(f.editor)); assert.deepEqual(Object.keys(f.editor), ['editing', 'appearanceUI', 'view']); }
    f.state.ready = true; const point = f.point('P1'); f.selection.set('points', [point]);
    assert.equal(f.composition.selection.selectedDisplayTarget().item, point); f.view.render(f.composition.selection.selectedDisplayTarget());
    assert.ok(f.panel.innerHTML.length > 0); assert.equal(f.selection.points[0], point);
  }
});

test('combined Properties construction stops at the same failing stage without model, DOM or operation reads', () => {
  const expected = ['PropertyEditingFeature', 'AppearanceUI', 'PropertiesController', 'PropertyRows', 'PropertyPresentation', 'PropertiesContent', 'PropertiesView'];
  for (const composed of [true, 'combined', 'owned', 'presentation', 'browser']) for (const [index, failure] of [...expected, 'viewOptions'].entries()) {
    const error = new Error(failure), probe = { failure, error };
    assert.throws(() => workspaceFixture(composed, undefined, probe), value => value === error);
    assert.deepEqual(probe.order, expected.slice(0, failure === 'viewOptions' ? 2 : index + 1)); assert.deepEqual(probe.scene.calls, []);
    if (failure === 'viewOptions') { assert.equal(probe.viewOptionsReads, 1); assert.deepEqual(probe.viewOptionsOrder, expected.slice(0, 2)); }
    assert.equal(probe.scene.state.ready, false); assert.equal(probe.scene.state.operationReads, undefined); assert.equal(probe.scene.state.scopeReads, undefined);
    assert.equal(probe.scene.model.points.length, 0); assert.equal(probe.scene.panel.innerHTML, ''); assert.equal(probe.scene.selection.hasSelection(), false);
    assert.equal(Object.hasOwn(w, '__jot2dTest'), false);
    if (composed === 'owned' || composed === 'presentation' || composed === 'browser') assertPropertiesPortsUninitialized(probe.owner);
  }
});

function assertPropertiesPortsUninitialized(owner) {
  for (const [operation, binding] of [['render', 'propertiesView'], ['readAppearance', 'appearanceEditing'], ['toggleSelectedVisibility', 'selectionVisibilityCommand']]) {
    assert.throws(owner[operation], { name: 'ReferenceError', message: `Cannot access '${binding}' before initialization` });
  }
}

test('prepared Properties keeps native components and the original method, target, receiver, argument and failure boundaries', () => {
  const original = w.PropertiesDisplay, events = [], result = {}, marker = new Error('properties failed'), inputs = {}; let failure;
  const appearanceEditing = Object.freeze({}), target = {};
  const visibility = Object.freeze({ toggle() { assert.equal(this, visibility); assert.equal(arguments.length, 0); events.push('toggle'); if (failure === 'toggle') throw marker; return result; } });
  const view = Object.freeze(Object.defineProperty({}, 'render', { enumerable: true, get() {
    assert.equal(this, view); events.push('method'); if (failure === 'method') throw marker;
    return function (value) { 'use strict'; assert.equal(this, view); assert.equal(arguments.length, 1); assert.equal(value, target);
      events.push('render'); if (failure === 'render') throw marker; return result; };
  } }));
  const selectedDisplayTarget = function () { 'use strict'; assert.equal(this, undefined); assert.equal(arguments.length, 0);
    events.push('target'); if (failure === 'target') throw marker; return target; };
  const component = Object.freeze({ editing: Object.freeze({ appearanceEditing, visibility }), appearanceUI: Object.freeze({}), view });
  let args;
  const native = Object.freeze({ selection: Object.freeze({ selectedDisplayTarget }), other: () => {},
    createEditingWithViewForWorkspace: function (options, read) { 'use strict'; assert.equal(this, undefined); args = [...arguments]; read(); return component; } });
  let creates = 0;
  w.PropertiesDisplay = Object.freeze({ ...original, createForWorkspace(options) { assert.equal(this, w.PropertiesDisplay); assert.equal(arguments.length, 1); assert.equal(options, inputs); creates++; return native; } });
  try {
    const owner = w.PropertiesDisplay.prepare(); assert.equal(creates, 0); assertPropertiesPortsUninitialized(owner);
    const workspace = owner.createForWorkspace(inputs); assert.equal(creates, 1); assert.equal(workspace.selection, native.selection); assert.equal(workspace.other, native.other);
    assert.equal(workspace.createEditingWithViewForWorkspace.length, 2); assertPropertiesPortsUninitialized(owner);
    const options = {}, read = () => assertPropertiesPortsUninitialized(owner), extra = {};
    assert.equal(workspace.createEditingWithViewForWorkspace(options, read, extra), component); assert.deepEqual(args, [options, read, extra]);
    assert.equal(owner.readAppearance('ignored'), appearanceEditing); assert.equal(owner.render('ignored'), result);
    assert.deepEqual(events, ['method', 'target', 'render']); events.length = 0;
    assert.equal(owner.toggleSelectedVisibility('ignored'), result); assert.deepEqual(events, ['toggle']);
    for (const name of ['render', 'readAppearance']) { assert.equal(owner[name].length, 0); assert.equal(Object.hasOwn(owner[name], 'prototype'), false); }
    assert.equal(owner.render.name, 'renderProperties'); assert.equal(owner.readAppearance.name, 'readAppearance');
    for (const stage of ['method', 'target', 'render']) {
      failure = stage; events.length = 0; assert.throws(owner.render, error => error === marker);
      assert.deepEqual(events, ['method', 'target', 'render'].slice(0, ['method', 'target', 'render'].indexOf(stage) + 1));
    }
    failure = 'toggle'; assert.throws(owner.toggleSelectedVisibility, error => error === marker);
  } finally { w.PropertiesDisplay = original; }
});

test('prepared Properties stays cold until the full View is ready and preserves real rendering, appearance, visibility and locked input', () => {
  const snapshots = [];
  for (const owned of [false, true, 'presentation']) {
    const probe = { beforeWorkspace: assertPropertiesPortsUninitialized, beforeEditing: assertPropertiesPortsUninitialized, readViewOptions: assertPropertiesPortsUninitialized };
    const f = workspaceFixture(owned === 'presentation' ? 'presentation' : owned ? 'owned' : 'combined', undefined, probe);
    const selectedPropertiesTarget = f.propertySelection.selectedDisplayTarget;
    const render = owned ? f.owner.render : () => f.view.render(selectedPropertiesTarget());
    const appearance = owned ? f.owner.readAppearance : () => f.editor.editing.appearanceEditing;
    const toggle = owned ? f.owner.toggleSelectedVisibility : () => f.editor.editing.visibility.toggle();
    assert.deepEqual(f.calls, []); assert.equal(f.state.operationReads, undefined); assert.equal(appearance(), f.editor.editing.appearanceEditing);
    assert.equal(f.editor.editing, probe.results.PropertyEditingFeature); assert.equal(f.editor.appearanceUI, probe.results.AppearanceUI); assert.equal(f.view, probe.results.PropertiesView);
    f.state.ready = true; const point = f.point('P1'); f.selection.set('points', [point]); render();
    f.panel.onchange({ target: new Input({ appearanceKey: 'color' }, '#123456') }); assert.equal(point.appearance.color, '#123456');
    toggle(); assert.equal(point.appearance.visible, false); render(); toggle(); assert.equal(point.appearance.visible, true);
    f.model.sketches.find(s => s.id === point.sketchId).locked = true; render();
    f.panel.onchange({ target: new Input({ appearanceKey: 'color' }, '#abcdef') }); assert.equal(point.appearance.color, '#123456');
    assert.equal(f.selection.points[0], point); snapshots.push(f.snapshot());
  }
  assert.deepEqual(snapshots[1], snapshots[0]); assert.deepEqual(snapshots[2], snapshots[0]);
});

test('prepared Properties retains the View and its producing selection through workspace replacement and failed View generation', () => {
  const original = w.PropertiesDisplay, marker = new Error('new View failed'); let current, fail = false;
  const make = id => {
    const appearanceEditing = Object.freeze({ id }), visibility = Object.freeze({ toggle: () => 'toggle-' + id });
    const selectedDisplayTarget = function () { 'use strict'; assert.equal(this, undefined); return id; };
    const view = Object.freeze({ render(target) { assert.equal(this, view); assert.equal(target, id); return 'view-' + id; } });
    const result = Object.freeze({ editing: Object.freeze({ appearanceEditing, visibility }), appearanceUI: Object.freeze({}), view });
    return Object.freeze({ selection: Object.freeze({ selectedDisplayTarget }), createEditingWithViewForWorkspace() { if (fail) throw marker; return result; } });
  };
  const a = make('A'), b = make('B'); w.PropertiesDisplay = Object.freeze({ ...original, createForWorkspace() { return current; } });
  try {
    const owner = w.PropertiesDisplay.prepare(); current = a; owner.createForWorkspace({}).createEditingWithViewForWorkspace({}, () => ({}));
    assert.equal(owner.readAppearance().id, 'A'); current = b; const pending = owner.createForWorkspace({});
    current = a; owner.createForWorkspace({}); assert.equal(owner.render(), 'view-A');
    fail = true; assert.throws(() => pending.createEditingWithViewForWorkspace({}, () => ({})), error => error === marker);
    assert.equal(owner.render(), 'view-A'); assert.equal(owner.toggleSelectedVisibility(), 'toggle-A');
    fail = false; pending.createEditingWithViewForWorkspace({}, () => ({}));
    assert.equal(owner.render(), 'view-B'); assert.equal(owner.readAppearance().id, 'B'); assert.equal(owner.toggleSelectedVisibility(), 'toggle-B');
    const other = w.PropertiesDisplay.prepare(); assertPropertiesPortsUninitialized(other); current = a;
    other.createForWorkspace({}).createEditingWithViewForWorkspace({}, () => ({})); assert.equal(other.render(), 'view-A'); assert.equal(owner.render(), 'view-B');
  } finally { w.PropertiesDisplay = original; }
});


test('Properties presentation input retains the producing View and Appearance after owner-field and View construction failures', () => {
  for (const failure of ['layout', 'view']) {
    const runs = [];
    for (const mode of ['owned', 'presentation']) {
      const f = workspaceFixture(mode), original = w.PropertiesView, marker = new Error('view input failed');
      const appearance = f.owner.readAppearance(); f.state.ready = true;
      const point = f.point('P1'); f.selection.set('points', [point]); f.owner.render(); f.calls.length = 0;
      try {
        if (failure === 'view') w.PropertiesView = { ...original, create() { throw marker; } };
        if (mode === 'presentation') {
          const options = viewOwners(f.viewInputs);
          if (failure === 'layout') options.layout = Object.freeze(Object.defineProperty({}, 'snappedBlockRotation', { get() { throw marker; } }));
          assert.throws(() => f.composition.createEditingWithViewForPresentation(f.editingInputs, () => options), error => error === marker);
        } else assert.throws(() => f.composition.createEditingWithViewForWorkspace(f.editingInputs, () => {
          if (failure === 'layout') throw marker; return f.viewInputs;
        }), error => error === marker);
      } finally { w.PropertiesView = original; }
      assert.equal(f.owner.readAppearance(), appearance); assert.equal(f.propertySelection.selectedDisplayTarget().item, point);
      f.owner.render(); assert.equal(f.selection.points[0], point); runs.push(f.snapshot());
    }
    assert.deepEqual(runs[1], runs[0], failure);
  }
});

test('browser Properties obtains document input types after editing, preserves explicit undefined or null types and retains completed owners after lookup failure', () => {
  const probe = {}, f = workspaceFixture('browser', undefined, probe);
  assert.equal(probe.browserReads, 2); assert.deepEqual(probe.browserOrder, ['PropertyEditingFeature', 'AppearanceUI']);
  assert.equal(probe.inputs.PropertiesController.HTMLTextAreaElement, TextArea); assert.equal(probe.inputs.PropertiesController.HTMLInputElement, Input);
  const previous = f.owner.readAppearance(), marker = new Error('browser lookup'); probe.failure = 'browserWindow'; probe.error = marker;
  const pending = f.owner.createForWorkspace(f.workspaceInputs);
  assert.throws(() => pending.createEditingWithViewForBrowser(f.editingInputs, () => viewOwners(f.viewInputs)), error => error === marker);
  assert.equal(f.owner.readAppearance(), previous);
  const fresh = w.PropertiesDisplay.prepare().createForWorkspace(f.workspaceInputs);
  assert.throws(() => fresh.createEditingWithViewForBrowser(f.editingInputs, () => viewOwners(f.viewInputs)), error => error === marker);
  for (const value of [undefined, null]) {
    const explicit = { configureBrowserOptions(input) { input.HTMLTextAreaElement = value; input.HTMLInputElement = value; }, failure: 'browserWindow', error: marker };
    workspaceFixture('browser', undefined, explicit); assert.equal(explicit.browserReads, undefined);
    assert.equal(explicit.inputs.PropertiesController.HTMLTextAreaElement, value); assert.equal(explicit.inputs.PropertiesController.HTMLInputElement, value);
  }
});
