'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/application/canvas/canvas_feature.js','utf8');
function fixture(){
 const trace=[],calls={},state={fail:null},marker=new Error('Canvas stage'),step=name=>{trace.push(name);if(state.fail===name)throw marker;};
 const session={},menu=Object.freeze({controller:{},element:{}}),render=Object.freeze({drawCanvas(){},prepareHatchFrame(){}}),display=Object.freeze({controls:{}}),ctx={};
 state.session=session;
 const canvas={getContext(kind){assert.equal(this,canvas);assert.equal(arguments.length,1);assert.equal(kind,'2d');step('context');return ctx;}};
 const document={getElementById(id){assert.equal(this,document);assert.equal(arguments.length,1);assert.equal(id,'canvas');step('canvas');return canvas;}},browser=Object.freeze({browser:true});
 const sync=function(){assert.equal(this,undefined);step('sync');return marker;},hide=function(){assert.equal(this,undefined);step('hide');return marker;};
 const prepareDisplay=function(options){assert.equal(this,undefined);assert.equal(arguments.length,1);step('display');calls.display=options;return display;};
 const buildSessions=function(options){assert.equal(this,undefined);assert.equal(arguments.length,1);step('sessions');calls.sessionOptions=options;return state.session;};
 const interaction=Object.freeze({createOperationSessionsWithSceneForAuthoring:buildSessions});
 const w={CanvasDisplay:{prepare(){assert.equal(this,w.CanvasDisplay);step('prepare');return Object.freeze({prepareForWorkspace:prepareDisplay,syncDimensionValueInput:sync,hideDimensionValueInput:hide});},
  prepareRenderingForWorkspace(options){assert.equal(this,w.CanvasDisplay);assert.equal(arguments.length,1);step('render');calls.render=options;return render;}},
 CanvasInteractionFeature:{createGeometryWorkspace(options){assert.equal(this,w.CanvasInteractionFeature);assert.equal(arguments.length,1);step('interaction');calls.interaction=options;return interaction;}},
 CanvasContextInteraction:{createMenuForWorkspace(options){assert.equal(this,w.CanvasContextInteraction);assert.equal(arguments.length,1);step('menu');calls.menu=options;return menu;}}};
 vm.runInNewContext(source,{window:w});assert.deepEqual(trace,[]);
 const options={documentWorkspace:{sketches:{}},readServices:{},references:{constraintReferencesPoint(){}},drawing:{editingQueries:{editedFitPoints(){}}},
  presentation:{settings:{applicationText(){}},setHint(){},updateGeometrySelectionUI(){},draw(){}},clearSnap(){},clearPointerPreview(){}};
 Object.defineProperty(options.documentWorkspace,'document',{get(){assert.fail('no eager model access');}});
 return{w,trace,calls,state,marker,canvas,ctx,document,browser,options,interaction,session,menu,render,display,sync,hide};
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
