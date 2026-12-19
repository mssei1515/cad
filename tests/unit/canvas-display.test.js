const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const sandbox = { window: {} }; vm.createContext(sandbox);
for (const file of ['src/ui/number_display.js', 'src/ui/canvas_input_binding.js', 'src/rendering/viewport.js', 'src/ui/canvas_navigation.js', 'src/ui/canvas_zoom_control.js', 'src/rendering/canvas_surface.js', 'src/rendering/canvas_export.js', 'src/ui/canvas_workspace_layout.js', 'src/application/canvas/canvas_display.js', 'src/geometry/export_region.js', 'src/persistence/document_files.js', 'src/persistence/png_file.js', 'src/commands/png_export_command.js', 'src/application/png_export.js']) {
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
}
function fixture(fitVisibleGeometry = () => true, library = sandbox.window, buildWorkspace = (display, options) => display.createWorkspace(options)) {
  const calls = [], state = { ready: false, rect: { left: 0, top: 0, width: 200, height: 100 }, pending: false, dpr: 2, error: null, onDraw: null };
  const element = () => {
    const handlers = {};
    return { hidden: false, textContent: '', value: '', valueAsNumber: 100,
      addEventListener(name, handler) { handlers[name] = handler; }, removeEventListener(name) { delete handlers[name]; },
      emit(name, event = {}) { handlers[name]?.({ preventDefault() {}, stopPropagation() {}, ...event }); },
      focus() { calls.push('focus'); }, select() {}, checkValidity: () => true, reportValidity() {} };
  };
  const button = element(), input = element(), browser = element(), status = element();
  const ready = () => assert.equal(state.ready, true);
  const document = { getElementById(id) { calls.push(['element', id]); return id === 'statusZoom' ? button : id === 'statusZoomInput' ? input : id === 'statusCoordinates' ? status : null; }, querySelector: () => null };
  const canvas = { ...element(), width: 0, height: 0, getBoundingClientRect() { ready(); calls.push('rect'); return state.rect; }, classList: { add() {}, remove() {} }, setPointerCapture() {} };
  const ctx = { setTransform(...args) { ready(); calls.push(['transform', ...args]); } };
  const display = library.CanvasDisplay.create({ canvas, document, initialScale: 2, minZoom: 0.1, maxZoom: 20, minLength: 1e-6,
    draw: () => { ready(); calls.push('draw'); state.onDraw?.(); }, setHint: () => calls.push('hint'), fitVisibleGeometry,
    flushPointerMoves: () => { ready(); calls.push('flush'); if (state.error) throw state.error; }, syncDimensionValueInput: () => calls.push('input'),
  });
  assert.deepEqual(calls, [['element', 'statusZoom'], ['element', 'statusZoomInput']]); calls.length = 0;
  class Observer { constructor(callback) { ready(); state.resize = callback; calls.push('observer'); } observe(value) { assert.equal(value, canvas); calls.push('observe'); } disconnect() { calls.push('disconnect'); } }
  const workspace = buildWorkspace(display, { ctx, readPixelRatio: () => { ready(); return state.dpr; }, ResizeObserverClass: Observer,
    withGeometryReadCache: callback => { calls.push('cache'); return callback(); }, drawCanvas: () => { ready(); calls.push('content'); state.onContent?.(); },
    isValueInputPending: () => { calls.push('pending'); return state.pending; }, window: browser, updatePropertiesUI() {}, closeContextMenu: () => calls.push('close-menu'),
    applySketchTreeWidth: () => calls.push('tree'), applicationText: (_ja, en) => en, readLanguage: () => 'en',
  }, { state, calls, canvas, ctx, document });
  assert.deepEqual(calls, []); state.ready = true;
  const enter = percent => { button.emit('click'); input.valueAsNumber = percent; input.emit('keydown', { key: 'Enter' }); };
  return { display, workspace, state, calls, button, input, browser, canvas, ctx, enter, status, document };
}

function inputFixture() {
  const f = fixture(), events = [], state = { panel: null, png: null, suppressed: false };
  const pointer = Object.fromEntries(['down', 'move', 'finish', 'leave', 'doubleClick'].map(name => [name, (...args) => events.push([name, ...args])]));
  f.state.ready = false;
  const binding = f.workspace.createInputBinding({ pointer,
    readCommandPanel: () => { assert.equal(f.state.ready, true); return state.panel; },
    readPngExportCommand: () => { assert.equal(f.state.ready, true); return state.png; },
    blankCanvasGesture: { suppressNext: () => { state.suppressed = true; }, takeSuppression: () => { const value = state.suppressed; state.suppressed = false; return value; } },
    isBlankCommandPanelPoint: () => true,
    scheduler: { flush: () => { f.calls.push('flush'); if (f.state.error) throw f.state.error; }, schedule: event => binding.processMove(event) },
    profileCommit: work => { events.push(['profile']); return work(); },
  });
  assert.deepEqual(f.calls, []); assert.deepEqual(events, []); binding.bind(); assert.deepEqual(f.calls, []); f.state.ready = true;
  return { ...f, binding, events, routing: state };
}

test('workspace input shares viewport coordinates, navigation and late pending-input synchronization', () => {
  const f = inputFixture();
  f.canvas.emit('pointermove', { offsetX: 8, offsetY: 12, shiftKey: true });
  const world = f.display.viewport.screenToWorld({ x: 8, y: 12 });
  const format = sandbox.window.NumberDisplay.formatDisplayNumber;
  assert.equal(f.status.textContent, `X ${format(world.x, 3)} / Y ${format(world.y, 3)}`);
  assert.equal(f.events[0][0], 'move'); assert.equal(f.events[0][2].x, world.x); assert.equal(f.events[0][3], true);
  for (const pending of [false, true]) {
    f.state.pending = pending; f.calls.length = 0;
    const previousScale = f.display.viewport.scale;
    f.canvas.emit('wheel', { clientX: 8, clientY: 12, offsetX: 8, offsetY: 12, deltaY: -100, preventDefault: () => f.calls.push('prevent') });
    assert.ok(f.display.viewport.scale > previousScale);
    const zoomed = f.display.viewport.screenToWorld({ x: 8, y: 12 });
    assert.ok(Math.abs(zoomed.x - world.x) < 1e-12); assert.ok(Math.abs(zoomed.y - world.y) < 1e-12);
    assert.deepEqual(f.calls.filter(value => typeof value === 'string' && value !== 'rect'),
      ['prevent', 'flush', 'close-menu', 'hint', 'draw', 'pending', ...(pending ? ['input'] : [])]);
  }
  const before = f.display.viewport.snapshot(), failure = new Error('flush failed'); f.state.error = failure; f.calls.length = 0;
  assert.throws(() => f.canvas.emit('wheel', { preventDefault: () => f.calls.push('prevent') }), error => error === failure);
  assert.deepEqual(f.calls, ['prevent', 'flush']); assert.deepEqual(f.display.viewport.snapshot(), before);
});

test('workspace input combines native flush and profile boundaries with live panel and PNG routing', () => {
  const f = inputFixture();
  const event = { button: 0, clientX: 8, clientY: 12, offsetX: 8, offsetY: 12, preventDefault: () => f.events.push(['prevent']) };
  f.canvas.emit('pointerdown', event); assert.equal(f.calls[0], 'flush'); assert.equal(f.events[0][0], 'down');
  f.routing.panel = { active: true, canvasPress: () => true, canvasDoubleClick: () => f.events.push(['panel-double']) };
  f.events.length = 0; f.canvas.emit('pointerdown', event); assert.equal(f.routing.suppressed, true);
  f.canvas.emit('dblclick', event); assert.equal(f.routing.suppressed, false); assert.deepEqual(f.events.map(value => value[0]), ['prevent', 'prevent']);
  f.routing.panel = null; const picked = [];
  f.routing.png = { active: true, pick: point => picked.push(point) }; f.canvas.emit('pointerdown', event);
  assert.equal(picked[0].x, f.display.viewport.screenToWorld({ x: 8, y: 12 }).x);
  f.events.length = 0; f.canvas.emit('pointerup', event); assert.deepEqual(f.events, [['profile']]);
  f.routing.png = null; f.canvas.emit('pointercancel', event); assert.deepEqual(f.events.map(value => value[0]), ['profile', 'profile', 'finish']);
});

test('Canvas display preserves staged initialization and centered zoom through the same viewport and navigation', () => {
  const f = fixture(); assert.ok(Object.isFrozen(f.display)); assert.ok(Object.isFrozen(f.workspace));
  f.display.viewport.update({ x: 10, y: 20 }); f.calls.length = 0;
  f.enter(150);
  assert.equal(f.display.viewport.scale, 3); assert.equal(f.display.viewport.x, -35); assert.equal(f.display.viewport.y, 5);
  assert.deepEqual(f.calls.filter(call => typeof call === 'string' && call !== 'rect'), ['focus', 'flush', 'hint', 'draw', 'input', 'focus']);
  assert.equal(f.button.textContent, '150%'); assert.equal(f.input.hidden, true);
  assert.equal(f.display.navigation.setScale(4), true); f.display.zoomControl.sync(); assert.equal(f.button.textContent, '200%');
  assert.equal(f.workspace.surface.appearanceLineDash('dashed')[0], 2.5);
});

test('zoom rejection retains input and synchronization order while a flush error stops scale and redraw', () => {
  const f = fixture(); f.state.rect.width = 0; f.enter(200);
  assert.equal(f.display.viewport.scale, 2); assert.equal(f.input.hidden, false);
  assert.deepEqual(f.calls.filter(call => typeof call === 'string' && call !== 'rect'), ['focus', 'flush', 'input']);
  f.calls.length = 0; f.enter(NaN); assert.deepEqual(f.calls, ['focus']);
  f.state.rect.width = 200; const error = new Error('flush failed'); f.state.error = error; f.calls.length = 0;
  assert.throws(() => f.enter(200), value => value === error); assert.deepEqual(f.calls, ['focus', 'flush']); assert.equal(f.display.viewport.scale, 2);
});

test('surface observation starts explicitly and resize reads pending after draw while layout uses the same bitmap and viewport', () => {
  const f = fixture(); f.workspace.surface.start(); assert.deepEqual(f.calls, ['observer', 'observe']); f.calls.length = 0;
  f.state.onDraw = () => { f.state.pending = true; };
  f.state.resize([{ contentRect: { width: 200, height: 100 } }]);
  assert.equal(f.canvas.width, 400); assert.equal(f.canvas.height, 200); assert.equal(f.workspace.surface.dpr, 2);
  assert.deepEqual(f.calls.slice(1), ['draw', 'pending', 'input']);
  f.calls.length = 0; f.workspace.layout.resizeCanvas({ centerWorld: { x: 10, y: 15 } });
  assert.equal(f.display.viewport.x, 80); assert.equal(f.display.viewport.y, 20);
  assert.deepEqual(f.calls.slice(2), ['tree', 'draw', 'pending', 'input']);
  f.calls.length = 0; f.workspace.layout.bindWindow(); assert.deepEqual(f.calls, []);
  f.browser.emit('resize'); assert.equal(f.calls[0], 'close-menu');
  f.workspace.surface.dispose(); assert.equal(f.calls.at(-1), 'disconnect');
});

test('export uses the shared viewport and restores its frame before interactive bitmap and drawing', () => {
  const f = fixture(), renderer = f.workspace.exportRenderer; f.display.viewport.update({ x: 10, y: 20, scale: 4 });
  assert.equal(renderer.frame, null);
  f.state.onContent = () => { assert.deepEqual({ ...renderer.frame.region }, { x: 18, y: 32 }); assert.deepEqual({ ...renderer.frame.ratio }, { x: 2, y: 3 }); };
  renderer.render({ x: 2, y: 3, width: 10, height: 20 }, { x: 8, y: 12 });
  assert.deepEqual({ ...renderer.frame.worldBounds }, { x1: 2, y1: 3, x2: 12, y2: 23 }); assert.deepEqual(f.calls, ['cache', 'content']);
  f.calls.length = 0; f.state.onDraw = () => assert.equal(renderer.frame, null); renderer.restore();
  assert.equal(renderer.frame, null); assert.equal(f.canvas.width, 400); assert.equal(f.calls.at(-1), 'draw');
  assert.deepEqual({ ...f.display.viewport.snapshot() }, { x: 10, y: 20, scale: 4 });
});

const interactiveOrder = ['block-handles', 'dimensions', 'dimension-preview', 'annotations', 'annotation-preview', 'authoring',
  'block-placement', 'free-instance', 'offset', 'trim', 'snap', 'arc-handles', 'spline-handles', 'points', 'image-overlays', 'identity', 'selection-rect', 'export-overlay'];
function workspaceRenderingFixture(owned = false) {
  const f = fixture(), stages = [];
  f.state.ready = false;
  function stage(name) {
    assert.equal(f.state.ready, true); stages.push(name);
    if (f.state.failure === name) throw f.state.error;
  }
  for (const name of ['clearRect', 'save', 'translate', 'scale', 'restore', 'setLineDash']) {
    f.ctx[name] = (...args) => { assert.equal(f.state.ready, true); f.calls.push([name, ...args]); };
  }
  function owner(methods) {
    const api = {};
    for (const [method, name] of Object.entries(methods)) api[method] = function () { assert.equal(this, api); stage(name); };
    return api;
  }
  const options = { recordDraw: () => stage('record'),
    geometry: owner({ drawArcEndpointHandles: 'arc-handles', drawSplineEditHandles: 'spline-handles', drawPoints: 'points' }),
    dimensions: owner({ draw: 'dimensions' }), annotations: owner({ draw: 'annotations', drawPreview: 'annotation-preview' }),
    drawDimensionPreview: () => stage('dimension-preview'), authoringPreview: owner({ draw: 'authoring', drawTrimPreview: 'trim' }),
    placements: owner({ drawBlockPlacementPreview: 'block-placement', drawFreeInstancePreview: 'free-instance' }),
    offsetPreview: owner({ draw: 'offset' }), drawBlockInstanceHandles: () => stage('block-handles'), drawSnapMarker: () => stage('snap'),
    drawReferenceImages: () => stage('images'), drawHatches: () => stage('hatches'), drawDrawingStack: () => stage('stack'),
    drawReferenceImageOverlays: () => stage('image-overlays'), drawSketchIdentityLabel: () => stage('identity'),
    drawSelectionRect: () => stage('selection-rect'), drawExportOverlay: () => stage('export-overlay') };
  const prepared = sandbox.window.CanvasDisplay.prepareRendering();
  const build = options => Object.freeze({ frame: f.workspace.createRendering(options) });
  const bundle = owned ? prepared.createFrame(build, options) : build(options);
  const rendering = bundle.frame, drawFrame = owned ? prepared.drawCanvas : () => rendering.draw();
  assert.deepEqual(f.calls, []); assert.deepEqual(stages, []); assert.ok(Object.isFrozen(rendering));
  f.state.onContent = drawFrame; f.state.onDraw = drawFrame; f.state.ready = true;
  return { ...f, rendering, drawFrame, stages };
}

for (const owned of [false, true]) test(`Workspace rendering shares the live viewport, bitmap, zoom display and PNG frame without repeated infrastructure ports (${owned ? 'owned' : 'direct'})`, () => {
  const f = workspaceRenderingFixture(owned), other = workspaceRenderingFixture(owned);
  f.display.viewport.update({ x: 10, y: 20, scale: 4 });
  f.drawFrame(); assert.equal(f.button.textContent, '200%');
  assert.equal(f.canvas.width, 400); assert.equal(f.workspace.surface.dpr, 2);
  assert.deepEqual(f.stages, ['record', 'images', 'hatches', 'stack', ...interactiveOrder]);
  assert.equal(other.canvas.width, 0); assert.deepEqual(other.stages, []);
  f.stages.length = 0; f.calls.length = 0;
  f.workspace.exportRenderer.render({ x: 2, y: 3, width: 10, height: 20 }, { x: 8, y: 12 });
  assert.deepEqual(f.stages, ['images', 'hatches', 'stack', 'dimensions', 'annotations', 'points']);
  assert.ok(f.calls.some(c => c[0] === 'transform' && c[1] === 2 && c[4] === 3 && c[5] === -36 && c[6] === -96));
  assert.deepEqual({ ...f.display.viewport.snapshot() }, { x: 10, y: 20, scale: 4 });
  f.stages.length = 0; f.state.dpr = 3; f.workspace.exportRenderer.restore();
  assert.equal(f.workspace.exportRenderer.frame, null); assert.equal(f.canvas.width, 600);
  assert.deepEqual(f.stages, ['record', 'images', 'hatches', 'stack', ...interactiveOrder]);
});

for (const owned of [false, true]) test(`Workspace rendering retains export failure and restore boundaries on the same renderer (${owned ? 'owned' : 'direct'})`, () => {
  const f = workspaceRenderingFixture(owned), error = new Error('annotations failed');
  f.state.failure = 'annotations'; f.state.error = error;
  assert.throws(() => f.workspace.exportRenderer.render({ x: 0, y: 0, width: 10, height: 10 }, { x: 1, y: 1 }), value => value === error);
  assert.ok(f.workspace.exportRenderer.frame); assert.deepEqual(f.stages, ['images', 'hatches', 'stack', 'dimensions', 'annotations']);
  assert.equal(f.calls.some(c => c[0] === 'restore'), false);
  f.state.failure = null; f.stages.length = 0; f.workspace.exportRenderer.restore();
  assert.equal(f.workspace.exportRenderer.frame, null);
  assert.deepEqual(f.stages, ['record', 'images', 'hatches', 'stack', ...interactiveOrder]);
});

test('prepared Canvas rendering publishes only completed native renderers and preserves draw calls and failures', () => {
  const prepared = sandbox.window.CanvasDisplay.prepareRendering(), independent = sandbox.window.CanvasDisplay.prepareRendering();
  const unready = () => assert.throws(() => prepared.drawCanvas(), error => error.name === 'ReferenceError' && error.message === "Cannot access 'canvasFrameRenderer' before initialization");
  unready(); const marker = {}, input = {}, extra = {}, failure = new Error('frame'), drawFailure = new Error('draw');
  let reads = 0, drawReads = 0;
  const renderer = { get draw() { drawReads++; return function () { assert.equal(this, renderer); assert.equal(arguments.length, 0); return marker; }; } };
  const bundle = Object.freeze({ get frame() { reads++; unready(); return renderer; } });
  function factory() { 'use strict'; assert.equal(this, undefined); assert.deepEqual(Array.from(arguments), [input, extra]); unready(); return bundle; }
  assert.equal(prepared.createFrame(factory, input, extra), bundle); assert.equal(reads, 1); assert.equal(drawReads, 0);
  assert.equal(prepared.drawCanvas(input), marker); assert.equal(prepared.drawCanvas(), marker); assert.equal(drawReads, 2);
  assert.throws(() => independent.drawCanvas(), error => error.name === 'ReferenceError');
  assert.throws(() => prepared.createFrame(() => { throw failure; }), error => error === failure);
  assert.throws(() => prepared.createFrame(() => ({ get frame() { throw failure; } })), error => error === failure);
  assert.equal(prepared.drawCanvas(), marker); assert.equal(reads, 1);
  const failing = { draw() { assert.equal(this, failing); throw drawFailure; } };
  prepared.createFrame(() => ({ frame: failing })); assert.throws(() => prepared.drawCanvas(), error => error === drawFailure);
  for (const value of [undefined, null]) {
    prepared.createFrame(() => ({ frame: value }));
    assert.throws(() => prepared.drawCanvas(), error => error.name === 'TypeError');
  }
});

function renderingFixture() {
  const calls = [], state = { ready: false, failure: null, onStage: null, dpr: 2, overlay: null, override: undefined };
  const ready = () => assert.equal(state.ready, true, 'rendering construction must stay lazy');
  function stage(name) { ready(); calls.push(name); state.onStage?.(name); if (state.failure === name) throw state.error; }
  const ctx = Object.fromEntries(['setTransform', 'clearRect', 'save', 'translate', 'scale', 'restore', 'setLineDash'].map(name => [name, (...args) => { ready(); calls.push([name, ...args]); }]));
  const canvas = { width: 0, height: 0, getBoundingClientRect() { ready(); return { width: 100, height: 60 }; } }, viewport = { x: 10, y: 20, scale: 3 };
  const surface = sandbox.window.CanvasSurface.create({ canvas, ctx, viewport, readPixelRatio: () => state.dpr });
  function owner(methods) {
    const api = {};
    for (const [method, name] of Object.entries(methods)) api[method] = function () { assert.equal(this, api); stage(name); };
    return api;
  }
  const geometry = owner({ drawArcEndpointHandles: 'arc-handles', drawSplineEditHandles: 'spline-handles', drawPoints: 'points' });
  const annotations = owner({ draw: 'annotations', drawPreview: 'annotation-preview' });
  const png = sandbox.window.CanvasExport.createRenderer({ viewport, withGeometryReadCache: work => { stage('cache'); return work(); },
    drawCanvas: () => rendering.draw(), syncCanvasBitmapSize: surface.syncCanvasBitmapSize, draw: () => rendering.draw() });
  const hatchCalls = [];
  const rendering = sandbox.window.CanvasDisplay.createRendering({ canvas, ctx, viewport, surface, zoomControl: owner({ sync: 'zoom' }),
    readExportFrame: () => { ready(); return state.override === undefined ? png.frame : state.override; }, recordDraw: () => stage('record'),
    geometry, dimensions: owner({ draw: 'dimensions' }), drawDimensionPreview: () => stage('dimension-preview'), annotations,
    authoringPreview: owner({ draw: 'authoring', drawTrimPreview: 'trim' }), placements: owner({ drawBlockPlacementPreview: 'block-placement', drawFreeInstancePreview: 'free-instance' }),
    offsetPreview: owner({ draw: 'offset' }), drawBlockInstanceHandles: () => stage('block-handles'), drawSnapMarker: () => stage('snap'),
    drawReferenceImages: () => stage('images'), drawHatches: (items, options) => { hatchCalls.push([items, options]); stage('hatches'); }, drawDrawingStack: () => stage('stack'),
    drawReferenceImageOverlays: () => stage('image-overlays'), drawSketchIdentityLabel: () => stage('identity'), drawSelectionRect: () => stage('selection-rect'),
    drawExportOverlay: () => { stage('export-overlay'); state.overlay?.(ctx, viewport.scale); } });
  assert.deepEqual(calls, []); assert.equal(Object.isFrozen(rendering), true); state.ready = true;
  return { rendering, calls, state, viewport, surface, canvas, ctx, png, geometry, annotations, hatchCalls, stages: () => calls.filter(call => typeof call === 'string') };
}

test('rendering composition connects content and all interactive stages with current owners and overlay', () => {
  const f = renderingFixture(); f.rendering.draw();
  assert.deepEqual(f.stages(), ['zoom', 'record', 'images', 'hatches', 'stack', ...interactiveOrder]);
  assert.equal(f.hatchCalls[0][0].length, 0); assert.equal(f.hatchCalls[0][1].includePreview, true);
  assert.equal(f.canvas.width, 200); assert.equal(f.canvas.height, 120);
  f.calls.length = 0; f.viewport.scale = 5; f.state.dpr = 3; f.surface.syncCanvasBitmapSize();
  f.state.overlay = (ctx, scale) => { assert.equal(ctx, f.ctx); assert.equal(scale, 5); };
  f.annotations.drawPreview = function () { assert.equal(this, f.annotations); f.calls.push('current-preview'); };
  f.geometry.drawPoints = function () { assert.equal(this, f.geometry); f.calls.push('current-points'); };
  f.rendering.draw();
  assert.deepEqual(f.stages(), ['zoom', 'record', 'images', 'hatches', 'stack', ...interactiveOrder.map(name => name === 'annotation-preview' ? 'current-preview' : name === 'points' ? 'current-points' : name)]);
  assert.ok(f.calls.some(c => c[0] === 'setTransform' && c[1] === 3 && c[4] === 3));
  assert.notEqual(f.hatchCalls[0][0], f.hatchCalls[1][0]);
});

test('PNG rendering shares content and document layers, then restore returns to interactive drawing', () => {
  const f = renderingFixture(); f.png.render({ x: 2, y: 3, width: 10, height: 20 }, { x: 12, y: 15 });
  assert.deepEqual(f.stages(), ['cache', 'zoom', 'images', 'hatches', 'stack', 'dimensions', 'annotations', 'points']);
  assert.ok(f.calls.some(c => c[0] === 'setTransform' && c[1] === 4 && c[4] === 5 && c[5] === -64 && c[6] === -145));
  assert.deepEqual({ ...f.viewport }, { x: 10, y: 20, scale: 3 });
  f.calls.length = 0; f.png.restore(); assert.equal(f.png.frame, null);
  assert.deepEqual(f.stages(), ['zoom', 'record', 'images', 'hatches', 'stack', ...interactiveOrder]);
});

test('frame routing reads export state again after content instead of capturing it during construction or draw entry', () => {
  const f = renderingFixture();
  f.state.onStage = name => { if (name === 'stack') f.state.override = { ratio: { x: 1, y: 1 }, region: { x: 0, y: 0 } }; };
  f.rendering.draw(); assert.deepEqual(f.stages(), ['zoom', 'record', 'images', 'hatches', 'stack', 'dimensions', 'annotations', 'points']);
  assert.equal(f.calls.filter(c => c[0] === 'restore').length, 1);
  f.calls.length = 0; f.state.onStage = name => { if (name === 'stack') f.state.override = null; };
  f.rendering.draw(); assert.deepEqual(f.stages(), ['zoom', 'images', 'hatches', 'stack', ...interactiveOrder]);
});

test('composition retains failure boundaries without adding restoration or swallowing errors', () => {
  for (const failed of ['hatches', 'stack', 'annotation-preview', 'points', 'export-overlay']) {
    const f = renderingFixture(), error = new Error(failed); f.state.failure = failed; f.state.error = error;
    assert.throws(() => f.rendering.draw(), value => value === error);
    const order = ['zoom', 'record', 'images', 'hatches', 'stack', ...interactiveOrder];
    assert.deepEqual(f.stages(), order.slice(0, order.indexOf(failed) + 1));
    assert.equal(f.calls.some(c => c[0] === 'restore'), false);
  }
  const f = renderingFixture(), error = new Error('export annotations'); f.state.failure = 'annotations'; f.state.error = error;
  assert.throws(() => f.png.render({ x: 0, y: 0, width: 10, height: 10 }, { x: 1, y: 1 }), value => value === error);
  assert.ok(f.png.frame); assert.deepEqual(f.stages(), ['cache', 'zoom', 'images', 'hatches', 'stack', 'dimensions', 'annotations']);
  f.state.failure = null; f.calls.length = 0; f.png.restore(); assert.equal(f.png.frame, null); assert.ok(f.stages().includes('export-overlay'));
});

function workspacePngFixture(pngExport) {
  const f = fixture(), stages = [], s = f.state; s.mode = 'line';
  const button = new EventTarget(), originalGet = f.document.getElementById;
  f.document.getElementById = id => id === 'pngExportBtn' ? button : originalGet(id);
  let resolveFonts;
  const fonts = new Promise(resolve => { resolveFonts = resolve; });
  f.document.fonts = { get ready() { stages.push('fonts'); return fonts; } };
  f.document.createElement = kind => {
    assert.equal(kind, 'canvas'); stages.push('output');
    return { getContext: () => ({ drawImage(source) { assert.equal(source, f.canvas); assert.equal(source.width, 40); assert.equal(source.height, 20); stages.push('copy'); } }),
      toBlob(callback) { stages.push('blob'); callback({ type: 'image/png' }); } };
  };
  f.browser.DocumentFiles = sandbox.window.DocumentFiles;
  f.browser.showSaveFilePicker = async options => { assert.equal(options.suggestedName, 'current-name.png'); stages.push('picker'); return {
    createWritable: async () => ({ write: async blob => { assert.equal(blob.type, 'image/png'); stages.push('write'); }, close: async () => stages.push('close') }) }; };
  const pending = { get current() { assert.equal(s.ready, true); return s.command; }, replace(value) { assert.equal(this, pending); s.command = value; }, clear() { assert.equal(this, pending); s.command = null; } };
  const lifecycle = { readMode: function() { 'use strict'; assert.equal(this, undefined); assert.equal(s.ready, true); return s.mode; },
    setMode: function(mode) { 'use strict'; assert.equal(this, undefined); assert.equal(s.ready, true); s.mode = mode; }, active() { assert.equal(this, lifecycle); return false; } };
  f.workspace.surface.syncCanvasBitmapSize(); f.calls.length = 0; s.ready = false;
  const feature = f.workspace.createPngExport({ documentName: () => 'current-name', prepareImages: async () => stages.push('images'),
    drawOperationLifecycle: lifecycle, pendingCommandSession: pending, fileSession: { get busy() { return s.fileBusy; } },
    constraintTargetSession: { get command() { return s.constraint; } },
    findSnap: (point, tolerance) => { s.snapArgs = [point, tolerance]; if (s.snapError) throw s.snapError; return s.snap; },
    flushPointerMove: () => { f.calls.push('flush'); if (s.flushError) throw s.flushError; }, pngExport });
  assert.deepEqual(f.calls, []); assert.deepEqual(stages, []); s.ready = true;
  return { ...f, feature, stages, button, pending, resolveFonts };
}

test('Workspace PNG uses the same live viewport, mode, pending session and read cache after explicit start', () => {
  const f = workspacePngFixture(); f.button.dispatchEvent(new Event('click')); assert.equal(f.feature.command.active, false);
  f.feature.start(); f.feature.start(); f.state.fileBusy = true; f.button.dispatchEvent(new Event('click'));
  assert.deepEqual(f.calls, ['flush','hint']); assert.equal(f.state.mode, 'line'); assert.equal(f.feature.command.active, false);
  f.calls.length = 0; f.state.fileBusy = false; f.state.flushError = new Error('flush failed');
  assert.throws(() => f.feature.open(), error => error === f.state.flushError); assert.deepEqual(f.calls, ['flush']);
  f.state.flushError = null; f.calls.length = 0; f.feature.open(); assert.equal(f.state.mode, 'png-export'); assert.equal(f.pending.current.type, 'png-export');
  f.display.viewport.update({ x: 10, y: 20, scale: 4 }); const point = { x: 1, y: 2 }; f.state.snap = { x: 3, y: 4 };
  f.feature.command.pick(point); assert.equal(f.state.snapArgs[0], point); assert.equal(f.state.snapArgs[1], 2.5); assert.equal(f.calls.includes('cache'), true);
  const previous = f.workspace.exportRenderer.frame; f.state.snapError = new Error('snap failed');
  assert.throws(() => f.feature.command.move(point), error => error === f.state.snapError); assert.equal(f.workspace.exportRenderer.frame, previous);
  f.feature.command.cancel(); assert.equal(f.state.mode, 'line'); assert.equal(f.pending.current, null);
  f.feature.dispose(); f.button.dispatchEvent(new Event('click')); assert.equal(f.feature.command.active, false);
});

test('Workspace PNG captures through the existing renderer after fonts and images, restoring the same bitmap and viewport on success or failure', async () => {
  for (const fail of [false, true]) {
    const f = workspacePngFixture(); f.display.viewport.update({ x: 10, y: 20, scale: 4 }); f.feature.open();
    f.feature.command.pick({ x: 0, y: 0 }); f.feature.command.pick({ x: 10, y: 5 }); f.feature.command.onSetting('dpi', 96);
    const viewport = { ...f.display.viewport.snapshot() }, bitmap = [f.canvas.width, f.canvas.height];
    f.state.onContent = () => {
      const frame = f.workspace.exportRenderer.frame; assert.ok(frame); assert.equal(frame.ratio.x, 1);
      assert.deepEqual({ ...frame.worldBounds }, { x1: 0, y1: 0, x2: 10, y2: 5 }); f.stages.push('render');
      if (fail) throw new Error('capture failed');
    };
    const saving = f.feature.command.onAction('finish'); await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(f.stages, ['picker','fonts']); assert.equal(f.feature.command.busy, true);
    f.resolveFonts(); await saving;
    assert.deepEqual(f.stages, fail ? ['picker','fonts','images','output','render'] : ['picker','fonts','images','output','render','copy','blob','write','close']);
    assert.equal(f.workspace.exportRenderer.frame, null); assert.deepEqual([f.canvas.width, f.canvas.height], bitmap);
    assert.deepEqual({ ...f.display.viewport.snapshot() }, viewport); assert.equal(f.feature.command.busy, false);
    assert.equal(f.feature.command.active, fail); assert.equal(f.state.mode, fail ? 'png-export' : 'line');
    if (fail) { assert.equal(f.feature.command.readState().message.includes('capture failed'), true); f.feature.command.cancel(); }
    assert.equal(f.pending.current, null);
  }
});

test('drawing fit shares the actual viewport while deferring active Sketch, bounds and Canvas size reads', () => {
  const f = fixture(), reads = [], state = { active: 'S1', selected: { x1: 0, y1: 0, x2: 100, y2: 50 },
    all: { x1: -200, y1: -100, x2: 200, y2: 100 }, visible: null };
  f.state.ready = false; f.calls.length = 0;
  const fit = f.display.createDrawingFit({ activeSketchId: () => { reads.push('active'); return state.active; }, bounds: {
    sketchGeometryBounds: id => { reads.push(['sketch', id]); return state.selected; },
    allGeometryBounds: () => { reads.push('all'); return state.all; },
    visibleGeometryBounds: () => { reads.push('visible'); return state.visible; },
  } });
  assert.ok(Object.isFrozen(fit)); assert.deepEqual(reads, []); assert.deepEqual(f.calls, []);
  f.state.ready = true; f.state.rect = { left: 0, top: 0, width: 1000, height: 800 };
  assert.equal(fit.fitSketchToViewport(), true); assert.deepEqual(reads.splice(0), ['active', ['sketch', 'S1']]);
  assert.equal(f.display.viewport.scale, 8.08); assert.equal(f.display.viewport.x, 96); assert.equal(f.display.viewport.y, 198);
  state.active = 'S2'; assert.equal(fit.fitSketchToViewport(undefined, 200), true);
  assert.deepEqual(reads.splice(0), ['active', ['sketch', 'S2']]); assert.equal(f.display.viewport.scale, 6);
  assert.equal(fit.fitAllGeometryToViewport(0), true); assert.deepEqual(reads.splice(0), ['all']); assert.equal(f.display.viewport.scale, 2.5);
  const previous = { ...f.display.viewport.snapshot() };
  assert.equal(fit.fitVisibleGeometryToViewport(), false); assert.deepEqual(reads.splice(0), ['visible']);
  assert.deepEqual({ ...f.display.viewport.snapshot() }, previous);
  state.visible = { x1: 10, y1: 10, x2: 30, y2: 20 }; assert.equal(fit.fitVisibleGeometryToViewport(), true);
  assert.deepEqual({ ...f.display.viewport.snapshot() }, { x: 100, y: 100, scale: 20 });
  assert.equal(f.calls.includes('draw'), false); assert.equal(f.calls.includes('hint'), false);
});

test('drawing fit retains late navigation routing and stops on query failure before changing viewport or redrawing', () => {
  let fit; const f = fixture(() => fit.fitVisibleGeometryToViewport()), marker = new Error('bounds read');
  const state = { bounds: { x1: 0, y1: 0, x2: 20, y2: 10 }, fail: false }; let reads = 0;
  fit = f.display.createDrawingFit({ activeSketchId: () => 'S1', bounds: {
    visibleGeometryBounds() { reads++; if (state.fail) throw marker; return state.bounds; },
  } });
  sandbox.performance = { now: () => 100 }; f.calls.length = 0;
  const event = { button: 1, clientX: 20, clientY: 30 };
  assert.equal(f.display.navigation.doubleClickFit(event), false); assert.equal(reads, 0);
  assert.equal(f.display.navigation.doubleClickFit(event), true); assert.equal(reads, 1);
  assert.deepEqual(f.calls.filter(call => ['hint', 'draw'].includes(call)), ['hint', 'draw']);
  const before = { ...f.display.viewport.snapshot() }; f.calls.length = 0; state.fail = true;
  assert.throws(() => fit.fitVisibleGeometryToViewport(), error => error === marker);
  assert.deepEqual({ ...f.display.viewport.snapshot() }, before); assert.deepEqual(f.calls, []);
  state.fail = false; state.bounds = null;
  assert.equal(fit.fitVisibleGeometryToViewport(), false); assert.deepEqual({ ...f.display.viewport.snapshot() }, before);
});

test('empty viewport reset reads the current Canvas size only on demand and restores its initial scale and center', () => {
  const f = fixture(); f.state.ready = false;
  const fit = f.display.createDrawingFit({ activeSketchId: () => assert.fail('no Sketch query'), bounds: {
    sketchGeometryBounds: () => assert.fail('no Sketch bounds'), allGeometryBounds: () => assert.fail('no drawing bounds'),
    visibleGeometryBounds: () => assert.fail('no visible bounds'),
  } });
  assert.deepEqual(f.calls, []); f.state.ready = true;
  f.display.viewport.update({ scale: 9, x: 10, y: 20 }); f.state.rect = { width: 320, height: 180 };
  assert.equal(fit.resetEmptyViewport(), undefined); assert.deepEqual({ ...f.display.viewport.snapshot() }, { scale: 2, x: 160, y: 90 });
  assert.deepEqual(f.calls, ['rect']); f.calls.length = 0;
  f.display.viewport.update({ scale: 7, x: 1, y: 2 }); f.state.rect = { width: 0, height: 0 };
  fit.resetEmptyViewport(); assert.deepEqual({ ...f.display.viewport.snapshot() }, { scale: 2, x: 0, y: 0 }); assert.deepEqual(f.calls, ['rect']);
});

test('empty viewport reset preserves scale then X then Y updates and the existing partial state on a Canvas read error', () => {
  for (const failAt of ['rect','width','height']) {
    const f = fixture(), marker = new Error(failAt), fit = f.display.createDrawingFit({ bounds: {}, activeSketchId: () => assert.fail('no Sketch query') });
    f.display.viewport.update({ scale: 9, x: 10, y: 20 });
    f.canvas.getBoundingClientRect = () => {
      f.calls.push('rect'); if (failAt === 'rect') throw marker;
      return {
        get width() {
          f.calls.push('width'); assert.deepEqual({ ...f.display.viewport.snapshot() }, { scale: 2, x: 10, y: 20 });
          if (failAt === 'width') throw marker; return 320;
        },
        get height() {
          f.calls.push('height'); assert.deepEqual({ ...f.display.viewport.snapshot() }, { scale: 2, x: 160, y: 20 });
          throw marker;
        },
      };
    };
    assert.throws(() => fit.resetEmptyViewport(), error => error === marker);
    assert.deepEqual(f.calls, ['rect','width','height'].slice(0, ['rect','width','height'].indexOf(failAt) + 1));
    assert.deepEqual({ ...f.display.viewport.snapshot() }, failAt === 'rect' ? { scale: 9, x: 10, y: 20 }
      : failAt === 'width' ? { scale: 2, x: 10, y: 20 } : { scale: 2, x: 160, y: 20 });
  }
});

const sceneSandbox = { window: {} }; vm.createContext(sceneSandbox);
const sceneSources = vm.runInNewContext(fs.readFileSync('index.html', 'utf8').match(/const sources = (\[[\s\S]*?\]);/)[1]);
for (const file of sceneSources.filter(file => file.startsWith('src/'))) vm.runInContext(fs.readFileSync(file, 'utf8'), sceneSandbox, { filename: file });
const sceneWindow = sceneSandbox.window;
function sceneFixture(fromEditing = false, configure = null) {
  const f = fixture(() => true, sceneWindow), reads = [], strokes = [], stack = [];
  const state = { active: 'S1', sidebar: null, language: 'en', failure: null,
    scope: Object.fromEntries(['points','lines','circles','arcs','splines','annotations','hatches','referenceImages'].map(key => [key, []])) };
  const read = name => { assert.equal(f.state.ready, true); reads.push(name); if (state.failure) throw state.failure; };
  const styles = ['strokeStyle','fillStyle','lineWidth','globalAlpha','shadowBlur','shadowColor','lineCap','lineJoin'];
  f.ctx.save = () => { assert.equal(f.state.ready, true); f.calls.push('save'); stack.push(Object.fromEntries(styles.map(key => [key, f.ctx[key]]))); };
  f.ctx.restore = () => { f.calls.push('restore'); Object.assign(f.ctx, stack.pop()); };
  for (const name of ['beginPath','closePath','lineTo','fill','arc','fillText','setLineDash']) f.ctx[name] = (...args) => { assert.equal(f.state.ready, true); f.calls.push([name, ...args]); };
  f.ctx.moveTo = (...args) => { assert.equal(f.state.ready, true); f.ctx.start = args; };
  f.ctx.stroke = () => { assert.equal(f.state.ready, true);
    strokes.push({ color: f.ctx.strokeStyle, width: f.ctx.lineWidth, start: f.ctx.start }); };
  const selection = { points: [], lines: [], circles: [], arcs: [], splines: [], blockInstances: [], geometryInstances: [] }, hover = { current: {} };
  const visible = item => { read('visibility'); return item.visible !== false; }, active = item => item.sketchId === state.active;
  const sketches = { activeSketchId: () => { read('active'); return state.active; }, elementSketchId: item => item.sketchId,
    sketchRelationToActive: id => id === state.active ? 'active' : 'inactive', sketchName: id => id, isEditableSketchElement: active };
  const geometryReads = Object.fromEntries(['points','lines','circles','arcs','splines'].map(key => [
    'allGeometry' + key[0].toUpperCase() + key.slice(1), () => { read(key); return state.scope[key]; } ]));
  Object.assign(geometryReads, { allAnnotations: () => { read('annotations'); return state.scope.annotations; }, allHatches: () => { read('hatches'); return state.scope.hatches; } });
  const geometryAppearance = { effectiveAppearanceForElement: item => ({ color: '#334455', lineWidth: 1.5, lineType: 'solid', endpointOverhang: false, ...item.appearance }),
    isVisibleSketchElement: visible, isVisibleSketchId: () => true, isVisibleValue: value => value !== false };
  const sketchStyle = fromEditing ? null : sceneWindow.GeometryPresentation.createSketchStyle({ isVisibleSketchElement: visible, isActiveSketchElement: active,
    sketchHasSolveError: () => false, elementSketchId: sketches.elementSketchId, sketchRelationOfElement: item => active(item) ? 'active' : 'inactive', constraintStatusOf: () => { if(state.statusFailure)throw state.statusFailure;return 'under'; } });
  const commandTargets = fromEditing ? null : sceneWindow.GeometryPresentation.createCommandTargets({ readPanelSelection: () => null, readMode: () => 'select',
    readOperands: () => [], readConstraintCommand: () => null, readPending: () => null, sameArcEndpoint: () => false });
  f.state.ready = false;
  const sceneOptions = { Point: sceneWindow.GeometrySolver.Point, currentScope: () => { read('scope'); return state.scope; }, sketches,
    readServices: { reads: geometryReads, geometryAppearance, hatches: { resolvedHatchBoundary: () => { read('boundary'); return {}; } } },
    pointUsage: { isSplineOnlyFitPoint: () => false, isEditableSplineFitPoint: () => false, isExplicitPoint: () => true,
      isPointUsedByPrimitive: () => false, isReferencePoint: () => false, isAnyLineEndpoint: () => false, isEndpointPoint: () => false },
    commandTargets, sketchStyle, canvasSelection: selection, canvasHover: hover,
    selectionHighlight: { get current() { read('sidebar'); return state.sidebar; }, isSidebarHoveredElement: () => false, isSelectedConstraintRelatedElement: () => false },
    viewState: {}, isSidebarHighlightedElement: () => false, canvasThemeColor: color => color,
    applicationText: (ja,en) => state.language === 'en' ? en : ja, constructionAlpha: .72, constructionExtensionScreenPx: 10,
    sameArcEndpoint: () => false, arcEndpointPoint: sceneWindow.GeometryKernel.arcEndpointPoint, findArcEndpointFixedConstraint: () => null, pointLockedByLineFixed: () => false,
    editingQueries: { isDraggingArcEndpoint: () => { read('drag-arc'); return false; }, isDraggingPoint: () => { read('drag-point'); return false; },
      isDraggingCenter: () => { read('drag-center'); return false; }, editedSpline: () => { read('spline-edit'); return null; } },
    annotationBounds: () => { read('annotation-bounds'); return null; }, resolvedLoopBounds: () => { read('hatch-bounds'); return null; }, hatchAppearanceForDisplay: () => ({ visible: true }),
  };
  configure?.({ f, state, sceneOptions, read });
  let scene, editing;
  if (fromEditing) {
    Object.assign(state, { mode:'select', operands:[], command:null, pending:null, panel:null, status:'under', sourceRefs:[], projected:[], reference:null });
    Object.assign(sketches, { isOverview:()=>state.active==='ROOT', isActiveSketchElement:active, isReferenceSourceSketchId:id=>id==='S0', sketchRelationOfElement:item=>active(item)?'active':'inactive' });
    const { Point, commandTargets, sketchStyle, canvasSelection, canvasHover, pointUsage, resolvedLoopBounds, hatchAppearanceForDisplay, ...common } = sceneOptions;
    const solveState=sceneWindow.SketchSolving.createState();
    const interaction={selection:canvasSelection,hover:canvasHover,pointUsage,lifecycle:{readMode:()=>{read('mode');return state.mode;}}};
    const targets={get operands(){read('operands');return state.operands;},get command(){read('command');return state.command;}},pending={get current(){read('pending');return state.pending;}};
    scene=f.workspace.createSceneForEditing({...common,interaction,targets,pending,solveState,
      analysis:{statusOf:()=>{read('status');if(state.statusFailure)throw state.statusFailure;return state.status;}},
      readPanelSelection:()=>{read('panel');return state.panel;},operandElement:operand=>operand.element,
      instanceSources:{includesRef:ref=>{read('sources');return state.sourceRefs.some(source=>sceneWindow.GeometryRef.equals(ref,source));}},
      projection:{includes:item=>{read('projection');return state.projected.includes(item);}},
      instances:{get reference(){read('reference');return state.reference;},get sources(){read('sources');return state.sourceRefs;}}});
    editing={solveState,interaction,targets,pending,viewState:common.viewState};
  } else scene=f.workspace.createScene(sceneOptions);
  assert.deepEqual(reads, []); assert.deepEqual(f.calls, []); f.state.ready = true;
  f.workspace.surface.syncCanvasBitmapSize(200,100); f.calls.length = 0;
  return { ...f, scene, sceneState: state, reads, strokes, stack, selection, editing, viewState:sceneOptions.viewState };
}

test('workspace scene shares visibility, current scope and viewport across actual geometry rendering, bounds, fit and export', () => {
  const f = sceneFixture(), { Point, Line } = sceneWindow.GeometrySolver;
  assert.equal(Object.isFrozen(f.scene), true);
  const p1 = Object.assign(new Point('P1',0,0), { sketchId: 'S1' }), p2 = Object.assign(new Point('P2',20,10), { sketchId: 'S1' });
  const line = Object.assign(new Line('L1',p1,p2), { sketchId: 'S1' }), other = Object.assign(new Line('L2',new Point('P3',100,100),new Point('P4',200,150)), { sketchId: 'S2', visible: false });
  f.sceneState.scope.points.push(p1,p2); f.sceneState.scope.lines.push(line,other); f.selection.lines.push(line);
  f.scene.geometry.drawLines(); assert.equal(f.strokes.length, 1); assert.equal(f.strokes[0].color, '#1d4ed8');
  assert.deepEqual({ ...f.scene.bounds.visibleGeometryBounds() }, { x1:0,y1:0,x2:20,y2:10 });
  assert.deepEqual({ ...f.scene.bounds.allGeometryBounds() }, { x1:0,y1:0,x2:200,y2:150 });
  assert.equal(f.scene.fit.fitVisibleGeometryToViewport(0), true); assert.equal(f.display.viewport.scale, 10);
  f.state.onContent = () => f.scene.geometry.drawLines(); f.workspace.exportRenderer.render({ x:0,y:0,width:20,height:10 }, { x:2,y:2 });
  assert.equal(f.strokes.at(-1).color, '#334455'); f.workspace.exportRenderer.restore(); f.scene.geometry.drawLines(); assert.equal(f.strokes.at(-1).color, '#1d4ed8');
  other.visible = true; assert.equal(f.scene.fit.fitVisibleGeometryToViewport(0), true); assert.ok(f.display.viewport.scale < 10);
  f.sceneState.active = 'S2'; assert.deepEqual({ ...f.scene.bounds.sketchGeometryBounds() }, { x1:100,y1:100,x2:200,y2:150 });
  assert.equal(f.sceneState.scope.points[0], p1); assert.equal(f.sceneState.scope.lines[0], line); assert.equal(line.p2, p2);
  assert.equal(p1.x, 0); assert.equal(p2.x, 20); assert.equal(f.stack.length, 0);
});

test('workspace scene propagates query errors and keeps the original overlay Canvas cleanup', () => {
  const f = sceneFixture(), { Point, Line } = sceneWindow.GeometrySolver;
  const p1 = Object.assign(new Point('P1',0,0), { sketchId: 'S1' }), p2 = Object.assign(new Point('P2',20,10), { sketchId: 'S1' }), line = Object.assign(new Line('L1',p1,p2), { sketchId: 'S1' });
  f.sceneState.scope.lines.push(line); const points = f.sceneState.scope.points, lines = f.sceneState.scope.lines;
  const before = { ...f.display.viewport.snapshot() }, marker = new Error('scene read'); f.sceneState.failure = marker;
  assert.throws(() => f.scene.fit.fitAllGeometryToViewport(), error => error === marker);
  assert.deepEqual({ ...f.display.viewport.snapshot() }, before); assert.deepEqual(f.calls, []);
  f.sceneState.failure = null; f.ctx.strokeStyle = 'overlay-original'; f.ctx.globalAlpha = .4; f.ctx.shadowBlur = 8;
  f.ctx.fillRect = () => {}; f.ctx.strokeRect = () => { throw marker; };
  assert.throws(() => f.scene.overlay.drawSelectionRect({ rect: { x1:0,y1:0,x2:10,y2:20 }, crossing: false }), error => error === marker);
  assert.equal(f.ctx.strokeStyle, 'overlay-original'); assert.equal(f.ctx.globalAlpha, 1); assert.equal(f.ctx.shadowBlur, 0);
  assert.equal(f.stack.length, 0);
  assert.equal(f.calls.filter(call => call === 'save').length, f.calls.filter(call => call === 'restore').length);
  assert.equal(f.sceneState.scope.lines, lines); assert.equal(f.sceneState.scope.points, points); assert.equal(lines[0], line); assert.equal(line.p1, p1);
  assert.deepEqual({ ...f.display.viewport.snapshot() }, before);
});

test('editing scene shares live result status and operands with actual rendering, bounds, fit and export',()=>{
 const f=sceneFixture(true),{Point,Line}=sceneWindow.GeometrySolver,p=new Point('P1',0,0),q=new Point('P2',20,10),line=Object.assign(new Line('L1',p,q),{sketchId:'S1'});
 f.sceneState.scope.lines.push(line);f.editing.viewState.constraintStatus=true;f.scene.geometry.drawLines();assert.equal(f.strokes.at(-1).color,'#f59e0b');
 f.editing.solveState.setSketchSolveError('S1',{errorNorm:1});f.scene.geometry.drawLines();assert.equal(f.strokes.at(-1).color,'#dc2626');
 f.editing.solveState.clearAll();f.sceneState.status='full';f.scene.geometry.drawLines();assert.equal(f.strokes.at(-1).color,'#111827');
 f.sceneState.operands=[{element:line}];f.scene.geometry.drawLines();assert.equal(f.strokes.at(-1).color,'#1d4ed8');
 assert.deepEqual({...f.scene.bounds.visibleGeometryBounds()},{x1:0,y1:0,x2:20,y2:10});assert.equal(f.scene.fit.fitAllGeometryToViewport(0),true);assert.equal(f.display.viewport.scale,10);
 f.state.onContent=()=>f.scene.geometry.drawLines();f.workspace.exportRenderer.render({x:0,y:0,width:20,height:10},{x:2,y:2});assert.equal(f.strokes.at(-1).color,'#334455');f.workspace.exportRenderer.restore();f.scene.geometry.drawLines();assert.equal(f.strokes.at(-1).color,'#1d4ed8');
 assert.equal(f.sceneState.scope.lines[0],line);assert.equal(line.p1,p);assert.equal(line.p2,q);assert.equal(p.x,0);assert.equal(q.y,10);assert.equal(f.stack.length,0);
});

test('editing scene keeps panel precedence and reads current mode, sources, projection and reference command owners',()=>{
 const f=sceneFixture(true),{Point,Line}=sceneWindow.GeometrySolver,line=Object.assign(new Line('L1',new Point('P1',0,0),new Point('P2',1,1)),{sketchId:'S1'}),other=Object.assign(new Line('L2',line.p1,line.p2),{sketchId:'S0'}),query=f.scene.commandTargets;
 f.sceneState.operands=[{element:line}];f.sceneState.panel=other;assert.equal(query.isConstraintOperandSelected(line),false);f.sceneState.panel=null;assert.equal(query.isConstraintOperandSelected(line),true);
 f.sceneState.operands=[];f.sceneState.mode='instance-sources';f.sceneState.sourceRefs=[sceneWindow.GeometryObjects.geometryRefForItem(line)];assert.equal(query.isConstraintOperandSelected(line),true);
 f.sceneState.mode='sketch-projection';f.sceneState.projected=[line];assert.equal(query.isConstraintOperandSelected(line),true);assert.equal(query.isConstraintOperandSelected(other),false);
 f.sceneState.mode='pattern-placement-linear';f.sceneState.sourceRefs=[];f.sceneState.reference=line;assert.equal(query.isConstraintOperandSelected(line),true);f.sceneState.reference=null;assert.equal(query.isConstraintOperandSelected(line),false);
 f.sceneState.command={};assert.equal(query.isReferenceHoverElement(other),true);f.sceneState.command=null;assert.equal(query.isReferenceHoverElement(other),false);
});

test('editing scene preserves legacy partial Canvas state and leaves model, viewport and result records unchanged on query failure',()=>{
 for(const fromEditing of [false,true]){
  const f=sceneFixture(fromEditing),{Point,Line}=sceneWindow.GeometrySolver,line=Object.assign(new Line('L1',new Point('P1',0,0),new Point('P2',1,1)),{sketchId:'S1'}),marker=new Error('status query');f.sceneState.scope.lines.push(line);
  f.viewState.constraintStatus=true;
  const solveState=f.editing?.solveState||sceneWindow.SketchSolving.createState();solveState.setSketchSolveOk('S1',{errorNorm:0});const record=solveState.sketchSolveState('S1'),before={...f.display.viewport.snapshot()},lines=f.sceneState.scope.lines;
  f.sceneState.statusFailure=marker;
  assert.throws(()=>f.scene.geometry.drawLines(),error=>error===marker);assert.equal(f.stack.length,1);assert.equal(f.strokes.length,0);f.ctx.restore();
  f.sceneState.statusFailure=null;f.sceneState.failure=marker;assert.throws(()=>f.scene.fit.fitAllGeometryToViewport(),error=>error===marker);
  assert.equal(solveState.sketchSolveState('S1'),record);assert.equal(f.sceneState.scope.lines,lines);assert.equal(lines[0],line);assert.deepEqual({...f.display.viewport.snapshot()},before);
 }
});

function dimensionWorkspaceFixture(composed, probe = {}) {
  const w = sceneWindow, events = {}, frames = [], operations = [], reads = [], classes = new Set();
  const value = { hidden: true, value: '', style: { setProperty() {} }, classList: { contains: name => classes.has(name), remove: name => classes.delete(name), toggle: (name, on) => on ? classes.add(name) : classes.delete(name) },
    addEventListener: (name, fn) => { events[name] = fn; }, focus: () => operations.push('focus'), select: () => operations.push('select') };
  const shell = { hidden: true, style: { setProperty() {} } }; probe.order = []; probe.ports = {}; probe.results = {};
  const f = fixture(() => true, w, (display, options, { state, calls, ctx, document }) => {
    probe.state = state; state.dimensionPending = null; state.dimensionLines = []; state.activeSketch = 'S1'; state.height = 3;
    const ready = () => assert.equal(state.ready, true, 'workspace construction must defer model and viewport queries');
    ctx.font = '12px test'; ctx.measureText = text => { ready(); return { width: String(text).length * 6 }; };
    const getElement = document.getElementById;
    document.getElementById = id => { if (!id.startsWith('dimensionValueInput')) return getElement(id); reads.push(id);
      if (probe.lookupError) throw probe.lookupError; return id === 'dimensionValueInput' ? probe.missing ? null : value : shell; };
    const appearance = { effectiveDimensionAppearance(dimension, sketchId) { ready(); operations.push(['appearance', sketchId]); return { ...w.Appearance.DEFAULT_DIMENSION_APPEARANCE, dimensionTextHeight: state.height }; },
      dimensionDisplayState() { ready(); return w.Appearance.DEFAULT_DIMENSION_APPEARANCE; } };
    const sketches = { constraintSketchId: constraint => constraint.sketchId, activeSketchId: () => { ready(); return state.activeSketch; } };
    const dimensionScene = { currentLines: () => { ready(); return state.dimensionLines; }, minLineLength: 1e-6, canvasThemeColor: color => color,
      onExpressionMark: mark => operations.push(['mark', mark]), appearance, sketches };
    const dimensionInput = { syncHighlight: input => { ready(); assert.equal(input, value); operations.push('highlight'); }, scheduleFrame: fn => frames.push(fn),
      pending: { read() { ready(); state.pendingReads = (state.pendingReads || 0) + 1; return state.dimensionPending; } },
      evaluateDimensionExpressionDraft: (_constraint, text) => Number(text), expressionFromUserInput: text => text,
      cancelPendingCommand: () => operations.push('cancel'), startDistanceValueInput: () => operations.push('start'),
      submitOffsetValue: () => operations.push('offset'), submitDistanceValue: () => operations.push('distance') };
    const originals = new Map();
    for (const [namespace, method, name] of [['CanvasSurface', 'create', 'surface'], ['CanvasExport', 'createRenderer', 'export'],
      ['CanvasWorkspaceLayout', 'create', 'layout'], ['CanvasInputBinding', 'createDragPointer', 'pointer'], ['DimensionDisplay', 'createForScene', 'dimensions'], ['DimensionInput', 'createForDocument', 'input']]) {
      if (!originals.has(namespace)) { originals.set(namespace, w[namespace]); w[namespace] = { ...w[namespace] }; }
      const factory = originals.get(namespace)[method];
      w[namespace][method] = input => { probe.order.push(name); probe.ports[name] = input; if (probe.failAt === name) throw probe.error; return probe.results[name] = factory(input); };
    }
    try {
      if (composed) return display.createEditingWorkspace({ ...options, dimensionScene, dimensionInput });
      const workspace = display.createWorkspace(options), dimensions = w.DimensionDisplay.createForScene({ ctx, viewport: display.viewport, ...dimensionScene });
      const input = w.DimensionInput.createForDocument({ ...dimensionInput, document, viewport: display.viewport, display: dimensions.display,
        worldToCanvasScreen: display.viewport.worldToCanvasScreen, effectiveDimensionAppearance: appearance.effectiveDimensionAppearance,
        constraintSketchId: sketches.constraintSketchId, activeSketchId: sketches.activeSketchId, applicationText: options.applicationText,
        setHint: probe.ports.layout.setHint, draw: probe.ports.layout.draw });
      return { ...workspace, dimensions: { ...dimensions, input: input.feature, element: input.input } };
    } finally { for (const [namespace, original] of originals) w[namespace] = original; }
  });
  return { ...f, dimensions: f.workspace.dimensions, value, shell, events, frames, operations, reads, probe };
}

test('editing Workspace creates Surface, export, layout, dimensions and inline input in order on the same viewport without starting or binding', () => {
  for (const composed of [false, true]) {
    const f = dimensionWorkspaceFixture(composed), { ports, results } = f.probe;
    assert.deepEqual(f.probe.order, ['surface', 'export', 'layout', 'pointer', 'dimensions', 'input']); assert.deepEqual(f.calls, []); assert.deepEqual(f.operations, []);
    assert.deepEqual(f.events, {}); assert.deepEqual(f.frames, []); assert.equal(f.state.resize, undefined);
    assert.deepEqual(f.reads, ['dimensionValueInput', 'dimensionValueInputShell']); assert.equal(f.dimensions.element, f.value);
    assert.equal(f.workspace.surface, results.surface); assert.equal(f.workspace.exportRenderer, results.export); assert.equal(f.workspace.layout, results.layout);
    assert.equal(f.dimensions.display, results.dimensions.display); assert.equal(f.dimensions.labels, results.dimensions.labels); assert.equal(f.dimensions.input, results.input.feature);
    for (const name of ['surface', 'export', 'layout', 'dimensions', 'input']) assert.equal(ports[name].viewport, f.display.viewport, name);
    assert.equal(ports.dimensions.ctx, f.ctx); assert.equal(ports.input.display, f.dimensions.display); assert.equal(ports.input.document, f.document);
    assert.equal(ports.input.worldToCanvasScreen, f.display.viewport.worldToCanvasScreen); assert.equal(ports.input.effectiveDimensionAppearance, ports.dimensions.appearance.effectiveDimensionAppearance);
    const lines = []; f.state.dimensionLines = lines; assert.equal(ports.dimensions.currentLines(), lines);
    f.dimensions.input.bind(); assert.deepEqual(Object.keys(f.events), ['pointerdown', 'dblclick', 'input', 'keydown']);
    f.workspace.surface.start(); assert.deepEqual(f.calls, ['observer', 'observe']);
  }
});

test('editing Workspace inline input uses live viewport, appearance and pending values through delayed focus and both submission paths', () => {
  const results = [];
  for (const composed of [false, true]) {
    const f = dimensionWorkspaceFixture(composed), g = sceneWindow.GeometrySolver;
    const target = { kind: 'point-point', p1: new g.Point('A', 0, 0), p2: new g.Point('B', 100, 0), value: 100 };
    const dimension = f.dimensions.display.placement.dimensionFromAnchor(target, { x: 50, y: 20 });
    const old = f.state.dimensionPending = { type: 'distance-value', target, dimension, buffer: 'old' };
    f.dimensions.input.controller.focus(); assert.equal(f.frames.length, 1); assert.deepEqual(f.operations, []);
    f.display.viewport.update({ scale: 4, x: 25, y: 30 }); f.state.height = 5;
    const current = f.state.dimensionPending = { type: 'distance-value', target, dimension, buffer: '12', constraint: { sketchId: 'S9' } };
    f.frames.shift()(); assert.equal(f.value.hidden, false); assert.equal(f.shell.hidden, false); assert.equal(f.value.value, '12');
    assert.ok(f.operations.some(event => event[0] === 'appearance' && event[1] === 'S9')); assert.deepEqual(f.operations.slice(-2), ['focus', 'select']);
    const left = f.shell.style.left; f.display.viewport.update({ x: 55 }); f.dimensions.input.controller.sync(); assert.notEqual(f.shell.style.left, left);
    f.dimensions.input.bind(); f.value.value = '22'; f.events.input(); assert.equal(current.buffer, '22'); assert.equal(current.editing, true); assert.equal(old.buffer, 'old');
    const key = () => ({ key: 'Enter', stopPropagation() {}, preventDefault() {} }); f.events.keydown(key()); assert.equal(f.operations.at(-1), 'distance');
    current.type = 'offset-value'; f.events.keydown(key()); assert.equal(f.operations.at(-1), 'offset');
    f.events.keydown({ ...key(), key: 'Escape' }); assert.equal(f.operations.at(-1), 'cancel');
    f.state.dimensionPending = null; f.dimensions.input.controller.sync(); assert.equal(f.shell.hidden, true);
    results.push(JSON.stringify({ styles: f.shell.style, operations: f.operations, buffer: current.buffer }));
  }
  assert.equal(results[1], results[0]);
});

test('editing Workspace preserves missing input and stops at display or DOM lookup failure before observation or binding', () => {
  for (const composed of [false, true]) {
    const missing = dimensionWorkspaceFixture(composed, { missing: true }); missing.dimensions.input.bind(); missing.dimensions.input.controller.sync();
    assert.equal(missing.dimensions.element, null); assert.deepEqual(missing.events, {}); assert.equal(missing.state.pendingReads, undefined);
    for (const failAt of ['dimensions', 'lookup']) {
      const marker = new Error(failAt), probe = failAt === 'lookup' ? { lookupError: marker } : { failAt, error: marker };
      assert.throws(() => dimensionWorkspaceFixture(composed, probe), error => error === marker);
      assert.deepEqual(probe.order, ['surface', 'export', 'layout', 'pointer', 'dimensions', ...(failAt === 'lookup' ? ['input'] : [])]);
      assert.equal(probe.state.resize, undefined); assert.equal(probe.state.pendingReads, undefined);
    }
  }
});

function placementWorkspaceFixture(composed, probe = {}) {
 const f=fixture(()=>true,sceneWindow),{state,calls,ctx}=f,draws=[],stack=[];
 state.ready=false;state.mode='select';state.pointer={x:5,y:8};state.definitionId='BD1';
 const effect=(name,...args)=>{assert.equal(state.ready,true,'no eager placement operation');draws.push([name,...args]);if(state.failAt===name)throw state.error;};
 for(const name of ['setLineDash','beginPath','moveTo','lineTo','stroke','arc'])ctx[name]=(...args)=>effect(name,...args);
 ctx.save=()=>{effect('save');stack.push(true);};ctx.restore=()=>{effect('restore');assert.equal(stack.pop(),true);};
 const hatch=Object.freeze({id:'H1',appearance:Object.freeze({color:'red'}),patternOrigin:Object.freeze({x:0,y:0})});
 const text=Object.freeze({type:'text',style:Object.freeze({color:'black'})}),leader=Object.freeze({type:'leader',style:Object.freeze({color:'green'})}),spline={id:'SP1'};
 state.bundle={lines:[{p1:{x:0,y:0},p2:{x:10,y:0}}],circles:[],arcs:[],splines:[spline],points:[{x:1,y:2}],hatches:[hatch],annotations:[text,leader]};
 state.instance={id:'B1'};state.definition={id:'BD1'};state.blockPlan={instance:state.instance,definition:state.definition};state.freePlan=state.bundle;state.boundary={id:'boundary'};
 const geometry={traceSplinePath(value){'use strict';assert.equal(this,undefined);effect('spline',value);}};
 const annotations={drawAnnotationText(value){'use strict';assert.equal(this,undefined);effect('text',value);},
  drawAnnotationLeader(value,preview){'use strict';assert.equal(this,undefined);effect('leader',value,preview);}};
 const hatchLayer={drawResolvedHatch(...args){assert.equal(this,hatchLayer);effect('hatch',...args);}};
 const readServices={hatches:{resolvedHatchBoundary(value){'use strict';assert.equal(this,undefined);effect('boundary',value);return state.boundary;}}};
 const interaction={lifecycle:{readMode:()=>{effect('mode');return state.mode;}}},sessions={preview:{get pointer(){effect('pointer',state.pointer);return state.pointer;}}};
 const blockPlacementCommand={get definitionId(){effect('definition');return state.definitionId;},
  preview(pointer){assert.equal(this,blockPlacementCommand);effect('block-preview',pointer);return state.blockPlan;}};
 const geometryInstanceCommand={preview(pointer){assert.equal(this,geometryInstanceCommand);effect('instance-preview',pointer);return state.freePlan;}};
 function createBlockProjectionBundle(instance,definition){'use strict';assert.equal(this,undefined);effect('bundle',instance,definition);return state.bundle;}
 const input={geometry,annotations,hatchLayer,readServices,interaction,sessions,blockPlacementCommand,geometryInstanceCommand,createBlockProjectionBundle};
 const original=sceneWindow.PlacementPreviewRenderer;probe.order=[];probe.ports={};
 sceneWindow.PlacementPreviewRenderer={create(ports){probe.order.push('renderer');probe.ports.renderer=ports;if(probe.failAt==='renderer')throw probe.error;return probe.renderer=original.create(ports);},
  createLayer(ports){probe.order.push('layer');probe.ports.layer=ports;if(probe.failAt==='layer')throw probe.error;return probe.layer=original.createLayer(ports);}};
 let layer;
 try{
  if(composed)layer=f.workspace.createPlacementPreview(input);
  else{
   const renderer=sceneWindow.PlacementPreviewRenderer.create({ctx,viewport:f.display.viewport,withCanvasState:f.workspace.surface.withCanvasState,
    traceSplinePath:geometry.traceSplinePath,drawResolvedHatch:(...args)=>hatchLayer.drawResolvedHatch(...args),
    resolvedHatchBoundary:readServices.hatches.resolvedHatchBoundary,hatchAppearanceForDisplay:sceneWindow.HatchData.hatchAppearanceForDisplay,hatchPatternOrigin:sceneWindow.HatchData.hatchPatternOrigin,
    drawAnnotationLeader:annotations.drawAnnotationLeader,drawAnnotationText:annotations.drawAnnotationText});
   layer=sceneWindow.PlacementPreviewRenderer.createLayer({renderer,readMode:interaction.lifecycle.readMode,readPointer:()=>sessions.preview.pointer,
    blockPlacementCommand,geometryInstanceCommand,createBlockProjectionBundle});
  }
 }finally{sceneWindow.PlacementPreviewRenderer=original;}
 assert.deepEqual(calls,[]);assert.deepEqual(draws,[]);state.ready=true;
 return {...f,layer,probe,draws,stack,input,hatch,text,leader,spline};
}

test('Workspace placement assembly shares the surface and existing painter owners, constructs cold renderer then layer and retains live Block guards',()=>{
 for(const composed of [false,true]){
  const f=placementWorkspaceFixture(composed),{probe:{ports:p},input:i,layer,state,draws}=f;
  assert.deepEqual(f.probe.order,['renderer','layer']);assert.equal(layer,f.probe.layer);assert.equal(Object.isFrozen(layer),true);
  assert.equal(p.renderer.ctx,f.ctx);assert.equal(p.renderer.viewport,f.display.viewport);assert.equal(p.renderer.withCanvasState,f.workspace.surface.withCanvasState);
  assert.equal(p.renderer.traceSplinePath,i.geometry.traceSplinePath);assert.equal(p.renderer.drawAnnotationText,i.annotations.drawAnnotationText);
  assert.equal(p.renderer.resolvedHatchBoundary,i.readServices.hatches.resolvedHatchBoundary);assert.equal(p.layer.renderer,f.probe.renderer);
  layer.drawBlockPlacementPreview();assert.deepEqual(draws.map(e=>e[0]),['mode']);
  state.mode='block-place';state.definitionId=null;draws.length=0;layer.drawBlockPlacementPreview();assert.deepEqual(draws.map(e=>e[0]),['mode','definition']);
  state.definitionId='BD1';state.pointer=null;draws.length=0;layer.drawBlockPlacementPreview();assert.deepEqual(draws.map(e=>e[0]),['mode','definition','pointer']);
  state.pointer={x:12,y:16};draws.length=0;layer.drawBlockPlacementPreview();
  assert.deepEqual(draws.filter(e=>['block-preview','bundle','hatch','spline','text','leader'].includes(e[0])).map(e=>e[0]),['block-preview','bundle','hatch','spline','text','leader']);
  assert.equal(draws.find(e=>e[0]==='block-preview')[1],state.pointer);const bundle=draws.find(e=>e[0]==='bundle');assert.equal(bundle[1],state.instance);assert.equal(bundle[2],state.definition);
  assert.equal(draws.find(e=>e[0]==='hatch')[1],state.boundary);assert.equal(draws.find(e=>e[0]==='hatch')[2].color,'#2563eb');
  assert.notEqual(draws.find(e=>e[0]==='text')[1],f.text);assert.equal(f.text.style.color,'black');assert.equal(f.leader.style.color,'green');assert.equal(f.hatch.appearance.color,'red');
  assert.deepEqual(f.stack,[]);assert.equal(f.ctx.globalAlpha,1);
 }
});

test('Workspace Instance preview uses current pointer and viewport with independent mode and preserves null plans without painting',()=>{
 for(const composed of [false,true]){
  const f=placementWorkspaceFixture(composed),{state,layer,draws}=f;state.mode='block-place';state.pointer={x:30,y:40};
  f.display.viewport.update({scale:4});layer.drawFreeInstancePreview();
  assert.equal(draws.some(e=>e[0]==='mode'),false);assert.equal(draws.find(e=>e[0]==='instance-preview')[1],state.pointer);
  assert.equal(draws.find(e=>e[0]==='arc')[3],3/4);assert.deepEqual(f.stack,[]);
  state.pointer=null;state.freePlan=null;draws.length=0;layer.drawFreeInstancePreview();
  assert.deepEqual(draws,[['pointer',null],['instance-preview',null]]);
 }
});

test('Workspace placement keeps constructor and painter failures at their original stages and restores Canvas state before propagating',()=>{
 for(const composed of [false,true]){
  for(const failAt of ['renderer','layer']){const probe={failAt,error:new Error(failAt)};assert.throws(()=>placementWorkspaceFixture(composed,probe),value=>value===probe.error);
   assert.deepEqual(probe.order,failAt==='renderer'?['renderer']:['renderer','layer']);}
  for(const failAt of ['block-preview','bundle','boundary','hatch','spline','text','leader']){
   const f=placementWorkspaceFixture(composed),error=new Error(failAt);f.state.mode='block-place';f.state.error=error;f.state.failAt=failAt;
   assert.throws(()=>f.layer.drawBlockPlacementPreview(),value=>value===error);
   assert.deepEqual(f.stack,[]);const painted=!['block-preview','bundle'].includes(failAt);
   assert.equal(f.draws.filter(e=>e[0]==='restore').length,painted?1:0);
   if(painted)assert.equal(f.ctx.globalAlpha,1);
   const index=f.draws.findIndex(e=>e[0]===failAt);assert.ok(index>=0);assert.ok(f.draws.slice(index+1).every(e=>['restore','setLineDash'].includes(e[0])));
  }
 }
});

function sceneFrameFixture(composed, probe = {}, useDefaultHandles = false) {
 const f=sceneFixture(true),{state,ctx}=f,operations=[];state.ready=false;
 ctx.measureText=text=>({width:String(text).length*7});
 const stage=(name,...args)=>{assert.equal(state.ready,true,'no eager frame operation');operations.push([name,...args]);if(state.failAt===name)throw state.error;};
 for(const name of ['clearRect','translate','scale','fillRect','strokeRect'])ctx[name]=(...args)=>{assert.equal(state.ready,true);f.calls.push([name,...args]);};
 function owner(methods){const api={};for(const[method,name]of Object.entries(methods))api[method]=function(){assert.equal(this,api);stage(name);};return api;}
 const scheduler={recordDraw(){assert.equal(this,scheduler);stage('record');return 7;}};
 const rectangle={preview(){assert.equal(this,rectangle);stage('rectangle');return state.rectangle??null;}};
 const snap={get active(){stage('snap');return state.snap??null;}},pointer={get lastWorld(){stage('pointer',state.pointer);return state.pointer;}};
 const imageLayer={drawImages(){'use strict';assert.equal(this,undefined);stage('images');},
  drawOverlays(){'use strict';assert.equal(this,undefined);stage('image-overlays');}};
 function readPngCommand(){'use strict';assert.equal(this,undefined);stage('png-read');return state.png??null;}
 const input={recordDraw:()=>scheduler.recordDraw(),rectangle,snap,pointer,referenceImageLayer:imageLayer,readPngCommand,
  dimensions:owner({draw:'dimensions'}),drawDimensionPreview:()=>stage('dimension-preview'),annotations:owner({draw:'annotations',drawPreview:'annotation-preview'}),
  authoringPreview:owner({draw:'authoring',drawTrimPreview:'trim'}),placements:owner({drawBlockPlacementPreview:'block-placement',drawFreeInstancePreview:'free-instance'}),
  offsetPreview:owner({draw:'offset'}),drawBlockInstanceHandles:()=>stage('block-handles'),
  drawHatches(items,options){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,2);assert.equal(items.length,0);assert.equal(options.includePreview,true);stage('hatches');},
  drawDrawingStack:()=>stage('stack')};
 const originalOverlay=sceneWindow.InteractionOverlayRenderer,originalSurface=sceneWindow.CanvasSurface;
 if(useDefaultHandles)delete input.drawBlockInstanceHandles;
 probe.order=[];probe.ports={};probe.results={};
 function observe(name,original,ports){probe.order.push(name);probe.ports[name]=ports;if(probe.failAt===name)throw probe.error;return probe.results[name]=original(ports);}
 sceneWindow.InteractionOverlayRenderer={...originalOverlay,createLayer:ports=>observe('overlays',originalOverlay.createLayer,ports)};
 sceneWindow.CanvasSurface={...originalSurface,createInteractiveRenderer:ports=>observe('interactive',originalSurface.createInteractiveRenderer,ports),
  createFrameRenderer:ports=>observe('frame',originalSurface.createFrameRenderer,ports)};
 let result;
 try{
  if(composed)result=f.scene.createFrame(input);
  else{
   const overlays=sceneWindow.InteractionOverlayRenderer.createLayer({renderer:f.scene.overlay,rectangle,snap,hover:f.editing.interaction.hover,selection:f.selection,pointer});
   const frame=f.workspace.createRendering({recordDraw:()=>scheduler.recordDraw(),geometry:f.scene.geometry,dimensions:input.dimensions,
    drawDimensionPreview:input.drawDimensionPreview,annotations:input.annotations,authoringPreview:input.authoringPreview,placements:input.placements,offsetPreview:input.offsetPreview,
    drawBlockInstanceHandles:input.drawBlockInstanceHandles,drawSnapMarker:overlays.drawSnapMarker,drawReferenceImages:imageLayer.drawImages,drawHatches:input.drawHatches,
    drawDrawingStack:input.drawDrawingStack,drawReferenceImageOverlays:imageLayer.drawOverlays,drawSketchIdentityLabel:overlays.drawSketchIdentityLabel,drawSelectionRect:overlays.drawSelectionRect,
    drawExportOverlay:()=>readPngCommand()?.drawOverlay(ctx,f.display.viewport.scale)});
   result={frame,overlays};
  }
 }finally{sceneWindow.InteractionOverlayRenderer=originalOverlay;sceneWindow.CanvasSurface=originalSurface;}
 assert.deepEqual(operations,[]);assert.deepEqual(f.calls,[]);state.ready=true;
 f.state.onContent=result.frame.draw;f.state.onDraw=result.frame.draw;
 return {...f,...result,operations,input,probe};
}

const sceneFrameOrder=['record','images','hatches','stack','block-handles','dimensions','dimension-preview','annotations','annotation-preview','authoring','block-placement','free-instance','offset','trim','snap','image-overlays','pointer','rectangle','png-read'];

test('scene frame defaults to its Geometry display handle stage before dimensions and skips it for export', () => {
 const f=sceneFrameFixture(true,{},true);
 assert.equal(f.probe.ports.interactive.drawBlockInstanceHandles,f.scene.geometry.drawBlockInstanceHandles);
 const original=f.input.dimensions.draw;
 f.input.dimensions.draw=function(){assert.equal(f.ctx.shadowBlur,0);assert.equal(f.ctx.globalAlpha,1);return original.call(this);};
 f.ctx.shadowBlur=9;f.ctx.globalAlpha=.2;
 f.frame.draw();
 assert.deepEqual(f.operations.map(e=>e[0]),sceneFrameOrder.filter(name=>name!=='block-handles'));
 f.operations.length=0;
 f.workspace.exportRenderer.render({x:0,y:0,width:10,height:10},{x:1,y:1});
 assert.equal(f.operations.some(e=>e[0]==='dimension-preview'),false);
});

test('scene frame assembles overlays then interactive and frame renderers cold on the actual scene owners and preserves normal paint order',()=>{
 for(const composed of [false,true]){
  const f=sceneFrameFixture(composed),{probe:{ports:p,results:r},input:i}=f;
  assert.deepEqual(f.probe.order,['overlays','interactive','frame']);assert.equal(f.frame,r.frame);assert.equal(f.overlays,r.overlays);
  assert.equal(p.overlays.renderer,f.scene.overlay);assert.equal(p.overlays.selection,f.selection);assert.equal(p.overlays.hover,f.editing.interaction.hover);assert.equal(p.overlays.pointer,i.pointer);
  assert.equal(p.frame.ctx,f.ctx);assert.equal(p.frame.viewport,f.display.viewport);assert.equal(p.frame.surface,f.workspace.surface);
  assert.equal(p.interactive.drawSnapMarker,f.overlays.drawSnapMarker);assert.equal(p.interactive.drawSelectionRect,f.overlays.drawSelectionRect);
  assert.equal(p.interactive.drawReferenceImageOverlays,i.referenceImageLayer.drawOverlays);
  f.frame.draw();assert.deepEqual(f.operations.map(e=>e[0]),sceneFrameOrder);assert.equal(f.stack.length,0);assert.equal(f.button.textContent,'100%');
 }
});

test('scene frame reads current rectangle, snap, pointer and PNG command, preserves captured Image callbacks and skips interactive work during export',()=>{
 const results=[];
 for(const composed of [false,true]){
  const f=sceneFrameFixture(composed);f.state.pointer={x:7,y:9};f.state.rectangle={rect:{x1:1,y1:2,x2:5,y2:8},crossing:false};f.state.snap={x:10,y:20,label:'snap'};
  const png={drawOverlay(ctx,scale){assert.equal(this,png);assert.equal(ctx,f.ctx);f.operations.push(['png',scale]);}};f.state.png=png;
  f.input.referenceImageLayer.drawImages=()=>{throw new Error('must retain captured image callback');};
  f.display.viewport.update({scale:4,x:10,y:20});f.frame.draw();
  assert.equal(f.operations.find(e=>e[0]==='pointer')[1],f.state.pointer);assert.equal(f.operations.at(-1)[0],'png');assert.equal(f.operations.at(-1)[1],4);
  assert.ok(f.calls.some(e=>e[0]==='strokeRect'&&e[1]===1&&e[2]===2&&e[3]===4&&e[4]===6));
  assert.equal(f.stack.length,0);const normal=f.operations.map(e=>e[0]);
  f.operations.length=0;f.calls.length=0;const before={...f.display.viewport.snapshot()};
  f.workspace.exportRenderer.render({x:2,y:3,width:20,height:30},{x:8,y:12});
  assert.deepEqual(f.operations.map(e=>e[0]),['images','hatches','stack','dimensions','annotations']);assert.equal(f.stack.length,0);
  assert.deepEqual({...f.display.viewport.snapshot()},before);
  f.operations.length=0;f.state.png=null;f.state.rectangle=null;f.state.snap=null;f.workspace.exportRenderer.restore();
  assert.equal(f.workspace.exportRenderer.frame,null);assert.deepEqual(f.operations.map(e=>e[0]),sceneFrameOrder);assert.equal(f.stack.length,0);
  results.push(JSON.stringify({normal,restored:f.operations.map(e=>e[0]),view:before}));
 }
 assert.equal(results[1],results[0]);
});

test('scene frame keeps constructor and drawing exception identity and the original partial Canvas/export state without extra recovery',()=>{
 for(const composed of [false,true]){
  for(const failAt of ['overlays','interactive','frame']){const probe={failAt,error:new Error(failAt)};
   assert.throws(()=>sceneFrameFixture(composed,probe),value=>value===probe.error);
   const order=['overlays','interactive','frame'];assert.deepEqual(probe.order,order.slice(0,order.indexOf(failAt)+1));}
  for(const failAt of ['record','images','dimensions','image-overlays','rectangle']){
   const f=sceneFrameFixture(composed),error=new Error(failAt),scope=f.sceneState.scope;f.state.failAt=failAt;f.state.error=error;
   assert.throws(()=>f.frame.draw(),value=>value===error);assert.equal(f.operations.at(-1)[0],failAt);assert.equal(f.sceneState.scope,scope);
   assert.equal(f.stack.length,failAt==='record'?0:1);
  }
  const f=sceneFrameFixture(composed),error=new Error('export annotations');f.state.failAt='annotations';f.state.error=error;
  assert.throws(()=>f.workspace.exportRenderer.render({x:0,y:0,width:10,height:10},{x:2,y:2}),value=>value===error);
  assert.ok(f.workspace.exportRenderer.frame);assert.equal(f.stack.length,1);assert.deepEqual(f.operations.map(e=>e[0]),['images','hatches','stack','dimensions','annotations']);
 }
});

function hatchStackSceneFixture(composed, probe = {}) {
 let options;
 const f=sceneFixture(true,({state,sceneOptions,read})=>{
  options=sceneOptions;state.scope=sceneWindow.DocumentState.create();state.scope.sketches=[{id:'S1',name:'One'},{id:'S2',name:'Two'}];state.hidden=new Set();
  sceneOptions.canvasSelection=sceneWindow.CanvasSelection.create();sceneOptions.canvasHover=sceneWindow.CanvasHover.create({isEndpointPoint:()=>false});
  sceneOptions.readServices.reads.allHatches=()=>{read('hatches');return state.scope.hatches;};
  sceneOptions.readServices.geometryAppearance.isVisibleSketchId=id=>{read('sketch-visible');return !state.hidden.has(id);};
  sceneOptions.readServices.geometryAppearance.isVisibleSketchElement=item=>{read('element-visible');return item.visible!==false&&!state.hidden.has(item.sketchId);};
  sceneOptions.readServices.hatches.resolvedHatchBoundary=hatch=>{read('boundary');if(state.boundaryFailure)throw state.boundaryFailure;return hatch.resolved;};
  sceneOptions.readServices.hatches.hatchBoundaryGeometryItems=()=>{read('boundary-items');return state.boundaryItems??[];};
 });
 const {sceneState:state}=f,selection=f.editing.interaction.selection,hover=f.editing.interaction.hover,paints=[],fills=[];
 f.state.ready=false;f.calls.length=0;f.reads.length=0;
 f.ctx.clip=(...args)=>{assert.equal(f.state.ready,true);f.calls.push(['clip',...args]);};
 const fill=f.ctx.fill;f.ctx.fill=(...args)=>{fills.push({color:f.ctx.fillStyle,alpha:f.ctx.globalAlpha});if(state.fillFailure)throw state.fillFailure;return fill(...args);};
 state.command={regions:[],preview:null};state.commandReads=0;
 function readCommand(){assert.equal(f.state.ready,true);state.commandReads++;return state.command;}
 const originalHatch=sceneWindow.HatchRenderer,originalStack=sceneWindow.DrawingStack;
 probe.order=[];probe.ports={};
 sceneWindow.HatchRenderer={...originalHatch,create(ports){probe.order.push('content');probe.ports.content=ports;if(probe.failAt==='content')throw probe.error;return originalHatch.create(ports);},
  createLayer(ports){probe.order.push('layer');probe.ports.layer=ports;if(probe.failAt==='layer')throw probe.error;return probe.layer=originalHatch.createLayer(ports);}};
 sceneWindow.DrawingStack={create(ports){probe.order.push('stack');probe.ports.stack=ports;if(probe.failAt==='stack')throw probe.error;
  const painters=Object.fromEntries(Object.entries(ports.painters).map(([name,paint])=>[name,(...args)=>{paints.push([name,...args]);return paint.apply(ports.painters,args);}]));
  return probe.stack=originalStack.create({...ports,painters});}};
 let rendering,stack,framePreparation;
 const publication=composed==='published'?sceneWindow.CanvasDisplay.prepareRendering():null;
 try{
  if(publication)rendering=publication.prepareHatchFrame(f.scene,{readCommand});
  else if(composed)rendering=f.scene.createHatchRendering({readCommand});
  else{
   const {Line,Circle,Arc,Spline}=sceneWindow.GeometrySolver,{hatchAppearanceForDisplay,hatchPatternOrigin}=sceneWindow.HatchData;
   const {drawLines,drawCircles,drawArcs,drawSplines}=f.scene.geometry,{isVisibleSketchId,isVisibleSketchElement,isVisibleValue}=options.readServices.geometryAppearance;
   const {visibleWorldBounds}=f.display.viewport;
   const {drawResolvedHatchContent}=sceneWindow.HatchRenderer.create({viewport:f.display.viewport,visibleWorldBounds:()=>f.workspace.exportRenderer.frame?.worldBounds||visibleWorldBounds(),canvasThemeColor:options.canvasThemeColor,isVisibleValue});
   const layer=sceneWindow.HatchRenderer.createLayer({ctx:f.ctx,drawResolvedHatchContent,hatchBoundaryGeometryItems:options.readServices.hatches.hatchBoundaryGeometryItems,
    boundaryPainters:[{type:Line,draw:drawLines},{type:Circle,draw:drawCircles},{type:Arc,draw:drawArcs},{type:Spline,draw:drawSplines}],
    allHatches:options.readServices.reads.allHatches,isVisibleSketchId,isSidebarHighlightedElement:options.isSidebarHighlightedElement,hatchAppearanceForDisplay,isConstraintOperandSelected:f.scene.commandTargets.isConstraintOperandSelected,canvasSelection:selection,
    activeSketchId:options.sketches.activeSketchId,readHover:()=>hover.current,resolvedHatchBoundary:options.readServices.hatches.resolvedHatchBoundary,hatchPatternOrigin,
    isExporting:()=>Boolean(f.workspace.exportRenderer.frame),sketchAlpha:f.scene.sketchStyle.sketchAlpha,readMode:f.editing.interaction.lifecycle.readMode,readCommand});
   function drawHatches(...args){return layer.drawHatches(...args);}
   rendering={layer,drawHatches,createStack:()=>sceneWindow.DrawingStack.create({currentScope:options.currentScope,activeSketchId:options.sketches.activeSketchId,geometryReads:options.readServices.reads,
    isVisibleSketchId,isVisibleSketchElement,hatchAppearanceForDisplay,isVisibleValue,painters:{hatch:items=>drawHatches(items,{includePreview:false}),line:drawLines,circle:drawCircles,arc:drawArcs,spline:drawSplines}})};
  }
  assert.deepEqual(probe.order,['content','layer']);assert.deepEqual(f.reads,[]);probe.order.push('between');
  if(composed==='frame'||publication){framePreparation=rendering.prepareFrame();stack=framePreparation.stack;}else stack=rendering.createStack();
 }finally{sceneWindow.HatchRenderer=originalHatch;sceneWindow.DrawingStack=originalStack;}
 assert.deepEqual(f.reads,[]);assert.deepEqual(f.calls,[]);assert.equal(state.commandReads,0);f.state.ready=true;
 const hatch=(id,sketchId='S1',drawingOrder=1)=>({id,sketchId,drawingOrder,appearance:{patternType:'solid',color:'#556677',opacity:0.5},
  resolved:{ok:true,loops:[{points:[{x:0,y:0},{x:20,y:0},{x:20,y:20},{x:0,y:20}]}]}});
 const line=(id,sketchId='S1',drawingOrder=2)=>Object.assign(new sceneWindow.GeometrySolver.Line(id,new sceneWindow.GeometrySolver.Point(id+'A',0,0),new sceneWindow.GeometrySolver.Point(id+'B',20,0)),{sketchId,drawingOrder});
 return {...f,selection,hover,rendering,drawingStack:stack,framePreparation,publication,probe,options,paints,fills,hatch,line};
}

function hatchFrameFixture(prepared) {
 const f=hatchStackSceneFixture(prepared==='published'?'published':prepared?'frame':true),original=sceneWindow.CanvasSurface;
 const frame={},events=[];let ports;
 const input={rectangle:{preview:()=>null},snap:{active:null},pointer:{lastWorld:null},readPngCommand:()=>null,
  referenceImageLayer:{drawImages(){'use strict';assert.equal(this,undefined);events.push('images');},drawOverlays(){}},
  dimensions:{draw(){}},annotations:{draw(){},drawPreview(){}},authoringPreview:{},placements:{},offsetPreview:{},recordDraw(){},
  drawHatches:()=>assert.fail('use the owned Hatch painter'),drawDrawingStack:()=>assert.fail('use the prepared stack')};
 f.state.ready=false;
 sceneWindow.CanvasSurface={...original,createFrameRenderer(options){ports=options;return frame;}};
 let result;
 try{
  result=prepared?f.framePreparation.createFrame(input):f.scene.createFrame({...input,
   drawHatches:f.rendering.drawHatches,drawDrawingStack:f.drawingStack.drawDrawingStack});
 }finally{sceneWindow.CanvasSurface=original;}
 assert.deepEqual(f.reads,[]);assert.deepEqual(f.calls,[]);assert.deepEqual(events,[]);f.state.ready=true;
 return {...f,frame,events,ports,result,input};
}

test('Hatch frame preparation creates the same real stack at its separate cold stage and returns the actual frame API',()=>{
 const f=hatchFrameFixture(true);
 assert.ok(Object.isFrozen(f.framePreparation));assert.equal(f.framePreparation.stack,f.probe.stack);
 assert.deepEqual(f.probe.order,['content','layer','between','stack']);assert.equal(f.result.frame,f.frame);
 assert.ok(Object.isFrozen(f.result));assert.equal(f.ports.canvas,f.canvas);assert.equal(f.ports.ctx,f.ctx);
 assert.equal(f.ports.viewport,f.display.viewport);assert.equal(f.ports.recordDraw,f.input.recordDraw);
 assert.equal(typeof f.result.overlays.drawSelectionRect,'function');
});

test('prepared and explicit frames share real Hatch preview, drawing-order painters and live geometry without recreating the stack',()=>{
 const results=[];
 for(const prepared of [false,true]){
  const f=hatchFrameFixture(prepared),h=f.hatch('H1'),l=f.line('L1');
  f.sceneState.scope.hatches.push(h);f.sceneState.scope.lines.push(l);f.sceneState.mode='hatch';
  f.sceneState.command.regions=[{resolved:h.resolved,selected:true}];
  f.ports.drawContent();assert.deepEqual(f.events,['images']);assert.deepEqual(f.paints.map(p=>p[0]),['hatch','line','circle','arc','spline']);
  assert.equal(f.paints[1][1][0],l);assert.ok(f.fills.length>0);
  const reads=f.sceneState.commandReads;assert.ok(reads>0);f.drawingStack.drawDrawingStack();assert.equal(f.sceneState.commandReads,reads,'stack excludes preview');
  const next=f.line('L2','S1',3);f.sceneState.scope.lines=[next];f.paints.length=0;
  f.ports.drawContent();assert.equal(f.paints[1][1][0],next);assert.equal(f.probe.order.filter(s=>s==='stack').length,1);
  results.push(JSON.stringify({events:f.events,paints:f.paints.map(p=>[p[0],p[1].map(i=>i.id)]),fills:f.fills}));
 }
 assert.equal(results[1],results[0]);
});

test('Hatch frame preparation propagates stack and later frame failures without replacing or rebuilding its successful stack',()=>{
 const error=new Error('stack construction'),probe={failAt:'stack',error};
 assert.throws(()=>hatchStackSceneFixture('frame',probe),value=>value===error);
 assert.deepEqual(probe.order,['content','layer','between','stack']);
 const f=hatchFrameFixture(true),original=sceneWindow.CanvasSurface,frameError=new Error('frame construction');
 sceneWindow.CanvasSurface={...original,createFrameRenderer(){throw frameError;}};
 try{
  assert.throws(()=>f.framePreparation.createFrame(f.input),value=>value===frameError);
  const spreadError=new Error('frame option read');
  assert.throws(()=>f.framePreparation.createFrame({get dimensions(){throw spreadError;}}),value=>value===spreadError);
 }finally{sceneWindow.CanvasSurface=original;}
 assert.equal(f.framePreparation.stack,f.drawingStack);assert.equal(f.probe.order.filter(s=>s==='stack').length,1);
 f.ports.drawContent();assert.deepEqual(f.events,['images']);
});

test('Hatch pipeline shares its native layer, stack and frame with the published Canvas draw port',()=>{
 const f=hatchFrameFixture('published'),value={};let calls=0;
 assert.equal(f.rendering.layer,f.probe.layer);assert.equal(f.framePreparation.stack,f.probe.stack);
 assert.deepEqual(f.probe.order,['content','layer','between','stack']);assert.equal(f.result.frame,f.frame);
 f.frame.draw=function(){assert.equal(this,f.frame);assert.equal(arguments.length,0);calls++;return value;};
 assert.equal(f.publication.drawCanvas('ignored'),value);assert.equal(calls,1);
});

test('Hatch pipeline keeps construction stages cold, preserves native calls and retains the previous frame on failure',()=>{
 const publication=sandbox.window.CanvasDisplay.prepareRendering(),independent=sandbox.window.CanvasDisplay.prepareRendering();
 const events=[],layer={},stack={},options={},input={},value={},failure=new Error('pipeline');let failAt=null;
 const unready=()=>assert.throws(()=>publication.drawCanvas(),error=>error.name==='ReferenceError');
 const renderer={draw(){assert.equal(this,renderer);assert.equal(arguments.length,0);return value;}};
 const frame=Object.freeze({get frame(){events.push('renderer');if(failAt==='renderer')throw failure;return renderer;}});
 function build(actual){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,1);assert.equal(actual,input);events.push('frame');if(failAt==='frame')throw failure;return frame;}
 const scene={createHatchRendering(actual){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,1);assert.equal(actual,options);events.push('hatch');if(failAt==='hatch')throw failure;
  return {layer,prepareFrame(){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,0);events.push('stack');if(failAt==='stack')throw failure;return {stack,createFrame:build};}};}};
 const prepared=publication.prepareHatchFrame(scene,options);assert.ok(Object.isFrozen(prepared));assert.equal(prepared.layer,layer);assert.deepEqual(events,['hatch']);unready();
 const ready=prepared.prepareFrame();assert.equal(ready.stack,stack);assert.deepEqual(events,['hatch','stack']);unready();
 assert.equal(ready.createFrame(input),frame);assert.deepEqual(events,['hatch','stack','frame','renderer']);assert.equal(publication.drawCanvas(),value);
 for(const stage of ['hatch','stack','frame','renderer']){failAt=stage;
  assert.throws(()=>stage==='hatch'?publication.prepareHatchFrame(scene,options):stage==='stack'?prepared.prepareFrame():ready.createFrame(input),error=>error===failure);
  assert.equal(publication.drawCanvas(),value);
 }
 assert.throws(()=>independent.drawCanvas(),error=>error.name==='ReferenceError');
 failAt=null;const other=independent.prepareHatchFrame(scene,options).prepareFrame();assert.equal(other.createFrame(input),frame);assert.equal(independent.drawCanvas(),value);
});

test('scene Hatch and stack assembly shares real content, painter and query owners at separate cold construction stages',()=>{
 for(const composed of [false,true]){
  const f=hatchStackSceneFixture(composed),{ports:p}=f.probe;
  assert.deepEqual(f.probe.order,['content','layer','between','stack']);assert.equal(f.rendering.layer,f.probe.layer);assert.equal(f.drawingStack,f.probe.stack);
  assert.equal(p.layer.ctx,f.ctx);assert.equal(p.content.viewport,f.display.viewport);assert.equal(p.layer.canvasSelection,f.selection);
  assert.equal(p.layer.isConstraintOperandSelected,f.scene.commandTargets.isConstraintOperandSelected);assert.equal(p.layer.sketchAlpha,f.scene.sketchStyle.sketchAlpha);
  assert.equal(p.layer.hatchBoundaryGeometryItems,f.options.readServices.hatches.hatchBoundaryGeometryItems);
  assert.equal(p.stack.geometryReads,f.options.readServices.reads);assert.equal(p.stack.isVisibleSketchElement,f.options.readServices.geometryAppearance.isVisibleSketchElement);
  assert.equal(p.layer.boundaryPainters[0].type,sceneWindow.GeometrySolver.Line);assert.equal(p.layer.boundaryPainters[0].draw,f.scene.geometry.drawLines);
  assert.equal(p.stack.painters.line,f.scene.geometry.drawLines);assert.equal(f.rendering.drawHatches.length,0);
  const h=f.hatch('H1'),l=f.line('L1');f.sceneState.scope.hatches.push(h);f.sceneState.scope.lines.push(l);
  f.drawingStack.drawDrawingStack();assert.deepEqual(f.paints.map(e=>e[0]),['hatch','line','circle','arc','spline']);
  assert.equal(f.paints[0][1],f.sceneState.scope.hatches);assert.equal(f.paints[1][1][0],l);assert.equal(f.sceneState.commandReads,0);assert.equal(f.stack.length,0);
 }
});

test('scene Hatch and stack composition preserves sorted batching, preview exclusion, live visibility/selection and export bounds',()=>{
 const results=[];
 for(const composed of [false,true]){
  const f=hatchStackSceneFixture(composed),h=f.hatch('H2','S2',7),l=f.line('L1','S1',1);f.sceneState.scope.hatches.push(h);f.sceneState.scope.lines.push(l);
  f.sceneState.mode='hatch';f.sceneState.command.regions=[{resolved:h.resolved,selected:true}];
  f.drawingStack.drawDrawingStack();assert.deepEqual(f.paints.map(e=>e[0]),['hatch','line']);assert.equal(f.sceneState.commandReads,0);
  const order=f.drawingStack.drawingStackEntries().map(e=>[e.kind,e.item.id]);f.sceneState.hidden.add('S2');f.fills.length=0;f.rendering.drawHatches([h],{includePreview:false});assert.equal(f.fills.length,0);
  f.sceneState.hidden.clear();h.sketchId='S1';f.selection.set('hatches',[h]);f.hover.update({hatch:h});f.fills.length=0;
  const strokes=[],stroke=f.ctx.stroke;
  f.ctx.stroke=(...args)=>{strokes.push(f.ctx.strokeStyle);return stroke(...args);};
  f.rendering.drawHatches([h],{includePreview:false});const normal=f.fills[0];assert.ok(normal.color.includes('556677'));
  assert.equal(strokes.length,1);assert.ok(strokes[0].includes('1565e8'));
  f.rendering.drawHatches([],{includePreview:true});assert.ok(f.sceneState.commandReads>0);const reads=f.sceneState.commandReads;
  f.workspace.exportRenderer.render({x:0,y:0,width:10,height:10},{x:2,y:2});assert.equal(f.probe.ports.content.visibleWorldBounds(),f.workspace.exportRenderer.frame.worldBounds);
  f.fills.length=0;strokes.length=0;f.rendering.drawHatches([h]);const exported=f.fills[0];assert.deepEqual(exported,normal);assert.equal(strokes.length,0);assert.equal(f.sceneState.commandReads,reads);
  f.workspace.exportRenderer.restore();assert.equal(f.stack.length,0);
  results.push(JSON.stringify({order,normal,exported,model:f.sceneState.scope}));
 }
 assert.equal(results[1],results[0]);
});

test('scene Hatch and stack keep constructor, query and paint failure identity and existing partial-state boundaries',()=>{
 for(const composed of [false,true]){
  for(const failAt of ['content','layer','stack']){const probe={failAt,error:new Error(failAt)};assert.throws(()=>hatchStackSceneFixture(composed,probe),value=>value===probe.error);
   const order=['content','layer','between','stack'];assert.deepEqual(probe.order,order.slice(0,order.indexOf(failAt)+1));}
  for(const failAt of ['scope','boundary','fill']){
   const f=hatchStackSceneFixture(composed),error=new Error(failAt),model=f.sceneState.scope,h=f.hatch('H1');model.hatches.push(h);
   if(failAt==='scope')f.sceneState.failure=error;else if(failAt==='boundary')f.sceneState.boundaryFailure=error;else f.sceneState.fillFailure=error;
   assert.throws(()=>failAt==='scope'?f.drawingStack.drawDrawingStack():f.rendering.drawHatches([h]),value=>value===error);
   assert.equal(f.sceneState.scope,model);assert.equal(model.hatches[0],h);assert.equal(f.stack.length,failAt==='fill'?1:0);
  }
 }
});
function preparedWorkspaceFixture(composed, probe) {
  'use strict';
  probe ||= {};
  let seed;
  const f = sceneFixture(true, value => { seed = value.sceneOptions; }), w = sceneWindow, state = f.sceneState;
  f.state.ready = false; f.calls.length = 0; f.reads.length = 0;
  const pending = w.PendingCommandSession.create({}), targets = w.ConstraintTargetSession.create({});
  const pointer = Object.fromEntries(['down','move','finish','leave','doubleClick'].map(name => [name, () => f.calls.push(name)]));
  const sessions = { pending, targets, pointer, preview: { pointer: null } }, interaction = { ...f.editing.interaction, lifecycle: { ...f.editing.interaction.lifecycle, active: () => false, setMode: value => { state.mode = value; } } };
  const settings = { applicationText: seed.applicationText, get theme() { return state.theme || 'light'; }, get language() { return state.language; } };
  const presentation = { settings, draw: () => f.calls.push('draw'), setHint: () => f.calls.push('hint'), updatePropertiesUI: () => f.calls.push('properties'),
    readCommandPanel: () => null, get selectedItem() { return state.panel; }, profiler: { phase(label, work) { assert.equal(this, undefined); f.calls.push(label); return work(); } } };
  const readServices = { ...seed.readServices, reads: { ...seed.readServices.reads, withGeometryReadCache: work => { f.calls.push('cache'); return work(); } },
    dimensionAppearance: { effectiveDimensionAppearance: () => w.Appearance.DEFAULT_DIMENSION_APPEARANCE, dimensionDisplayState: () => w.Appearance.DEFAULT_DIMENSION_APPEARANCE } };
  const documentWorkspace = { workspace: { current: seed.currentScope }, sketches: seed.sketches };
  if (probe.configureOwners) probe.configureOwners({ documentWorkspace, sessions, pending, state, f });
  f.browser.devicePixelRatio = 2; f.browser.ResizeObserver = class { observe() { f.calls.push('observe'); } disconnect() {} };
  const originals = new Map(); probe.order = []; probe.ports = {}; probe.results = {}; probe.calls = f.calls;
  const factories = [['CanvasViewControls','create','controls'],['CanvasViewport','create','viewport'],['CanvasNavigation','create','navigation'],['CanvasZoomControl','create','zoom'],
    ['CanvasSurface','create','surface'],['CanvasExport','createRenderer','export'],['CanvasWorkspaceLayout','create','layout'],['CanvasInputBinding','createDragPointer','dragPointer'],
    ['DimensionDisplay','createForScene','dimensions'],['DimensionInput','createForDocument','input'],['GeometryPresentation','createCommandTargets','targets'],['GeometryPresentation','createSketchStyle','style'],
    ['GeometryDisplay','create','geometry'],['InteractionOverlayRenderer','create','overlay'],['DrawingBounds','create','bounds'],['PlacementPreviewRenderer','create','placementRenderer'],
    ['PlacementPreviewRenderer','createLayer','placementLayer'],['CanvasInputBinding','createCommandRouting','routing'],['CanvasInputBinding','create','inputBinding'],['PngExport','create','png']];
  for (const [namespace, method, name] of factories) {
    if (!originals.has(namespace)) { originals.set(namespace, w[namespace]); w[namespace] = { ...w[namespace] }; }
    const original = originals.get(namespace)[method];
    w[namespace][method] = ports => { probe.beforeCreate?.(name); probe.order.push(name); probe.ports[name] = ports; if (probe.failAt === name) throw probe.marker; return probe.results[name] = original(ports); };
  }
  let prepared, controls, color, display, workspace, scene, placement, binding, png;
  try {
    if (composed) { prepared = (probe.lifecycle || w.CanvasDisplay).prepareForWorkspace({ canvas: f.canvas, document: f.document, window: f.browser, ctx: f.ctx, documentWorkspace, readServices, interaction, sessions, presentation }); controls = prepared.controls; color = prepared.canvasThemeColor; }
    else { controls = w.CanvasViewControls.create({ document: f.document, window: f.browser, setHint: presentation.setHint, draw: presentation.draw }); color = value => w.CanvasThemeColors.color(value, settings.theme); }
    assert.deepEqual(probe.order, ['controls']); assert.deepEqual(f.reads, []);
    const displayOptions = { initialScale: 2, minLength: 1e-6, fitVisibleGeometry: () => true, flushPointerMoves: () => f.calls.push('flush'), syncDimensionValueInput: () => f.calls.push('sync') };
    if (probe.lifecycle) delete displayOptions.syncDimensionValueInput;
    if (probe.configureDisplay) probe.configureDisplay(displayOptions);
    display = composed ? (composed === 'scale' || probe.lifecycle ? prepared.createForBrowser(displayOptions) : prepared.createForEditing(displayOptions)) : w.CanvasDisplay.create({ ...displayOptions, canvas: f.canvas, document: f.document, minZoom: .002, maxZoom: 20000000, draw: presentation.draw, setHint: presentation.setHint });
    if (probe.afterDisplay) probe.afterDisplay(display);
    const dimensionInput = { syncHighlight() {}, scheduleFrame() {}, evaluateDimensionExpressionDraft: (_c,text) => Number(text), expressionFromUserInput: text => text,
      cancelPendingCommand() {}, startDistanceValueInput() {}, submitOffsetValue() {}, submitDistanceValue() {} };
    if (probe.configureInput) probe.configureInput(dimensionInput);
    const workspaceOptions = { dimensionScene: { onExpressionMark() {} }, dimensionInput, drawCanvas: () => f.calls.push('content'), closeContextMenu: () => f.calls.push('close'), applySketchTreeWidth: () => f.calls.push('tree') };
    const createWorkspace = options => probe.lifecycle ? display.createWorkspaceForPanel(probe.panel || w.CanvasWorkspaceLayout.prepare({ document: f.document }), options)
      : composed === 'browser' ? display.createEditingWorkspaceForBrowser(options) : display.createEditingWorkspace(options);
    const buildWorkspace = probe.wrapWorkspace ? options => probe.wrapWorkspace(createWorkspace, options, f.document) : createWorkspace;
    workspace = buildWorkspace(composed ? workspaceOptions : { ...workspaceOptions,
      dimensionScene: { ...workspaceOptions.dimensionScene, currentLines: () => documentWorkspace.workspace.current().lines, minLineLength: 1e-6, canvasThemeColor: color, appearance: readServices.dimensionAppearance, sketches: seed.sketches },
      dimensionInput: { ...dimensionInput, pending }, ctx: f.ctx, readPixelRatio: () => f.browser.devicePixelRatio || 1, ResizeObserverClass: f.browser.ResizeObserver,
      withGeometryReadCache: readServices.reads.withGeometryReadCache, isValueInputPending: () => pending.current && ['distance-value','offset-value'].includes(pending.current.type),
      window: f.browser, updatePropertiesUI: presentation.updatePropertiesUI, applicationText: settings.applicationText, readLanguage: () => settings.language });
    const { Point, commandTargets, sketchStyle, canvasSelection, canvasHover, pointUsage, resolvedLoopBounds, hatchAppearanceForDisplay, ...common } = seed;
    for (const name of ['currentScope','sketches','readServices','viewState','canvasThemeColor','applicationText']) delete common[name];
    const sceneOptions = { ...common, solveState: f.editing.solveState, analysis: { statusOf: () => state.status }, operandElement: operand => operand.element,
      instanceSources: { includesRef: () => false }, projection: { includes: () => false }, instances: { reference: null, sources: [] } };
    probe.sceneOptions = sceneOptions;
    scene = workspace.createSceneForEditing(composed ? sceneOptions : { ...sceneOptions, currentScope: documentWorkspace.workspace.current, sketches: seed.sketches, readServices, interaction, targets, pending,
      readPanelSelection: () => presentation.selectedItem, viewState: controls.state, canvasThemeColor: color, applicationText: settings.applicationText });
    const placementOptions = { geometry: scene.geometry, annotations: { drawAnnotationLeader() {}, drawAnnotationText() {} }, hatchLayer: { drawResolvedHatch() {} }, blockPlacementCommand: {}, geometryInstanceCommand: {}, createBlockProjectionBundle() {} };
    placement = workspace.createPlacementPreview(composed ? placementOptions : { ...placementOptions, readServices, interaction, sessions });
    const inputOptions = { readPngExportCommand: () => null, blankCanvasGesture: {}, isBlankCommandPanelPoint: () => false, scheduler: { flush() {} } };
    const { phase } = presentation.profiler;
    binding = workspace.createInputBinding(composed ? inputOptions : { ...inputOptions, pointer, readCommandPanel: presentation.readCommandPanel, profileCommit: work => phase('commit',work) });
    const pngOptions = { documentName: () => 'untitled', prepareImages: async () => {}, fileSession: { busy: false }, findSnap: () => null, flushPointerMove() {} };
    png = workspace.createPngExport(composed ? pngOptions : { ...pngOptions, drawOperationLifecycle: interaction.lifecycle, pendingCommandSession: pending, constraintTargetSession: targets });
  } finally { for (const [namespace, original] of originals) w[namespace] = original; }
  assert.deepEqual(f.reads, []); assert.ok(f.calls.every(call => Array.isArray(call) && call[0] === 'element')); f.state.ready = true;
  return { ...f, prepared, controls, color, display, workspace, scene, placement, binding, png, pending, targets, sessions, interaction, documentWorkspace, readServices, presentation, probe };
}

test('Canvas workspace preparation preserves staged construction and shares actual controls, viewport, context and editing owners', () => {
  const raw = preparedWorkspaceFixture(false), f = preparedWorkspaceFixture(true), p = f.probe.ports, r = f.probe.results;
  assert.deepEqual(f.probe.order, raw.probe.order); assert.deepEqual(f.calls, raw.calls); assert.ok(Object.isFrozen(f.prepared));
  assert.equal(f.controls, r.controls); assert.equal(f.display.viewport, r.viewport); assert.equal(f.workspace.surface, r.surface); assert.equal(f.workspace.dimensions.display, r.dimensions.display);
  assert.equal(f.scene.geometry, r.geometry); assert.equal(f.placement, r.placementLayer); assert.equal(f.binding, r.inputBinding); assert.equal(f.png, r.png);
  for (const name of ['surface','export','layout','dimensions','placementRenderer']) assert.equal(p[name].viewport, f.display.viewport, name);
  assert.equal(p.geometry.ctx, f.ctx); assert.equal(p.geometry.viewState, f.controls.state); assert.equal(p.targets.readMode, f.interaction.lifecycle.readMode);
  assert.equal(p.input.pending, f.pending); assert.equal(p.routing.canvasPoint, f.display.viewport.canvasPoint); assert.equal(p.routing.pointer, f.sessions.pointer); assert.equal(p.png.pendingCommandSession, f.pending); assert.equal(p.png.constraintTargetSession, f.targets);
  assert.equal(p.dimensions.appearance, f.readServices.dimensionAppearance); assert.equal(p.dimensions.canvasThemeColor, f.color);
});

test('Properties layout ports stay unpublished through native layout, dimensions and input construction', () => {
  for (const failAt of [undefined, 'layout', 'dimensions', 'input']) {
    let panel, workspace; const marker = new Error('workspace phase'), phases = [];
    const unready = () => assert.throws(panel.setPropertiesPanelCollapsed, { name: 'ReferenceError', message: "Cannot access 'canvasWorkspaceLayout' before initialization" });
    const build = () => preparedWorkspaceFixture(true, { failAt, marker,
      wrapWorkspace(factory, options, document) { panel = sceneWindow.CanvasWorkspaceLayout.prepare({ document }); return workspace = panel.createWorkspace(factory, options); },
      beforeCreate(name) { if (panel && ['layout', 'dimensions', 'input'].includes(name)) { phases.push(name); unready(); } },
    });
    if (failAt) { assert.throws(build, error => error === marker); unready(); }
    else { const f = build(); assert.equal(workspace.layout, f.workspace.layout); assert.deepEqual(phases, ['layout', 'dimensions', 'input']); assert.equal(panel.setPropertiesPanelCollapsed(true), undefined); }
  }
});

test('Canvas scene appearance defaults share the actual display configuration while explicit values and the raw API remain distinct', () => {
  const f = preparedWorkspaceFixture(true), options = { ...f.probe.sceneOptions }, original = sceneWindow.GeometryDisplay;
  delete options.constructionAlpha;
  let actual, input;
  sceneWindow.GeometryDisplay = { ...original, create(value) { input = value; return actual = original.create(value); } };
  try {
    f.state.ready = false; f.calls.length = 0; f.reads.length = 0;
    const normal = f.workspace.createSceneWithAppearance(options);
    assert.equal(normal.geometry, actual); assert.equal(input.constructionAlpha, .72); assert.equal(normal.geometry.constructionAlpha, .72);
    for (const constructionAlpha of [0, .34, null, undefined]) {
      const scene = f.workspace.createSceneWithAppearance({ ...options, constructionAlpha });
      assert.equal(scene.geometry, actual); assert.equal(input.constructionAlpha, constructionAlpha); assert.equal(scene.geometry.constructionAlpha, constructionAlpha);
    }
    assert.equal(f.workspace.createSceneForEditing(options).geometry.constructionAlpha, undefined);
    assert.deepEqual(f.calls, []); assert.deepEqual(f.reads, []);
  } finally { sceneWindow.GeometryDisplay = original; }
});

test('Canvas workspace preparation preserves live scope, language, theme, DPR, pending resize and original zoom bounds', () => {
  const run = composed => {
    const f = preparedWorkspaceFixture(composed); f.calls.length = 0; f.reads.length = 0;
    f.sceneState.theme = 'dark'; f.sceneState.language = 'ja';
    assert.equal(f.color('#ffffff'), sceneWindow.CanvasThemeColors.color('#ffffff','dark')); assert.equal(f.probe.ports.layout.readLanguage(), 'ja');
    f.sceneState.scope = { points: [], lines: [], circles: [], arcs: [], splines: [], annotations: [], hatches: [], referenceImages: [] };
    const p1 = Object.assign(new sceneWindow.GeometrySolver.Point('P1',0,0),{sketchId:'S1'}), p2 = Object.assign(new sceneWindow.GeometrySolver.Point('P2',20,10),{sketchId:'S1'});
    const line = Object.assign(new sceneWindow.GeometrySolver.Line('L1',p1,p2),{sketchId:'S1'}); f.sceneState.scope.lines.push(line); f.sceneState.scope.points.push(p1,p2);
    assert.equal(f.probe.ports.dimensions.currentLines()[0], line); f.scene.geometry.drawLines([line]); const bounds = f.scene.bounds.allGeometryBounds();
    f.browser.devicePixelRatio = 3; f.workspace.surface.syncCanvasBitmapSize(160,80); assert.equal(f.canvas.width,480);
    f.pending.replace({type:'distance-value'}); f.probe.ports.surface.onResize(); assert.equal(f.calls.at(-1),'sync'); f.pending.clear(); f.probe.ports.surface.onResize(); assert.equal(f.calls.at(-1),'draw');
    f.display.navigation.setScale(1e12); const max = f.display.viewport.scale; f.display.navigation.setScale(1e-12); const min = f.display.viewport.scale;
    assert.equal(max,20000000); assert.equal(min,.002);
    return JSON.parse(JSON.stringify({calls:f.calls,reads:f.reads,strokes:f.strokes,bounds,min,max}));
  };
  assert.deepEqual(run(true),run(false));
});

test('Canvas staged workspace assembly keeps constructor failures and existing partially created owners without extra startup', () => {
  for (const failAt of ['controls','viewport','navigation','zoom','surface','export','layout','dragPointer','dimensions','input','targets','style','geometry','overlay','bounds','placementRenderer','placementLayer','routing','inputBinding','png']) {
    const marker = new Error(failAt), raw = {failAt,marker}, composed = {failAt,marker};
    for (const [mode,probe] of [[false,raw],[true,composed]]) assert.throws(() => preparedWorkspaceFixture(mode,probe), error => error === marker);
    assert.deepEqual(composed.order,raw.order,failAt); assert.deepEqual(composed.calls,raw.calls,failAt); assert.equal(composed.order.at(-1),failAt);
  }
});

function dimensionTraversalFixture(composed, failure, probe) {
  'use strict';
  probe ||= {}; probe.events = []; probe.draws = []; probe.marker ||= new Error('dimension traversal failure');
  const w = sceneWindow, original = w.DimensionPresentation;
  const state = { ready: false, active: 'S1', scope: { constraints: [] }, hidden: null, dragged: null, expression: false };
  const check = name => { assert.equal(state.ready, true); probe.events.push(name); if (failure === name) throw probe.marker; };
  const construct = name => { probe.events.push(name); if (failure === name) throw probe.marker; };
  w.DimensionPresentation = { ...original,
    createLabel: () => Object.freeze({ label: constraint => { check('label'); return constraint.id; } }),
    createPainter: () => Object.freeze({ drawDimension: function (...args) { assert.equal(this, undefined); check('paint'); probe.draws.push(args); } }),
    createSelectionBounds(input) { construct('bounds'); probe.boundsPorts = input; return probe.bounds = original.createSelectionBounds(input); },
    createLayer(input) { construct('layer'); probe.ports = input; return probe.layer = original.createLayer(input); },
  };
  let f, traversal;
  try {
    f = preparedWorkspaceFixture(true);
    const sketches = f.documentWorkspace.sketches, appearance = f.readServices.geometryAppearance;
    sketches.isActiveSketchConstraint = constraint => { check('active'); return constraint.sketchId === state.active; };
    sketches.constraintSketchId = constraint => constraint.sketchId;
    appearance.isVisibleSketchId = id => { check('visible'); return id !== state.hidden; };
    f.interaction.selection.inspectionContains = () => false; f.interaction.selection.constraintSelectedInCanvas = () => false;
    const input = { currentScope: () => { check('scope'); return state.scope; },
      readDraggedDimension: () => { check('drag'); return state.dragged; }, dimensionUsesExpression: () => { check('expression'); return state.expression; } };
    traversal = composed ? f.workspace.createDimensionTraversal(input) : f.workspace.dimensions.display.createTraversal({
      ...input, isActiveSketchConstraint: sketches.isActiveSketchConstraint, isVisibleSketchId: appearance.isVisibleSketchId,
      constraintSketchId: sketches.constraintSketchId, isVisibleValue: appearance.isVisibleValue, canvasSelection: f.interaction.selection,
      readHoverDimension: () => f.interaction.hover.current.dimension, readPending: () => f.pending.current,
      readExportFrame: () => f.workspace.exportRenderer.frame, readConstraintStatus: () => f.controls.state.constraintStatus,
      sketchAlpha: f.scene.sketchStyle.sketchAlpha,
      inactiveColor: w.GeometryPresentation.INACTIVE_CONSTRAINT_STATUS_COLOR, dimensionLabelForConstraint: f.workspace.dimensions.labels.label });
    assert.deepEqual(probe.events, ['bounds', 'layer']);
    assert.equal(traversal.selectionBounds, probe.bounds); assert.equal(traversal.layer, probe.layer);
    assert.equal(probe.ports.canvasSelection, f.interaction.selection);
    assert.equal(probe.ports.dimensionLabelForConstraint, f.workspace.dimensions.labels.label);
  } finally { w.DimensionPresentation = original; }
  f.ctx.measureText = function (text) { assert.equal(this, f.ctx); return { width: String(text).length * 5 }; };
  state.ready = true; probe.events.length = 0;
  const point = new w.GeometrySolver.Point('P1', 0, 0), other = new w.GeometrySolver.Point('P2', 10, 0);
  function constraint(id, sketchId) {
    const value = Object.assign(new w.GeometrySolver.DistanceConstraint(point, other, 10), { id, sketchId });
    value.dimension = f.workspace.dimensions.display.placement.defaultDimensionForTarget(w.DimensionQueries.targetFromConstraint(value));
    return value;
  }
  const active = constraint('active', 'S1'), inactive = constraint('inactive', 'S2'); state.scope.constraints.push(active, inactive);
  return { ...f, state, probe, traversal, active, inactive,
    snapshot() { return JSON.parse(JSON.stringify({ events: probe.events, draws: probe.draws, order: state.scope.constraints.map(c => c.id), calls: f.calls, stack: f.stack.length })); } };
}

test('Canvas dimension traversal shares existing bounds and layer while preserving custom scope, sorting and live interaction/export readers', () => {
  const run = composed => {
    const f = dimensionTraversalFixture(composed); assert.ok(Object.isFrozen(f.traversal)); f.traversal.layer.draw();
    assert.deepEqual(f.probe.draws.map(args => args[2]), ['inactive', 'active']);
    assert.equal(f.probe.draws[0][6], sceneWindow.GeometryPresentation.INACTIVE_CONSTRAINT_STATUS_COLOR);
    assert.equal(f.probe.draws[1][6], null);
    f.controls.constraintStatus.setLatched(true); f.interaction.hover.current = { dimension: f.active }; f.state.dragged = f.inactive;
    f.pending.replace({ type: 'distance-value', constraint: f.active }); f.state.expression = true; f.traversal.layer.draw();
    const editing = f.probe.draws.at(-1); assert.equal(editing[4], true); assert.equal(editing[5].hidden, true); assert.equal(editing[8], true);
    f.workspace.exportRenderer.render({ x: 0, y: 0, width: 10, height: 10 }, { x: 2, y: 2 }); f.traversal.layer.draw();
    assert.equal(f.probe.draws.at(-1)[4], false); assert.equal(f.probe.draws.at(-1)[5], null); assert.equal(f.probe.draws.at(-1)[8], false);
    f.state.scope = { constraints: [f.inactive] }; f.state.hidden = 'S2'; const count = f.probe.draws.length; f.traversal.layer.draw(); assert.equal(f.probe.draws.length, count);
    return f.snapshot();
  };
  assert.deepEqual(run(true), run(false));
});

test('Canvas dimension selection bounds retain real layout metrics, active/hidden short circuits and expression reads', () => {
  const run = composed => {
    const f = dimensionTraversalFixture(composed); const bounds = f.traversal.selectionBounds.read(f.active);
    assert.ok(Number.isFinite(bounds.x1)); assert.ok(bounds.x2 > bounds.x1);
    assert.equal(f.traversal.selectionBounds.read(f.inactive), null);
    f.state.hidden = 'S1'; assert.equal(f.traversal.selectionBounds.read(f.active), null);
    f.state.hidden = null; f.state.active = 'S2'; const other = f.traversal.selectionBounds.read(f.inactive); assert.ok(Number.isFinite(other.y1));
    return { bounds: { ...bounds }, other: { ...other }, snapshot: f.snapshot() };
  };
  assert.deepEqual(run(true), run(false));
});

test('Canvas dimension traversal preserves factory and reader/paint failures, consumed sort and unmatched save state', () => {
  for (const failure of ['bounds', 'layer']) {
    const marker = new Error('dimension traversal failure'), raw = { marker }, composed = { marker };
    assert.throws(() => dimensionTraversalFixture(false, failure, raw), error => error === marker);
    assert.throws(() => dimensionTraversalFixture(true, failure, composed), error => error === marker);
    assert.deepEqual(composed.events, raw.events);
  }
  for (const failure of ['scope', 'active', 'visible', 'drag', 'label', 'expression', 'paint']) {
    const run = composed => { const f = dimensionTraversalFixture(composed, failure);
      assert.throws(() => f.traversal.layer.draw(), error => error === f.probe.marker); return f.snapshot(); };
    assert.deepEqual(run(true), run(false), failure);
  }
});

test('Workspace PNG can use the prepared export owner without changing mode, capture or viewport restoration', async () => {
  const owner = sandbox.window.PngExport.prepare(), f = workspacePngFixture(owner);
  assert.equal(owner.readCommand(), f.feature.command); assert.deepEqual(f.calls, []);
  f.display.viewport.update({ x: 10, y: 20, scale: 4 });
  owner.start(); f.button.dispatchEvent(new Event('click')); assert.equal(f.feature.command.active, true);
  assert.equal(f.state.mode, 'png-export');
  f.feature.command.pick({ x: 0, y: 0 }); f.feature.command.pick({ x: 10, y: 5 }); f.feature.command.onSetting('dpi', 96);
  const viewport = { ...f.display.viewport.snapshot() }, bitmap = [f.canvas.width, f.canvas.height];
  const saving = f.feature.command.onAction('finish'); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.stages, ['picker','fonts']); f.resolveFonts(); await saving;
  assert.deepEqual(f.stages, ['picker','fonts','images','output','copy','blob','write','close']);
  assert.equal(f.workspace.exportRenderer.frame, null); assert.deepEqual([f.canvas.width, f.canvas.height], bitmap);
  assert.deepEqual({ ...f.display.viewport.snapshot() }, viewport); assert.equal(f.state.mode, 'line');
  assert.equal(f.pending.current, null); assert.equal(owner.readCommand(), f.feature.command); f.feature.dispose();
});

test('scene rendering shares the actual fixed-state owner and reads enabled constraints from the current scope at paint time',()=>{
 let fixed;
 const f=sceneFixture(true,({state,sceneOptions,read})=>{
  state.scope.constraints=[];
  fixed=sceneWindow.ConstraintReferences.createFixedState({currentScope:()=>{read('fixed-scope');return state.scope;},sameConstraintDisplayElement:(a,b)=>a===b});
  sceneOptions.fixedState=fixed;delete sceneOptions.pointLockedByLineFixed;delete sceneOptions.findArcEndpointFixedConstraint;
 });
 const G=sceneWindow.GeometrySolver,p=Object.assign(new G.Point('p',0,0),{sketchId:'S1',kind:'explicit'}),q=Object.assign(new G.Point('q',10,0),{sketchId:'S1'}),line=new G.Line('l',p,q);
 const lock=new G.LineFixedConstraint(line,0,0,10,0);f.sceneState.scope.points=[p];f.sceneState.scope.constraints=[lock];f.selection.points.push(p);
 f.scene.geometry.drawPoints();assert.equal(f.strokes.at(-1).color,'#dc2626');assert.ok(f.reads.includes('fixed-scope'));
 lock.enabled=false;f.scene.geometry.drawPoints();assert.equal(f.strokes.at(-1).color,'#1d4ed8');
 f.sceneState.scope={...f.sceneState.scope,constraints:[]};f.scene.geometry.drawPoints();assert.equal(f.strokes.at(-1).color,'#1d4ed8');assert.equal(f.selection.points[0],p);
});

test('scene fixed-state defaults preserve explicit callbacks and null instead of reading the fallback owner',()=>{
 const error=new Error('unexpected fixed default');
 const f=sceneFixture(true,({sceneOptions})=>{sceneOptions.fixedState=new Proxy({},{get(){throw error;}});sceneOptions.pointLockedByLineFixed=null;});
 const p=Object.assign(new sceneWindow.GeometrySolver.Point('p',0,0),{sketchId:'S1',kind:'explicit'});f.sceneState.scope.points=[p];f.selection.points.push(p);
 assert.throws(()=>f.scene.geometry.drawPoints(),/not a function/);
});

test('Workspace inline input defaults share Parameter functions and cancel the actual Pending owner with the original argument and result boundary',()=>{
 'use strict';
 const events=[],value={result:true},marker=new Error('cancel failed');let pendingOwner,fail=false;
 const evaluate=function(...args){assert.equal(this,undefined);events.push(['evaluate',...args]);return value;};
 const expression=function(...args){assert.equal(this,undefined);events.push(['expression',...args]);return value;};
 const f=preparedWorkspaceFixture(true,{configureOwners({documentWorkspace,sessions,pending}){
  documentWorkspace.parameters={evaluateEditingExpressionDraft:evaluate,expressionFromUserInput:expression};
  pendingOwner={read:pending.read,get current(){return pending.current;},cancel(message){assert.equal(this,pendingOwner);events.push(['cancel',...arguments]);if(fail)throw marker;pending.clear();return value;}};sessions.pending=pendingOwner;
 },configureInput(input){for(const name of ['evaluateDimensionExpressionDraft','expressionFromUserInput','cancelPendingCommand'])delete input[name];}});
 assert.deepEqual(events,[]);const ports=f.probe.ports.input;assert.equal(ports.pending,pendingOwner);assert.equal(ports.evaluateDimensionExpressionDraft,evaluate);assert.equal(ports.expressionFromUserInput,expression);
 const {evaluateDimensionExpressionDraft,expressionFromUserInput,cancelPendingCommand}=ports,extra={extra:true},constraint={id:'D1'};
 assert.equal(evaluateDimensionExpressionDraft(constraint,'p+1',extra),value);assert.equal(expressionFromUserInput('p+1',extra),value);
 f.pending.replace({type:'distance-value'});assert.equal(cancelPendingCommand('cancel',extra),value);assert.equal(f.pending.current,null);assert.equal(events.at(-1).length,2);
 fail=true;assert.throws(()=>cancelPendingCommand(undefined,extra),error=>error===marker);assert.deepEqual(events.at(-1),['cancel',undefined]);
});

test('Workspace input preserves explicit callbacks, null and undefined without reading Parameter defaults',()=>{
 for(const supplied of [null,undefined,()=>false]){
  const marker=new Error('default must stay unread');
  const f=preparedWorkspaceFixture(true,{configureOwners({documentWorkspace}){documentWorkspace.parameters=new Proxy({},{get(){throw marker;}});},configureInput(input){
   for(const name of ['evaluateDimensionExpressionDraft','expressionFromUserInput','cancelPendingCommand'])input[name]=supplied;
  }});
  for(const name of ['evaluateDimensionExpressionDraft','expressionFromUserInput','cancelPendingCommand'])assert.equal(f.probe.ports.input[name],supplied);
 }
});

test('Workspace dimension preview uses the same display API and live Pending and Parameter source without early drawing',()=>{
 const marker=new Error('preview failed'),evaluation=(...args)=>args,fillet=()=>{},f=preparedWorkspaceFixture(true,{configureOwners({documentWorkspace}){documentWorkspace.parameters={evaluateEditingExpressionDraft:evaluation};}});
 const raw=sceneWindow.DimensionPreview;let ports,actual,result;
 sceneWindow.DimensionPreview={...raw,create(options){ports=options;return actual=raw.create(options);}};
 const calls=f.calls.slice(),reads=f.reads.slice();
 try{result=f.workspace.createDimensionPreview({drawFilletPreviewArc:fillet});}finally{sceneWindow.DimensionPreview=raw;}
 assert.equal(result,actual);assert.equal(ports.drawFilletPreviewArc,fillet);assert.equal(ports.evaluateDimensionExpressionDraft,evaluation);assert.deepEqual(f.calls,calls);assert.deepEqual(f.reads,reads);
 assert.equal(ports.readPending(),null);const pending={type:'distance-place'};f.pending.replace(pending);assert.equal(ports.readPending(),pending);f.pending.clear();assert.equal(ports.readPending(),null);
 sceneWindow.DimensionPreview={...raw,create(){throw marker;}};
 try{assert.throws(()=>f.workspace.createDimensionPreview({drawFilletPreviewArc:fillet}),error=>error===marker);}finally{sceneWindow.DimensionPreview=raw;}
 assert.equal(f.pending.current,null);
});

test('Workspace input Parameter default failure stops before creating the surface and later input owners',()=>{
 const marker=new Error('Parameter defaults failed'),probe={configureOwners({documentWorkspace}){documentWorkspace.parameters={get evaluateEditingExpressionDraft(){throw marker;}};},configureInput(input){delete input.evaluateDimensionExpressionDraft;}};
 assert.throws(()=>preparedWorkspaceFixture(true,probe),error=>error===marker);
 assert.deepEqual(probe.order,['controls','viewport','navigation','zoom']);
});

test('prepared Canvas fit owns the completed scene, shares navigation and preserves live visible geometry, padding and errors', () => {
  const f = preparedWorkspaceFixture(true, {
    configureDisplay(options) { delete options.fitVisibleGeometry; },
    afterDisplay(display) { assert.throws(() => display.fitVisibleGeometryToViewport(), /Cannot access 'drawingFit' before initialization/); },
  });
  assert.equal(f.probe.ports.navigation.fitVisibleGeometry, f.display.fitVisibleGeometryToViewport);
  const { Point, Line } = sceneWindow.GeometrySolver;
  const line = Object.assign(new Line('L1', new Point('P1', 0, 0), new Point('P2', 20, 10)), { sketchId: 'S1' });
  f.sceneState.scope.lines.push(line);
  const initial = { ...f.display.viewport.snapshot() };
  for (const padding of [undefined, 0, 12, null]) {
    f.display.viewport.update(initial); const expected = f.scene.fit.fitVisibleGeometryToViewport(padding);
    const view = { ...f.display.viewport.snapshot() };
    f.display.viewport.update(initial); assert.equal(f.display.fitVisibleGeometryToViewport(padding, 'ignored'), expected);
    assert.deepEqual({ ...f.display.viewport.snapshot() }, view);
  }
  line.visible = false; assert.equal(f.display.fitVisibleGeometryToViewport(), false);
  line.visible = true; f.sceneState.scope = { ...f.sceneState.scope, lines: [] };
  assert.equal(f.probe.ports.navigation.fitVisibleGeometry(), false);
  f.sceneState.scope.lines = [line]; const marker = new Error('bounds failed'), before = { ...f.display.viewport.snapshot() };
  f.sceneState.failure = marker; assert.throws(() => f.display.fitVisibleGeometryToViewport(), error => error === marker);
  assert.deepEqual({ ...f.display.viewport.snapshot() }, before); f.sceneState.failure = null;
  assert.equal(f.display.fitVisibleGeometryToViewport(0), true); assert.equal(f.sceneState.scope.lines[0], line);
});

test('Canvas fit preserves explicit navigation callbacks and completed-scene publication after factory failure', () => {
  const explicit = () => false;
  for (const supplied of [explicit, null]) {
    const f = preparedWorkspaceFixture(true, { configureDisplay(options) { options.fitVisibleGeometry = supplied; } });
    assert.equal(f.probe.ports.navigation.fitVisibleGeometry, supplied);
  }
  const f = preparedWorkspaceFixture(true), other = preparedWorkspaceFixture(true);
  const { Point, Line } = sceneWindow.GeometrySolver;
  f.sceneState.scope.lines.push(Object.assign(new Line('L', new Point('P1', 0, 0), new Point('P2', 10, 10)), { sketchId: 'S1' }));
  const raw = sceneWindow.GeometryDisplay, marker = new Error('scene construction failed');
  sceneWindow.GeometryDisplay = { ...raw, create() { throw marker; } };
  try { assert.throws(() => f.workspace.createSceneForEditing(f.probe.sceneOptions), error => error === marker); }
  finally { sceneWindow.GeometryDisplay = raw; }
  assert.equal(f.display.fitVisibleGeometryToViewport(0), true);
  assert.equal(other.display.fitVisibleGeometryToViewport(0), false);
});

test('owned dimension preview uses the actual preview with live Pending, expression evaluation and fillet presentation', () => {
  const f = preparedWorkspaceFixture(true, { configureOwners({ documentWorkspace }) {
    documentWorkspace.parameters = { evaluateEditingExpressionDraft: (_constraint, text) => Number(text) };
  } }), paints = [], fillets = [], raw = sceneWindow.DimensionPreview;
  assert.throws(() => f.workspace.drawDimensionPreview(), /Cannot access 'dimensionPreview' before initialization/);
  let actual;
  sceneWindow.DimensionPreview = { ...raw, create(options) { return actual = raw.create({ ...options, drawDimension: (...args) => paints.push(args) }); } };
  try { assert.equal(f.workspace.createDimensionPreview({ drawFilletPreviewArc: value => fillets.push(value) }), actual); }
  finally { sceneWindow.DimensionPreview = raw; }
  assert.deepEqual(paints, []); f.workspace.drawDimensionPreview(); assert.deepEqual(paints, []);
  const target = { kind: 'radius', value: 10 }, dimension = { offset: 4 };
  f.pending.replace({ type: 'distance-value', target, dimension, buffer: '12', editing: false });
  f.workspace.drawDimensionPreview(); assert.equal(paints[0][0], target); assert.equal(paints[0][1], dimension); assert.equal(paints[0][2], '12|');
  f.pending.current.buffer = '-1'; f.workspace.drawDimensionPreview(); assert.equal(paints.at(-1)[5].invalid, true);
  const geometry = { ok: true, radius: 5, center: { x: 0, y: 0 }, startAngle: 0, endAngle: 1 };
  f.pending.replace({ type: 'fillet-radius-place', preview: geometry }); f.workspace.drawDimensionPreview();
  assert.equal(fillets[0], geometry); assert.equal(paints.at(-1)[2], 'R5');
  f.pending.clear(); const count = paints.length; f.workspace.drawDimensionPreview(); assert.equal(paints.length, count);
});

test('dimension preview publication retains the actual receiver, zero arguments, return and errors and isolates workspaces', () => {
  const f = preparedWorkspaceFixture(true), other = preparedWorkspaceFixture(true), raw = sceneWindow.DimensionPreview;
  const value = {}, marker = new Error('preview failed'); let fail = false;
  const actual = { draw() { assert.equal(this, actual); assert.equal(arguments.length, 0); if (fail) throw marker; return value; } };
  sceneWindow.DimensionPreview = { ...raw, create: () => actual };
  try {
    assert.equal(f.workspace.createDimensionPreview({ drawFilletPreviewArc() {} }), actual);
    assert.equal(f.workspace.drawDimensionPreview('ignored'), value);
    fail = true; assert.throws(() => f.workspace.drawDimensionPreview(), error => error === marker);
    sceneWindow.DimensionPreview.create = () => { throw marker; };
    assert.throws(() => f.workspace.createDimensionPreview({ drawFilletPreviewArc() {} }), error => error === marker);
    fail = false; assert.equal(f.workspace.drawDimensionPreview(), value);
    assert.throws(() => other.workspace.drawDimensionPreview(), /before initialization/);
  } finally { sceneWindow.DimensionPreview = raw; }
});

test('browser Workspace dimension focus uses the live frame API after construction and retains deferred sync, input identity and failures', () => {
  const frames=[],events=[],classes=new Set(),marker=new Error('dimension frame');let reads=0,failure;
  const input={hidden:true,value:'',style:{setProperty(){}},classList:{contains:name=>classes.has(name),remove:name=>classes.delete(name),toggle:(name,on)=>on?classes.add(name):classes.delete(name)},addEventListener(){},focus(){events.push('focus');},select(){events.push('select');}};
  const shell={hidden:true,style:{setProperty(){}}};
  const f=preparedWorkspaceFixture('browser',{
    configureOwners({f}){
      const get=f.document.getElementById;f.document.getElementById=function(id){if(id==='dimensionValueInput')return input;if(id==='dimensionValueInputShell')return shell;return get.call(this,id);};
      Object.defineProperty(f.browser,'requestAnimationFrame',{get(){assert.equal(f.state.ready,true);reads++;if(failure)throw failure;return function(callback){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,1);frames.push(callback);return 0;};}});
    },configureInput(options){delete options.scheduleFrame;}
  });
  assert.equal(reads,0);assert.deepEqual(events,[]);assert.equal(f.workspace.dimensions.element,input);
  const schedule=f.probe.ports.input.scheduleFrame;assert.equal(schedule.name,'scheduleFrame');assert.equal(schedule.length,1);
  const g=sceneWindow.GeometrySolver,target={kind:'point-point',p1:new g.Point('A',0,0),p2:new g.Point('B',100,0),value:100};
  const dimension=f.workspace.dimensions.display.placement.dimensionFromAnchor(target,{x:50,y:20}),pending={type:'distance-value',target,dimension,buffer:'11'};
  f.pending.replace(pending);assert.equal(f.workspace.dimensions.input.controller.focus(),undefined);assert.equal(reads,1);assert.equal(frames.length,1);assert.equal(input.hidden,true);
  pending.buffer='12';f.display.viewport.update({scale:4,x:25,y:30});frames.shift()();assert.equal(input.value,'12');assert.equal(input.hidden,false);assert.deepEqual(events,['focus','select']);
  const before=input.value;failure=marker;assert.throws(()=>f.workspace.dimensions.input.controller.focus(),error=>error===marker);assert.equal(input.value,before);assert.equal(f.pending.current,pending);
  failure=null;const callback=()=>{};assert.equal(schedule(callback),0);assert.equal(frames.shift(),callback);assert.equal(reads,3);
});

test('browser Workspace dimension frame defaults preserve explicit undefined or null callbacks without reading browser APIs', () => {
  for(const supplied of [undefined,null]){
    const f=preparedWorkspaceFixture('browser',{
      configureOwners({f}){Object.defineProperty(f.browser,'requestAnimationFrame',{get(){assert.fail('explicit callback bypasses browser API');}});},
      configureInput(input){input.scheduleFrame=supplied;}
    });
    assert.equal(f.probe.ports.input.scheduleFrame,supplied);assert.throws(()=>f.workspace.dimensions.input.controller.focus(),error=>error.name==='TypeError');
  }
});


test('browser display scale uses the canonical CSS millimeter baseline with native zoom, empty fit, DPR and export restoration', () => {
  const scale = sceneWindow.Appearance.CSS_PX_PER_MM, results = [];
  for (const browser of [false,true]) {
    const f=preparedWorkspaceFixture(browser?'scale':true,{configureDisplay(options){if(browser)delete options.initialScale;else options.initialScale=scale;}});
    assert.equal(f.display.viewport,f.probe.results.viewport);assert.equal(f.display.viewport.scale,scale);
    assert.equal(f.probe.ports.viewport.minZoom,scale*.001);assert.equal(f.probe.ports.viewport.maxZoom,scale*10000000);
    assert.equal(f.display.viewport.formatZoom(scale),'100%');assert.equal(f.display.viewport.clampZoom(0),scale*.001);
    assert.equal(f.display.viewport.clampZoom(Infinity),scale*10000000);
    assert.equal(f.display.navigation.setScale(scale*2),true);assert.equal(f.display.viewport.formatZoom(f.display.viewport.scale),'200%');
    f.scene.fit.resetEmptyViewport();assert.equal(f.display.viewport.scale,scale);
    f.workspace.surface.syncCanvasBitmapSize();const bitmap=[f.canvas.width,f.canvas.height];assert.ok(bitmap[0]>0);
    const before=f.display.viewport.snapshot();f.workspace.exportRenderer.render({x:2,y:3,width:10,height:20},{x:8,y:12});
    assert.notEqual(f.workspace.exportRenderer.frame,null);f.workspace.exportRenderer.restore();assert.deepEqual(f.display.viewport.snapshot(),before);
    assert.deepEqual([f.canvas.width,f.canvas.height],bitmap);assert.equal(f.display.viewport.scale,scale);
    results.push(JSON.stringify({snapshot:before,bitmap,order:f.probe.order,reads:f.reads,calls:f.calls}));
  }
  assert.equal(results[1],results[0]);
});

test('browser display scale preserves explicit values including undefined and null and leaves raw missing scale unchanged', () => {
  for(const scale of [0,1,7.5,null,undefined]){
    const f=preparedWorkspaceFixture('scale',{configureDisplay(options){options.initialScale=scale;}});
    assert.equal(f.display.viewport.scale,scale);assert.equal(f.probe.ports.viewport.initialScale,scale);
    assert.equal(f.probe.ports.viewport.minZoom,scale*.001);assert.equal(f.probe.ports.viewport.maxZoom,scale*10000000);
  }
  const f=preparedWorkspaceFixture(true,{configureDisplay(options){delete options.initialScale;}});assert.equal(f.display.viewport.scale,undefined);
});

test('browser display construction preserves native failure identity and partial publication order', () => {
  for(const failAt of ['viewport','navigation','zoom','surface','layout','dimensions','input']){
    const marker=new Error(failAt),raw={failAt,marker},browser={failAt,marker};
    for(const [mode,probe]of [[true,raw],['scale',browser]])assert.throws(()=>preparedWorkspaceFixture(mode,probe),error=>error===marker);
    assert.deepEqual(browser.order,raw.order);assert.deepEqual(browser.calls,raw.calls);
  }
});

test('owned Canvas traversal uses the native Parameter namespace expression policy and keeps explicit overrides', () => {
  const f = dimensionTraversalFixture(true), w = sceneWindow;
  const namespace = w.ParameterNamespace.create({ currentParameterNamespace: () => f.state.scope, applicationText: (_ja, en) => en });
  f.documentWorkspace.parameters = namespace;
  const input = { currentScope: f.probe.ports.currentScope, readDraggedDimension: f.probe.ports.readDraggedDimension };
  const explicit = f.workspace.dimensions.display.createTraversal({ ...f.probe.ports, dimensionUsesExpression: namespace.dimensionUsesExpression });
  const owned = f.workspace.createDimensionTraversal(input);
  f.active.expression = 'span'; f.inactive.expression = '12';
  const paint = traversal => { f.probe.draws.length = 0; traversal.layer.draw(); return f.probe.draws.map(args => [args[2], args[8]]); };
  assert.deepEqual(paint(owned), paint(explicit)); assert.deepEqual(paint(owned), [['inactive', false], ['active', true]]);
  f.active.expression = '18'; assert.deepEqual(paint(owned), [['inactive', false], ['active', false]]);
  f.state.scope = { constraints: [f.active] }; f.active.expression = '2 * span';
  assert.deepEqual(paint(owned), paint(explicit)); assert.deepEqual(paint(owned), [['active', true]]);
  const marker = new Error('unused Parameter owner');
  Object.defineProperty(f.documentWorkspace, 'parameters', { get() { throw marker; } });
  for (const inherited of [false, true]) for (const value of [null, undefined, () => false]) {
    const options = inherited ? Object.assign(Object.create({ dimensionUsesExpression: value }), input) : { ...input, dimensionUsesExpression: value };
    const traversal = f.workspace.createDimensionTraversal(options);
    if (value == null) assert.throws(() => traversal.layer.draw(), error => error.name === 'TypeError');
    else assert.deepEqual(paint(traversal), [['active', false]]);
  }
});

test('owned placement preview captures the projection function without drawing early and preserves override copy rules', () => {
  const f = preparedWorkspaceFixture(true), calls = [], instance = {}, definition = {}, pointer = { x: 1, y: 2 };
  const bundle = { lines: [], circles: [], arcs: [], points: [] }, marker = new Error('projection failure'); let gets = 0, failure;
  const project = function(a, b) { 'use strict'; assert.equal(this, undefined); assert.equal(arguments.length, 2); assert.equal(a, instance); assert.equal(b, definition); calls.push('project'); if (failure) throw failure; return bundle; };
  f.readServices.projections = {};
  Object.defineProperty(f.readServices.projections, 'createBlockProjectionBundle', { configurable: true, get() { gets++; return project; } });
  const input = { geometry: f.scene.geometry, annotations: { drawAnnotationLeader() {}, drawAnnotationText() {} }, hatchLayer: { drawResolvedHatch() {} },
    blockPlacementCommand: { definitionId: 'B1', preview(value) { assert.equal(this, input.blockPlacementCommand); assert.equal(value, pointer); return { instance, definition }; } }, geometryInstanceCommand: { preview: () => null } };
  const owned = f.workspace.createPlacementPreview(input); assert.equal(gets, 1); assert.deepEqual(calls, []);
  const explicit = f.workspace.createPlacementPreview({ ...input, createBlockProjectionBundle: project }); assert.equal(gets, 1);
  f.sceneState.mode = 'block-place'; f.sessions.preview.pointer = pointer;
  owned.drawBlockPlacementPreview(); explicit.drawBlockPlacementPreview(); assert.deepEqual(calls, ['project', 'project']); assert.equal(gets, 1);
  failure = marker; assert.throws(() => owned.drawBlockPlacementPreview(), error => error === marker); failure = null;
  Object.defineProperty(f.readServices.projections, 'createBlockProjectionBundle', { get() { throw marker; } });
  for (const value of [null, undefined]) {
    const layer = f.workspace.createPlacementPreview({ ...input, createBlockProjectionBundle: value });
    assert.throws(() => layer.drawBlockPlacementPreview(), error => error.name === 'TypeError');
  }
  const inherited = Object.assign(Object.create({ createBlockProjectionBundle: project }), input);
  const layer = f.workspace.createPlacementPreview(inherited);
  assert.throws(() => layer.drawBlockPlacementPreview(), error => error.name === 'TypeError');
  owned.drawBlockPlacementPreview(); assert.equal(gets, 1);
});

test('prepared Canvas input publishes after the Properties panel and drives native input through live pending and zoom', () => {
  const lifecycle = sceneWindow.CanvasDisplay.prepare(), classes = new Set(), phases = [];
  const cold = () => { for (const name of ['syncDimensionValueInput', 'hideDimensionValueInput']) assert.throws(() => lifecycle[name](), { name: 'ReferenceError', message: `Cannot access '${name}' before initialization` }); };
  cold();
  const input = { hidden: true, value: '', style: { setProperty() {} }, classList: { contains: name => classes.has(name), remove: name => classes.delete(name), toggle: (name, on) => on ? classes.add(name) : classes.delete(name) }, addEventListener() {} };
  const shell = { hidden: true, style: { setProperty() {} } }, probe = { lifecycle,
    configureOwners({ f }) {
      const get = f.document.getElementById;
      f.document.getElementById = function(id) { return id === 'dimensionValueInput' ? input : id === 'dimensionValueInputShell' ? shell : get.call(this, id); };
      const panel = sceneWindow.CanvasWorkspaceLayout.prepare({ document: f.document });
      probe.panel = { createWorkspace(factory, options) { cold(); const workspace = panel.createWorkspace(factory, options); cold(); phases.push('panel-complete'); return workspace; } };
    },
    beforeCreate(name) { if (['controls','viewport','navigation','zoom','surface','export','layout','dragPointer','dimensions','input'].includes(name)) cold(); },
  };
  const f = preparedWorkspaceFixture(true, probe);
  assert.deepEqual(probe.order, preparedWorkspaceFixture('browser').probe.order); assert.deepEqual(phases, ['panel-complete']);
  assert.equal(f.workspace.dimensions.element, input); assert.equal(input.hidden, true);
  const g = sceneWindow.GeometrySolver, target = { kind: 'point-point', p1: new g.Point('A', 0, 0), p2: new g.Point('B', 100, 0), value: 100 };
  const dimension = f.workspace.dimensions.display.placement.dimensionFromAnchor(target, { x: 50, y: 20 });
  const pending = { type: 'distance-value', target, dimension, buffer: '11' }; f.pending.replace(pending);
  assert.equal(lifecycle.syncDimensionValueInput(), undefined); assert.equal(input.value, '11'); assert.equal(input.hidden, false);
  pending.buffer = '12'; f.probe.ports.zoom.applyPercent(200); assert.equal(input.value, '12'); assert.equal(f.display.viewport.scale, 4);
  pending.buffer = 'invalid'; lifecycle.syncDimensionValueInput(); assert.equal(classes.has('is-invalid'), true);
  lifecycle.hideDimensionValueInput(); assert.equal(input.hidden, true); assert.equal(shell.hidden, true); assert.equal(classes.has('is-invalid'), false);
  f.pending.replace(null); lifecycle.syncDimensionValueInput(); assert.equal(input.hidden, true);
});

test('prepared Canvas input retains completed callbacks after panel or getter failure and preserves bare calls and invalid values', () => {
  const lifecycle = sceneWindow.CanvasDisplay.prepare(), f = preparedWorkspaceFixture(true, { lifecycle }), marker = new Error('input publication'), value = {}, calls = [];
  const controller = { hide() { 'use strict'; assert.equal(this, undefined); assert.equal(arguments.length, 0); calls.push('hide'); return value; }, sync() { 'use strict'; assert.equal(this, undefined); assert.equal(arguments.length, 0); calls.push('sync'); if (calls.fail) throw marker; return value; } };
  const workspace = { dimensions: { input: { controller } } }, one = {}, two = {};
  const panel = { createWorkspace(factory, ...options) { assert.equal(this, panel); assert.equal(factory, f.display.createEditingWorkspaceForBrowser); assert.deepEqual(options, [one, two]); return workspace; } };
  assert.equal(f.display.createWorkspaceForPanel(panel, one, two), workspace); assert.deepEqual(calls, []);
  const { syncDimensionValueInput: sync, hideDimensionValueInput: hide } = lifecycle;
  assert.equal(sync.name, 'syncDimensionValueInput'); assert.equal(hide.name, 'hideDimensionValueInput'); assert.equal(sync.length, 0); assert.equal(hide.length, 0);
  assert.equal(sync.call({}, 'ignored'), value); assert.equal(hide.call({}, 'ignored'), value);
  calls.fail = true; assert.throws(sync, error => error === marker); calls.fail = false;
  for (const failing of [
    { createWorkspace() { throw marker; } },
    { createWorkspace() { return { dimensions: { input: { controller: { get hide() { throw marker; } } } } }; } },
    { createWorkspace() { return { dimensions: { input: { controller: { hide: controller.hide, get sync() { throw marker; } } } } }; } },
  ]) { assert.throws(() => f.display.createWorkspaceForPanel(failing), error => error === marker); assert.equal(sync(), value); assert.equal(hide(), value); }
  const independent = sceneWindow.CanvasDisplay.prepare(); assert.throws(independent.syncDimensionValueInput, error => error.name === 'ReferenceError');
  for (const invalid of [undefined, null]) {
    f.display.createWorkspaceForPanel({ createWorkspace() { return { dimensions: { input: { controller: { hide: invalid, sync: invalid } } } }; } });
    assert.throws(sync, { name: 'TypeError', message: 'syncDimensionValueInput is not a function' });
    assert.throws(hide, { name: 'TypeError', message: 'hideDimensionValueInput is not a function' });
  }
});

test('frame and placement preparation shares the actual stack, geometry and Hatch layer without early drawing or frame publication', () => {
  const f = hatchStackSceneFixture(true), w = sceneWindow, publication = w.CanvasDisplay.prepareRendering();
  const prepared = publication.prepareHatchFrame(f.scene, { readCommand: () => f.sceneState.command });
  const originalStack = w.DrawingStack, originalPreview = w.PlacementPreviewRenderer, events = [], frames = [], pointer = { x: 2, y: 3 };
  let stack, layer, received;
  w.DrawingStack = { create(options) { events.push('stack'); return stack = originalStack.create(options); } };
  w.PlacementPreviewRenderer = { ...originalPreview, create(options) { events.push('renderer'); return originalPreview.create(options); }, createLayer(options) { events.push('layer'); return layer = originalPreview.createLayer(options); } };
  f.state.ready = false; f.reads.length = 0; f.calls.length = 0;
  const annotations = { drawAnnotationLeader() {}, drawAnnotationText() {} }, instance = {}, definition = {};
  const block = { definitionId: 'B1', preview(value) { assert.equal(value, pointer); return { instance, definition }; } };
  const geometry = { preview: () => null }, sessions = { preview: { pointer } }, bundle = { lines: [], circles: [], arcs: [] };
  function createPreview(input) { 'use strict'; assert.equal(this, undefined); assert.equal(arguments.length, 1); received = input; return f.workspace.createPlacementPreview({ ...input, readServices: f.options.readServices, interaction: f.editing.interaction, sessions }); }
  const project = (a, b) => { events.push('project'); assert.equal(a, instance); assert.equal(b, definition); return bundle; };
  let plan;
  try { plan = prepared.prepareFrameWithPlacements(createPreview, function() { 'use strict'; assert.equal(this, undefined); assert.equal(arguments.length, 0); events.push('options'); return { get annotations() { events.push('annotations'); return annotations; }, blockPlacementCommand: block, geometryInstanceCommand: geometry, createBlockProjectionBundle: project }; }); }
  finally { w.DrawingStack = originalStack; w.PlacementPreviewRenderer = originalPreview; }
  assert.deepEqual(events, ['stack', 'options', 'annotations', 'renderer', 'layer']); assert.deepEqual(f.reads, []); assert.deepEqual(f.calls, []);
  assert.ok(Object.isFrozen(plan)); assert.equal(plan.stack, stack); assert.equal(plan.placements, layer); assert.equal(received.geometry, f.scene.geometry); assert.equal(received.hatchLayer, prepared.layer); assert.equal(received.annotations, annotations);
  assert.throws(publication.drawCanvas, /Cannot access 'canvasFrameRenderer' before initialization/);
  f.state.ready = true; f.sceneState.mode = 'block-place'; plan.placements.drawBlockPlacementPreview(); assert.equal(events.at(-1), 'project');
  const hatch = f.hatch('H1'), line = f.line('L1'); f.sceneState.scope.hatches.push(hatch); f.sceneState.scope.lines.push(line);
  plan.stack.drawDrawingStack(); assert.ok(f.fills.length > 0); assert.equal(f.sceneState.scope.lines[0], line);
  const surface = w.CanvasSurface, result = {}, renderer = { draw: () => result };
  w.CanvasSurface = { ...surface, createFrameRenderer(options) { frames.push(options); return renderer; } };
  try {
    const frame = plan.createFrame({ rectangle: { preview: () => null }, snap: { active: null }, pointer: { lastWorld: null }, readPngCommand: () => null,
      referenceImageLayer: { drawImages() {}, drawOverlays() {} }, dimensions: { draw() {} }, annotations: { draw() {}, drawPreview() {} }, authoringPreview: {}, placements: plan.placements, offsetPreview: {}, recordDraw() {} });
    assert.equal(frame.frame, renderer); assert.equal(publication.drawCanvas(), result); assert.equal(frames[0].canvas, f.canvas);
  } finally { w.CanvasSurface = surface; }
});

test('frame and placement assembly preserves failure order and the previously completed renderer', () => {
  for (const failAt of ['stack', 'options', 'annotations', 'renderer', 'layer']) {
    const f = hatchStackSceneFixture(true), w = sceneWindow, publication = w.CanvasDisplay.prepareRendering(), marker = new Error(failAt), events = [], previous = {};
    publication.createFrame(() => ({ frame: { draw: () => previous } }));
    const prepared = publication.prepareHatchFrame(f.scene, { readCommand: () => f.sceneState.command });
    const stack = w.DrawingStack, preview = w.PlacementPreviewRenderer;
    function step(name) { events.push(name); if (failAt === name) throw marker; }
    w.DrawingStack = { create(options) { step('stack'); return stack.create(options); } };
    w.PlacementPreviewRenderer = { ...preview, create(options) { step('renderer'); return preview.create(options); }, createLayer(options) { step('layer'); return preview.createLayer(options); } };
    try {
      assert.throws(() => prepared.prepareFrameWithPlacements(options => f.workspace.createPlacementPreview({ ...options,
        readServices: f.options.readServices, interaction: f.editing.interaction, sessions: { preview: { pointer: null } } }), () => { step('options'); return {
        get annotations() { step('annotations'); return { drawAnnotationLeader() {}, drawAnnotationText() {} }; }, blockPlacementCommand: {}, geometryInstanceCommand: {}, createBlockProjectionBundle() {},
      }; }), error => error === marker);
      const order = ['stack', 'options', 'annotations', 'renderer', 'layer']; assert.deepEqual(events, order.slice(0, order.indexOf(failAt) + 1));
      assert.equal(publication.drawCanvas(), previous);
    } finally { w.DrawingStack = stack; w.PlacementPreviewRenderer = preview; }
  }
});

function workspaceRenderingRefreshFixture(composed) {
  const w = sceneWindow, events = [], marker = new Error('render refresh'), state = { ready: false, fail: null, png: null, pending: null, mode: 'select', item: null, value: {} };
  let time = 0, rendering, captured;
  const document = { defaultView: {}, documentElement: { dataset: {} }, getElementById: () => null };
  const clock = w.InteractionProfiler;
  w.InteractionProfiler = { create: () => clock.create(() => ++time) };
  let presentation;
  try { presentation = w.PresentationFeature.create({ document, storage: () => ({ getItem: () => null }), readDuplicateCount: () => 0 }); }
  finally { w.InteractionProfiler = clock; }
  function step(name) { assert.equal(state.ready, true, 'no eager draw reads'); events.push(name); if (state.fail === name) throw marker; }
  const panels = w.CommandPanel, commandPanel = { update() { assert.equal(this, commandPanel); assert.equal(arguments.length, 0); step('panel'); } };
  const derivedPanel = { selectedItem() { assert.equal(this, derivedPanel); assert.equal(arguments.length, 0); step('derived'); return state.item; } };
  w.CommandPanel = { ...panels, createFeature: () => ({ commandPanel, derivedPanel }) };
  try { presentation.createCommandPanels({}); } finally { w.CommandPanel = panels; }
  const pngExport = { readCommand: function() { 'use strict'; assert.equal(this, undefined); assert.equal(arguments.length, 0); step('png'); return state.png; } };
  const pending = { get current() { assert.equal(this, pending); step('pending'); return state.pending; } };
  const interaction = { lifecycle: { readMode: function() { 'use strict'; assert.equal(this, undefined); assert.equal(arguments.length, 0); step('mode'); return state.mode; } } };
  const annotations = { syncInput: function() { 'use strict'; assert.equal(this, undefined); assert.equal(arguments.length, 0); step('input'); } };
  const reads = { withGeometryReadCache: function(work) { 'use strict'; assert.equal(this, undefined); assert.equal(arguments.length, 1); assert.equal(work, rendering.drawCanvas); step('cache'); return work(); } };
  const owner = { bindCanvas(options) { assert.equal(this, owner); assert.equal(arguments.length, 1); events.push('bind'); captured = options; if (state.fail === 'bind') throw marker; return presentation.bindCanvas(options); } };
  const options = { presentation: owner, readServices: { reads }, interaction, sessions: { pending }, annotations, pngExport };
  function construct() {
    if (composed) return w.CanvasDisplay.prepareRenderingForWorkspace(options);
    const result = w.CanvasDisplay.prepareRendering();
    owner.bindCanvas({ readPngCommand: pngExport.readCommand, readPending: () => pending.current, readMode: interaction.lifecycle.readMode,
      syncAnnotationInput: annotations.syncInput, withGeometryReadCache: reads.withGeometryReadCache, drawCanvas: result.drawCanvas });
    return result;
  }
  rendering = construct(); assert.ok(Object.isFrozen(rendering)); assert.deepEqual(events, ['bind']);
  for (const [key, value] of Object.entries({ readPngCommand: pngExport.readCommand, readMode: interaction.lifecycle.readMode,
    syncAnnotationInput: annotations.syncInput, withGeometryReadCache: reads.withGeometryReadCache, drawCanvas: rendering.drawCanvas })) assert.equal(captured[key], value);
  const frame = { draw() { assert.equal(this, frame); assert.equal(arguments.length, 0); step('frame'); return state.value; } };
  function publish() { return rendering.createFrame(() => ({ frame })); }
  function draw(profiled) {
    if (!profiled) return presentation.draw();
    presentation.profiler.start();
    try { return presentation.profiler.phase('pointer', () => presentation.draw()); }
    finally { state.profile = presentation.profiler.stop(); }
  }
  events.length = 0; state.ready = true;
  return { w, state, events, marker, presentation, rendering, construct, options, publish, draw };
}

test('Workspace rendering preparation shares native Presentation and CanvasRefresh with late frame guards, live PNG cancellation, cache and profiling', () => {
  for (const profiled of [false, true]) {
    const outputs = [];
    for (const composed of [false, true]) {
      const f = workspaceRenderingRefreshFixture(composed), target = { id: 'selected' };
      assert.throws(() => f.draw(profiled), error => error.name === 'ReferenceError' && error.message === "Cannot access 'canvasFrameRenderer' before initialization");
      f.publish(); f.events.length = 0;
      const png = { active: true, busy: false, cancel() { assert.equal(this, png); assert.equal(arguments.length, 0); f.events.push('cancel'); this.active = false; } };
      f.state.png = png; f.state.pending = { type: 'line' }; f.state.item = target;
      assert.equal(f.draw(profiled), f.state.value); assert.equal(png.active, false); assert.equal(f.presentation.selectedItem, target);
      png.active = png.busy = true; assert.equal(f.draw(profiled), f.state.value); assert.equal(png.active, true);
      png.busy = false; f.state.pending = { type: 'png-export' }; f.state.mode = 'png-export'; f.draw(profiled); assert.equal(png.active, true);
      f.state.mode = 'select'; f.state.item = null; f.draw(profiled); assert.equal(png.active, false); assert.equal(f.presentation.selectedItem, null);
      outputs.push(JSON.stringify({ events: f.events, profile: f.state.profile }));
    }
    assert.equal(outputs[1], outputs[0]);
  }
});

test('Workspace rendering binding preserves native drawing failures, partial selection publication and the previous refresh after binding errors', () => {
  for (const stage of ['png', 'pending', 'mode', 'cancel', 'panel', 'input', 'derived', 'cache', 'frame']) {
    const outputs = [];
    for (const composed of [false, true]) {
      const f = workspaceRenderingRefreshFixture(composed), prior = { id: 'prior' }, next = { id: 'next' };
      f.publish(); f.state.item = prior; f.draw(false); f.events.length = 0; f.state.item = next; f.state.fail = stage;
      if (['pending', 'mode', 'cancel'].includes(stage)) {
        f.state.pending = { type: stage === 'mode' ? 'png-export' : 'line' };
        f.state.png = { active: true, busy: false, cancel() { f.events.push('cancel'); throw f.marker; } };
      }
      assert.throws(() => f.draw(true), error => error === f.marker); assert.equal(f.events.at(-1), stage);
      assert.equal(f.presentation.selectedItem, ['cache', 'frame'].includes(stage) ? next : prior);
      outputs.push(JSON.stringify({ events: f.events, profile: f.state.profile }));
    }
    assert.equal(outputs[1], outputs[0], stage);
  }
  for (const composed of [false, true]) {
    const f = workspaceRenderingRefreshFixture(composed); f.publish(); const value = f.state.value;
    f.state.fail = 'bind'; assert.throws(f.construct, error => error === f.marker); f.state.fail = null; assert.equal(f.draw(false), value);
    const raw = f.w.CanvasRefresh; f.w.CanvasRefresh = { create() { throw f.marker; } };
    try { assert.throws(f.construct, error => error === f.marker); } finally { f.w.CanvasRefresh = raw; }
    assert.equal(f.draw(false), value);
  }
});
function sceneMediaFixture(composed, failAt = null, withLayers = false) {
  const f = preparedWorkspaceFixture(true), w = sceneWindow, order = [], ports = {}, owners = {}, marker = new Error('media construction');
  const ready = () => assert.equal(f.state.ready, true, 'media construction must not read the model, draw, bind or allocate');
  const action = name => (...args) => { ready(); f.calls.push([name, ...args]); };
  f.ctx.measureText = text => { ready(); return { width: String(text).length * 6 }; };
  Object.assign(f.presentation, { updateUI: action('ui'), updateToolbar: action('toolbar') });
  const selection = w.CanvasSelection.create();
  Object.assign(f.interaction, { selection, clearSelection: () => { ready(); selection.clear(); }, cancelPendingCommand: action('cancel-pending'), isGeometryMode: () => true,
    access: { guardSketchEdit: () => { ready(); return true; }, canCreateInActiveSketch: () => true, rejectRootSketchCreation: action('root') } });
  f.interaction.lifecycle.exit = action('exit');
  f.documentWorkspace.documentIds = { allocate() { ready(); return 'allocated'; } };
  f.documentWorkspace.parameters = w.ParameterNamespace.create({ currentParameterNamespace: f.documentWorkspace.workspace.current, applicationText: f.presentation.settings.applicationText });
  f.readServices.annotationAppearance = { effectiveAnnotationStyle: item => w.Appearance.normalizeAnnotationStyle(item.style) };
  f.documentWorkspace.sketches.isReferenceSourceSketchId = () => false;
  const editingScope = { current: { annotations: [], referenceImages: [], constraints: [], parameters: [] } };
  const preparation = w.AnnotationFeature.prepare();
  const annotations = preparation.prepareForWorkspace({ documentWorkspace: f.documentWorkspace, readServices: f.readServices,
    interaction: f.interaction, presentation: f.presentation, viewportScale: () => f.display.viewport.scale });
  const originalHit = f.sessions.prepareSceneWithAnnotations;
  f.sessions.prepareSceneWithAnnotations = function () {
    assert.equal(this, f.sessions); assert.equal(arguments.length, 0); order.push('hits'); if (failAt === 'hits') throw marker;
    return owners.hits = w.CanvasHitInteraction.prepareSceneWithAnnotationsForWorkspace({ readServices: f.readServices, interaction: f.interaction, sessions: f.sessions });
  };
  const originals = new Map();
  for (const [namespace, method, name] of [['AnnotationDisplay','create','annotation-display'],['AnnotationCommand','create','annotation-command'],
    ['ReferenceImageFeature','createForBrowserWorkspace','images'],['ReferenceImageRenderer','create','image-renderer'],['ReferenceImageRenderer','createLayer','image-layer'],
    ['ReferenceImageInteraction','create','image-interaction'],['ReferenceImageInput','create','image-input'],
    ...(withLayers ? [['HatchRenderer','create','hatch-content'],['HatchRenderer','createLayer','hatch-layer'],['DrawingStack','create','stack'],
      ['PlacementPreviewRenderer','create','placement-renderer'],['PlacementPreviewRenderer','createLayer','placement-layer']] : [])]) {
    if (!originals.has(namespace)) { originals.set(namespace, w[namespace]); w[namespace] = { ...w[namespace] }; }
    const original = originals.get(namespace)[method];
    w[namespace][method] = function (options) { order.push(name); if (failAt === name) throw marker; ports[name] = options; return owners[name] = original(options); };
  }
  const annotationOptions = { readAppearance: () => ({}), constraintOperandsFromSelection: () => [], cancelConstraintTargetCommand: action('cancel-constraint'), startDistanceResolution: action('distance') };
  const imageOptions = { clearSnap: action('clear-snap'), pasteGeometry: action('paste'), copyGeometry: action('copy'), isGeometryMode: f.interaction.isGeometryMode };
  if (failAt === 'annotation-options') Object.defineProperty(annotationOptions, 'readAppearance', { enumerable: true, get() { order.push('annotation-options'); throw marker; } });
  if (failAt === 'image-options') Object.defineProperty(imageOptions, 'clearSnap', { enumerable: true, get() { order.push('image-options'); throw marker; } });
  const recordHistory = action('history');
  const rendering = w.CanvasDisplay.prepareRendering(), previousDraw = {};
  rendering.createFrame(() => ({frame:{draw:()=>previousDraw}}));
  f.readServices.projections = { createBlockProjectionBundle: action('projection-bundle') };
  const layerState = { command: {regions:[]}, preview: null };
  const layerOptions = { scene:f.scene, prepareHatchFrame:rendering.prepareHatchFrame,
    readHatchCommand:()=>{ready();return layerState.command;},
    blockPlacementCommand:{definitionId:null,preview:point=>{ready();f.calls.push(['block-preview',point]);return layerState.preview;}},
    geometryInstanceCommand:{preview:point=>{ready();f.calls.push(['instance-preview',point]);return layerState.preview;}} };
  function createAnnotations(options) {
    'use strict';
    assert.equal(this, undefined); assert.equal(arguments.length, 1); order.push('annotations'); if (failAt === 'annotations') throw marker;
    ports.annotations = options; return owners.annotations = annotations.createFeature(options);
  }
  f.calls.length = 0; f.reads.length = 0; f.state.ready = false;
  function create() {
    try {
      if (composed) return withLayers ? f.workspace.createSceneLayersForEditing({ ...layerOptions, createAnnotations, editingScope, annotationOptions, imageOptions, recordHistory })
        : f.workspace.createSceneMediaForEditing({ createAnnotations, editingScope, annotationOptions, imageOptions, recordHistory });
      const prepared = withLayers ? rendering.prepareHatchFrame(f.scene,{readCommand:layerOptions.readHatchCommand}) : null;
      const a = createAnnotations({ ...annotationOptions, ctx: f.ctx, viewport: f.display.viewport, surface: f.workspace.surface, editingScope, sessions: f.sessions,
        placement: f.workspace.dimensions.display.placement, readExportFrame: () => f.workspace.exportRenderer.frame, canvasThemeColor: f.color, recordHistory,
        cancelPendingCommand: f.interaction.cancelPendingCommand, clearSelection: f.interaction.clearSelection, updateToolbar: f.presentation.updateToolbar });
      const sceneHits = f.sessions.prepareSceneWithAnnotations();
      const images = w.ReferenceImageFeature.createForBrowserWorkspace({ ...imageOptions, canvas: f.canvas, ctx: f.ctx, viewport: f.display.viewport,
        document: f.document, window: f.browser, withCanvasState: f.workspace.surface.withCanvasState, documentWorkspace: f.documentWorkspace, editingScope,
        interaction: f.interaction, presentation: f.presentation, appearance: f.readServices.geometryAppearance, clearSelection: f.interaction.clearSelection,
        hitReferenceImageAt: sceneHits.hitReferenceImageAt, recordHistory });
      const frame = withLayers ? prepared.prepareFrameWithPlacements(f.workspace.createPlacementPreview,()=>({annotations:a.renderer,
        blockPlacementCommand:layerOptions.blockPlacementCommand,geometryInstanceCommand:layerOptions.geometryInstanceCommand})) : {};
      return { annotations: a, sceneHits, referenceImages: images, ...frame };
    } finally { for (const [namespace, original] of originals) w[namespace] = original; f.sessions.prepareSceneWithAnnotations = originalHit; }
  }
  return { f, w, order, ports, owners, marker, create, editingScope, preparation, recordHistory, rendering, previousDraw, layerState, layerOptions };
}

test('Canvas scene media shares native annotation and image owners without reading, drawing, binding or allocating before completion', () => {
  const results = [];
  for (const composed of [false, true]) {
    const q = sceneMediaFixture(composed), { f, ports, owners } = q, result = q.create();
    assert.deepEqual(q.order, ['annotations','annotation-display','annotation-command','hits','images','image-renderer','image-layer','image-interaction','image-input']);
    if (composed) assert.ok(Object.isFrozen(result));
    assert.equal(result.annotations, owners.annotations); assert.equal(result.sceneHits, owners.hits); assert.equal(result.referenceImages, owners.images);
    assert.equal(ports.annotations.viewport, f.display.viewport); assert.equal(ports.images.viewport, f.display.viewport);
    assert.equal(ports.annotations.placement, f.workspace.dimensions.display.placement); assert.equal(ports.annotations.surface, f.workspace.surface);
    assert.equal(ports.images.withCanvasState, f.workspace.surface.withCanvasState); assert.equal(ports.images.hitReferenceImageAt, result.sceneHits.hitReferenceImageAt);
    assert.equal(ports.annotations.clearSelection, ports.images.clearSelection); assert.equal(ports.annotations.recordHistory, ports.images.recordHistory);
    assert.equal(result.referenceImages.renderer, owners['image-renderer']); assert.equal(result.referenceImages.input, owners['image-input']);
    assert.deepEqual(f.calls, []); assert.deepEqual(f.reads, []);
    assert.throws(() => result.sceneHits.hitReferenceImageAt(1,2), e => e.name === 'ReferenceError' && e.message === "Cannot access 'regionHitQuery' before initialization");
    f.state.ready = true;
    const annotation = { id: 'A', sketchId: 'S1', text: 'note', position: {x:3,y:4}, style: {} };
    f.sceneState.scope.annotations = [annotation];
    const editingAnnotation = { ...annotation, id: 'editing', position: {x:30,y:40} };
    q.editingScope.current.annotations = [editingAnnotation];
    const anchors = result.annotations.drawingAnchors();
    assert.equal(anchors[0].element, annotation); assert.equal(result.annotations.dimensionScope().annotations[0], editingAnnotation);
    const replacement = { ...q.editingScope.current, annotations: [] }; q.editingScope.current = replacement;
    assert.equal(result.annotations.dimensionScope().annotations, replacement.annotations);
    assert.equal(ports.annotations.readExportFrame(), null);
    f.workspace.exportRenderer.render({x:0,y:0,width:10,height:20},{x:1,y:2});
    assert.ok(ports.annotations.readExportFrame());
    assert.equal(ports.annotations.readExportFrame(), f.workspace.exportRenderer.frame);
    const frame = ports.annotations.readExportFrame(); f.workspace.exportRenderer.restore();
    assert.equal(ports.annotations.readExportFrame(), null);
    const image = {id:'I',sketchId:'S1',x:5,y:8,visible:true}; replacement.referenceImages = [image];
    assert.equal(ports['image-layer'].readImages(), replacement.referenceImages);
    assert.equal(ports['image-input'].currentScope(), f.sceneState.scope);
    result.referenceImages.interaction.beginDrag({pointerId:4},image,{x:0,y:0});
    result.referenceImages.interaction.updateDrag({x:10,y:20});
    result.referenceImages.interaction.finishDrag({pointerId:4});
    assert.equal(f.interaction.selection.referenceImages[0],image);
    assert.equal(f.calls.filter(e=>Array.isArray(e)&&e[0]==='history').length,1);
    assert.deepEqual([image.x,image.y],[15,28]);
    results.push({ order: q.order, anchors: anchors.map(a => [a.element.id,a.x,a.y]), frame: JSON.stringify(frame), image:[image.x,image.y] });
  }
  assert.deepEqual(results[1], results[0]);
});

test('Canvas scene media propagates native construction failures in order and retains completed annotation publication', () => {
  for (const stage of ['annotation-options','annotations','annotation-display','annotation-command','hits','image-options','images','image-renderer','image-layer','image-interaction','image-input']) {
    const traces = [];
    for (const composed of [false, true]) {
      const q = sceneMediaFixture(composed, stage);
      assert.throws(q.create, e => e === q.marker, stage);
      assert.deepEqual(q.f.calls, []); assert.deepEqual(q.f.reads, []);
      assert.deepEqual(q.f.sceneState.scope.annotations, []); assert.deepEqual(q.editingScope.current.referenceImages, []);
      if (q.owners.annotations) {
        assert.equal(q.owners.annotations.command, q.owners['annotation-command']);
        q.f.state.ready = true;
        assert.deepEqual(q.owners.annotations.drawingAnchors(), []);
        assert.ok(q.preparation.annotationBounds({id:'retained',sketchId:'S1',text:'note',position:{x:0,y:0},style:{}}));
      }
      traces.push(q.order);
    }
    assert.deepEqual(traces[1], traces[0], stage);
  }
});


test('Canvas scene layers prepare Hatch, native media, drawing stack and placement in order without early frame publication',()=>{
 const results=[];
 for(const composed of [false,true]){
  const q=sceneMediaFixture(composed,null,true),{f,w,owners,ports}=q,result=q.create();
  assert.deepEqual(q.order,['hatch-content','hatch-layer','annotations','annotation-display','annotation-command','hits','images','image-renderer','image-layer','image-interaction','image-input','stack','placement-renderer','placement-layer']);
  if(composed)assert.ok(Object.isFrozen(result));
  assert.equal(result.stack,owners.stack);assert.equal(result.placements,owners['placement-layer']);
  assert.equal(ports['placement-renderer'].drawAnnotationLeader,result.annotations.renderer.drawAnnotationLeader);
  assert.equal(ports['placement-renderer'].viewport,f.display.viewport);
  assert.equal(ports['placement-layer'].blockPlacementCommand,q.layerOptions.blockPlacementCommand);
  assert.equal(ports['placement-layer'].geometryInstanceCommand,q.layerOptions.geometryInstanceCommand);
  assert.equal(q.rendering.drawCanvas(),q.previousDraw);assert.deepEqual(f.calls,[]);assert.deepEqual(f.reads,[]);
  f.state.ready=true;
  const command={regions:[]};q.layerState.command=command;assert.equal(ports['hatch-layer'].readCommand(),command);
  const pointer={x:7,y:9};f.sessions.preview.pointer=pointer;result.placements.drawFreeInstancePreview();
  assert.equal(f.calls.at(-1)[0],'instance-preview');assert.equal(f.calls.at(-1)[1],pointer);
  f.sessions.preview.pointer={x:1,y:2};result.placements.drawFreeInstancePreview();assert.equal(f.calls.at(-1)[1],f.sessions.preview.pointer);
  f.calls.length=0;f.reads.length=0;f.state.ready=false;
  const frame=result.createFrame({rectangle:{preview:()=>null},snap:{active:null},pointer:{lastWorld:null},readPngCommand:()=>null,
   referenceImageLayer:result.referenceImages.layer,dimensions:{draw(){}},annotations:result.annotations.layer,drawDimensionPreview(){},
   authoringPreview:{draw(){},drawTrimPreview(){}},placements:result.placements,offsetPreview:{draw(){}},recordDraw(){}});
  assert.equal(typeof frame.frame.draw,'function');assert.deepEqual(f.calls,[]);assert.deepEqual(f.reads,[]);
  f.state.ready=true;const originalTransform=f.ctx.setTransform,drawError=new Error('native frame draw');
  f.ctx.setTransform=()=>{throw drawError;};assert.throws(q.rendering.drawCanvas,e=>e===drawError);
  const surface=w.CanvasSurface;w.CanvasSurface={...surface,createFrameRenderer(){throw q.marker;}};
  try{assert.throws(()=>result.createFrame({rectangle:{},snap:{},pointer:{},referenceImageLayer:result.referenceImages.layer}),e=>e===q.marker);
   assert.throws(q.rendering.drawCanvas,e=>e===drawError);
  }finally{w.CanvasSurface=surface;f.ctx.setTransform=originalTransform;}
  results.push({order:q.order,keys:Object.keys(result).filter(key=>!['createFrameForScene','createFrameWithSelection','createHitSceneForEditing'].includes(key)),pointer:f.sessions.preview.pointer});
 }
 assert.deepEqual(results[1],results[0]);
});

test('Canvas scene layers preserve each partial construction boundary, original error and the previous published frame',()=>{
 for(const stage of ['hatch-content','hatch-layer','annotation-options','annotations','annotation-display','annotation-command','hits',
  'image-options','images','image-renderer','image-layer','image-interaction','image-input','stack','placement-renderer','placement-layer']){
  const traces=[];
  for(const composed of [false,true]){
   const q=sceneMediaFixture(composed,stage,true);assert.throws(q.create,e=>e===q.marker,stage);
   assert.deepEqual(q.f.calls,[]);assert.deepEqual(q.f.reads,[]);assert.equal(q.rendering.drawCanvas(),q.previousDraw);
   if(q.owners.annotations){q.f.state.ready=true;assert.ok(q.preparation.annotationBounds({id:'retained',sketchId:'S1',text:'note',position:{x:0,y:0},style:{}}));}
   traces.push(q.order);
  }
  assert.deepEqual(traces[1],traces[0],stage);
 }
});


function sceneFrameOwnerFixture(composed) {
 const q=sceneMediaFixture(true,null,true),layers=q.create(),{f,w}=q,ports={},created={},events=[],state={fail:null},marker=new Error('frame construction');
 const legacy=layers.createFrame,owned=layers.createFrameForScene;
 const input={rectangle:{preview:()=>null},snap:{active:null},readPngCommand:()=>null,dimensions:{draw(){}},
  authoringPreview:{draw(){},drawTrimPreview(){}},offsetPreview:{draw(){}},recordDraw(){}};
 const originals=new Map();
 function run(options=input){
  events.length=0;
  for(const[namespace,method,name]of [['InteractionOverlayRenderer','createLayer','overlay'],['CanvasSurface','createInteractiveRenderer','interactive'],['CanvasSurface','createFrameRenderer','renderer']]){
   if(!originals.has(namespace)){originals.set(namespace,w[namespace]);w[namespace]={...w[namespace]};}
   const original=originals.get(namespace)[method];
   w[namespace][method]=value=>{events.push(name);ports[name]=value;if(state.fail===name)throw marker;return created[name]=original(value);};
  }
  try{return composed?owned(options):legacy({pointer:f.sessions.pointer,referenceImageLayer:layers.referenceImages.layer,
   annotations:layers.annotations.layer,placements:layers.placements,drawDimensionPreview:f.workspace.drawDimensionPreview,...options});}
  finally{for(const[n,original]of originals)w[n]=original;originals.clear();}
 }
 f.calls.length=0;f.reads.length=0;f.state.ready=false;
 return{...q,layers,input,ports,created,events,state,marker,run};
}

test('scene frame creation uses its native media, placement, pointer and deferred dimension preview owners',()=>{
 const results=[];
 for(const composed of [false,true]){
  const q=sceneFrameOwnerFixture(composed),{f,layers,ports,created}=q,result=q.run();
  assert.equal(result.frame,created.renderer);assert.equal(result.overlays,created.overlay);
  assert.equal(ports.overlay.pointer,f.sessions.pointer);assert.equal(ports.interactive.annotations,layers.annotations.layer);
  assert.equal(ports.interactive.placements,layers.placements);assert.equal(ports.interactive.drawDimensionPreview,f.workspace.drawDimensionPreview);
  assert.equal(ports.interactive.dimensions,q.input.dimensions);assert.equal(ports.renderer.recordDraw,q.input.recordDraw);
  assert.deepEqual(q.events,['overlay','interactive','renderer']);assert.deepEqual(f.calls,[]);assert.deepEqual(f.reads,[]);
  assert.throws(ports.interactive.drawDimensionPreview,e=>e.name==='ReferenceError'&&e.message==="Cannot access 'dimensionPreview' before initialization");
  f.state.ready=true;f.workspace.createDimensionPreview({drawFilletPreviewArc(){}});assert.equal(ports.interactive.drawDimensionPreview(),undefined);
  const imagesError=new Error('native image layer');Object.defineProperty(q.editingScope.current,'referenceImages',{configurable:true,get(){throw imagesError;}});
  assert.throws(ports.renderer.drawContent,e=>e===imagesError);Object.defineProperty(q.editingScope.current,'referenceImages',{value:[],configurable:true,writable:true});
  const transform=f.ctx.setTransform,drawError=new Error('native frame');f.ctx.setTransform=()=>{throw drawError;};
  assert.throws(q.rendering.drawCanvas,e=>e===drawError);
  for(const stage of ['overlay','interactive','renderer']){
   q.state.fail=stage;f.calls.length=0;f.reads.length=0;f.state.ready=false;
   assert.throws(q.run,e=>e===q.marker);assert.deepEqual(f.calls,[]);assert.deepEqual(f.reads,[]);
   assert.deepEqual(q.events,['overlay','interactive','renderer'].slice(0,['overlay','interactive','renderer'].indexOf(stage)+1));
   f.state.ready=true;assert.throws(q.rendering.drawCanvas,e=>e===drawError);
  }
  f.ctx.setTransform=transform;
  results.push({events:q.events,keys:Object.keys(result)});
 }
 assert.deepEqual(results[1],results[0]);
});

test('scene frame defaults preserve explicit absent values, own overrides and option getter errors through the raw native frame boundary',()=>{
 const traces=[];
 for(const composed of [false,true]){
  const q=sceneFrameOwnerFixture(composed),out=[];
  for(const name of ['pointer','annotations','placements','drawDimensionPreview','referenceImageLayer'])for(const value of [undefined,null]){
   let error;
   try{q.run({...q.input,[name]:value});}catch(e){error=e;}
   if(name==='referenceImageLayer')assert.equal(error?.name,'TypeError');
   else{assert.equal(error,undefined);assert.equal(name==='pointer'?q.ports.overlay.pointer:q.ports.interactive[name],value);}
   out.push([name,value,q.events.slice(),error?.name]);
  }
  const inherited=Object.assign(Object.create({pointer:{foreign:true}}),q.input);q.run(inherited);
  assert.equal(q.ports.overlay.pointer,q.f.sessions.pointer);
  const marker=new Error('options getter');
  assert.throws(()=>q.run({...q.input,get dimensions(){throw marker;}}),e=>e===marker);assert.deepEqual(q.events,[]);
  assert.deepEqual(q.f.calls,[]);assert.deepEqual(q.f.reads,[]);traces.push(out);
 }
 assert.deepEqual(traces[1],traces[0]);
});


function selectionFrameFixture(composed, failAt=null) {
 const q=sceneMediaFixture(true,null,true),layers=q.create(),{f,w}=q,order=[],ports={},owners={},marker=new Error('selection frame');
 const empty=()=>Object.fromEntries(['points','lines','circles','arcs','splines','blockInstances','geometryInstances','annotations','hatches','referenceImages','constraints'].map(k=>[k,[]]));
 const state={scope:empty(),dragged:null};
 const ready=()=>assert.equal(f.state.ready,true,'selection frame constructors stay cold');
 const scope=()=>{ready();return state.scope;};
 Object.assign(f.documentWorkspace.sketches,{isActiveSketchConstraint:c=>c.sketchId===f.sceneState.active,constraintSketchId:c=>c.sketchId});
 f.interaction.scope={selectionSketchId:()=>f.sceneState.active};
 f.presentation.updateGeometrySelectionUI=()=>{ready();f.calls.push('selection-ui');};
 f.readServices.projections.blockProjectionBundle=()=>null;
 for(const name of ['translate','rotate','scale','clearRect','strokeRect','fillRect'])f.ctx[name]=()=>ready();
 const nativeScene=w.CanvasHitInteraction.createSceneForWorkspace({documentWorkspace:f.documentWorkspace,readServices:f.readServices,
  interaction:f.interaction,sessions:f.sessions,viewport:f.display.viewport,dimensionScope:scope,dimensions:f.workspace.dimensions.display,
  dimensionLabelForConstraint:f.workspace.dimensions.labels.label,annotationBounds:q.preparation.annotationBounds,hitAnnotationElement:()=>null,operandValues:{}});
 const selectionScene={createRectangleWithDimensions(...args){assert.equal(this,selectionScene);assert.equal(args.length,3);return nativeScene.createRectangleWithDimensions(...args);}};
 function step(name){order.push(name);if(failAt===name)throw marker;}
 const nativeTraversal=f.workspace.createDimensionTraversal;
 function createTraversal(options){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,1);step('traversal');assert.equal(options.currentScope,scope);return nativeTraversal(options);}
 function readDraggedDimension(){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,0);ready();return state.dragged;}
 const selection={instanceSourceCommand:{},geometryInstanceCommand:{},sketchProjection:{sketchProjectionEntriesByRect:()=>[],command:{addByRect(){}}},
  canvas:f.canvas,clearSelection:f.interaction.clearSelection,presentation:f.presentation};
 if(failAt==='selection-options')Object.defineProperty(selection,'clearSelection',{enumerable:true,get(){step('selection-options');return f.interaction.clearSelection;}});
 const options={snap:{active:null},readPngCommand:()=>null,rectangle:{foreign:true},dimensions:{foreign:true},
  authoringPreview:{draw(){},drawTrimPreview(){}},offsetPreview:{draw(){}},recordDraw(){}};
 if(failAt==='frame-options')Object.defineProperty(options,'snap',{enumerable:true,get(){step('frame-options');return {active:null};}});
 const originals=new Map();
 function run(){
  for(const[namespace,method,name]of [['DimensionPresentation','createSelectionBounds','bounds'],['DimensionPresentation','createLayer','dimension-layer'],
   ['RectangleSelectionFeature','create','feature'],['RectangleSelectionQuery','create','query'],['CanvasSelectionInteraction','createRectangleSelection','selection'],
   ['InstanceCommandInput','createRectangleSources','sources'],['SelectionRectangle','create','rectangle'],['InteractionOverlayRenderer','createLayer','overlay'],
   ['CanvasSurface','createInteractiveRenderer','interactive'],['CanvasSurface','createFrameRenderer','renderer']]){
   if(!originals.has(namespace)){originals.set(namespace,w[namespace]);w[namespace]={...w[namespace]};}
   const original=originals.get(namespace)[method];w[namespace][method]=input=>{step(name);ports[name]=input;return owners[name]=original(input);};
  }
  try{
   if(composed)return layers.createFrameWithSelection({selectionScene,createTraversal,readDraggedDimension,selection},options);
   const selected=selectionScene.createRectangleWithDimensions(createTraversal,readDraggedDimension,selection);
   const frame=layers.createFrameForScene({...options,rectangle:selected.rectangle,dimensions:selected.dimensionLayer});
   return{...selected,frame};
  }finally{for(const[n,original]of originals)w[n]=original;originals.clear();}
 }
 f.calls.length=0;f.reads.length=0;f.state.ready=false;
 return{...q,layers,order,ports,owners,marker,run,state,empty};
}

test('selection frame couples the native rectangle query/session and dimension layer to the actual frame over the same live dimension scope',()=>{
 const results=[];
 for(const composed of [false,true]){
  const q=selectionFrameFixture(composed),{f,w,ports,owners}=q,result=q.run();
  assert.deepEqual(q.order,['traversal','bounds','dimension-layer','feature','query','selection','sources','rectangle','overlay','interactive','renderer']);
  if(composed)assert.ok(Object.isFrozen(result));
  assert.equal(result.query,owners.query);assert.equal(result.rectangle,owners.rectangle);assert.equal(result.dimensionLayer,owners['dimension-layer']);
  assert.equal(result.frame.frame,owners.renderer);assert.equal(result.frame.overlays,owners.overlay);
  assert.equal(ports.overlay.rectangle,result.rectangle);assert.equal(ports.interactive.dimensions,result.dimensionLayer);
  assert.deepEqual(f.calls,[]);assert.deepEqual(f.reads,[]);assert.equal(f.interaction.selection.hasSelection(),false);
  f.state.ready=true;const G=w.GeometrySolver,a=new G.Point('a',0,0),b=new G.Point('b',100,0),c=new G.DistanceConstraint(a,b,100);
  c.id='D';c.sketchId='S1';c.dimension=f.workspace.dimensions.display.placement.dimensionFromAnchor(w.DimensionQueries.targetFromConstraint(c),{x:50,y:-20});
  q.state.scope.constraints=[c];const ghost=new G.Point('ghost',50,-20);ghost.sketchId='S1';f.sceneState.scope.points=[ghost];
  const bounds=owners.bounds.read(c);assert.ok(bounds&&Object.values(bounds).every(Number.isFinite));
  const rect={x1:bounds.x1-10,y1:bounds.y1-10,x2:bounds.x2+10,y2:bounds.y2+10};
  const hits=result.query.read(rect,false);assert.deepEqual(Array.from(hits.dimensionConstraints),[c]);assert.equal(hits.points.includes(ghost),false);
  result.rectangle.begin({x:rect.x1,y:rect.y1});result.rectangle.update({x:rect.x2,y:rect.y2});result.rectangle.finish({pointerId:7});
  assert.equal(f.interaction.selection.dimensionConstraints[0],c);
  q.state.dragged=c;result.dimensionLayer.draw();const previous=q.state.scope;q.state.scope=q.empty();
  assert.equal(result.query.read(rect,false).dimensionConstraints.length,0);result.dimensionLayer.draw();assert.equal(previous.constraints[0],c);
  results.push({order:q.order,selected:f.interaction.selection.dimensionConstraints.map(x=>x.id)});
 }
 assert.deepEqual(results[1],results[0]);
});

test('selection frame retains native construction/option failure order, cold models and the previous completed frame',()=>{
 for(const stage of ['traversal','bounds','dimension-layer','selection-options','feature','query','selection','sources','rectangle','frame-options','overlay','interactive','renderer']){
  const traces=[];
  for(const composed of [false,true]){
   const q=selectionFrameFixture(composed,stage);assert.throws(q.run,e=>e===q.marker,stage);
   assert.deepEqual(q.f.calls,[]);assert.deepEqual(q.f.reads,[]);assert.equal(q.f.interaction.selection.hasSelection(),false);
   assert.equal(q.rendering.drawCanvas(),q.previousDraw);assert.equal(q.state.scope.constraints.length,0);traces.push(q.order);
  }
  assert.deepEqual(traces[1],traces[0],stage);
 }
});


function mediaHitSceneFixture(composed) {
 const q=sceneMediaFixture(true,null,true),media=q.create(),{f,w}=q,ports={},native=w.GeometryHitQuery;
 f.readServices.catalog={blockDefinitionById:()=>null};f.readServices.projections.blockProjectionBundle=()=>null;
 f.documentWorkspace.sketches.isActiveSketchConstraint=c=>c.sketchId===f.sceneState.active;
 f.documentWorkspace.sketches.constraintSketchId=c=>c.sketchId;
 const input={annotationBounds:q.preparation.annotationBounds,operandValues:{}};
 function create(options=input){
  if(composed)return media.createHitSceneForEditing(options);
  return media.sceneHits.createScene({documentWorkspace:f.documentWorkspace,viewport:f.display.viewport,
   dimensionScope:media.annotations.dimensionScope,dimensions:f.workspace.dimensions.display,dimensionLabelForConstraint:f.workspace.dimensions.labels.label,
   annotationSpatial:media.annotations.spatial,...options});
 }
 function capture(build){
  w.GeometryHitQuery={...native};
  for(const name of ['createScopePolicy','createRegions','createDimensions','createInstances','create'])w.GeometryHitQuery[name]=options=>{ports[name]=options;return native[name](options);};
  try{return build();}finally{w.GeometryHitQuery=native;}
 }
 return{...q,media,ports,input,create,capture};
}

test('media hit scene reuses the native annotation and dimension owners with independent live Document and editing scopes and deferred region publication',()=>{
 const results=[];
 for(const composed of [false,true]){
  const q=mediaHitSceneFixture(composed),{f,w,media,ports}=q;
  const scene=q.capture(()=>q.create());assert.deepEqual(f.calls,[]);assert.deepEqual(f.reads,[]);
  assert.throws(()=>media.sceneHits.hitReferenceImageAt(0,0),e=>e.name==='ReferenceError');
  const queries=q.capture(()=>scene.createQueries());assert.deepEqual(f.calls,[]);assert.deepEqual(f.reads,[]);
  assert.equal(ports.createRegions.currentScope,f.documentWorkspace.workspace.current);
  assert.equal(ports.createDimensions.currentScope,media.annotations.dimensionScope);
  assert.equal(ports.createDimensions.dimensionLabelForConstraint,f.workspace.dimensions.labels.label);
  assert.equal(ports.createInstances.annotationBounds,q.input.annotationBounds);
  assert.equal(ports.createDimensions.defaultDimensionForTarget,f.workspace.dimensions.display.placement.defaultDimensionForTarget);
  f.state.ready=true;assert.equal(scene.policy.ordinarySelectionMode(),true);f.sceneState.mode='line';assert.equal(scene.policy.ordinarySelectionMode(),false);f.sceneState.mode='select';
  const point=Object.assign(new w.GeometrySolver.Point('P1',2,3),{sketchId:'S1'});f.sceneState.scope.points.push(point);
  q.editingScope.current.points=[Object.assign(new w.GeometrySolver.Point('P2',60,70),{sketchId:'S1'})];
  assert.equal(queries.geometry.hitExplicitPoint(2,3),point);assert.equal(queries.geometry.hitExplicitPoint(60,70),null);
  const constraint={id:'C',sketchId:'S1'};q.editingScope.current.constraints=[constraint];
  assert.equal(ports.createDimensions.currentScope().constraints[0],constraint);
  const next={...q.editingScope.current,constraints:[{id:'next',sketchId:'S1'}]};q.editingScope.current=next;
  assert.equal(ports.createDimensions.currentScope().constraints[0],next.constraints[0]);
  const replacement={...f.sceneState.scope,points:[],referenceImages:[]};f.sceneState.scope=replacement;
  assert.equal(queries.geometry.hitExplicitPoint(2,3),null);assert.equal(media.sceneHits.hitReferenceImageAt(0,0),null);
  results.push({ordinary:scene.policy.ordinarySelectionMode(),constraint:ports.createDimensions.currentScope().constraints[0].id});
 }
 assert.deepEqual(results[1],results[0]);
});

test('media hit scene preserves explicit overrides, option errors and previous regions when native scene or query construction fails',()=>{
 for(const composed of [false,true]){
  const q=mediaHitSceneFixture(composed),{f,w,media}=q,marker=new Error('hit construction'),native=w.GeometryHitQuery,operand=w.OperandHitQuery;
  const scene=q.create();scene.createQueries();f.state.ready=true;f.sceneState.scope.referenceImages=[];
  assert.equal(media.sceneHits.hitReferenceImageAt(0,0),null);
  w.GeometryHitQuery={...native,createScopePolicy(){throw marker;}};
  try{assert.throws(q.create,e=>e===marker);}finally{w.GeometryHitQuery=native;}
  assert.equal(media.sceneHits.hitReferenceImageAt(0,0),null);
  w.OperandHitQuery={...operand,create(){throw marker;}};
  try{assert.throws(()=>q.create().createQueries(),e=>e===marker);}finally{w.OperandHitQuery=operand;}
  assert.equal(media.sceneHits.hitReferenceImageAt(0,0),null);
  for(const key of ['documentWorkspace','viewport','dimensionScope','dimensions','dimensionLabelForConstraint','annotationSpatial']){
   const value=key==='annotationSpatial'?{hitAnnotationElement:()=>marker}:undefined;
   if(key==='documentWorkspace'||key==='annotationSpatial')assert.throws(()=>q.create({...q.input,[key]:undefined}),e=>e.name==='TypeError');
   else {const custom=q.create({...q.input,[key]:value});assert.ok(custom);}
  }
  const scope=()=>({constraints:[]}),label=()=> 'custom',view={scale:7},spatial={hitAnnotationElement(x,y,options){assert.deepEqual([x,y,options.activeOnly],[11,12,true]);return marker;}};
  const custom=q.create({...q.input,dimensionScope:scope,dimensionLabelForConstraint:label,viewport:view,annotationSpatial:spatial});
  q.capture(()=>custom.createQueries());assert.equal(q.ports.createDimensions.currentScope,scope);assert.equal(q.ports.createDimensions.dimensionLabelForConstraint,label);assert.equal(q.ports.createDimensions.viewportScale(),7);
  assert.equal(custom.hitAnnotationElement(11,12),marker);
  const inherited=Object.assign(Object.create({dimensionScope:null,annotationSpatial:null}),q.input);
  q.capture(()=>q.create(inherited).createQueries());assert.equal(q.ports.createDimensions.currentScope,media.annotations.dimensionScope);
  assert.throws(()=>q.create(Object.defineProperty({},'operandValues',{enumerable:true,get(){throw marker;}})),e=>e===marker);
 }
});
