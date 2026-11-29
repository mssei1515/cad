'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/application/canvas/canvas_feature.js','utf8');
function fixture(){
 const trace=[],calls={},state={fail:null},marker=new Error('Canvas stage'),step=name=>{trace.push(name);if(state.fail===name)throw marker;};
 const session={},menu=Object.freeze({controller:{},element:{}}),render=Object.freeze({drawCanvas(){},prepareHatchFrame(){}}),display=Object.freeze({controls:{}}),ctx={};
 state.session=session;state.display=display;
 const canvas={getContext(kind){assert.equal(this,canvas);assert.equal(arguments.length,1);assert.equal(kind,'2d');step('context');return ctx;}};
 const document={getElementById(id){assert.equal(this,document);assert.equal(arguments.length,1);assert.equal(id,'canvas');step('canvas');return canvas;}},browser=Object.freeze({browser:true});
 const sync=function(){assert.equal(this,undefined);step('sync');return marker;},hide=function(){assert.equal(this,undefined);step('hide');return marker;};
 const prepareDisplay=function(options){assert.equal(this,undefined);assert.equal(arguments.length,1);step('display');calls.display=options;return state.display;};
 const buildSessions=function(options){assert.equal(this,undefined);assert.equal(arguments.length,1);step('sessions');calls.sessionOptions=options;return state.session;};
 const interaction=Object.freeze({selection:{},clearSelection(){},isGeometryMode(){},createOperationSessionsWithSceneForAuthoring:buildSessions});
 const w={CanvasDisplay:{prepare(){assert.equal(this,w.CanvasDisplay);step('prepare');return Object.freeze({prepareForWorkspace:prepareDisplay,syncDimensionValueInput:sync,hideDimensionValueInput:hide});},
  prepareRenderingForWorkspace(options){assert.equal(this,w.CanvasDisplay);assert.equal(arguments.length,1);step('render');calls.render=options;return render;}},
 CanvasInteractionFeature:{createGeometryWorkspace(options){assert.equal(this,w.CanvasInteractionFeature);assert.equal(arguments.length,1);step('interaction');calls.interaction=options;return interaction;}},
 CanvasContextInteraction:{createMenuForWorkspace(options){assert.equal(this,w.CanvasContextInteraction);assert.equal(arguments.length,1);step('menu');calls.menu=options;return menu;}}};
 vm.runInNewContext(source,{window:w});assert.deepEqual(trace,[]);
 const options={documentWorkspace:{sketches:{}},readServices:{},references:{constraintReferencesPoint(){}},drawing:{editingQueries:{editedFitPoints(){}}},
  presentation:{settings:{applicationText(){}},setHint(){},updateGeometrySelectionUI(){},draw(){}},clearSnap(){},clearPointerPreview(){}};
 Object.defineProperty(options.documentWorkspace,'document',{get(){assert.fail('no eager model access');}});
 return{w,trace,calls,state,step,marker,canvas,ctx,document,browser,options,interaction,session,menu,render,display,sync,hide};
}
function assemble(f){const prepared=f.w.CanvasFeature.prepare();assert.deepEqual(f.trace,['prepare']);const browser=prepared.createForBrowser({document:f.document,window:f.browser});
 const workspace=browser.createForWorkspace(f.options);return{prepared,browser,workspace};}

test('Canvas feature keeps browser/model/session stages cold and shares real actors, receivers and late results',()=>{
 const f=fixture(),{prepared,browser,workspace}=assemble(f);for(const o of [prepared,browser,workspace])assert.ok(Object.isFrozen(o));
 assert.equal(browser.canvas,f.canvas);assert.equal(browser.ctx,f.ctx);assert.equal(workspace.interaction,f.interaction);assert.equal(prepared.syncDimensionValueInput,f.sync);assert.equal(prepared.hideDimensionValueInput,f.hide);
 assert.deepEqual(f.trace,['prepare','canvas','context','interaction']);const p=f.calls.interaction;
 for(const [key,value]of Object.entries({sketches:f.options.documentWorkspace.sketches,readServices:f.options.readServices,constraintReferencesPoint:f.options.references.constraintReferencesPoint,
  editedFitPoints:f.options.drawing.editingQueries.editedFitPoints,setHint:f.options.presentation.setHint,applicationText:f.options.presentation.settings.applicationText,
  clearSnap:f.options.clearSnap,clearPointerPreview:f.options.clearPointerPreview,updateGeometrySelectionUI:f.options.presentation.updateGeometrySelectionUI,draw:f.options.presentation.draw}))assert.equal(p[key],value,key);
 const escapeHtml=()=>'',sessionOptions=Object.freeze({authoringPreview:{}});assert.equal(workspace.createContextMenu({escapeHtml}),f.menu);
 const sessionStage=workspace.createOperationSessions(sessionOptions);assert.ok(Object.isFrozen(sessionStage));assert.equal(sessionStage.sessions,f.session);assert.equal(f.calls.sessionOptions,sessionOptions);
 assert.deepEqual(f.trace,['prepare','canvas','context','interaction','menu','sessions']);const annotations={},pngExport={};
 assert.equal(sessionStage.prepareRendering({annotations,pngExport}),f.render);assert.equal(sessionStage.createDisplay(),f.display);
 for(const input of [f.calls.menu,f.calls.render,f.calls.display])for(const key of ['readServices','presentation'])assert.equal(input[key],f.options[key],key);
 assert.equal(f.calls.menu.documentWorkspace,f.options.documentWorkspace);assert.equal(f.calls.display.documentWorkspace,f.options.documentWorkspace);assert.equal(f.calls.menu.interaction,f.interaction);assert.equal(f.calls.menu.escapeHtml,escapeHtml);assert.equal(f.calls.menu.canvas,f.canvas);assert.equal(f.calls.menu.window,f.browser);assert.equal(f.calls.menu.document,f.document);
 for(const input of [f.calls.render,f.calls.display]){assert.equal(input.interaction,f.interaction);assert.equal(input.sessions,f.session);}
 assert.equal(f.calls.render.annotations,annotations);assert.equal(f.calls.render.pngExport,pngExport);assert.equal(f.calls.display.ctx,f.ctx);assert.equal(f.calls.display.canvas,f.canvas);assert.equal(f.calls.display.window,f.browser);assert.equal(f.calls.display.document,f.document);
 assert.deepEqual(f.trace,['prepare','canvas','context','interaction','menu','sessions','render','display']);const {syncDimensionValueInput,hideDimensionValueInput}=prepared;assert.equal(syncDimensionValueInput(),f.marker);assert.equal(hideDimensionValueInput(),f.marker);
});

test('Canvas feature propagates the original construction error and performs no later native effects',()=>{
 const order=['prepare','canvas','context','interaction','menu','sessions','render','display'];
 for(const name of order){const f=fixture();f.state.fail=name;
  assert.throws(()=>{const {workspace}=assemble(f);workspace.createContextMenu({escapeHtml:()=>''});const session=workspace.createOperationSessions({});session.prepareRendering({annotations:{},pngExport:{}});session.createDisplay();},error=>error===f.marker);
  assert.deepEqual(f.trace,order.slice(0,order.indexOf(name)+1),name);
 }
});

test('Canvas feature binds each render/display capability to its own actual session without rewriting prior capabilities',()=>{
 const f=fixture(),{workspace}=assemble(f),first=workspace.createOperationSessions({}),nextSession={};f.state.session=nextSession;
 const options={},second=workspace.createOperationSessions(options);assert.notEqual(first,second);assert.equal(f.calls.sessionOptions,options);
 assert.equal(first.sessions,f.session);assert.equal(second.sessions,nextSession);
 assert.equal(first.createDisplay(),f.display);assert.equal(f.calls.display.sessions,f.session);assert.equal(first.prepareRendering({}),f.render);assert.equal(f.calls.render.sessions,f.session);
 assert.equal(second.createDisplay(),f.display);assert.equal(f.calls.display.sessions,nextSession);assert.equal(second.prepareRendering({}),f.render);assert.equal(f.calls.render.sessions,nextSession);
 f.state.fail='display';assert.throws(first.createDisplay,error=>error===f.marker);f.state.fail=null;assert.equal(second.createDisplay(),f.display);
 const independent=fixture();assert.deepEqual(independent.trace,[]);assert.notEqual(independent.interaction,f.interaction);
});

test('Canvas feature does not evaluate session option getters before delegating to the existing session factory',()=>{
 const f=fixture(),{workspace}=assemble(f),options=new Proxy({},{get(){assert.fail('session factory owns option reads');},ownKeys(){assert.fail('session factory owns option enumeration');}});
 assert.equal(workspace.createOperationSessions(options).sessions,f.session);assert.equal(f.calls.sessionOptions,options);
 assert.deepEqual(f.trace,['prepare','canvas','context','interaction','sessions']);
});

function viewFixture(){
 const f=fixture(),{calls,state,step}=f;f.options.presentation.profiler={phase(){}};f.options.readServices.reads={withGeometryReadCache(){}};
 const probe={captureExpressionMark(){}},controls={},theme=()=>'',viewport={},navigation={},fit=()=>{},modelWorkspace={dimensions:{input:{controller:{}}}};
 const scheduler={flush(){},recordDraw(){}};state.probe=probe;state.scheduler=scheduler;state.modelWorkspace=modelWorkspace;
 f.w.CanvasRenderProbe={createForScene(options){assert.equal(this,f.w.CanvasRenderProbe);assert.equal(arguments.length,1);step('probe');calls.probe=options;return state.probe;}};
 f.session.createMoveSchedulerForBrowser=function(options){assert.equal(this,f.session);assert.equal(arguments.length,1);step('scheduler');calls.scheduler=options;return state.scheduler;};
 const createWorkspaceForPanel=function(panel,options){assert.equal(this,undefined);assert.equal(arguments.length,2);step('workspace');calls.panel=panel;calls.workspace=options;return state.modelWorkspace;};
 const createViewport=function(options){assert.equal(this,undefined);assert.equal(arguments.length,1);step('viewport');calls.viewport=options;return {viewport,navigation,createWorkspaceForPanel,fitVisibleGeometryToViewport:fit};};
 state.display={controls,canvasThemeColor:theme,createForBrowser:createViewport};
 return Object.assign(f,{probe,scheduler,controls,theme,viewport,navigation,fit,modelWorkspace});
}
function assembleView(f,annotations={},pngExport={}){f.trace.length=0;const {workspace}=assemble(f);return workspace.createOperationSessions({}).prepareRenderingForScene({annotations,pngExport,readGeometry:()=>{assert.fail('geometry must stay deferred');},readDimensions:()=>{assert.fail('dimensions must stay deferred');}});}

test('Canvas view composition stages share the native scheduler, render probe, viewport and dimension input callbacks',()=>{
 const f=viewFixture(),render=assembleView(f);assert.ok(Object.isFrozen(render));assert.equal(render.probe,f.probe);assert.equal(render.drawCanvas,f.render.drawCanvas);assert.equal(render.prepareHatchFrame,f.render.prepareHatchFrame);
 assert.deepEqual(f.trace,['prepare','canvas','context','interaction','sessions','probe','render']);assert.equal(f.calls.probe.ctx,f.ctx);assert.equal(f.calls.probe.readServices,f.options.readServices);
 const view=render.prepareView();assert.ok(Object.isFrozen(view));assert.equal(view.scheduler,f.scheduler);assert.equal(view.flush,f.scheduler.flush);assert.equal(view.controls,f.controls);assert.equal(view.canvasThemeColor,f.theme);
 assert.equal(f.calls.scheduler.window,f.browser);assert.equal(f.calls.scheduler.profilePhase,f.options.presentation.profiler.phase);assert.equal(f.calls.scheduler.withGeometryReadCache,f.options.readServices.reads.withGeometryReadCache);assert.equal(f.calls.scheduler.syncDimensionValueInput,f.sync);
 const originalFlush=view.flush,nextFlush=()=>{};f.scheduler.flush=nextFlush;const display=view.createViewport({minimumLength:0.125});assert.ok(Object.isFrozen(display));assert.equal(f.calls.viewport.minLength,0.125);assert.equal(f.calls.viewport.flushPointerMoves,nextFlush);assert.equal(view.flush,originalFlush);
 assert.equal(display.viewport,f.viewport);assert.equal(display.navigation,f.navigation);assert.equal(display.fitVisibleGeometryToViewport,f.fit);
 const events=[],input={syncHighlight:()=>events.push('sync'),startDistanceValueInput:()=>events.push('start'),submitOffsetValue:()=>events.push('offset'),submitDistanceValue:()=>events.push('distance'),closeContextMenu:()=>events.push('close'),applySketchTreeWidth:()=>events.push('width')},panel={};
 assert.equal(display.createWorkspace(panel,input),f.modelWorkspace);assert.equal(f.calls.panel,panel);assert.equal(f.calls.workspace.dimensionScene.onExpressionMark,f.probe.captureExpressionMark);assert.equal(f.calls.workspace.drawCanvas,f.render.drawCanvas);
 for(const name of ['syncHighlight','startDistanceValueInput','submitOffsetValue','submitDistanceValue'])assert.equal(f.calls.workspace.dimensionInput[name],input[name]);for(const name of ['closeContextMenu','applySketchTreeWidth'])assert.equal(f.calls.workspace[name],input[name]);
 assert.deepEqual(events,[]);f.calls.workspace.dimensionInput.submitOffsetValue();assert.deepEqual(events,['offset']);
 assert.deepEqual(f.trace,['prepare','canvas','context','interaction','sessions','probe','render','scheduler','display','viewport','workspace']);
});

test('Canvas view composition preserves native failure prefixes without rolling back prior published owners',()=>{
 const order=['prepare','canvas','context','interaction','sessions','probe','render','scheduler','display','viewport','workspace'];
 for(const name of ['probe','render','scheduler','display','viewport','workspace']){const f=viewFixture();f.state.fail=name;
  assert.throws(()=>assembleView(f).prepareView().createViewport({minimumLength:1}).createWorkspace({},{}),error=>error===f.marker);
  assert.deepEqual(f.trace,order.slice(0,order.indexOf(name)+1),name);assert.equal(f.state.session,f.session);
 }
});

test('Canvas view composition keeps earlier view capabilities attached to their own probe and scheduler',()=>{
 const f=viewFixture(),firstRender=assembleView(f),firstView=firstRender.prepareView(),first=firstView.createViewport({minimumLength:1});
 const secondProbe={captureExpressionMark(){}},secondScheduler={flush(){}};f.state.probe=secondProbe;f.state.scheduler=secondScheduler;
 const secondRender=assembleView(f),secondView=secondRender.prepareView(),second=secondView.createViewport({minimumLength:2});
 first.createWorkspace({},{});assert.equal(f.calls.workspace.dimensionScene.onExpressionMark,f.probe.captureExpressionMark);second.createWorkspace({},{});assert.equal(f.calls.workspace.dimensionScene.onExpressionMark,secondProbe.captureExpressionMark);
 assert.equal(firstView.scheduler,f.scheduler);assert.equal(secondView.scheduler,secondScheduler);assert.notEqual(firstRender,secondRender);
 f.state.fail='workspace';assert.throws(()=>first.createWorkspace({},{}),error=>error===f.marker);f.state.fail=null;assert.equal(second.createWorkspace({},{}),f.modelWorkspace);
 const independent=viewFixture();assert.deepEqual(independent.trace,[]);assert.notEqual(independent.session,f.session);
});

function selectionFixture(){
 const f=fixture(),{calls,step,state}=f,highlight={sameConstraintDisplayElement(){}},reset={},fixed={},offset={};
 f.options.documentWorkspace.readEditingScope=()=>{};f.options.readServices.projections={};
 f.session.createSelectionPresentation=function(options){assert.equal(this,undefined);assert.equal(arguments.length,1);step('selection');calls.selection=options;state.published=highlight;return{highlight,documentReset:reset};};
 f.w.ConstraintReferences={createFixedState(options){assert.equal(this,f.w.ConstraintReferences);assert.equal(arguments.length,1);step('fixed');calls.fixed=options;return fixed;}};
 f.w.OffsetFeature={createSelectionForEditing(options){assert.equal(this,f.w.OffsetFeature);assert.equal(arguments.length,1);step('offset');calls.offset=options;return offset;}};
 return Object.assign(f,{highlight,reset,fixed,offset});
}

test('Canvas Selection assembly shares native selection, projections and exact scope capabilities without eager reads',()=>{
 const f=selectionFixture(),{workspace}=assemble(f),session=workspace.createOperationSessions({}),editingScope=new Proxy({},{get(){assert.fail('editing scope must remain live');}});
 const selection=session.createSelectionForEditing({editingScope});assert.ok(Object.isFrozen(selection));assert.equal(selection.highlight,f.highlight);assert.equal(selection.documentReset,f.reset);assert.equal(selection.fixedState,f.fixed);assert.equal(selection.offset,f.offset);
 assert.equal(f.calls.selection.projections,f.options.readServices.projections);assert.equal(f.calls.selection.constraintReferences,f.options.references);assert.equal(f.calls.fixed.currentScope,f.options.documentWorkspace.readEditingScope);assert.equal(f.calls.fixed.sameConstraintDisplayElement,f.highlight.sameConstraintDisplayElement);
 assert.equal(f.calls.offset.editingScope,editingScope);assert.equal(f.calls.offset.sketches,f.options.documentWorkspace.sketches);assert.equal(f.calls.offset.selection,f.interaction.selection);
 assert.deepEqual(f.trace,['prepare','canvas','context','interaction','sessions','selection','fixed','offset']);
});

test('Canvas Selection assembly preserves original stage errors and earlier Selection publication',()=>{
 const order=['prepare','canvas','context','interaction','sessions','selection','fixed','offset'];
 for(const name of ['selection','fixed','offset']){const f=selectionFixture();f.state.fail=name;const{workspace}=assemble(f),session=workspace.createOperationSessions({});
  assert.throws(()=>session.createSelectionForEditing({editingScope:{}}),error=>error===f.marker);assert.deepEqual(f.trace,order.slice(0,order.indexOf(name)+1));assert.equal(f.state.published,name==='selection'?undefined:f.highlight);
 }
});

function sceneFixture(){
 const f=viewFixture(),{step,calls,state}=f,scene={geometry:{}},layers={annotations:{},referenceImages:{},createFrameWithSelection(){}},annotations={annotationBounds(){}};
 state.scene=scene;state.layers=layers;f.options.drawing.editingQueries.editedSpline=()=>{};f.w.GeometryKernel=Object.freeze({arcEndpointPoint(){}});
 f.modelWorkspace.createSceneWithAppearance=function(options){assert.equal(this,undefined);assert.equal(arguments.length,1);step('scene');calls.scene=options;state.publishedScene=state.scene;return state.scene;};
 f.modelWorkspace.createSceneLayersForEditing=function(options){assert.equal(this,undefined);assert.equal(arguments.length,1);step('layers');calls.layers=options;return state.layers;};
 const roles={solveState:{},analysis:{},instances:Object.freeze({sources:{},command:{}}),projection:Object.freeze({command:{}}),operands:{operands:{operandElement(){}},candidates:{sameArcEndpoint(){}}},
  selection:{highlight:{},fixedState:{}},navigation:{isSidebarHighlightedElement(){}},dragging:{queries:{isDraggingPoint(){},isDraggingCenter(){},isDraggingArcEndpoint(){},editedSpline(){assert.fail('use drawing owner for edited Spline');}}}};
 const pngExport={readCommand(){}};const rendering=assembleView(f,annotations,pngExport),viewport=rendering.prepareView().createViewport({minimumLength:1});
 return Object.assign(f,{scene,layers,annotations,roles,rendering,viewport,pngExport});
}

test('Canvas scene composition maps feature roles and binds later media and previews to the same real scene',()=>{
 const f=sceneFixture(),workspace=f.viewport.createSceneWorkspace({},{});assert.ok(Object.isFrozen(workspace));assert.equal(workspace.workspace,f.modelWorkspace);assert.ok(!f.calls.scene);
 const prepared=workspace.createScene(f.roles);assert.ok(Object.isFrozen(prepared));assert.equal(prepared.scene,f.scene);assert.equal(f.state.publishedScene,f.scene);assert.ok(!f.calls.layers);
 const input=f.calls.scene;for(const name of ['solveState','analysis'])assert.equal(input[name],f.roles[name]);
 for(const [name,actual]of Object.entries({instanceSources:f.roles.instances.sources,projection:f.roles.projection.command,instances:f.roles.instances.command,operandElement:f.roles.operands.operands.operandElement,
  selectionHighlight:f.roles.selection.highlight,isSidebarHighlightedElement:f.roles.navigation.isSidebarHighlightedElement,sameArcEndpoint:f.roles.operands.candidates.sameArcEndpoint,
  arcEndpointPoint:f.w.GeometryKernel.arcEndpointPoint,fixedState:f.roles.selection.fixedState,annotationBounds:f.annotations.annotationBounds}))assert.equal(input[name],actual,name);
 for(const name of ['isDraggingPoint','isDraggingCenter','isDraggingArcEndpoint'])assert.equal(input.editingQueries[name],f.roles.dragging.queries[name]);assert.equal(input.editingQueries.editedSpline,f.options.drawing.editingQueries.editedSpline);
 let hatch;const options={readHatchCommand:()=>hatch,blockPlacementCommand:{},createAnnotations(){},editingScope:{},recordHistory(){},annotationOptions:{},imageOptions:{}};
 assert.equal(prepared.createLayers(options),f.layers);assert.equal(f.calls.layers.scene,f.scene);assert.equal(f.calls.layers.prepareHatchFrame,f.render.prepareHatchFrame);assert.equal(f.calls.layers.geometryInstanceCommand,f.roles.instances.command);
 for(const key of Object.keys(options))assert.equal(f.calls.layers[key],options[key],key);hatch={};assert.equal(f.calls.layers.readHatchCommand(),hatch);
 assert.deepEqual(f.trace.slice(-3),['workspace','scene','layers']);
});

test('Canvas scene and media failures keep the original native exception and prior published workspace or scene',()=>{
 for(const name of ['workspace','scene','layers']){const f=sceneFixture();f.state.fail=name;
  assert.throws(()=>f.viewport.createSceneWorkspace({},{}).createScene(f.roles).createLayers({}),error=>error===f.marker);
  const order=['workspace','scene','layers'];assert.deepEqual(f.trace.slice(f.trace.indexOf('workspace')),order.slice(0,order.indexOf(name)+1));assert.equal(f.state.publishedScene,name==='layers'?f.scene:undefined);
 }
});

test('Canvas media factories keep earlier scene and Instance actors when another scene is constructed',()=>{
 const f=sceneFixture(),workspace=f.viewport.createSceneWorkspace({},{}),first=workspace.createScene(f.roles),secondScene={geometry:{}},nextInstances=Object.freeze({command:{},sources:{}});
 f.state.scene=secondScene;const second=workspace.createScene({...f.roles,instances:nextInstances});assert.notEqual(first.scene,second.scene);
 first.createLayers({});assert.equal(f.calls.layers.scene,f.scene);assert.equal(f.calls.layers.geometryInstanceCommand,f.roles.instances.command);
 second.createLayers({});assert.equal(f.calls.layers.scene,secondScene);assert.equal(f.calls.layers.geometryInstanceCommand,nextInstances.command);
 f.state.fail='layers';assert.throws(()=>first.createLayers({}),error=>error===f.marker);f.state.fail=null;assert.equal(second.createLayers({}),f.layers);
});

function interactionFixture(){
 const f=sceneFixture();f.scene.bounds={visibleGeometryBounds(){}};f.modelWorkspace.layout={showSelectedObjectProperties(){}};f.modelWorkspace.createInputBinding=()=>{};
 f.roles.selection.fixedState={findLineFixedConstraint(){},findArcEndpointFixedConstraint(){}};
 const feature=f.viewport.createSceneWorkspace({},{}).createScene(f.roles);return Object.assign(f,{feature});
}

test('Canvas interaction wiring supplies native scene and browser actors while gesture and keyboard owners stay deferred',()=>{
 const f=interactionFixture(),result={},startOptions={history:{},closeAppMenus(){}};let contextOptions;
 const start=function(options){assert.equal(this,undefined);assert.equal(arguments.length,1);contextOptions=options;return result;};
 assert.equal(f.feature.startContextInteraction(start,startOptions),result);
 for(const [key,value]of Object.entries({viewport:f.viewport.viewport,projection:f.roles.projection.command,sameArcEndpoint:f.roles.operands.candidates.sameArcEndpoint,clearSelection:f.interaction.clearSelection,
  findLineFixedConstraint:f.roles.selection.fixedState.findLineFixedConstraint,findArcEndpointFixedConstraint:f.roles.selection.fixedState.findArcEndpointFixedConstraint,visibleGeometryBounds:f.scene.bounds.visibleGeometryBounds,
  isGeometryMode:f.interaction.isGeometryMode,showSelectedObjectProperties:f.modelWorkspace.layout.showSelectedObjectProperties,fitVisibleGeometryToViewport:f.viewport.fitVisibleGeometryToViewport}))assert.equal(contextOptions[key],value,key);
 for(const key of Object.keys(startOptions))assert.equal(contextOptions[key],startOptions[key]);
 let ready=false,gestureReads=0,keyboardReads=0,received;const gesture=function(){assert.equal(this,undefined);assert.equal(arguments.length,0);gestureReads++;assert.ok(ready);return result;};
 const keyboard=function(){assert.equal(this,undefined);assert.equal(arguments.length,0);keyboardReads++;assert.ok(ready);return{history:result,deleteSelection:gesture};};
 const input={commands:{},annotationFeature:{},sceneQueries:{}},binding={recordHistory(){},expressions:{},readKeyboardOwners:keyboard};
 const create=function(options,readGesture,bindOptions){assert.equal(this,undefined);assert.equal(arguments.length,3);received={options,readGesture,bindOptions};return result;};
 assert.equal(f.feature.bindInput(create,input,gesture,binding),result);assert.equal(gestureReads,0);assert.equal(keyboardReads,0);assert.equal(received.readGesture,gesture);
 for(const [key,value]of Object.entries({document:f.document,canvas:f.canvas,instanceSourceCommand:f.roles.instances.sources,geometryInstanceCommand:f.roles.instances.command,operandElement:f.roles.operands.operands.operandElement,sameArcEndpoint:f.roles.operands.candidates.sameArcEndpoint}))assert.equal(received.options[key],value,key);
 for(const key of Object.keys(input))assert.equal(received.options[key],input[key]);assert.equal(received.bindOptions.recordHistory,binding.recordHistory);assert.equal(received.bindOptions.expressions,binding.expressions);
 assert.equal(received.bindOptions.canvasNavigation,f.navigation);assert.equal(received.bindOptions.discardMoves,f.scheduler.flush);assert.equal(received.bindOptions.createCanvasInputBinding,f.modelWorkspace.createInputBinding);assert.equal(received.bindOptions.scheduler,f.scheduler);assert.equal(received.bindOptions.readPngExportCommand,f.pngExport.readCommand);assert.equal(received.bindOptions.dimensionInput,f.modelWorkspace.dimensions.input);
 ready=true;assert.equal((0,received.readGesture)(),result);const owners=received.bindOptions.readKeyboardOwners();assert.equal(owners.history,result);assert.equal(owners.deleteSelection,gesture);assert.equal(owners.dimensionInput,f.modelWorkspace.dimensions.input.controller);assert.equal(gestureReads,1);assert.equal(keyboardReads,1);
});

test('Canvas interaction wiring propagates native and late owner failures without rolling back the scene',()=>{
 const f=interactionFixture(),fail=()=>{throw f.marker;};assert.throws(()=>f.feature.startContextInteraction(fail,{}),error=>error===f.marker);
 assert.throws(()=>f.feature.bindInput(fail,{},fail,{readKeyboardOwners:fail}),error=>error===f.marker);
 const invokeOwners=(_options,_gesture,binding)=>binding.readKeyboardOwners();assert.throws(()=>f.feature.bindInput(invokeOwners,{},fail,{readKeyboardOwners:fail}),error=>error===f.marker);
 assert.equal(f.state.publishedScene,f.scene);let calls=0;assert.equal(f.feature.startContextInteraction(()=>++calls,{}),1);
});


test('Canvas scene start and input bind share the exact context owner capabilities and native DrawingOrder query',()=>{
 const f=interactionFixture();vm.runInNewContext(fs.readFileSync('src/document/drawing_order.js','utf8'),{window:f.w});let top={id:'first'},starts=0,received;
 const context=Object.freeze({startInteraction:function(options){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,1);starts++;return options;},drawingOrder:Object.freeze({topmostOwner:()=>top})});
 const started=f.feature.startContextScene(context,{marker:f.marker});assert.equal(starts,1);assert.equal(started.marker,f.marker);assert.equal(started.viewport,f.viewport.viewport);
 const result={},create=function(options,gesture,binding){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,3);received={options,gesture,binding};return result;},gesture=()=>{},keyboard=()=>({});
 assert.equal(f.feature.bindSceneInput(create,{contextScene:context,commands:{}},gesture,{readKeyboardOwners:keyboard}),result);
 assert.equal(received.options.topmostDrawingOrderOwner,context.drawingOrder.topmostOwner);assert.equal(received.options.drawingOrderOwner,f.w.DrawingOrder.drawingOrderOwner);assert.equal(received.gesture,gesture);
 top={id:'second'};assert.equal(received.options.topmostDrawingOrderOwner(),top);
 const block={},derived={},ordinary={},query=received.options.drawingOrderOwner;for(const [item,owner]of [[{blockInstance:block,derivedInstance:derived},block],[{derivedInstance:derived},derived],[ordinary,ordinary],[null,null],[undefined,undefined]])assert.equal(query(item),owner);
});

test('Canvas context capability wiring retains native start and DrawingOrder query errors without eager model reads',()=>{
 const f=interactionFixture();vm.runInNewContext(fs.readFileSync('src/document/drawing_order.js','utf8'),{window:f.w});const marker=f.marker;
 assert.throws(()=>f.feature.startContextScene({startInteraction(){throw marker;}},{}),error=>error===marker);
 let reads=0,received;const item={get blockInstance(){reads++;throw marker;}},context=Object.freeze({drawingOrder:Object.freeze({topmostOwner:()=>item})});
 f.feature.bindSceneInput(options=>{received=options;return options;},{contextScene:context},()=>{}, {readKeyboardOwners:()=>({})});assert.equal(reads,0);
 assert.throws(()=>received.drawingOrderOwner(item),error=>error===marker);assert.equal(reads,1);assert.equal(f.state.publishedScene,f.scene);
});

function viewPreparationFixture(){
 const f=interactionFixture(),calls=[],results=Object.fromEntries(['offset','centerline','startup','editor'].map(name=>[name,{}])),state={failure:null};
 f.modelWorkspace.surface={};f.modelWorkspace.layout.resizeCanvas=()=>{};f.modelWorkspace.dimensions.display={placement:{},painter:{drawDimension(){}}};
 const record=(name,args)=>{calls.push({name,args});if(state.failure===name)throw f.marker;return results[name];};
 const authoring={createOffsetForEditing(options){assert.equal(this,authoring);assert.equal(arguments.length,1);return record('offset',[options]);}};
 f.options.drawing.createCenterlineWithPreview=function(options,preview){assert.equal(this,f.options.drawing);assert.equal(arguments.length,2);return record('centerline',[options,preview]);};
 f.options.presentation.createStartup=function(options){assert.equal(this,f.options.presentation);assert.equal(arguments.length,1);return record('startup',[options]);};
 f.annotations.createEditorForCheckpoint=function(options){assert.equal(this,f.annotations);assert.equal(arguments.length,1);return record('editor',[options]);};
 return Object.assign(f,{calls,results,viewState:state,authoring});
}

test('Canvas view preparation shares native surface, dimensions and context while editor host and version stay live',()=>{
 const f=viewPreparationFixture(),scope={},source={},offset={editingScope:scope,sourceSelection:source,commitNewConstraint(){},analysis:{}};
 assert.deepEqual(f.calls,[]);assert.equal(f.feature.createOffsetForAuthoring(f.authoring,offset),f.results.offset);const a=f.calls[0].args[0];
 for(const key of Object.keys(offset))assert.equal(a[key],offset[key]);assert.equal(a.placement,f.modelWorkspace.dimensions.display.placement);assert.equal(a.valueInput,f.modelWorkspace.dimensions.input.controller);assert.equal(a.ctx,f.ctx);assert.equal(a.surface,f.modelWorkspace.surface);assert.equal(a.drawDimension,f.modelWorkspace.dimensions.display.painter.drawDimension);
 const centerline=Object.freeze({commitNewConstraint(){}});assert.equal(f.feature.createCenterlineWithPreview(centerline),f.results.centerline);assert.equal(f.calls[1].args[0],centerline);
 const preview=f.calls[1].args[1];assert.equal(preview.ctx,f.ctx);assert.equal(preview.surface,f.modelWorkspace.surface);assert.equal(preview.geometry,f.scene.geometry);assert.equal(preview.canvas,f.canvas);
 let version={id:'first'},ready=false;const readVersion=()=>{assert.ok(ready,'version stays deferred');return version;};
 assert.equal(f.feature.createStartup({readVersion}),f.results.startup);const startup=f.calls[2].args[0];assert.equal(startup.canvasSurface,f.modelWorkspace.surface);assert.equal(startup.resizeCanvas,f.modelWorkspace.layout.resizeCanvas);assert.equal(startup.readVersion,readVersion);
 let host={},hostReads=0;Object.defineProperty(f.canvas,'parentElement',{get(){hostReads++;return host;}});const editor={checkpoint:{},guardDimensionSymbolDeletion(){},stabilize(){}};assert.equal(hostReads,0);
 assert.equal(f.feature.createAnnotationEditor(editor),f.results.editor);assert.equal(f.calls[3].args[0].host,host);assert.equal(f.calls[3].args[0].document,f.document);for(const key of Object.keys(editor))assert.equal(f.calls[3].args[0][key],editor[key]);
 host={};f.feature.createAnnotationEditor(editor);assert.equal(f.calls[4].args[0].host,host);assert.equal(hostReads,2);ready=true;version={id:'new'};assert.equal(startup.readVersion(),version);
 assert.deepEqual(f.calls.map(c=>c.name),['offset','centerline','startup','editor','editor']);
});

test('Canvas view preparation forwards original constructor errors and leaves prior scene publication available',()=>{
 const invoke={offset:f=>f.feature.createOffsetForAuthoring(f.authoring,{}),centerline:f=>f.feature.createCenterlineWithPreview({}),startup:f=>f.feature.createStartup({}),editor:f=>f.feature.createAnnotationEditor({})};
 for(const [name,create]of Object.entries(invoke)){const f=viewPreparationFixture();f.viewState.failure=name;assert.throws(()=>create(f),error=>error===f.marker);assert.deepEqual(f.calls.map(c=>c.name),[name]);assert.equal(f.state.publishedScene,f.scene);f.viewState.failure=null;assert.equal(create(f),f.results[name]);}
});

test('Canvas hit and Selection frame wiring preserves native actors, factory receivers and deferred draw observations',()=>{
 const f=sceneFixture(),traversal=()=>{},dragged=()=>{},result=Object.freeze({query:{},rectangle:{},dimensionLayer:{},frame:{}}),hit=Object.freeze({policy:{},createQueries(){}});
 f.modelWorkspace.createDimensionTraversal=traversal;
 const feature=f.viewport.createSceneWorkspace({},{}).createScene(f.roles);let hitOptions,selectionOptions,frameOptions,draws=0;
 const createHit=function(options){assert.equal(this,undefined);assert.equal(arguments.length,1);hitOptions=options;return hit;};
 const operands={};assert.equal(feature.createHitScene(createHit,{operandValues:operands}),hit);
 assert.equal(hitOptions.annotationBounds,f.annotations.annotationBounds);assert.equal(hitOptions.operandValues,operands);assert.deepEqual(Object.keys(hitOptions),['annotationBounds','operandValues']);
 const createFrame=function(selection,options){assert.equal(this,undefined);assert.equal(arguments.length,2);selectionOptions=selection;frameOptions=options;return result;};
 const snap={},authoringPreview={},offsetPreview={};f.scheduler.recordDraw=function(){assert.equal(this,f.scheduler);assert.equal(arguments.length,0);draws++;return hit;};
 assert.equal(feature.createSelectionFrame(createFrame,{selectionScene:hit,readDraggedDimension:dragged},{snap,authoringPreview,offsetPreview}),result);
 assert.equal(selectionOptions.selectionScene,hit);assert.equal(selectionOptions.createTraversal,traversal);assert.equal(selectionOptions.readDraggedDimension,dragged);
 const expected={instanceSourceCommand:f.roles.instances.sources,geometryInstanceCommand:f.roles.instances.command,sketchProjection:f.roles.projection,canvas:f.canvas,clearSelection:f.interaction.clearSelection,presentation:f.options.presentation};
 assert.deepEqual(Object.keys(selectionOptions.selection),Object.keys(expected));for(const [key,value]of Object.entries(expected))assert.equal(selectionOptions.selection[key],value,key);
 for(const [key,value]of Object.entries({snap,readPngCommand:f.pngExport.readCommand,authoringPreview,offsetPreview}))assert.equal(frameOptions[key],value,key);
 assert.deepEqual(Object.keys(frameOptions),['snap','recordDraw','readPngCommand','authoringPreview','offsetPreview']);assert.equal(draws,0);assert.equal(frameOptions.recordDraw(),hit);assert.equal(draws,1);
 f.scheduler.recordDraw=function(){assert.equal(this,f.scheduler);assert.equal(arguments.length,0);draws+=10;return result;};assert.equal(frameOptions.recordDraw(),result);assert.equal(draws,11);
 assert.equal(f.state.publishedScene,f.scene);
});

test('Canvas frame preparation retains its own scene roles across later scenes and propagates original factory and deferred failures',()=>{
 const f=sceneFixture(),workspace=f.viewport.createSceneWorkspace({},{}),first=workspace.createScene(f.roles),next={sources:{},command:{}},second=workspace.createScene({...f.roles,instances:next});
 const failure=function(){assert.equal(this,undefined);throw f.marker;};assert.throws(()=>first.createHitScene(failure,{}),error=>error===f.marker);
 assert.throws(()=>first.createSelectionFrame(failure,{},{}),error=>error===f.marker);assert.equal(f.state.publishedScene,f.scene);
 let firstFrame,secondFrame;first.createSelectionFrame((selected,options)=>{firstFrame={selected,options};}, {}, {});second.createSelectionFrame((selected,options)=>{secondFrame={selected,options};}, {}, {});
 assert.equal(firstFrame.selected.selection.instanceSourceCommand,f.roles.instances.sources);assert.equal(firstFrame.selected.selection.geometryInstanceCommand,f.roles.instances.command);
 assert.equal(secondFrame.selected.selection.instanceSourceCommand,next.sources);assert.equal(secondFrame.selected.selection.geometryInstanceCommand,next.command);
 f.scheduler.recordDraw=function(){assert.equal(this,f.scheduler);throw f.marker;};assert.throws(()=>firstFrame.options.recordDraw(),error=>error===f.marker);
 f.scheduler.recordDraw=()=>17;assert.equal(secondFrame.options.recordDraw(),17);assert.equal(first.createHitScene(()=>f.scene,{}),f.scene);
});

test('Canvas scene publishes only readonly view references over the same native actors without querying a model or acquiring a second context',()=>{
 const f=sceneFixture(),layout=Object.freeze({resizeCanvas(){}});f.modelWorkspace.layout=layout;f.controls.state={showHiddenElements:false};
 const feature=f.viewport.createSceneWorkspace({},{}).createScene(f.roles),view=feature.view;
 assert.ok(Object.isFrozen(view));assert.ok(Object.isFrozen(feature));
 const expected={document:f.document,canvas:f.canvas,ctx:f.ctx,viewport:f.viewport.viewport,interaction:f.interaction,controls:f.controls,scheduler:f.scheduler,
  layout,dimensions:f.modelWorkspace.dimensions,draw:f.options.presentation.draw};
 assert.deepEqual(Object.keys(view),Object.keys(expected));for(const [key,value]of Object.entries(expected))assert.equal(view[key],value,key);
 assert.equal(f.trace.filter(x=>x==='context').length,1);assert.deepEqual(f.trace.slice(-2),['workspace','scene']);assert.equal(f.state.publishedScene,feature.scene);
 f.controls.state.showHiddenElements=true;assert.equal(view.controls.state.showHiddenElements,true);assert.throws(()=>{view.ctx={};},TypeError);
 for(const name of ['CanvasTestDriver','AnnotationTestDriver','DimensionTestDriver'])assert.equal(Object.hasOwn(f.w,name),false);
 f.state.scene={geometry:{}};const next=f.viewport.createSceneWorkspace({},{}).createScene(f.roles);assert.notEqual(next.scene,feature.scene);assert.equal(feature.scene,f.scene);assert.equal(view.ctx,next.view.ctx);assert.equal(view.dimensions,next.view.dimensions);
});
