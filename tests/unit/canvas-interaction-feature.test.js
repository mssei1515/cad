const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test');
function fixture(probe = {}){
 if(probe.canvasFeature)probe={...probe,geometryWorkspace:true};
 const sandbox={window:{},structuredClone};vm.createContext(sandbox);
 const sources=vm.runInNewContext(fs.readFileSync('index.html','utf8').match(/const sources = (\[[\s\S]*?\]);/)[1]);
 for(const file of sources.filter(p=>p.startsWith('src/')))vm.runInContext(fs.readFileSync(file,'utf8'),sandbox,{filename:file});
 const w=sandbox.window,events=[],state={ready:false,scope:{points:[],lines:[],circles:[],arcs:[],splines:[],constraints:[]},active:'S1',snapFailure:null};
 let sessions,presentation,lateOperand,lateSnap,latePreview;
 const read=()=>{assert.equal(state.ready,true,'no eager model read');return state.scope;};
 const sketches={activeSketchId:()=>{read();return state.active;},elementSketchId:item=>item.sketchId,canEditSketch:id=>{read();return id===state.active;},sketchById:id=>{read();return {id};}};
 const readServices={createPointUsage(options){assert.equal(this,readServices);events.push('pointUsage:create');return w.PointUsage.create({...options,currentScope:read,
  allGeometryLines:()=>read().lines,allGeometryCircles:()=>read().circles,allGeometryArcs:()=>read().arcs,allGeometrySplines:()=>read().splines});}};
 const options={sketches,readServices,constraintReferencesPoint:()=>false,editedFitPoints:()=>{read();return [];},isGeometryMode:()=>{read();return true;},
  setHint:()=>events.push('hint'),applicationText:(_ja,en)=>en,clearSnap:()=>lateSnap(),clearPointerPreview:()=>sessions.preview.setPointer(null),
  clearSelection:probe.ownsClearing||probe.geometryWorkspace?undefined:()=>presentation.clearing.clear(),updateGeometrySelectionUI:()=>events.push('ui'),draw:()=>events.push('draw')};
 if(probe.geometryWorkspace)delete options.isGeometryMode;
 if(Object.hasOwn(probe,'mode'))options.isGeometryMode=probe.mode;
 probe.beforeFoundation?.(options,w);
 let canvasPrepared,canvasBrowser,canvasModel,canvasSessions;
 let selectionAssembly;
 function createCanvasFoundation(){
  if(probe.selectionAssembly)readServices.projections={blockProjectionBundle:()=>{read();return {};}};
  canvasPrepared=w.CanvasFeature.prepare();const canvas={getContext(kind){assert.equal(this,canvas);assert.equal(kind,'2d');return {};}};
  const document={getElementById(id){assert.equal(this,document);assert.equal(id,'canvas');return canvas;}};
  canvasBrowser=canvasPrepared.createForBrowser({document,window:{}});
  canvasModel=canvasBrowser.createForWorkspace({documentWorkspace:{sketches,readEditingScope:probe.readEditingScope||read},readServices,references:{constraintReferencesPoint:options.constraintReferencesPoint,constraintGraphNodes:()=>new Set()},
   drawing:{editingQueries:{editedFitPoints:options.editedFitPoints}},presentation:{settings:{applicationText:options.applicationText},setHint:options.setHint,updateGeometrySelectionUI:options.updateGeometrySelectionUI,draw:options.draw},
   clearSnap:options.clearSnap,clearPointerPreview:options.clearPointerPreview});return canvasModel.interaction;
 }
 const foundation=probe.canvasFeature?createCanvasFoundation():w.CanvasInteractionFeature[probe.geometryWorkspace?'createGeometryWorkspace':probe.ownsClearing?'createWithOwnedClearing':'create'](options);
 assert.deepEqual(events,['pointUsage:create']);assert.equal(foundation.selection,foundation.selectionFeature.selection);assert.equal(foundation.scope,foundation.selectionFeature.scope);assert.equal(foundation.access,foundation.selectionFeature.access);
 const sessionOptions = {snapForDrawing:p=>latePreview(p),linePreviewPoint:p=>latePreview(p),readCenterline:()=>latePreview(),projectPointToCenterlineSupport:p=>latePreview(p),
  readOffsetSelection:()=>latePreview(),computeTrimPreview:p=>latePreview(p),hits:{hitPoint:()=>latePreview(),hitLine:()=>latePreview(),hitCircle:()=>latePreview(),hitArc:()=>latePreview()},
  clearPlacement:()=>events.push('placement'),cancelAnnotation:()=>events.push('annotation'),cancelPngExport:()=>events.push('png'),resetOffset:()=>events.push('offset'),
  hideInput:()=>events.push('hide'),updateToolbar:()=>events.push('toolbar'),updateConstraintButtons:()=>events.push('buttons'),acceptTarget:(...args)=>lateOperand(...args)};
 probe.beforeSessions?.(foundation, w, sessionOptions);
 if(probe.canvasFeature){const authoringPreview=Object.fromEntries(['snapForDrawing','linePreviewPoint','readCenterline','projectPointToCenterlineSupport','computeTrimPreview'].map(name=>[name,sessionOptions[name]]));
  canvasSessions=canvasModel.createOperationSessions({...sessionOptions,authoringPreview});sessions=canvasSessions.sessions;
 }else sessions=foundation.createOperationSessions(sessionOptions);
 if(probe.selectionAssembly){selectionAssembly=canvasSessions.createSelectionForEditing({editingScope:probe.editingScope});presentation=selectionAssembly;}else presentation=sessions.createSelectionPresentation({projections:{blockProjectionBundle:()=>{read();return {};}},constraintReferences:{constraintGraphNodes:()=>new Set()}});
 assert.deepEqual(events,['pointUsage:create']);assert.equal(Object.isFrozen(foundation),true);assert.equal(Object.isFrozen(sessions),true);
 lateSnap=()=>{events.push('snap');if(state.snapFailure)throw state.snapFailure;};latePreview=p=>p;lateOperand=(_type,operands,candidate)=>({ok:true,operands:[...operands,candidate]});state.ready=true;events.length=0;
 const point=new w.GeometrySolver.Point('P1',0,0,false,'endpoint');point.sketchId='S1';state.scope.points.push(point);
 return {w,foundation,sessions,presentation,state,events,point,readServices,sessionOptions,canvasPrepared,canvasBrowser,canvasModel,canvasSessions,selectionAssembly};
}

test('Canvas interaction stages retain live owners, deferred ports and independent pending, constraint and pointer state',()=>{
 const f=fixture(),{foundation:b,sessions:s}=f,other=new f.w.GeometrySolver.Point('P2',10,0,false,'endpoint');other.sketchId='S1';
 f.state.scope.points.push(other);f.state.scope.lines.push(new f.w.GeometrySolver.Line('L1',f.point,other));
 b.hover.previewCandidate({kind:'point',item:f.point});assert.equal(b.hover.current.point,f.point);assert.equal(b.hover.current.endpointPoint,f.point);
 b.selection.set('points',[f.point]);assert.equal(b.scope.selectionItems()[0],f.point);assert.equal(b.access.guardSelectionEdit(),true);
 b.lifecycle.setMode('offset');assert.equal(b.lifecycle.readMode(),'offset');assert.equal(b.lifecycle.isToolMode(),true);
 const operand={item:f.point};s.targets.begin('horizontal',[operand]);const command=s.targets.command;assert.equal(s.targets.append('horizontal',{item:other},'invalid').ok,true);assert.equal(s.targets.operands[0],operand);
 s.pointer.setLastPointer(f.point);assert.equal(s.pointer.readLastPointer(),f.point);
 const trim={kind:'trim'};s.preview.setPointer(f.point);s.preview.setTrim(trim);s.pending.replace({type:'offset-value'});f.events.length=0;
 s.pending.cancel('');assert.equal(s.pending.current,null);assert.equal(s.preview.pointer,null);assert.equal(s.preview.trim,trim);
 assert.equal(s.targets.command,command);assert.equal(s.targets.operands.length,2);assert.equal(s.pointer.readLastPointer(),f.point);
 assert.deepEqual(f.events,['placement','offset','hide','toolbar','buttons','draw']);
});

test('Selection-owned clearing is shared by the foundation and identity input and preserves native selection, targets and hover effects',()=>{
 const observations=[];
 for(const ownsClearing of [false,true]){
  const f=fixture({ownsClearing,beforeSessions(foundation){if(ownsClearing){assert.equal(foundation.clearSelection,foundation.selectionFeature.clearSelection);
   assert.throws(()=>foundation.clearSelection(),{name:'ReferenceError',message:"Cannot access 'selectionClearing' before initialization"});}}});
  const b=f.foundation,s=f.sessions,clear=ownsClearing?b.clearSelection:()=>f.presentation.clearing.clear();
  b.selection.set('points',[f.point]);b.selection.set('referenceImages',[{id:'I1'}]);s.targets.begin('distance',[{kind:'point',point:f.point}]);
  const command=s.targets.command;b.hover.update({point:f.point,referenceImage:{id:'I1'},block:{id:'B1'}});
  f.presentation.highlight.setSidebarHover('point',f.point,new Set(),{redraw:false});f.events.length=0;
  assert.equal(clear('ignored',null),undefined);assert.equal(b.selection.selectedElementCount(),0);assert.equal(s.targets.operands.length,0);
  assert.equal(s.targets.command,command);assert.equal(b.hover.current.referenceImage,null);assert.equal(b.hover.current.block,null);
  assert.equal(f.presentation.highlight.current,null);assert.equal(f.state.scope.points[0],f.point);assert.deepEqual(f.events,[]);
  b.selection.set('points',[f.point]);const next={...f.point,id:'P2',sketchId:'S2'};
  b.identity.selectInactive({}, {kind:'point',item:next,sketchId:'S2'});assert.equal(b.selection.inspection.targets[0].item,next);
  observations.push(JSON.stringify({events:f.events,selected:b.selection.points.map(p=>p.id),hover:b.hover.current.referenceImage,operands:s.targets.operands}));
 }
 assert.equal(observations[1],observations[0]);
});

test('Canvas interaction presentation shares original clearing/reset subsets and preserves the snap failure boundary',()=>{
 const f=fixture(),{foundation:b,sessions:s,presentation:p}=f,operand={item:f.point};
 b.selection.set('points',[f.point]);s.targets.begin('distance',[operand]);const command=s.targets.command;s.pointer.setLastPointer(f.point);
 b.hover.update({point:f.point,annotation:{id:'A1'},hatch:{id:'H1'}});p.highlight.setSidebarHover('geometry',f.point,new Set([f.point]),{redraw:false});
 p.clearing.clear();assert.equal(b.selection.points.length,0);assert.equal(b.hover.current.point,f.point);assert.equal(b.hover.current.annotation,null);assert.equal(s.pointer.readLastPointer(),f.point);
 assert.equal(s.targets.command,command);assert.equal(s.targets.operands.length,0);
 s.targets.replaceOperands([operand]);b.selection.set('points',[f.point]);b.selection.set('annotations',[{id:'A2'}]);const marker=new Error('snap failed');f.state.snapFailure=marker;f.events.length=0;
 assert.throws(()=>p.documentReset.reset(),error=>error===marker);assert.equal(b.selection.points[0],f.point);assert.equal(b.selection.annotations.length,1);assert.equal(b.hover.current.point,null);assert.equal(s.pointer.readLastPointer(),null);
 assert.equal(s.targets.command,command);assert.equal(s.targets.operands[0],operand);assert.deepEqual(f.events,['snap']);
 f.state.snapFailure=null;p.documentReset.reset();assert.equal(b.selection.annotations.length,0);assert.equal(b.selection.points[0],f.point);
});
function inputFixture(){
 const f=fixture(),{sessions:s,foundation:b,events}=f;f.state.ready=false;
 const viewport={scale:1,canvasPoint:()=>f.point,canvasScreenPoint:()=>f.point};
 const inputs=s.createInputFeature({document:{activeElement:null},canvas:{setPointerCapture:()=>{}},updateUI:()=>events.push('input-ui'),
  annotationCommand:{commitTextAnnotationAt:p=>events.push(['text',p])},annotationDrag:{},instanceSourceCommand:{finish:()=>{}},geometryInstanceCommand:{cancel:()=>false},
  clearSnap:()=>events.push('input-snap'),selectionRectangle:{},drawingSnap:{},viewport,transientAuthoring:{},
  createDrawingInput:()=>({}),geometryDrag:{},sameArcEndpoint:(a,b)=>a===b});
 assert.deepEqual(events,[]);f.state.ready=true;return {...f,inputs,viewport};
}

test('Canvas input assembly binds the existing pointer and preview with live pending state and the explicit input snap port',()=>{
 const f=inputFixture(),{sessions:s,foundation:b,events,inputs}=f;
 f.state.ready=false;
 assert.equal(s.bindPointer(inputs,{canvasNavigation:{movePan:()=>false},referenceImageInteraction:{},
  updateHatchPreview:p=>events.push(['hatch',p]),press:{closeContextMenu:()=>events.push('close'),activation:{},query:{read:()=>({})}}}),s.pointer);
 assert.deepEqual(events,[]);f.state.ready=true;
 s.pending.replace({type:'annotation-text-place',annotationDraft:true});events.length=0;
 s.pointer.down({button:0,preventDefault:()=>events.push('prevent')});
 assert.equal(s.pointer.readLastPointer(),f.point);assert.deepEqual(events,['close','prevent',['text',f.point]]);
 const next={x:7,y:9};s.pointer.move({},next,false);assert.equal(s.pending.current.pointer,next);assert.equal(s.pointer.readLastPointer(),next);
 s.pending.replace(null);b.lifecycle.setMode('hatch');b.hover.update({point:f.point});events.length=0;
 s.pointer.move({},f.point,false);assert.equal(s.preview.pointer,f.point);assert.equal(b.hover.current.point,null);
 assert.deepEqual(events,['input-snap',['hatch',f.point],'draw']);
});

test('Canvas keyboard assembly retains one listener, pending before constraint cancellation and the latest mode/pointer',()=>{
 const f=inputFixture(),{sessions:s,foundation:b,events,inputs}=f,listeners=new Map();
 const browser={addEventListener:(name,listener)=>{assert.equal(listeners.has(name),false);listeners.set(name,listener);},
  removeEventListener:(name,listener)=>{assert.equal(listeners.get(name),listener);listeners.delete(name);}};
 const marker=new Error('pending failed');let failure=marker;
 f.state.ready=false;
 const keyboard=s.createKeyboard(inputs,{window:browser,menus:{closeSketch:()=>false,canvasVisible:()=>false},sketchMove:{active:false},
  constraintStatusView:{hold:()=>false},dimensionInput:{handleKey:()=>false},shortcuts:{},projection:{},referenceImage:{},splineEditing:{},blockPlacement:{},
  cancelPendingCommand:()=>{events.push('cancel-pending');if(failure)throw failure;s.pending.replace(null);},
  cancelConstraintTargetCommand:()=>{events.push('cancel-target');s.targets.clearCommand();},
  offset:{canConfirmSelection:()=>true,confirmSelection:p=>events.push(['confirm',p])},
  isTextEditingTarget:()=>false,deleteSelection:()=>false,completeLineLength:()=>false});
 assert.deepEqual(events,[]);assert.equal(listeners.size,0);keyboard.start();keyboard.start();assert.equal(listeners.size,1);f.state.ready=true;
 function key(key){listeners.get('keydown')({key,target:{},preventDefault:()=>events.push('prevent')});}
 s.pending.replace({type:'offset-value'});s.targets.begin('distance',[]);const command=s.targets.command;events.length=0;
 assert.throws(()=>key('Escape'),error=>error===marker);assert.equal(s.pending.current.type,'offset-value');assert.equal(s.targets.command,command);
 assert.deepEqual(events,['prevent','cancel-pending']);failure=null;events.length=0;
 key('Escape');assert.equal(s.pending.current,null);assert.equal(s.targets.command,command);assert.deepEqual(events,['prevent','cancel-pending']);
 events.length=0;key('Escape');assert.equal(s.targets.command,null);assert.deepEqual(events,['prevent','cancel-target']);
 const point={x:11,y:12};s.pointer.setLastPointer(point);b.lifecycle.setMode('offset');events.length=0;
 key('Enter');assert.equal(events[1][1],point);assert.deepEqual(events,['prevent',['confirm',point]]);
 keyboard.dispose();keyboard.dispose();assert.equal(listeners.size,0);
}
);

test('editing pointer connection shares the existing identity, preview and pointer without early reads or error recovery',()=>{
 const f=fixture(),s=f.sessions,initial={x:31,y:47};s.pointer.setLastPointer(initial);f.state.ready=false;
 const marker=new Error('binding failed');let failure=false,calls=0;
 const inputs={bindPointerForEditing(pointer,options){
  assert.equal(this,inputs);assert.equal(pointer,s.pointer);assert.equal(options.identity,f.foundation.selectionFeature.identity);assert.equal(options.drawingPreview,s.preview);
  calls++;if(failure)throw marker;return pointer;
 }};
 assert.equal(s.bindEditingPointer(inputs,{}),s.pointer);assert.equal(calls,1);assert.equal(s.pointer.readLastPointer(),initial);assert.deepEqual(f.events,[]);
 failure=true;assert.throws(()=>s.bindEditingPointer(inputs,{}),error=>error===marker);assert.equal(calls,2);assert.equal(s.pointer.readLastPointer(),initial);assert.deepEqual(f.events,[]);
});

function editingInputsFixture(composed,probe={}){
 const f=fixture(),{w,sessions:s,foundation:b,events}=f;f.state.ready=false;probe.order=[];probe.error=new Error(probe.failAt||'input construction failed');
 const record=name=>function(){'use strict';assert.equal(this,undefined);assert.equal(f.state.ready,true);events.push([name,...arguments]);};
 const dimensionDragging={selectedLineGroup:()=>null,command:{begin:record('dimension')}},geometryDragging={command:{},build:record('plan'),beginDerived:record('derived')},
  blockDragging={begin:record('block')},referenceImage={beginDrag:record('image')},annotationFeature={command:{},startAnchorConstraint:()=>false};
 annotationFeature.command.commitTextAnnotationAt=function(point){assert.equal(this,annotationFeature.command);record('text')(point);};
 const drawingCommands=Object.fromEntries(['centerline','circleCenterCross','fillet','trim','offset'].map(name=>[name,{name}]));
 const authoring={snap:{clear:record('input-snap')},snapForDrawing(point){assert.equal(this,authoring);assert.equal(arguments.length,1);return point;},
  createCanvasInput(options){assert.equal(this,authoring);probe.order.push('drawingFactory');probe.drawingOptions=options;if(probe.failAt==='drawingFactory')throw probe.error;
   return probe.drawing=w.BasicDrawingTools.createCanvasInput({point:{},drawing:{getMode:options.readMode,rejectRootSketchCreation:()=>false,handleLineClick:record('line')}});}};
 const constraint=w.ConstraintCommandInput.createFeature({pending:s.pending,targets:s.targets,canvasHover:b.hover,canvasPoint:()=>f.point,
  placement:{retargetDistancePlaceWithOperand:()=>false,startDistanceValueInput:()=>{}},constraints:{operandClick:()=>false}});
 const constraintInputFeature={createInput(options){probe.order.push('ConstraintCommandInput');if(probe.failAt==='ConstraintCommandInput')throw probe.error;assert.equal(options.dragging,dimensionDragging);return constraint.createInput(options);}};
 const source={document:{activeElement:null},canvas:{setPointerCapture(id){assert.equal(this,source.canvas);events.push(['capture',id]);}},updateUI:()=>events.push('input-ui'),annotationFeature,annotationDrag:{},constraintInputFeature,dimensionDragging,
  constraintTargetHint:()=>{},instanceSourceCommand:{finish:()=>{}},geometryInstanceCommand:{cancel:()=>false},
  sceneQueries:{operands:{hitReferenceTarget:()=>null,hitDerivedProjectionOperand:()=>null,hitBlockProjectionOperand:()=>null},regions:{hitHatchAt:()=>null}},
  operandElement:value=>value,toggleSketchProjectionSource:()=>{},selectionRectangle:{},viewport:{scale:2,canvasPoint:()=>f.point,canvasScreenPoint:()=>f.point},
  transientAuthoring:{hasLineStart:false},authoring,drawingCommands,sameArcEndpoint:(a,c)=>a===c,
  topmostDrawingOrderOwner:()=>f.state.top,drawingOrderOwner:item=>item,geometryDragging,blockDragging,referenceImage};
 f.readServices.reads={resolveGeometryRef:()=>f.point};
 for(const name of ['AnnotationCommandInput','InstanceCommandInput','PointCommand','DrawingCommandInput','CanvasSelectionInteraction']){
  const owner=w[name];w[name]={...owner,create(...args){probe.order.push(name);if(probe.failAt===name)throw probe.error;return owner.create(...args);}};
 }
 const raw=w.CanvasCommandInputs;w.CanvasCommandInputs={...raw,createFeature(options){probe.ports=options;const actual=raw.createFeature(options);probe.actualInputs=actual;
  if(!probe.stubBindings&&!probe.observeBindings)return actual;
  const owner={...actual,bindPointerForEditing(pointer,options){assert.equal(this,owner);probe.pointer={pointer,options};if(probe.bindError)throw probe.bindError;return probe.observeBindings?actual.bindPointerForEditing(pointer,options):probe.result;},
   createKeyboard(options){assert.equal(this,owner);probe.keyboard=options;if(probe.keyboardError)throw probe.keyboardError;return probe.observeBindings?actual.createKeyboard(options):probe.result;}};
  return probe.boundInputs=owner;}};
 const inputs=composed==='owned'?s.createEditingInput(source):composed?s.createInputForEditing(source):s.createInputFeature({document:source.document,canvas:source.canvas,updateUI:source.updateUI,
  annotationCommand:annotationFeature.command,annotationDrag:source.annotationDrag,startAnnotationAnchorConstraint:annotationFeature.startAnchorConstraint,
  constraintInputFeature,dimensionDragging,beginDimensionDrag:dimensionDragging.command.begin,constraintTargetHint:source.constraintTargetHint,
  instanceSourceCommand:source.instanceSourceCommand,geometryInstanceCommand:source.geometryInstanceCommand,sceneQueries:source.sceneQueries,
  operandElement:source.operandElement,toggleSketchProjectionSource:source.toggleSketchProjectionSource,clearSnap:authoring.snap.clear,
  selectionRectangle:source.selectionRectangle,drawingSnap:authoring.snap,viewport:source.viewport,geometryRefForItem:w.GeometryObjects.geometryRefForItem,
  resolveGeometryRef:f.readServices.reads.resolveGeometryRef,snapForDrawing:point=>authoring.snapForDrawing(point),transientAuthoring:source.transientAuthoring,
  createDrawingInput:()=>authoring.createCanvasInput({readMode:b.lifecycle.readMode,...drawingCommands}),
  sameArcEndpoint:source.sameArcEndpoint,topmostDrawingOrderOwner:source.topmostDrawingOrderOwner,drawingOrderOwner:source.drawingOrderOwner,
  beginDerivedGeometryDrag:geometryDragging.beginDerived,beginBlockDrag:blockDragging.begin,beginReferenceImageDrag:referenceImage.beginDrag,
  buildDragSession:geometryDragging.build,geometryDrag:geometryDragging.command});
 assert.deepEqual(events,[]);f.state.ready=true;return{...f,inputs,source,probe};
}

test('editing input owners preserve real input order, drawing factory stage and shared state without eager model access',()=>{
 for(const composed of [false,true]){
  const f=editingInputsFixture(composed),{probe:p,source:o,foundation:b}=f;
  assert.deepEqual(p.order,['AnnotationCommandInput','ConstraintCommandInput','InstanceCommandInput','drawingFactory','PointCommand','DrawingCommandInput','CanvasSelectionInteraction']);
  assert.equal(f.inputs.inputs.drawing,p.drawing);assert.equal(p.ports.canvasSelection,b.selection);assert.equal(p.ports.canvasHover,b.hover);
  assert.equal(p.ports.transientAuthoring,o.transientAuthoring);assert.equal(p.ports.geometryDrag,o.geometryDragging.command);
  assert.equal(p.ports.beginDimensionDrag,o.dimensionDragging.command.begin);assert.equal(p.ports.beginBlockDrag,o.blockDragging.begin);
  assert.equal(p.ports.geometryRefForItem,f.w.GeometryObjects.geometryRefForItem);assert.equal(p.ports.resolveGeometryRef,f.readServices.reads.resolveGeometryRef);
  assert.equal(p.drawingOptions.readMode,b.lifecycle.readMode);for(const name of Object.keys(o.drawingCommands))assert.equal(p.drawingOptions[name],o.drawingCommands[name]);
  assert.equal(p.ports.snapForDrawing(f.point,'ignored'),f.point);b.lifecycle.setMode('line');f.events.length=0;
  f.inputs.inputs.drawing.click({pointerId:1},f.point,{});assert.equal(f.events.at(-1)[0],'line');assert.equal(f.events.at(-1)[1],f.point);
 }
});

test('editing input owners keep pending annotation pointer routing and dimension, Block and derived Selection drag entry points',()=>{
 for(const composed of [false,true]){
  const f=editingInputsFixture(composed),{sessions:s,inputs,events}=f;
  s.bindPointer(inputs,{canvasNavigation:{movePan:()=>false},referenceImageInteraction:{},press:{closeContextMenu:()=>events.push('close'),activation:{},query:{read:()=>({})}}});
  s.pending.replace({type:'annotation-text-place',annotationDraft:true});events.length=0;
  s.pointer.down({button:0,preventDefault:()=>events.push('prevent')});assert.equal(s.pointer.readLastPointer(),f.point);assert.equal(events.at(-1)[0],'text');assert.equal(events.at(-1)[1],f.point);
  s.pending.replace(null);events.length=0;const event={pointerId:2},dimension={constraint:{id:'C1'}};
  f.foundation.selection.set('points',[f.point]);inputs.inputs.selection.begin(event,f.point,{hitD:dimension});
  assert.equal(events.find(e=>Array.isArray(e)&&e[0]==='dimension')[2],dimension);assert.equal(f.foundation.selection.points.length,0);
  const block={id:'BI1'};f.state.top=block;inputs.inputs.selection.begin(event,f.point,{hitBlock:block});assert.equal(events.find(e=>Array.isArray(e)&&e[0]==='block')[2],block);
  const instance={id:'GI1'},hit={instance};f.state.top=instance;inputs.inputs.selection.begin(event,f.point,{hitDerivedGeometry:hit});assert.equal(events.find(e=>Array.isArray(e)&&e[0]==='derived')[2],hit);
 }
});

test('editing input construction preserves failure identity and short circuits before later components',()=>{
 const order=['AnnotationCommandInput','ConstraintCommandInput','InstanceCommandInput','drawingFactory','PointCommand','DrawingCommandInput','CanvasSelectionInteraction'];
 for(const composed of [false,true,'owned'])for(const failAt of ['AnnotationCommandInput','InstanceCommandInput','drawingFactory','CanvasSelectionInteraction']){
  const probe={failAt};assert.throws(()=>editingInputsFixture(composed,probe),error=>error===probe.error);assert.deepEqual(probe.order,order.slice(0,order.indexOf(failAt)+1));
 }
});
function cancellationFixture(composed, probe = {}) {
 const f=fixture(),{foundation:b,sessions:s,events,state,w}=f;
 state.ready=false;state.failAt=null;state.error=new Error('cancel failed');state.instance=false;
 const stage=name=>{assert.equal(state.ready,true);events.push(name);if(state.failAt===name)throw state.error;};
 const primitive=name=>({targets:[],points:[],entries:[],reset(){stage(name);this.startPoint=this.firstPoint=this.firstCenter=this.secondCenter=this.firstLine=this.source=null;this.points=[];this.entries=[];this.targets=[];},
  cancel(){stage(name+'.cancel');this.points=[];},resetCircle(){stage(name+'.circle');},resetArcs(){stage(name+'.arcs');}});
 const line=primitive('line'),centerline=primitive('centerline'),rectangle=primitive('rectangle'),slot=primitive('slot'),fillet=primitive('fillet'),
  circular=primitive('circular'),spline=primitive('spline'),splineEditing=primitive('spline-edit'),projection=primitive('projection'),offset=primitive('offset'),hatch=primitive('hatch');
 const instances={cancel(){assert.equal(this,instances);stage('instances');state.onInstances?.();return state.instance;},reset:()=>stage('instance-reset')};
 b.lifecycle.bind({instances,instanceSources:primitive('sources'),centerline,line,rectangle,slot,fillet,circular,spline,splineEditing,projection,preview:s.preview,offset,hatch,
  transient:{rollbackLineStart:()=>stage('rollback'),clearPoint:()=>stage('clear-point'),clearLineCompletion:()=>stage('clear-line')},
  clearSnap:()=>stage('snap'),clearSelection:b.selection.clear,updateToolbar:()=>stage('toolbar'),setHint:()=>events.push('hint'),updateUI:()=>stage('ui'),draw:()=>events.push('draw')});
 const constraints={cancel(message){assert.equal(this,constraints);assert.equal(message,'');stage('constraints');s.targets.reset();}};
 const blockPlacementCommand={reset(options){assert.equal(this,blockPlacementCommand);assert.equal(options.preservePanelState,true);stage('block');}};
 const ports={instances,constraints,blockPlacementCommand,restoreBlockPlacementPropertiesPanel:()=>stage('panel'),updateUI:()=>stage('ui')};
 const original=w.CanvasCommandCancellation;
 w.CanvasCommandCancellation={create(options){probe.options=options;if(probe.constructError)throw probe.constructError;return probe.actual=original.create(options);}};
 let command;
 try{command=composed?s.createCommandCancellation(ports):w.CanvasCommandCancellation.create({
  instances,readMode:b.lifecycle.readMode,selectMode:b.lifecycle.selectMode,blockPlacementCommand,drawingPreview:s.preview,restoreBlockPlacementPropertiesPanel:ports.restoreBlockPlacementPropertiesPanel,
  readPending:s.pending.read,cancelPendingCommand:message=>s.pending.cancel(message),readConstraintCommand:()=>s.targets.command,cancelConstraintTargetCommand:message=>constraints.cancel(message),
  drawing:{active:b.lifecycle.active,cancel:b.lifecycle.cancel,isToolMode:b.lifecycle.isToolMode,exit:b.lifecycle.exit},
  applicationText:(_ja,en)=>en,setHint:()=>events.push('hint'),updateUI:ports.updateUI,draw:()=>events.push('draw')});}
 finally{w.CanvasCommandCancellation=original;}
 assert.deepEqual(events,[]);state.ready=true;
 return{...f,command,probe,line,ports};
}

test('Canvas cancellation composition shares cold real sessions and lifecycle without binding or copying pending commands',()=>{
 for(const composed of [false,true]){
  const f=cancellationFixture(composed),{sessions:s,foundation:b,probe:{options:p}}=f;
  assert.equal(f.command,f.probe.actual);assert.equal(Object.isFrozen(f.command),true);
  assert.equal(p.drawingPreview,s.preview);assert.equal(p.readPending,s.pending.read);assert.equal(p.readMode,b.lifecycle.readMode);
  assert.equal(p.drawing.active,b.lifecycle.active);assert.equal(p.drawing.cancel,b.lifecycle.cancel);assert.equal(p.drawing.exit,b.lifecycle.exit);
  const pending={type:'distance-value'},operand={item:f.point};s.pending.replace(pending);s.targets.begin('horizontal',[operand]);
  assert.equal(p.readPending(),pending);assert.equal(p.readConstraintCommand(),s.targets.command);
  b.lifecycle.setMode('block-place');f.line.startPoint=f.point;f.state.instance=true;
  assert.equal(f.command.cancel(),true);assert.equal(s.pending.current,null);assert.equal(s.targets.command,null);assert.equal(b.lifecycle.mode,'select');
  assert.ok(f.events.indexOf('block')<f.events.indexOf('panel'));assert.ok(f.events.indexOf('panel')<f.events.indexOf('constraints'));
  assert.equal(f.events.at(-1),'draw');assert.equal(f.state.scope.points[0],f.point);
 }
});

test('Canvas cancellation composition retains sequential rereads and actual drawing cancellation plus tool exit traces',()=>{
 for(const mutate of [false,true]){
  const traces=[];
  for(const composed of [false,true]){
   const f=cancellationFixture(composed),{sessions:s,foundation:b}=f;
   s.pending.replace({type:'distance-value'});s.targets.begin('horizontal',[]);f.line.startPoint=f.point;b.lifecycle.setMode('line');
   if(mutate)f.state.onInstances=()=>{s.pending.clear();s.targets.reset();f.line.startPoint=null;b.lifecycle.selectMode();};
   assert.equal(f.command.cancel(),!mutate);
   if(mutate)assert.deepEqual(f.events,['instances']);
   else{assert.equal(f.events.filter(e=>e==='line').length,2);assert.equal(f.events.filter(e=>e==='instance-reset').length,1);assert.equal(b.lifecycle.mode,'select');}
   assert.equal(s.pending.current,null);assert.equal(s.targets.command,null);
   traces.push(JSON.stringify({events:f.events,mode:b.lifecycle.mode,point:f.point}));
  }assert.equal(traces[1],traces[0]);
 }
});

test('Canvas cancellation composition preserves constructor and operation failure identity at each original effect boundary',()=>{
 for(const composed of [false,true]){
  const marker=new Error('factory failed');assert.throws(()=>cancellationFixture(composed,{constructError:marker}),error=>error===marker);
  for(const failAt of ['instances','block','panel','constraints','line','ui']){
   const f=cancellationFixture(composed),{sessions:s,foundation:b}=f;
   s.pending.replace({type:'distance-value'});s.targets.begin('horizontal',[]);f.line.startPoint=f.point;b.lifecycle.setMode('block-place');f.state.failAt=failAt;
   assert.throws(()=>f.command.cancel(),error=>error===f.state.error);
   assert.equal(f.events.at(-1),failAt);assert.equal(f.state.scope.points[0],f.point);
   if(['instances','block','panel'].includes(failAt)){assert.ok(s.pending.current);assert.ok(s.targets.command);}
   if(failAt==='constraints')assert.equal(s.pending.current,null);
  }
 }
});

function editingKeyboardFixture(composed, probe = {}) {
 const f=inputFixture(),{sessions:s,foundation:b,events,w,state}=f,listeners=new Map();
 state.ready=false;
 const stage=name=>{assert.equal(state.ready,true);events.push(name);if(state.failAt===name)throw state.error;};
 const browser={addEventListener(name,listener){assert.equal(listeners.has(name),false);listeners.set(name,listener);},
  removeEventListener(name,listener){assert.equal(listeners.get(name),listener);listeners.delete(name);}};
 const constraints={cancel(message){assert.equal(this,constraints);assert.equal(arguments.length,1);assert.equal(message,undefined);stage('constraint-cancel');s.targets.reset();},
  completeLineLength(){assert.equal(this,constraints);assert.equal(arguments.length,0);stage('complete');return Boolean(state.complete);}};
 const spline={finalize(value){assert.equal(this,probe.operations);assert.equal(arguments.length,1);assert.equal(value,false);stage('spline-finish');},
  removeLast(){assert.equal(this,probe.operations);assert.equal(arguments.length,0);stage('spline-remove');}};
 const projection={commit(){assert.equal(this,probe.operations);assert.equal(arguments.length,0);stage('projection');}};
 const hatch={finish(){assert.equal(this,probe.operations);assert.equal(arguments.length,0);stage('hatch');}};
 const options={window:browser,menus:{closeSketch:()=>false,canvasVisible:()=>false},sketchMove:{active:false},constraintStatusView:{hold:()=>false},
  dimensionInput:{handleKey:()=>false},shortcuts:{},referenceImage:{},splineEditing:{},blockPlacement:{},
  offset:{canConfirmSelection:()=>true,confirmSelection:p=>{stage('offset-confirm');events.push(p);}},isTextEditingTarget:()=>false,deleteSelection:()=>false};
 const original=w.KeyboardInput,controller=w.KeyboardInteractionController;
 w.KeyboardInput={create(ports){probe.ports=ports;if(probe.constructError)throw probe.constructError;return probe.actual=original.create(ports);}};
 w.KeyboardInteractionController={...controller,create(ports){probe.operations=ports.operations;return controller.create(ports);}};
 let keyboard;
 try{keyboard=composed?s.createKeyboardForEditing(f.inputs,{...options,constraints,spline,projection,hatch}):s.createKeyboard(f.inputs,{...options,projection,
  cancelPendingCommand:message=>s.pending.cancel(message),cancelConstraintTargetCommand:message=>constraints.cancel(message),
  completeLineLength:()=>constraints.completeLineLength(),finishSpline:spline.finalize,removeSplinePoint:spline.removeLast,finishProjection:projection.commit,finishHatch:hatch.finish});}
 finally{w.KeyboardInput=original;w.KeyboardInteractionController=controller;}
 assert.deepEqual(events,[]);assert.equal(listeners.size,0);state.ready=true;
 function key(key){listeners.get('keydown')({key,target:{},preventDefault:()=>events.push('prevent')});}
 return {...f,keyboard,probe,listeners,key,constraints,spline,projection,hatch};
}

test('editing keyboard keeps original callback receivers, arguments and live mode/pointer without eager listeners or state reads',()=>{
 for(const composed of [false,true]){
  const f=editingKeyboardFixture(composed),{sessions:s,foundation:b,events,keyboard,probe:{ports:p}}=f;
  assert.equal(keyboard,f.probe.actual);assert.equal(p.pendingCommandSession,s.pending);assert.equal(p.constraintTargetSession,s.targets);assert.equal(p.readPointer,s.pointer.readLastPointer);
  assert.equal(p.finishSpline,f.spline.finalize);assert.equal(p.removeSplinePoint,f.spline.removeLast);assert.equal(p.finishProjection,f.projection.commit);assert.equal(p.finishHatch,f.hatch.finish);
  assert.equal(p.cancelPendingCommand.length,1);assert.equal(p.cancelConstraintTargetCommand.length,1);assert.equal(p.completeLineLength.length,0);
  keyboard.start();keyboard.start();assert.equal(f.listeners.size,1);
  for(const [mode,key,stage]of [['spline','Enter','spline-finish'],['spline','Backspace','spline-remove'],['sketch-projection','Enter','projection'],['hatch','Enter','hatch'],['hatch-repair','Enter','hatch']]){
   b.lifecycle.setMode(mode);events.length=0;f.key(key);assert.deepEqual(events,['prevent',stage]);
  }
  const point={x:8,y:12};s.pointer.setLastPointer(point);b.lifecycle.setMode('offset');events.length=0;f.key('Enter');assert.deepEqual(events,['prevent','offset-confirm',point]);
  b.lifecycle.setMode('select');f.state.complete=true;events.length=0;f.key('Enter');assert.deepEqual(events,['complete','prevent']);
  keyboard.dispose();keyboard.dispose();assert.equal(f.listeners.size,0);
 }
});

test('editing keyboard cancels the real pending session before the independent constraint command and retains callback capture timing',()=>{
 for(const composed of [false,true]){
  const f=editingKeyboardFixture(composed),{sessions:s,events}=f;f.keyboard.start();
  s.pending.replace({type:'offset-value'});s.targets.begin('distance',[]);const command=s.targets.command;events.length=0;
  f.key('Escape');assert.equal(s.pending.current,null);assert.equal(s.targets.command,command);
  assert.deepEqual(events,['prevent','placement','offset','hide','hint','toolbar','buttons','draw']);
  events.length=0;f.key('Escape');assert.equal(s.targets.command,null);assert.deepEqual(events,['prevent','constraint-cancel']);
  f.spline.finalize=()=>{throw new Error('must use the originally captured callback');};
  f.foundation.lifecycle.setMode('spline');events.length=0;f.key('Enter');assert.deepEqual(events,['prevent','spline-finish']);f.keyboard.dispose();
 }
});

test('editing keyboard preserves constructor and command failures without swallowing the error or executing later effects',()=>{
 for(const composed of [false,true]){
  const constructError=new Error('keyboard construction');assert.throws(()=>editingKeyboardFixture(composed,{constructError}),value=>value===constructError);
  for(const [mode,key,stage]of [['spline','Enter','spline-finish'],['spline','Backspace','spline-remove'],['sketch-projection','Enter','projection'],['hatch','Enter','hatch'],['select','Enter','complete'],['select','Escape','constraint-cancel']]){
   const f=editingKeyboardFixture(composed),marker=new Error(stage);f.keyboard.start();f.foundation.lifecycle.setMode(mode);f.state.error=marker;f.state.failAt=stage;
   if(stage==='constraint-cancel')f.sessions.targets.begin('distance',[]);const command=f.sessions.targets.command;f.events.length=0;
   assert.throws(()=>f.key(key),value=>value===marker);assert.deepEqual(f.events,stage==='complete'?['complete']:['prevent',stage]);
   assert.equal(f.sessions.targets.command,command);f.keyboard.dispose();
  }
 }
});
function frameFixture(composed, failure) {
  'use strict';
  const f = fixture(), frames = new Map(), trace = [], marker = new Error('frame processing failure');
  let next = 0, input = null, afterMove = null;
  const step = name => { trace.push(name); if (failure === name) throw marker; };
  function requestFrame(callback) { assert.equal(this, undefined); step('request'); const id = next++; frames.set(id, callback); return id; }
  function cancelFrame(id) { assert.equal(this, undefined); step('cancel'); frames.delete(id); }
  function profilePhase(label, work) { assert.equal(this, undefined); assert.equal(label, 'preview'); step('phase'); const result = work(); step('phase end'); return result; }
  function withGeometryReadCache(work) { assert.equal(this, undefined); step('cache'); const result = work(); step('cache end'); return result; }
  function readInput() { assert.equal(this, undefined); step('input read'); assert.ok(input, 'late input binding'); return input; }
  function syncDimensionValueInput() { assert.equal(this, undefined); step('sync'); }
  const scheduler = composed ? f.sessions.createMoveScheduler({ requestFrame, cancelFrame, profilePhase, withGeometryReadCache, readInput, syncDimensionValueInput }) :
    f.w.PointerMoveScheduler.create({ requestFrame, cancelFrame, processMove: pointer => profilePhase('preview', () => {
      withGeometryReadCache(() => readInput().processMove(pointer));
      if (f.sessions.pending.current && ['distance-value', 'offset-value'].includes(f.sessions.pending.current.type)) syncDimensionValueInput();
    }) });
  assert.deepEqual(trace, []); assert.equal(frames.size, 0);
  function bind() {
    const bound = { processMove(pointer) { assert.equal(this, bound); step('move'); trace.push(JSON.parse(JSON.stringify(pointer))); if (afterMove) afterMove(pointer); return marker; } }; input = bound; return bound;
  }
  return { ...f, scheduler, trace, frames, marker, bind, afterMove(fn) { afterMove = fn; },
    tick() { const [id, callback] = frames.entries().next().value; frames.delete(id); callback(); },
    result() { return JSON.parse(JSON.stringify({ trace, stats: scheduler.stats(), pending: f.sessions.pending.current, frames: frames.size })); } };
}

test('Canvas frame assembly creates the actual scheduler cold and coalesces copied input before late binding', () => {
  const run = composed => {
    const f = frameFixture(composed); assert.ok(Object.isFrozen(f.scheduler)); f.scheduler.resetStats();
    const event = { offsetX: 1, offsetY: 2, shiftKey: false }; f.scheduler.schedule(event); event.offsetX = 99;
    f.scheduler.schedule({ offsetX: 3, offsetY: 4, shiftKey: true }); assert.equal(f.frames.size, 1);
    f.bind(); f.afterMove(() => f.sessions.pending.replace({ type: 'distance-value' })); f.tick();
    assert.deepEqual(f.trace, ['request', 'phase', 'cache', 'input read', 'move', { offsetX: 3, offsetY: 4, shiftKey: true }, 'cache end', 'sync', 'phase end']);
    assert.equal(f.scheduler.stats().coalescedMoves, 1); assert.equal(f.scheduler.stats().animationFrames, 1); return f.result();
  };
  assert.deepEqual(run(true), run(false));
});

test('Canvas frame processing reads pending state after input and keeps synchronous flush, discard and reentrant moves', () => {
  const run = composed => {
    const f = frameFixture(composed); f.bind(); f.scheduler.resetStats();
    f.sessions.pending.replace({ type: 'distance-value' }); f.afterMove(() => f.sessions.pending.clear());
    f.scheduler.schedule({ offsetX: 1 }); assert.equal(f.scheduler.flush(), true); assert.ok(!f.trace.includes('sync'));
    f.afterMove(() => f.sessions.pending.replace({ type: 'offset-value' }));
    f.scheduler.schedule({ offsetX: 2 }); f.tick(); assert.equal(f.trace.filter(s => s === 'sync').length, 1);
    f.scheduler.schedule({ offsetX: 3 }); assert.equal(f.scheduler.flush({ discard: true }), false);
    f.afterMove(pointer => { f.sessions.pending.replace({ type: 'other' }); if (pointer.offsetX === 4) f.scheduler.schedule({ offsetX: 5 }); });
    f.scheduler.schedule({ offsetX: 4 }); f.tick(); assert.equal(f.frames.size, 1); f.tick();
    assert.equal(f.scheduler.flush(), false); assert.equal(f.scheduler.stats().processedMoves, 4); return f.result();
  };
  assert.deepEqual(run(true), run(false));
});

test('Canvas frame assembly propagates stage failures without synchronizing or replaying an already consumed move', () => {
  for (const failure of ['phase', 'cache', 'input read', 'move', 'cache end', 'sync', 'phase end']) {
    const run = composed => {
      const f = frameFixture(composed, failure); f.bind(); f.scheduler.resetStats(); f.sessions.pending.replace({ type: 'offset-value' });
      f.scheduler.schedule({ offsetX: 1 }); assert.throws(() => f.tick(), error => error === f.marker);
      assert.equal(f.scheduler.flush(), false); assert.equal(f.scheduler.stats().processedMoves, 1); assert.equal(f.trace.at(-1), failure);
      return f.result();
    };
    assert.deepEqual(run(true), run(false), failure);
  }
});
function constructionFixture(composed, failure) {
  'use strict';
  const f=fixture(),events=f.events,stage={allowed:true,snap:true,drafts:{line:{id:'draft'},rectangle:{id:'rectangle'}},fail:failure},marker=new Error('construction interaction failure');
  const check=name=>{events.push(name);if(stage.fail===name)throw marker;};
  const projection={guardSketchProjectionShapeEdit(items,options){assert.equal(this,undefined);check('guard');assert.equal(items[0],f.lines[0]);assert.equal(options.includeSharedNodes,false);assert.equal(options.action,'Construction toggle');return stage.allowed;}};
  let metadata,snapClear;
  const options={projection,cancelConstraintTargetCommand(message){assert.equal(this,undefined);assert.equal(message,'');check('cancel');f.sessions.targets.reset();},
    synchronizeSketchProjectionMetadata:()=>metadata(),updateUI:()=>check('ui'),recordHistory(label){assert.equal(this,undefined);assert.equal(label,'補助線切替');check('history');},
    clearSnap:()=>snapClear(),updateToolbar:()=>check('toolbar')};
  const original=f.w.ConstructionCommand;let actual,ports;
  f.w.ConstructionCommand={create(input){ports=input;check('create');return actual=original.create(input);}};
  f.state.ready=false;let command;
  try{command=composed?f.sessions.createConstruction(options):f.w.ConstructionCommand.create({
    cancelConstraintTargetCommand:options.cancelConstraintTargetCommand,selectedConstructionTogglePrimitives:f.foundation.selection.selectedConstructionTogglePrimitives,
    guardSketchProjectionShapeEdit:projection.guardSketchProjectionShapeEdit,applicationText:(_ja,en)=>en,
    synchronizeSketchProjectionMetadata:options.synchronizeSketchProjectionMetadata,setHint:()=>events.push('hint'),clearSelection:()=>f.presentation.clearing.clear(),
    updateUI:options.updateUI,draw:()=>events.push('draw'),recordHistory:options.recordHistory,
    setLineMode:()=>{f.foundation.lifecycle.setMode('line');},resetLineInputs:()=>f.foundation.lifecycle.resetInputs('line'),clearSnap:options.clearSnap,updateToolbar:options.updateToolbar});
  }finally{f.w.ConstructionCommand=original;}
  assert.deepEqual(events,['create']);events.length=0;
  const reset=name=>()=>{check(name);stage.drafts[name]=null;};
  f.foundation.lifecycle.bind({line:{reset:reset('line')},rectangle:{reset:reset('rectangle')},fillet:{reset:reset('fillet')},
    circular:{resetCircle:reset('circle'),resetArcs:reset('arcs')},preview:{setPointer(value){assert.equal(value,null);check('preview');}}});
  assert.deepEqual(events,[]);f.state.ready=true;
  metadata=()=>check('metadata');snapClear=()=>{check('snap');stage.snap=false;};
  const other=Object.assign(new f.w.GeometrySolver.Point('P2',10,0),{sketchId:'S1'}),third=Object.assign(new f.w.GeometrySolver.Point('P3',20,0),{sketchId:'S1'});
  const lines=[Object.assign(new f.w.GeometrySolver.Line('L1',f.point,other,true),{sketchId:'S1'}),Object.assign(new f.w.GeometrySolver.Line('L2',other,third,false),{sketchId:'S1'})];
  f.state.scope.points.push(other,third);f.state.scope.lines.push(...lines);f.lines=lines;
  return{...f,lines,command,actual,ports,stage,marker,projection,events,
    snapshot(){return JSON.parse(JSON.stringify({events,mode:f.foundation.lifecycle.mode,enabled:command.enabled,flags:lines.map(l=>l.construction),selected:f.foundation.selection.lines.map(l=>l.id),
      target:f.sessions.targets.command,drafts:stage.drafts,snap:stage.snap}));}};
}

test('Canvas interaction constructs the actual construction command cold and shares the same selection and projection guard',()=>{
  const f=constructionFixture(true);assert.equal(f.command,f.actual);assert.ok(Object.isFrozen(f.command));
  assert.equal(f.ports.selectedConstructionTogglePrimitives,f.foundation.selection.selectedConstructionTogglePrimitives);assert.equal(f.ports.guardSketchProjectionShapeEdit,f.projection.guardSketchProjectionShapeEdit);
  assert.deepEqual(f.events,[]);assert.equal(f.foundation.lifecycle.mode,'select');assert.equal(f.command.enabled,false);
});

test('construction interaction preserves selected and rejected toggles, future preference, line mode and the original input reset sequence',()=>{
  const run=composed=>{const f=constructionFixture(composed);f.foundation.selection.set('lines',f.lines);assert.equal(f.command.state(true).active,false);
    assert.equal(f.command.toggle(),undefined);assert.deepEqual(f.lines.map(l=>l.construction),[true,true]);assert.equal(f.command.enabled,false);assert.equal(f.events.at(-1),'history');
    f.foundation.selection.set('lines',f.lines);f.stage.allowed=false;f.events.length=0;f.command.toggle();assert.deepEqual(f.events,['cancel','guard','draw']);assert.equal(f.foundation.selection.lines[0],f.lines[0]);
    f.foundation.selection.clear();f.events.length=0;f.command.toggle();assert.equal(f.foundation.lifecycle.mode,'line');assert.equal(f.command.enabled,true);assert.equal(f.stage.drafts.line,null);assert.equal(f.stage.drafts.rectangle,null);assert.equal(f.stage.snap,false);assert.ok(!f.events.includes('history'));
    assert.deepEqual(f.events,['cancel','line','rectangle','fillet','circle','arcs','preview','snap','toolbar','hint','draw']);
    f.command.restore(false);assert.equal(f.command.state(false).active,false);return f.snapshot();};assert.deepEqual(run(true),run(false));
});

test('construction owner assembly preserves command creation and callback/reset failures with the same partly changed preference and geometry',()=>{
  for(const composed of [false,true])assert.throws(()=>constructionFixture(composed,'create'),/construction interaction failure/);
  for(const failure of ['cancel','guard','metadata','ui','history','line','rectangle','fillet','circle','arcs','preview','snap','toolbar']){
    const run=composed=>{const f=constructionFixture(composed,failure);if(['guard','metadata','ui','history'].includes(failure))f.foundation.selection.set('lines',f.lines);
      assert.throws(()=>f.command.toggle(),error=>error===f.marker);return f.snapshot();};assert.deepEqual(run(true),run(false),failure);
  }
});


test('Owned Canvas input shares its private feature, pointer identity and command dependencies across separately generated bindings',()=>{
 const f=editingInputsFixture('owned',{stubBindings:true,result:{}}),{inputs:api,probe:p,source:o,sessions:s,foundation:b}=f;
 assert.equal(Object.isFrozen(api),true);assert.deepEqual(Object.keys(api),['bindPointer','createKeyboard','preparePointerForEditing']);assert.equal(api.inputs,undefined);
 assert.equal(p.pointer,undefined);assert.equal(p.keyboard,undefined);
 const pointerOptions={query:{},canvasNavigation:{}};
 assert.equal(api.bindPointer(pointerOptions),p.result);
 assert.equal(p.pointer.pointer,s.pointer);assert.equal(p.pointer.options.identity,b.selectionFeature.identity);assert.equal(p.pointer.options.drawingPreview,s.preview);
 assert.equal(p.pointer.options.query,pointerOptions.query);assert.equal(p.pointer.options.referenceImageInteraction,o.referenceImage);
 assert.equal(p.pointer.options.fillet,o.drawingCommands.fillet);assert.equal(p.pointer.options.offset,o.drawingCommands.offset);
 const constraints={cancel(){}},spline={finalize(){},removeLast(){}},hatch={finish(){}},projection={commit(){}},browser={};
 assert.equal(api.createKeyboard({window:browser,constraints,spline,hatch,projection}),p.result);
 assert.equal(p.keyboard.window,browser);assert.equal(p.keyboard.referenceImage,o.referenceImage);assert.equal(p.keyboard.offset,o.drawingCommands.offset);
 assert.equal(p.keyboard.pendingCommandSession,s.pending);assert.equal(p.keyboard.constraintTargetSession,s.targets);assert.equal(p.keyboard.readPointer,s.pointer.readLastPointer);
 assert.equal(p.keyboard.finishSpline,spline.finalize);assert.equal(p.keyboard.finishProjection,projection.commit);
 p.bindError=new Error('pointer');assert.throws(()=>api.bindPointer(pointerOptions),error=>error===p.bindError);
 p.keyboardError=new Error('keyboard');assert.throws(()=>api.createKeyboard({constraints,spline,hatch,projection}),error=>error===p.keyboardError);
 assert.deepEqual(f.events,[]);
});

test('Owned Canvas input preserves real pointer placement, keyboard pending cancellation and live shared Offset commands',()=>{
 const traces=[];
 for(const owned of [false,true]){
  const f=editingInputsFixture(owned?'owned':true),{sessions:s,foundation:b,source:o,events}=f,listeners=new Map();
  const offset=o.drawingCommands.offset;offset.canConfirmSelection=()=>true;offset.confirmSelection=p=>events.push(['offset-confirm',p]);
  const pointerOptions={canvasNavigation:{movePan:()=>false},hatch:{},spline:{},splineEditing:{},blockPlacement:{},annotationInput:{},dimensionValues:{},dimensions:{},expressions:{pointerReferences:{}},query:{read:()=>({})},closeContextMenu:()=>events.push('close'),blankGesture:{}};
  f.state.ready=false;
  const pointer=owned?f.inputs.bindPointer(pointerOptions):s.bindEditingPointer(f.inputs,{...pointerOptions,referenceImageInteraction:o.referenceImage,fillet:o.drawingCommands.fillet,offset});
  assert.equal(pointer,s.pointer);assert.deepEqual(events,[]);
  const keyboardOptions={window:{addEventListener:(type,listener)=>listeners.set(type,listener),removeEventListener:type=>listeners.delete(type)},menus:{closeSketch:()=>false,canvasVisible:()=>false},sketchMove:{active:false},constraintStatusView:{hold:()=>false},dimensionInput:{handleKey:()=>false},shortcuts:{},projection:{commit(){}},constraints:{cancel(){events.push('constraint-cancel');},completeLineLength:()=>false},spline:{finalize(){},removeLast(){}},hatch:{finish(){}},splineEditing:{},blockPlacement:{},isTextEditingTarget:()=>false,deleteSelection:()=>false};
  const keyboard=owned?f.inputs.createKeyboard(keyboardOptions):s.createKeyboardForEditing(f.inputs,{...keyboardOptions,referenceImage:o.referenceImage,offset});
  assert.equal(listeners.size,0);assert.deepEqual(events,[]);f.state.ready=true;keyboard.start();keyboard.start();assert.equal(listeners.size,1);
  const key=key=>listeners.get('keydown')({key,target:{},preventDefault:()=>events.push('prevent')});
  s.pending.replace({type:'annotation-text-place',annotationDraft:true});s.pointer.down({button:0,preventDefault:()=>events.push('prevent')});
  assert.equal(s.pointer.readLastPointer(),f.point);assert.equal(events.find(e=>Array.isArray(e)&&e[0]==='text')[1],f.point);
  s.pending.replace({type:'offset-value'});events.length=0;key('Escape');assert.equal(s.pending.current,null);assert.equal(events.includes('constraint-cancel'),false);
  b.lifecycle.setMode('offset');const next={x:17,y:19};s.pointer.setLastPointer(next);events.length=0;key('Enter');assert.deepEqual(events,['prevent',['offset-confirm',next]]);
  keyboard.dispose();keyboard.dispose();assert.equal(listeners.size,0);traces.push(JSON.stringify(events));
 }
 assert.equal(traces[1],traces[0]);
});

function pointerAssemblyFixture(composed, failure) {
 const probe={observeBindings:true},f=editingInputsFixture('owned',probe),{w,source:o,sessions:s,foundation:b,state}=f;
 const trace=[],listeners=new Map(),marker=new Error('pointer assembly '+failure),snapshot={};state.ready=false;
 const step=name=>{trace.push(name);if((state.failureStage??failure)===name)throw marker;};
 const splineEditing={current:null},dimensionValues={submit(){}},annotationInput={finish(){},start(){}};
 o.authoring.createBlankGesture=function(ports){assert.equal(this,o.authoring);step('blank');snapshot.blankPorts=ports;
  return snapshot.blank=w.BlankCanvasGesture.create({getMode:ports.lifecycle.readMode,getPending:()=>ports.pending.current,
   getPendingConstraint:()=>ports.constraintTargets.command,getSplineEditSession:()=>ports.splineEditing.current,
   getLineCommand:()=>({}),getTransientAuthoring:()=>({}),getTime:()=>100,hypot2:(x,y)=>Math.hypot(x,y),
   hasActiveDrawOperation:()=>false,hasSelection:b.selection.hasSelection,updateGeometrySelectionUI:ports.updateGeometrySelectionUI});};
 let querySequence=0;
 o.sceneQueries.createInteraction=function(ports){assert.equal(this,o.sceneQueries);step('query');snapshot.scenePorts=ports;
  assert.equal(state.readBlank(),snapshot.blank);state.readBlank().resetCandidate();
  const id=++querySequence;
  return snapshot.scene={press:{read:()=>{f.events.push(['query',id]);return {};}},hover:{updateConstraint:()=>false,updateOrdinary:()=>false},isBlankCommandPanelPoint:()=>true};};
 let registrations=0;
 o.canvas.addEventListener=function(type,listener){assert.equal(this,o.canvas);assert.equal(state.readBinding(),snapshot.native);trace.push('listen:'+type);
  if(failure==='native-bind'&&++registrations===3)throw marker;listeners.set(type,listener);};
 const navigation={movePan:()=>false,doubleClickFit(){},zoom(){}};
 const scheduler={flush(){assert.equal(state.readBinding(),snapshot.native);f.events.push('flush');},schedule(){}};
 const hatch={};Object.defineProperty(hatch,'updateHatchPreview',{get(){step('pointer');return ()=>{};}});
 const readPngExportCommand=()=>state.png;
 function createCanvasInputBinding(ports){'use strict';assert.equal(this,undefined);step('native');snapshot.nativePorts=ports;
  assert.throws(()=>state.readBinding(),error=>error.name==='ReferenceError');assert.equal(state.readBlank(),snapshot.blank);
  const routing=w.CanvasInputBinding.createCommandRouting({pointer:s.pointer,readCommandPanel:()=>state.panel,readPngExportCommand:ports.readPngExportCommand,
   blankCanvasGesture:ports.blankCanvasGesture,canvasScreenPoint:()=>({x:0,y:0}),canvasPoint:()=>f.point,isBlankCommandPanelPoint:ports.isBlankCommandPanelPoint,
   screenToWorld:()=>f.point,navigation});
  return snapshot.native=w.CanvasInputBinding.create({canvas:o.canvas,pointer:routing,scheduler:ports.scheduler,navigation,
   profileCommit:work=>work(),closeContextMenu:()=>f.events.push('close-native'),afterZoom(){},screenToWorld:()=>f.point,formatCoordinate:String,coordinateStatus:()=>null});
 }
 function assemble(){
  state.readBlank=()=>blankCanvasGesture;state.readBinding=()=>canvasInputBinding;
  const prepared=composed?f.inputs.preparePointerForEditing({splineEditing,dimensionValues,annotationInput}):
   {blankGesture:o.authoring.createBlankGesture({lifecycle:b.lifecycle,pending:s.pending,constraintTargets:s.targets,
    splineEditing,dimensionValues,offset:o.drawingCommands.offset,annotationInput,updateGeometrySelectionUI:()=>f.events.push('ui')})};
  const {blankGesture:blankCanvasGesture}=prepared;
  const ports={canvasNavigation:navigation,recordHistory:()=>f.events.push('history'),updatePendingDistanceRetargetHover:()=>{},hitDimension:()=>null,hitSketchIdentityElement:()=>null,
   hatch,spline:{},blockPlacement:{},dimensions:{},expressions:{pointerReferences:{}},discardMoves(){},enterBlock(){},closeContextMenu:()=>f.events.push('close'),
   hitBlockRotationHandle:()=>null,hitAnnotationTarget:()=>null,createCanvasInputBinding,readPngExportCommand,scheduler};
  function legacy(){
   const scene=o.sceneQueries.createInteraction({canvasHover:b.hover,sameArcEndpoint:o.sameArcEndpoint,hitBlockRotationHandle:ports.hitBlockRotationHandle,
    hitAnnotationTarget:ports.hitAnnotationTarget,blankCanvasGesture,instanceSourceCommand:o.instanceSourceCommand,hatchCommand:hatch});
   f.inputs.bindPointer({canvasNavigation:navigation,recordHistory:ports.recordHistory,pointerHover:scene.hover,updatePendingDistanceRetargetHover:ports.updatePendingDistanceRetargetHover,
    hitDimension:ports.hitDimension,hitSketchIdentityElement:ports.hitSketchIdentityElement,hatch,spline:ports.spline,splineEditing,blockPlacement:ports.blockPlacement,
    annotationInput,dimensionValues,dimensions:ports.dimensions,expressions:ports.expressions,discardMoves:ports.discardMoves,enterBlock:ports.enterBlock,
    query:scene.press,closeContextMenu:ports.closeContextMenu,blankGesture:blankCanvasGesture});
   return createCanvasInputBinding({readPngExportCommand,blankCanvasGesture,isBlankCommandPanelPoint:scene.isBlankCommandPanelPoint,scheduler});
  }
  const canvasInputBinding=composed?prepared.createBinding(ports):legacy();
  return {blankCanvasGesture,canvasInputBinding,ports,recreate:composed?()=>prepared.createBinding(ports):legacy};
 }
 function keyboard(){step('dimension-bind');step('keyboard-create');const keys=new Map();
  const input=f.inputs.createKeyboard({window:{addEventListener:(type,listener)=>{trace.push('keyboard-bind');keys.set(type,listener);},removeEventListener:type=>keys.delete(type)},
   menus:{closeSketch:()=>false,canvasVisible:()=>false},sketchMove:{active:false},constraintStatusView:{hold:()=>false},dimensionInput:{handleKey:()=>false},shortcuts:{},
   projection:{commit(){}},constraints:{cancel(){f.events.push('constraint-cancel');},completeLineLength:()=>false},spline:{finalize(){},removeLast(){}},hatch:{finish(){}},
   splineEditing,blockPlacement:{},isTextEditingTarget:()=>false,deleteSelection:()=>false});input.start();return {input,keys};
 }
 assert.deepEqual(trace,[]);assert.deepEqual(f.events,[]);return {...f,trace,listeners,snapshot,marker,assemble,keyboard};
}
test('two-stage pointer assembly publishes blank state before query, keeps shared identities and returns an unbound native component',()=>{
 const traces=[];for(const composed of [false,true]){
  const f=pointerAssemblyFixture(composed),result=f.assemble(),{snapshot:p,sessions:s,foundation:b}=f;
  assert.equal(Object.isFrozen(result.canvasInputBinding),true);assert.equal(result.canvasInputBinding,p.native);assert.equal(f.listeners.size,0);
  assert.deepEqual(f.trace,['blank','query','pointer','native']);assert.deepEqual(f.events,[]);
  assert.equal(p.blankPorts.lifecycle,b.lifecycle);assert.equal(p.blankPorts.pending,s.pending);assert.equal(p.blankPorts.constraintTargets,s.targets);
  assert.equal(p.blankPorts.offset,f.source.drawingCommands.offset);assert.equal(p.scenePorts.canvasHover,b.hover);assert.equal(p.scenePorts.blankCanvasGesture,p.blank);
  assert.equal(p.scenePorts.sameArcEndpoint,f.source.sameArcEndpoint);assert.equal(p.scenePorts.instanceSourceCommand,f.source.instanceSourceCommand);
  assert.equal(f.probe.pointer.pointer,s.pointer);assert.equal(f.probe.pointer.options.query,p.scene.press);assert.equal(f.probe.pointer.options.pointerHover,p.scene.hover);
  assert.equal(f.probe.pointer.options.blankGesture,p.blank);assert.equal(p.nativePorts.blankCanvasGesture,p.blank);
  assert.equal(p.nativePorts.readPngExportCommand,result.ports.readPngExportCommand);assert.equal(p.nativePorts.scheduler,result.ports.scheduler);
  assert.equal(p.nativePorts.isBlankCommandPanelPoint,p.scene.isBlankCommandPanelPoint);
  f.state.ready=true;result.canvasInputBinding.bind();assert.equal(f.listeners.size,8);const key=f.keyboard();key.input.dispose();traces.push(f.trace);
 }assert.deepEqual(traces[1],traces[0]);
});
test('two-stage pointer assembly preserves native pending placement, panel-before-PNG priority, movement and keyboard cancellation',()=>{
 const traces=[];for(const composed of [false,true]){
  const f=pointerAssemblyFixture(composed),{canvasInputBinding:native}=f.assemble();f.state.ready=true;native.bind();
  const event={button:0,offsetX:2,offsetY:3,preventDefault:()=>f.events.push('prevent')};
  f.sessions.pending.replace({type:'annotation-text-place',annotationDraft:true});f.listeners.get('pointerdown')(event);
  assert.equal(f.sessions.pointer.readLastPointer(),f.point);assert.equal(f.events.find(e=>Array.isArray(e)&&e[0]==='text')[1],f.point);
  f.events.length=0;f.state.png={active:true,pick:point=>{assert.equal(point,f.point);f.events.push('png-pick');},move:()=>f.events.push('png-move')};
  f.state.panel={active:true,canvasPress:()=>{f.events.push('panel');return true;},canvasMove:()=>f.events.push('panel-move')};
  f.listeners.get('pointerdown')(event);assert.deepEqual(f.events,['flush','panel','prevent']);f.listeners.get('dblclick')(event);assert.deepEqual(f.events,['flush','panel','prevent','flush','prevent']);
  f.state.panel=null;f.listeners.get('pointerdown')(event);assert.equal(f.events.at(-1),'png-pick');native.processMove({offsetX:2,offsetY:3,shiftKey:false});assert.equal(f.events.at(-1),'png-move');
  f.state.png=null;f.sessions.pending.replace({type:'offset-value'});f.events.length=0;const keyboard=f.keyboard();
  keyboard.keys.get('keydown')({key:'Escape',target:{},preventDefault:()=>f.events.push('prevent')});assert.equal(f.sessions.pending.current,null);
  assert.equal(f.events.includes('constraint-cancel'),false);keyboard.input.dispose();traces.push(JSON.stringify({events:f.events,trace:f.trace}));
 }assert.equal(traces[1],traces[0]);
});
test('two-stage pointer assembly preserves construction failures and publication without rolling back a connected pointer',()=>{
 for(const stage of ['blank','query','pointer','native']){
  const traces=[];for(const composed of [false,true]){
   const f=pointerAssemblyFixture(composed,stage);assert.throws(()=>f.assemble(),error=>error===f.marker);assert.equal(f.listeners.size,0);
   assert.throws(()=>f.state.readBinding(),error=>error.name==='ReferenceError');
   if(stage==='blank')assert.throws(()=>f.state.readBlank(),error=>error.name==='ReferenceError');else assert.equal(f.state.readBlank(),f.snapshot.blank);
   if(stage==='native'){
    f.state.ready=true;f.sessions.pending.replace({type:'annotation-text-place',annotationDraft:true});f.sessions.pointer.down({button:0,preventDefault(){}});
    assert.equal(f.events.some(e=>Array.isArray(e)&&e[0]==='text'),true);
   }
   traces.push(JSON.stringify({trace:f.trace,events:f.events}));
  }assert.equal(traces[1],traces[0]);
 }
});
test('two-stage pointer assembly leaves partial native registrations and the published component intact on bind failure',()=>{
 for(const composed of [false,true]){
  const f=pointerAssemblyFixture(composed,'native-bind'),{canvasInputBinding:native}=f.assemble();f.state.ready=true;
  assert.throws(()=>native.bind(),error=>error===f.marker);assert.equal(f.listeners.size,2);assert.equal(f.state.readBinding(),native);assert.equal(f.state.readBlank(),f.snapshot.blank);
  f.sessions.pending.replace({type:'annotation-text-place',annotationDraft:true});f.sessions.pointer.down({button:0,preventDefault(){}});
  assert.equal(f.events.some(e=>Array.isArray(e)&&e[0]==='text'),true);
 }
});

test('two-stage pointer assembly keeps the prior controller if a later pointer construction fails',()=>{
 for(const composed of [false,true]){
  const f=pointerAssemblyFixture(composed),result=f.assemble();f.state.failureStage='pointer';
  assert.throws(()=>result.recreate(),error=>error===f.marker);assert.equal(f.state.readBinding(),result.canvasInputBinding);
  f.state.ready=true;f.sessions.pending.replace({type:'annotation-text-place',annotationDraft:true});f.events.length=0;
  f.sessions.pointer.down({button:0,preventDefault(){}});
  assert.deepEqual(f.events.find(e=>Array.isArray(e)&&e[0]==='query'),['query',1]);
  assert.equal(f.events.some(e=>Array.isArray(e)&&e[0]==='text'),true);
 }
});

test('authoring operation sessions select the same five preview callbacks cold and keep the remaining ports and real sessions',()=>{
 const f=fixture(),w=f.w,original=w.DrawingPreview,seen=[],calls=[];
 const authoringPreview=Object.freeze(Object.fromEntries(['snapForDrawing','linePreviewPoint','readCenterline','projectPointToCenterlineSupport','computeTrimPreview'].map(name=>[name,()=>{calls.push(name);throw Error('no eager preview');}])));
 const noop=()=>{},hits={},options={authoringPreview,readOffsetSelection:noop,hits,clearPlacement:noop,cancelAnnotation:noop,cancelPngExport:noop,resetOffset:noop,
  hideInput:noop,updateToolbar:noop,updateConstraintButtons:noop,acceptTarget:noop};
 w.DrawingPreview={...original,create(ports){seen.push(ports);return original.create(ports);}};f.state.ready=false;f.events.length=0;
 let sessions;try{sessions=f.foundation.createOperationSessionsForAuthoring(options);}finally{w.DrawingPreview=original;f.state.ready=true;}
 assert.deepEqual(calls,[]);assert.deepEqual(f.events,[]);assert.equal(seen.length,1);
 for(const name of Object.keys(authoringPreview))assert.equal(seen[0][name],authoringPreview[name]);
 assert.equal(seen[0].readOffsetSelection,options.readOffsetSelection);assert.equal(seen[0].hits,hits);
 assert.ok(Object.isFrozen(sessions));assert.notEqual(sessions.pending,f.sessions.pending);assert.notEqual(sessions.targets,f.sessions.targets);assert.notEqual(sessions.pointer,f.sessions.pointer);
 const point={x:2,y:3};sessions.preview.setPointer(point);assert.equal(sessions.preview.pointer,point);assert.equal(sessions.pending.current,null);
});

test('authoring operation session binding retains original errors and never constructs later sessions after preview failure',()=>{
 const f=fixture(),w=f.w,previewOriginal=w.DrawingPreview,pendingOriginal=w.PendingCommandSession,marker=new Error('preview failed');let pendingBuilds=0;
 const noop=()=>{},ports={snapForDrawing:noop,linePreviewPoint:noop,readCenterline:noop,projectPointToCenterlineSupport:noop,computeTrimPreview:noop};
 const options={authoringPreview:ports,readOffsetSelection:noop,hits:{},clearPlacement:noop,cancelAnnotation:noop,cancelPngExport:noop,resetOffset:noop,
  hideInput:noop,updateToolbar:noop,updateConstraintButtons:noop,acceptTarget:noop};
 w.PendingCommandSession={create(){pendingBuilds++;return pendingOriginal.create(...arguments);}};f.events.length=0;
 try{
  w.DrawingPreview={create(){throw marker;}};assert.throws(()=>f.foundation.createOperationSessionsForAuthoring(options),error=>error===marker);
  w.DrawingPreview=previewOriginal;const lateFailure={...ports,get computeTrimPreview(){throw marker;}};
  assert.throws(()=>f.foundation.createOperationSessionsForAuthoring({...options,authoringPreview:lateFailure}),error=>error===marker);
 }finally{w.DrawingPreview=previewOriginal;w.PendingCommandSession=pendingOriginal;}
 assert.equal(pendingBuilds,0);assert.deepEqual(f.events,[]);assert.equal(f.state.scope.points[0],f.point);assert.equal(f.state.scope.points.length,1);
});

test('Canvas-owned blank reset is guarded until creation and clears only the real candidate while preserving suppression',()=>{
 const unready=fixture();assert.throws(unready.foundation.resetBlankCandidate,e=>e.name==='ReferenceError'&&e.message==="Cannot access 'blankCanvasGesture' before initialization");
 const f=pointerAssemblyFixture(true),assembled=f.assemble(),blank=assembled.blankCanvasGesture,point={x:20,y:30};f.state.ready=true;
 assert.equal(blank.isRepeated(point),false);assert.equal(blank.isRepeated(point),true);blank.suppressNext();
 assert.equal(f.foundation.resetBlankCandidate('ignored'),undefined);assert.equal(blank.takeSuppression(),true);assert.equal(blank.isRepeated(point),false);
 assert.equal(blank.isRepeated(point),true);assert.equal(f.state.scope.points[0],f.point);
});

test('Canvas blank reset retains the prior target on constructor failure and follows only completed components with original call contract',()=>{
 const f=pointerAssemblyFixture(true),assembled=f.assemble(),blank=assembled.blankCanvasGesture,authoring=f.source.authoring,original=authoring.createBlankGesture,
  marker=new Error('blank failed'),point={x:20,y:30},result={},calls=[];f.state.ready=true;
 const options={splineEditing:{current:null},dimensionValues:{submit(){}},annotationInput:{finish(){},start(){}}};
 assert.equal(blank.isRepeated(point),false);assert.equal(blank.isRepeated(point),true);
 authoring.createBlankGesture=()=>{throw marker;};
 try{assert.throws(()=>f.inputs.preparePointerForEditing(options),e=>e===marker);}finally{authoring.createBlankGesture=original;}
 assert.equal(f.foundation.resetBlankCandidate(),undefined);assert.equal(blank.isRepeated(point),false);
 let fail=false;const component=Object.freeze({resetCandidate(...args){assert.equal(this,component);calls.push(args);if(fail)throw marker;return result;}});
 authoring.createBlankGesture=()=>component;
 try{assert.equal(f.inputs.preparePointerForEditing(options).blankGesture,component);}finally{authoring.createBlankGesture=original;}
 const reset=f.foundation.resetBlankCandidate;assert.deepEqual(calls,[]);assert.equal(reset('ignored',null),result);assert.deepEqual(calls,[[]]);
 fail=true;assert.throws(reset,e=>e===marker);
});

test('Canvas session owns scene construction with the actual shared foundation and session objects and preserves factory errors',()=>{
 const f=fixture(),w=f.w,original=w.CanvasHitInteraction,marker=new Error('scene failed'),result=Object.freeze({policy:{}}),calls=[];let fail=false;
 const options=Object.fromEntries(['documentWorkspace','viewport','dimensionScope','dimensions','dimensionLabelForConstraint','annotationBounds','annotationSpatial','operandValues'].map(name=>[name,{}]));
 w.CanvasHitInteraction={...original,createSceneWithAnnotationsForWorkspace(input){assert.equal(this,w.CanvasHitInteraction);assert.equal(arguments.length,1);calls.push(input);if(fail)throw marker;return result;}};
 try{
  assert.deepEqual(calls,[]);assert.equal(f.sessions.createSceneWithAnnotations(options),result);const input=calls[0];
  assert.equal(input.readServices,f.readServices);assert.equal(input.interaction,f.foundation);assert.equal(input.sessions,f.sessions);
  assert.deepEqual(Object.keys(input).sort(),[...Object.keys(options),'readServices','interaction','sessions'].sort());for(const key of Object.keys(options))assert.equal(input[key],options[key]);
  fail=true;assert.throws(()=>f.sessions.createSceneWithAnnotations(options),e=>e===marker);assert.equal(f.sessions.pending.current,null);assert.equal(f.sessions.targets.command,null);assert.equal(f.state.scope.points[0],f.point);
 }finally{w.CanvasHitInteraction=original;}
});

test('Canvas session prepares the shared hit owner cold and returns its actual ports with original factory failures',()=>{
 const f=fixture(),w=f.w,original=w.CanvasHitInteraction,result=Object.freeze({}),failure=new Error('hit preparation');let fail=false,calls=0;
 w.CanvasHitInteraction={...original,prepareSceneWithAnnotationsForWorkspace(options){assert.equal(this,w.CanvasHitInteraction);assert.equal(arguments.length,1);calls++;
  assert.deepEqual(Object.keys(options),['readServices','interaction','sessions']);assert.equal(options.readServices,f.readServices);assert.equal(options.interaction,f.foundation);assert.equal(options.sessions,f.sessions);
  if(fail)throw failure;return result;}};
 f.state.ready=false;
 try{assert.equal(f.sessions.prepareSceneWithAnnotations(),result);fail=true;assert.throws(()=>f.sessions.prepareSceneWithAnnotations(),error=>error===failure);}
 finally{w.CanvasHitInteraction=original;}
 assert.equal(calls,2);assert.deepEqual(f.events,[]);assert.equal(f.state.scope.points[0],f.point);
});

test('Canvas-owned real scene stays cold and shares live mode, pending, targets, geometry scope and annotation policy without changing selection',()=>{
 const f=fixture(),{w,foundation:b,sessions:s,state,readServices:services}=f,calls=[];let hidden=false,error=null;
 const read=()=>{assert.equal(state.ready,true);if(error)throw error;return state.scope;};
 Object.assign(state.scope,{annotations:[],referenceImages:[],blockInstances:[],geometryInstances:[],hatches:[]});f.point.kind='point';state.ready=false;
 const visible={isVisibleSketchId(){read();return !hidden;},isVisibleSketchElement(item){assert.equal(this,visible);read();return !hidden&&item.visible!==false;},isVisibleValue:value=>value!==false};
 Object.assign(services,{geometryAppearance:visible,dimensionAppearance:{effectiveDimensionAppearance:()=>({visible:true})},catalog:{blockDefinitionById:()=>null},projections:{blockProjectionBundle:item=>item.bundle},
  hatches:{resolvedHatchBoundary:()=>({ok:true}),hatchContainsSelectablePoint:()=>false},reads:Object.fromEntries(['Points','Lines','Circles','Arcs','Splines'].map(kind=>['allGeometry'+kind,()=>read()[kind.toLowerCase()]]))});
 Object.assign(services.reads,{allHatches:()=>read().hatches,geometryInstanceBundles:()=>[],blockProjectionBundles:()=>[]});
 const documentWorkspace={workspace:{current:read},parameters:{dimensionUsesExpression:()=>false},sketches:{activeSketchId:()=>state.active,elementSketchId:item=>item.sketchId,
  isEditableSketchId:id=>id===state.active,isActiveSketchConstraint:item=>item.sketchId===state.active,constraintSketchId:item=>item.sketchId,operandRelationForSketch:()=> 'active',referenceSourceSketchIds:()=>[]}};
 const hit={element:{id:'AN1'}},spatial={hitAnnotationElement:function(x,y,options){'use strict';assert.equal(this,undefined);read();calls.push([x,y,options.activeOnly]);return hit;}};
 const scene=s.createSceneWithAnnotations({documentWorkspace,viewport:{scale:1},dimensionScope:read,dimensions:{placement:{defaultDimensionForTarget:()=>({})},metrics:{dimensionTextDrawingMetrics:()=>({}),dimensionTextWidth:()=>0},layout:()=>null},
  dimensionLabelForConstraint:()=>'',annotationBounds:()=>null,annotationSpatial:spatial,operandValues:{makeConstraintOperand:()=>null,operandFromReferenceTarget:()=>null}});
 const q=scene.createQueries();assert.deepEqual(calls,[]);state.ready=true;
 assert.equal(scene.policy.ordinarySelectionMode(),true);assert.equal(q.geometry.hitPoint(0,0),f.point);assert.equal(scene.hitAnnotationElement(4,5),hit);assert.deepEqual(calls.at(-1),[4,5,true]);
 s.pending.replace({type:'distance-value'});assert.equal(scene.policy.ordinarySelectionMode(),false);scene.hitAnnotationElement(4,5);assert.equal(calls.at(-1)[2],true);s.pending.clear();
 s.targets.begin('coincident',[]);assert.equal(scene.policy.ordinarySelectionMode(),false);s.targets.reset();b.lifecycle.setMode('point');assert.equal(scene.policy.ordinarySelectionMode(),false);b.lifecycle.setMode('select');
 const next=Object.assign(new w.GeometrySolver.Point('P2',40,50),{sketchId:'S1'});state.scope={...state.scope,points:[next]};assert.equal(q.geometry.hitPoint(0,0),null);assert.equal(q.geometry.hitPoint(40,50),next);
 hidden=true;assert.equal(q.geometry.hitPoint(40,50),null);hidden=false;error=new Error('scope failed');assert.throws(()=>q.geometry.hitPoint(40,50),e=>e===error);error=null;
 assert.equal(b.selection.points.length,0);assert.equal(state.scope.points[0],next);assert.equal(scene.policy.ordinarySelectionMode(),true);
});

test('owned pending cancellation stays uninitialized through construction and preserves the native receiver, single message, result and error',()=>{
 const messages=[],result={},marker=new Error('cancel failed');let pending,fail=false;
 const f=fixture({beforeSessions(b,w){
  assert.throws(b.cancelPendingCommand,{name:'ReferenceError',message:"Cannot access 'pendingCommandSession' before initialization"});
  pending=Object.freeze({cancel(message){assert.equal(this,pending);assert.equal(arguments.length,1);messages.push(message);if(fail)throw marker;return result;}});
  w.PendingCommandSession={create(){return pending;}};
  const pointer=w.PointerInteractionController;w.PointerInteractionController={...pointer,createSession(){
   assert.throws(b.cancelPendingCommand,{name:'ReferenceError',message:"Cannot access 'pendingCommandSession' before initialization"});
   return pointer.createSession();
  }};
 }});
 assert.equal(f.sessions.pending,pending);assert.deepEqual(messages,[]);
 assert.equal(f.foundation.cancelPendingCommand.name,'cancelPendingCommand');assert.equal(f.foundation.cancelPendingCommand.length,1);
 const object={message:'unchanged'};
 for(const message of [undefined,null,'',object])assert.equal(f.foundation.cancelPendingCommand(message,'ignored'),result);
 assert.deepEqual(messages,[undefined,null,'',object]);assert.equal(messages[3],object);
 fail=true;assert.throws(()=>f.foundation.cancelPendingCommand('failed'),error=>error===marker);
});

test('owned pending cancellation preserves native special routing, default hints, pointer independence and the partial failure boundary',()=>{
 const traces=[];
 for(const owned of [false,true]){
  const f=fixture(),all=[];
  for(const type of ['none','annotation','png-export','offset-value','distance-value'])for(const message of [undefined,'',null,'custom']){
   const s=f.foundation.createOperationSessions(f.sessionOptions),command={type:'horizontal'};
   s.targets.replaceCommand(command);s.pointer.setLastPointer(f.point);s.preview.setPointer(f.point);
   s.pending.replace(type==='none'?null:type==='annotation'?{type,annotationDraft:true}:{type});f.events.length=0;
   const cancel=owned?f.foundation.cancelPendingCommand:function(message){return s.pending.cancel(message);};
   assert.equal(cancel(message),undefined);assert.equal(s.targets.command,command);assert.equal(s.pointer.readLastPointer(),f.point);
   assert.equal(s.preview.pointer,type==='offset-value'?null:f.point);
   all.push(JSON.stringify({type,message,events:f.events,pending:s.pending.current}));
  }
  const marker=new Error('hide failed');const s=f.foundation.createOperationSessions({...f.sessionOptions,hideInput(){f.events.push('hide');throw marker;}});
  s.pending.replace({type:'offset-value'});s.preview.setPointer(f.point);f.events.length=0;
  const cancel=owned?f.foundation.cancelPendingCommand:function(message){return s.pending.cancel(message);};
  assert.throws(()=>cancel('custom'),error=>error===marker);assert.equal(s.pending.current,null);assert.equal(s.preview.pointer,null);
  assert.deepEqual(f.events,['placement','offset','hide']);all.push(JSON.stringify(f.events));traces.push(all);
 }
 assert.deepEqual(traces[1],traces[0]);
});

test('pending publication waits for complete sessions, retains the last success through constructor failures and isolates owners',()=>{
 const marker=new Error('session construction failed');
 const f=fixture({beforeSessions(b,w,options){const pointer=w.PointerInteractionController;
  w.PointerInteractionController={...pointer,createSession(){throw marker;}};
  assert.throws(()=>b.createOperationSessions(options),error=>error===marker);
  assert.throws(b.cancelPendingCommand,{name:'ReferenceError',message:"Cannot access 'pendingCommandSession' before initialization"});
  w.PointerInteractionController=pointer;
 }});
 for(const [name,method] of [['DrawingPreview','create'],['PendingCommandSession','create'],['ConstraintTargetSession','create'],['PointerInteractionController','createSession']]){
  const original=f.w[name];f.w[name]={...original,[method](){throw marker;}};
  f.sessions.pending.replace({type:'offset-value'});f.events.length=0;f.state.ready=false;
  assert.throws(()=>f.foundation.createOperationSessions(f.sessionOptions),error=>error===marker);
  f.w[name]=original;f.state.ready=true;f.foundation.cancelPendingCommand('');
  assert.equal(f.sessions.pending.current,null);assert.deepEqual(f.events,['placement','offset','hide','toolbar','buttons','draw']);
 }
 const next=f.foundation.createOperationSessions({...f.sessionOptions,clearPlacement:()=>f.events.push('new-placement')});
 const previous={type:'old'},other=fixture();f.sessions.pending.replace(previous);next.pending.replace({type:'new'});other.sessions.pending.replace({type:'other'});
 f.events.length=0;f.foundation.cancelPendingCommand('');assert.equal(next.pending.current,null);assert.equal(f.sessions.pending.current,previous);
 assert.equal(f.events[0],'new-placement');assert.equal(other.sessions.pending.current.type,'other');
});

test('Canvas input preparation retains constructor order, deferred gesture inputs and completed blank state',()=>{
 const stages=[null,'AnnotationCommandInput','ConstraintCommandInput','InstanceCommandInput','drawingFactory','PointCommand','DrawingCommandInput','CanvasSelectionInteraction','gesture-options','blank'];
 for(const stage of stages){const observations=[];
  for(const owned of [false,true]){
   const probe={},f=editingInputsFixture('owned',probe),s=f.sessions,options={splineEditing:{current:null},dimensionValues:{},annotationInput:{}};
   const marker=probe.error;let blank;probe.order.length=0;probe.failAt=stage;f.state.ready=false;
   function step(name){probe.order.push(name);if(stage===name)throw marker;}
   function readGestureOptions(){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,0);step('gesture-options');return options;}
   f.source.authoring.createBlankGesture=function(ports){assert.equal(this,f.source.authoring);step('blank');
    assert.equal(ports.splineEditing,options.splineEditing);assert.equal(ports.dimensionValues,options.dimensionValues);assert.equal(ports.annotationInput,options.annotationInput);
    return blank=f.w.BlankCanvasGesture.create({getMode:ports.lifecycle.readMode,getPending:()=>ports.pending.current,
     getPendingConstraint:()=>ports.constraintTargets.command,getSplineEditSession:()=>ports.splineEditing.current,
     getLineCommand:()=>({}),getTransientAuthoring:()=>({}),getTime:()=>100,hypot2:Math.hypot,hasActiveDrawOperation:()=>false,
     hasSelection:f.foundation.selection.hasSelection,updateGeometrySelectionUI:ports.updateGeometrySelectionUI});};
   function assemble(){if(owned)return s.prepareInputForEditing(f.source,readGestureOptions);
    const input=s.createEditingInput(f.source);return input.preparePointerForEditing(readGestureOptions());}
   if(stage){assert.throws(assemble,error=>error===marker);assert.throws(f.foundation.resetBlankCandidate,error=>error.name==='ReferenceError');}
   else{
    const prepared=assemble();assert.ok(Object.isFrozen(prepared));assert.equal(prepared.blankGesture,blank);assert.equal(typeof prepared.bindForWorkspace,'function');
    const point={x:1,y:2};assert.equal(blank.isRepeated(point),false);assert.equal(blank.isRepeated(point),true);
    probe.failAt='drawingFactory';assert.throws(assemble,error=>error===marker);assert.equal(f.foundation.resetBlankCandidate(),undefined);
    assert.equal(blank.isRepeated(point),false);
   }
   assert.deepEqual(f.events,[]);assert.equal(f.state.scope.points[0],f.point);observations.push(probe.order.slice());
  }
  assert.deepEqual(observations[1],observations[0],stage);
 }
});

function inputLifecycleFixture(composed) {
 'use strict';
 const probe={stubBindings:true},f=editingInputsFixture('owned',probe),s=f.sessions,trace=[],frames=new Map(),marker=new Error('input lifecycle'),state={fail:null,generation:0};let legacyBinding,cohort,lastBlank;
 const step=name=>{trace.push(name);if(state.fail===name)throw marker;};
 const readLegacy=()=>{if(legacyBinding===undefined)throw new ReferenceError("Cannot access 'canvasInputBinding' before initialization");return legacyBinding.value;};
 const schedulerOptions={requestFrame:callback=>{const id=frames.size;frames.set(id,callback);return id;},cancelFrame:id=>frames.delete(id),
  profilePhase:(name,work)=>{assert.equal(name,'preview');return work();},withGeometryReadCache:work=>work(),syncDimensionValueInput:()=>trace.push('sync')};
 const {requestFrame,cancelFrame,...editingSchedulerOptions}=schedulerOptions;
 const scheduler=['browser','bound-workspace','pointer-workspace'].includes(composed)?s.createMoveSchedulerForBrowser({window:{requestAnimationFrame:requestFrame,cancelAnimationFrame:cancelFrame},...editingSchedulerOptions}):composed?s.createMoveSchedulerForEditing(schedulerOptions):s.createMoveScheduler({...schedulerOptions,readInput:readLegacy});
 function move(){scheduler.schedule({offsetX:7,offsetY:9,shiftKey:true});return scheduler.flush();}
 f.source.authoring.createBlankGesture=()=>{step('blank');const blank=Object.freeze({resetCandidate(){assert.equal(this,blank);return blank;}});lastBlank=blank;return blank;};
 f.source.sceneQueries.createInteraction=()=>{step('query');return {press:{},hover:{},isBlankCommandPanelPoint:()=>true};};
 function watchKeyboard(owner){const originalKeyboard=owner.createKeyboard;
  owner.createKeyboard=function(options){step('keyboard-create');assert.equal(options.splineEditing,prepare.splineEditing);assert.equal(options.blockPlacement,ports.blockPlacement);return originalKeyboard.call(this,options);};return owner;}
 watchKeyboard(probe.boundInputs);const originalInputs=f.w.CanvasCommandInputs;
 f.w.CanvasCommandInputs={...originalInputs,createFeature(options){return watchKeyboard(originalInputs.createFeature.call(this,options));}};
 const keyboard=Object.freeze({start(){assert.equal(this,keyboard);step('keyboard-start');return marker;}});probe.result=keyboard;
 const dimensionInput={bind(){assert.equal(this,dimensionInput);step('dimension-bind');return marker;}};
 const prepare={splineEditing:{},dimensionValues:{},annotationInput:{}};
 const ports={hatch:{},spline:{},blockPlacement:{},dimensions:{},expressions:{},scheduler};
 ports.createCanvasInputBinding=function(){assert.equal(this,undefined);step('native');const id=++state.generation;
  const binding=Object.freeze({bind(){assert.equal(this,binding);step('native-bind');move();},processMove(pointer){assert.equal(this,binding);trace.push(['move',id,JSON.parse(JSON.stringify(pointer))]);if(state.fail==='move')throw marker;}});return binding;};
 function readKeyboardOwners(){assert.equal(this,undefined);step('keyboard-options');return {constraints:{},projection:{},navigation:{},files:{},history:{}};}
 function readKeyboardOptions(){const {deleteSelection,...owners}=readKeyboardOwners();return f.w.KeyboardInput.createWorkspaceOptions({...owners,
  spline:ports.spline,hatch:ports.hatch,splineEditing:prepare.splineEditing,blockPlacement:ports.blockPlacement,deleteSelection});}
 const constraints={cancel(message){assert.equal(this,constraints);assert.equal(arguments.length,1);trace.push(['constraint-cancel',message]);return marker;},
  completeLineLength(){assert.equal(this,constraints);assert.equal(arguments.length,0);trace.push('complete-length');return marker;}};
 const projection={toggle:f.source.toggleSketchProjectionSource,commit:function(){assert.equal(this,undefined);assert.equal(arguments.length,0);trace.push('projection-commit');return marker;}};
 const commands={...f.source.drawingCommands,hatch:ports.hatch,spline:ports.spline,blockPlacement:ports.blockPlacement,dimensions:ports.dimensions,projection,constraints};
 const bindingOptions={...ports,readKeyboardOwners,dimensionInput};
 const pointerOptions={presentation:{updateUI:f.source.updateUI},viewport:f.source.viewport};
 const entries=Object.freeze({geometry:f.source.geometryDragging,command:f.source.geometryDragging.command,input:f.source.constraintInputFeature,
  dragging:f.source.dimensionDragging,dimensionCommand:f.source.dimensionDragging.command,blockDragging:f.source.blockDragging});
 let creationPorts;
 const preparation=Object.freeze({createPointerEntriesForWorkspace(options){assert.equal(this,preparation);assert.equal(arguments.length,1);creationPorts=options;return entries;}});
 const pointerWorkspace=composed==='pointer-workspace'?s.createPointerWorkspaceForEditing(preparation,pointerOptions):null;
 function assemble(){
  if(composed==='bound-workspace'||composed==='pointer-workspace'){
   const {drawingCommands,toggleSketchProjectionSource,...inputOptions}=f.source;
   cohort=(pointerWorkspace||s).createBoundInputForWorkspace({...inputOptions,commands},()=>prepare,bindingOptions);return cohort.binding;
  }
  const prepared=f.inputs.preparePointerForEditing(prepare);
  if(composed==='workspace'||composed==='browser')return prepared.bindForWorkspace(ports,readKeyboardOwners,dimensionInput);
  if(composed)return prepared.bindForEditing(ports,readKeyboardOptions,dimensionInput);
  const binding=prepared.createBinding(ports);legacyBinding={value:binding};binding.bind();dimensionInput.bind();const keyboard=f.inputs.createKeyboard(readKeyboardOptions());keyboard.start();return binding;
 }
 return {...f,modelScope:f.state.scope,trace,state,marker,scheduler,move,assemble,frames,commands,bindingOptions,pointerWorkspace,pointerOptions,entries,get creationPorts(){return creationPorts;},get cohort(){return cohort;},get lastBlank(){return lastBlank;}};
}

test('Canvas input lifecycle publishes the actual binding before listeners, then binds dimensions before reading and starting keyboard',()=>{
 const observations=[];for(const composed of [false,true,'workspace','browser','bound-workspace','pointer-workspace']){const f=inputLifecycleFixture(composed);assert.deepEqual(f.trace,[]);
  assert.throws(f.move,e=>e.name==='ReferenceError'&&e.message==="Cannot access 'canvasInputBinding' before initialization");
  const binding=f.assemble();assert.ok(Object.isFrozen(binding));assert.deepEqual(f.trace.slice(0,4),['blank','query','native','native-bind']);
  assert.deepEqual(f.trace.slice(-4),['dimension-bind','keyboard-options','keyboard-create','keyboard-start']);
  assert.equal(f.trace.indexOf('dimension-bind')>f.trace.findIndex(v=>Array.isArray(v)),true);f.trace.length=0;
  f.sessions.pending.replace({type:'distance-value'});assert.equal(f.move(),true);assert.equal(f.trace.at(-1),'sync');assert.equal(f.trace[0][1],1);
  assert.equal(f.modelScope.points[0],f.point);observations.push(JSON.stringify(f.trace));}
 assert.equal(observations[1],observations[0]);assert.equal(observations[2],observations[0]);assert.equal(observations[3],observations[0]);assert.equal(observations[4],observations[0]);assert.equal(observations[5],observations[0]);
});

test('Canvas input lifecycle retains original failure identity and partial publication at each construction and binding boundary',()=>{
 for(const stage of ['blank','query','native','native-bind','dimension-bind','keyboard-options','keyboard-create','keyboard-start']){const observations=[];
  for(const composed of [false,true,'workspace','browser','bound-workspace','pointer-workspace']){const f=inputLifecycleFixture(composed);f.state.fail=stage;assert.throws(f.assemble,e=>e===f.marker);f.state.fail=null;
   const before=f.trace.slice();if(['blank','query','native'].includes(stage))assert.throws(f.move,e=>e.name==='ReferenceError');else {assert.equal(f.move(),true);assert.equal(f.trace.at(-1)[1],1);}
   assert.equal(f.modelScope.points[0],f.point);observations.push(JSON.stringify({before,after:f.trace}));}
  assert.equal(observations[1],observations[0],stage);assert.equal(observations[2],observations[0],stage);assert.equal(observations[3],observations[0],stage);assert.equal(observations[4],observations[0],stage);assert.equal(observations[5],observations[0],stage);
 }
});

test('Canvas input binding replacement follows successful native construction while constructor failure retains the previous scheduler target',()=>{
 for(const composed of [false,true,'workspace','browser','bound-workspace','pointer-workspace']){const f=inputLifecycleFixture(composed),first=f.assemble();f.state.fail='native';assert.throws(f.assemble,e=>e===f.marker);
  f.state.fail=null;f.trace.length=0;f.move();assert.equal(f.trace.at(-1)[1],1);const second=f.assemble();assert.notEqual(second,first);f.trace.length=0;f.move();assert.equal(f.trace.at(-1)[1],2);
  f.state.fail='move';assert.throws(f.move,e=>e===f.marker);f.state.fail=null;f.trace.length=0;f.move();assert.equal(f.trace.at(-1)[1],2);
 }
 const a=inputLifecycleFixture(true),b=inputLifecycleFixture(true);a.assemble();assert.throws(b.move,e=>e.name==='ReferenceError');
});

test('bound Canvas input connects the same commands to pointer and keyboard and reads bind and keyboard owners only in their existing phases',()=>{
 const f=inputLifecycleFixture('bound-workspace'),commands=f.commands,options=f.bindingOptions;
 Object.defineProperty(options,'canvasNavigation',{enumerable:true,configurable:true,get(){assert.deepEqual(f.trace,['blank']);return {};}});
 const constraints=commands.constraints;Object.defineProperty(commands,'constraints',{get(){assert.ok(f.trace.includes('dimension-bind'));assert.ok(f.trace.includes('keyboard-options'));return constraints;}});
 options.hatch={foreign:true};options.blockPlacement={foreign:true};
 const binding=f.assemble();assert.ok(Object.isFrozen(f.cohort));assert.equal(f.cohort.binding,binding);assert.equal(f.cohort.blankGesture,f.lastBlank);
 assert.equal(f.foundation.resetBlankCandidate(),f.cohort.blankGesture);
 assert.equal(f.probe.ports.toggleSketchProjectionSource,commands.projection.toggle);assert.equal(f.probe.drawingOptions.centerline,commands.centerline);
 assert.equal(f.probe.pointer.options.hatch,commands.hatch);assert.equal(f.probe.pointer.options.blockPlacement,commands.blockPlacement);
 assert.equal(f.probe.pointer.options.dimensions,commands.dimensions);assert.equal(f.probe.keyboard.projection,commands.projection);
 assert.equal(f.probe.keyboard.cancelConstraintTargetCommand('cancel','ignored'),f.marker);assert.deepEqual(f.trace.at(-1),['constraint-cancel','cancel']);
 assert.equal(f.probe.keyboard.completeLineLength(),f.marker);assert.equal(f.probe.keyboard.finishProjection,commands.projection.commit);const {finishProjection}=f.probe.keyboard;assert.equal(finishProjection(),f.marker);
 const prior=f.cohort;Object.defineProperty(options,'canvasNavigation',{enumerable:true,configurable:true,get(){throw f.marker;}});
 assert.throws(f.assemble,e=>e===f.marker);assert.equal(f.cohort,prior);assert.notEqual(f.lastBlank,prior.blankGesture);
 assert.equal(f.foundation.resetBlankCandidate(),f.lastBlank);f.trace.length=0;f.move();assert.equal(f.trace.at(-1)[1],1);
 Object.defineProperty(options,'canvasNavigation',{enumerable:true,configurable:true,value:{}});
 for(const [index,value]of [null,undefined].entries()){
  options.readKeyboardOwners=()=>value;assert.throws(f.assemble,e=>e.name==='TypeError');
  f.trace.length=0;f.move();assert.equal(f.trace.at(-1)[1],index+2);
 }

});

test('Geometry Workspace owns one cold predicate shared by native access and the actual interaction and session owners',()=>{
 const order=[],ports={},actors={};
 const f=fixture({geometryWorkspace:true,beforeFoundation(options,w){
  for(const [namespace,method,name]of [['DrawOperationLifecycle','createSession','lifecycle'],['CanvasSelectionFeature','createEditingWithOwnedClearing','selection'],['SketchCommand','createEditAccess','access'],['CanvasHover','create','hover']]){
   const raw=w[namespace];w[namespace]={...raw,[method](...args){order.push(name);ports[name]=args[0];return actors[name]=Reflect.apply(raw[method],this,args);}};
  }
  const owner=options.readServices,raw=owner.createPointUsage;owner.createPointUsage=function(...args){order.push('usage');return actors.usage=Reflect.apply(raw,this,args);};
 },beforeSessions(foundation){const mode=foundation.isGeometryMode;assert.equal(mode.name,'isGeometryMode');assert.equal(mode.length,0);assert.equal(mode(),true);
  assert.equal(ports.selection.isGeometryMode,mode);assert.equal(ports.access.isGeometryMode,mode);
  assert.throws(foundation.clearSelection,{name:'ReferenceError',message:"Cannot access 'selectionClearing' before initialization"});}});
 assert.deepEqual(order,['lifecycle','selection','access','usage','hover']);
 assert.equal(f.foundation.lifecycle,actors.lifecycle);assert.equal(f.foundation.selectionFeature,actors.selection);assert.equal(f.foundation.access,actors.access);assert.equal(f.foundation.pointUsage,actors.usage);assert.equal(f.foundation.hover,actors.hover);
 assert.equal(Object.getOwnPropertyDescriptor(f.foundation,'isGeometryMode').writable,false);
 const mode=f.foundation.isGeometryMode;
 for(const value of ['select','line','block-place']){f.foundation.lifecycle.setMode(value);assert.equal(mode(),true);}
 const raw=f.w.CanvasHitInteraction,marker={};f.w.CanvasHitInteraction={...raw,prepareSceneWithAnnotationsForWorkspace(options){assert.equal(options.interaction,f.foundation);assert.equal(options.sessions,f.sessions);return marker;}};
 try{assert.equal(f.sessions.prepareSceneWithAnnotations(),marker);}finally{f.w.CanvasHitInteraction=raw;}
 assert.equal(f.foundation.access.canCreateInActiveSketch(),true);assert.deepEqual(f.events,[]);assert.equal(f.state.scope.points[0],f.point);
});

test('Geometry Workspace preserves explicit predicate identity, short-circuiting and errors while raw factories retain missing-mode behavior',()=>{
 let calls=0,enabled=false,fail=false;const marker=new Error('mode');
 function customMode(){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,0);calls++;if(fail)throw marker;return enabled;}
 const f=fixture({geometryWorkspace:true,mode:customMode});assert.equal(f.foundation.isGeometryMode,customMode);assert.equal(calls,0);
 f.state.ready=false;assert.equal(f.foundation.access.canCreateInActiveSketch(),false);assert.equal(calls,1);
 f.state.ready=true;enabled=true;assert.equal(f.foundation.access.canCreateInActiveSketch(),true);assert.equal(calls,2);
 f.state.ready=false;fail=true;assert.throws(f.foundation.access.canCreateInActiveSketch,error=>error===marker);assert.equal(calls,3);assert.equal(f.state.scope.points[0],f.point);
 for(const mode of [undefined,null]){
  const explicit=fixture({geometryWorkspace:true,mode});assert.equal(explicit.foundation.isGeometryMode,mode);
  assert.throws(explicit.foundation.access.canCreateInActiveSketch,error=>error.name==='TypeError');
  for(const ownsClearing of [false,true]){const raw=fixture({ownsClearing,mode});assert.equal(Object.hasOwn(raw.foundation,'isGeometryMode'),false);assert.throws(raw.foundation.access.canCreateInActiveSketch,error=>error.name==='TypeError');}
 }
 assert.throws(()=>fixture({geometryWorkspace:true,beforeFoundation(_options,w){w.SketchCommand={...w.SketchCommand,createEditAccess(){throw marker;}};}}),error=>error===marker);
});

test('browser pointer frames stay cold and retain live bare API calls, zero frame IDs, coalescing and failure state', () => {
  'use strict';
  const f=fixture(),trace=[],frames=new Map(),marker=new Error('frame API');let failGet,failCall,requestId=0,ports,actual;
  const browser={get requestAnimationFrame(){trace.push('get-request');if(failGet==='request')throw marker;return function(callback){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,1);trace.push('request');if(failCall==='request')throw marker;frames.set(requestId,callback);return requestId;};},
    get cancelAnimationFrame(){trace.push('get-cancel');if(failGet==='cancel')throw marker;return function(id){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,1);trace.push(['cancel',id]);frames.delete(id);};}};
  const original=f.w.PointerMoveScheduler;f.w.PointerMoveScheduler={create(options){ports=options;return actual=original.create(options);}};
  const scheduler=f.sessions.createMoveSchedulerForBrowser({window:browser,profilePhase:(_name,work)=>work(),withGeometryReadCache:work=>work(),syncDimensionValueInput(){}});
  assert.equal(scheduler,actual);assert.deepEqual(trace,[]);assert.equal(ports.requestFrame.name,'requestFrame');assert.equal(ports.requestFrame.length,1);assert.equal(ports.cancelFrame.name,'cancelFrame');assert.equal(ports.cancelFrame.length,1);
  scheduler.resetStats();scheduler.schedule({offsetX:1});scheduler.schedule({offsetX:2});assert.equal(frames.size,1);assert.equal(scheduler.stats().coalescedMoves,1);
  assert.equal(scheduler.flush({discard:true}),false);assert.deepEqual(trace,['get-request','request','get-cancel',['cancel',0]]);assert.equal(frames.size,0);
  requestId=7;trace.length=0;scheduler.schedule({offsetX:3});assert.equal(frames.has(7),true);failGet='cancel';assert.throws(()=>scheduler.flush({discard:true}),error=>error===marker);
  assert.equal(scheduler.stats().frameScheduled,true);assert.equal(scheduler.stats().pendingMove,true);failGet=null;scheduler.flush({discard:true});assert.equal(frames.size,0);
  for(const mode of ['getter','call']){failGet=mode==='getter'?'request':null;failCall=mode==='call'?'request':null;assert.throws(()=>scheduler.schedule({offsetX:5}),error=>error===marker);
    assert.equal(scheduler.stats().pendingMove,true);assert.equal(scheduler.stats().frameScheduled,false);scheduler.flush({discard:true});}
  assert.equal(f.state.scope.points[0],f.point);
});

test('browser pointer frame setup retains explicit undefined or null callbacks without reading browser API defaults', () => {
  const f=fixture(),browser=new Proxy({},{get(){assert.fail('browser APIs must stay unread');}}),original=f.w.PointerMoveScheduler;let ports;
  f.w.PointerMoveScheduler={create(options){ports=options;return original.create(options);}};
  for(const value of [undefined,null]){const scheduler=f.sessions.createMoveSchedulerForBrowser({window:browser,requestFrame:value,cancelFrame:value});
    assert.equal(ports.requestFrame,value);assert.equal(ports.cancelFrame,value);assert.throws(()=>scheduler.schedule({offsetX:1}),error=>error.name==='TypeError');scheduler.flush({discard:true});}
});

test('scene-backed authoring sessions share hit preparation cold, preserve explicit preview hits and pass their own real session owners',()=>{
 for(const explicit of [false,true]){
  const f=fixture(),w=f.w,native=w.CanvasHitInteraction,preview=w.DrawingPreview,calls=[],seen=[];let prepared;
  w.CanvasHitInteraction={...native,prepareAuthoringSceneForWorkspace(options){assert.equal(this,w.CanvasHitInteraction);assert.equal(options.readServices,f.readServices);assert.equal(options.interaction,f.foundation);
    prepared=native.prepareAuthoringSceneForWorkspace(options);return Object.freeze({...prepared,forSessions(sessions){calls.push(sessions);return prepared.forSessions(sessions);}});}};
  w.DrawingPreview={...preview,create(options){seen.push(options);return preview.create(options);}};
  const noop=()=>{},authoringPreview=Object.freeze(Object.fromEntries(['snapForDrawing','linePreviewPoint','readCenterline','projectPointToCenterlineSupport','computeTrimPreview'].map(name=>[name,noop])));
  f.state.ready=false;f.events.length=0;let sessions;const supplied={};
  try{const options={...f.sessionOptions,authoringPreview};if(explicit)options.hits=supplied;else delete options.hits;
   sessions=f.foundation.createOperationSessionsWithSceneForAuthoring(options);
  }finally{w.DrawingPreview=preview;w.CanvasHitInteraction=native;f.state.ready=true;}
  assert.equal(seen[0].hits,explicit?supplied:prepared.previewHits);assert.equal(sessions.authoringHits,prepared.endpointHits);assert.ok(Object.isFrozen(sessions.authoringHits));
  assert.deepEqual(calls,[]);assert.deepEqual(f.events,[]);
  const first=sessions.prepareSceneWithAnnotations(),second=sessions.prepareSceneWithAnnotations();assert.deepEqual(calls,[sessions,sessions]);assert.notEqual(first,second);
  for(const [name,hit]of Object.entries(sessions.authoringHits))assert.throws(()=>hit(1,2),{name:'ReferenceError',message:`Cannot access '${name}' before initialization`});
  assert.equal(f.state.scope.points[0],f.point);
 }
});

test('scene-backed authoring preparation and preview failures keep prior pending publication and never construct later sessions',()=>{
 const f=fixture(),w=f.w,hit=w.CanvasHitInteraction,preview=w.DrawingPreview,pending=w.PendingCommandSession,marker=new Error('stage');let builds=0;
 const noop=()=>{},authoringPreview=Object.freeze(Object.fromEntries(['snapForDrawing','linePreviewPoint','readCenterline','projectPointToCenterlineSupport','computeTrimPreview'].map(name=>[name,noop])));
 w.PendingCommandSession={create(){builds++;return pending.create(...arguments);}};
 try{
  w.CanvasHitInteraction={...hit,prepareAuthoringSceneForWorkspace(){throw marker;}};assert.throws(()=>f.foundation.createOperationSessionsWithSceneForAuthoring({...f.sessionOptions,authoringPreview}),error=>error===marker);
  w.CanvasHitInteraction=hit;w.DrawingPreview={create(){throw marker;}};assert.throws(()=>f.foundation.createOperationSessionsWithSceneForAuthoring({...f.sessionOptions,authoringPreview}),error=>error===marker);
 }finally{w.CanvasHitInteraction=hit;w.DrawingPreview=preview;w.PendingCommandSession=pending;}
 assert.equal(builds,0);const command={type:'distance-value'};f.sessions.pending.replace(command);f.foundation.cancelPendingCommand('');assert.equal(f.sessions.pending.current,null);assert.equal(f.state.scope.points[0],f.point);
});

test('Canvas pointer workspace reuses the same actual drag entries, viewport and UI owner instead of competing input actors',()=>{
 const f=inputLifecycleFixture('pointer-workspace'),shared=f.creationPorts,entries=f.entries,viewport=f.source.viewport,updateUI=f.source.updateUI;
 assert.equal(shared.interaction,f.foundation);assert.equal(shared.readServices,f.readServices);assert.equal(shared.clearSelection,f.probe.ports.clearSelection);
 assert.equal(shared.viewport,viewport);assert.equal(shared.presentation,f.pointerOptions.presentation);assert.ok(Object.isFrozen(f.pointerWorkspace));
 assert.equal(f.pointerWorkspace.geometry,entries.geometry);assert.equal(f.pointerWorkspace.dragging,entries.dragging);assert.equal(f.pointerWorkspace.blockDragging,entries.blockDragging);
 for(const name of ['constraintInputFeature','dimensionDragging','geometryDragging','blockDragging','viewport','updateUI'])f.source[name]={foreign:true};
 const binding=f.assemble(),ports=f.probe.ports;assert.equal(f.cohort.binding,binding);
 assert.equal(ports.constraintInputFeature,entries.input);assert.equal(ports.dimensionDragging,entries.dragging);assert.equal(ports.beginDimensionDrag,entries.dragging.command.begin);
 assert.equal(ports.buildDragSession,entries.geometry.build);assert.equal(ports.geometryDrag,entries.geometry.command);assert.equal(ports.beginBlockDrag,entries.blockDragging.begin);
 assert.equal(ports.viewport,viewport);assert.equal(ports.updateUI,updateUI);assert.equal(f.modelScope.points[0],f.point);
});

test('Canvas pointer workspace construction and late binding failures preserve the previously published native input',()=>{
 const f=inputLifecycleFixture('pointer-workspace'),marker=new Error('pointer workspace'),first=f.assemble();f.trace.length=0;let reads=0,ports;
 const presentation={get updateUI(){reads++;throw marker;}};
 const failed={createPointerEntriesForWorkspace(){assert.equal(this,failed);throw marker;}};
 assert.throws(()=>f.sessions.createPointerWorkspaceForEditing(failed,{presentation,viewport:f.pointerOptions.viewport}),error=>error===marker);assert.equal(reads,0);assert.deepEqual(f.trace,[]);
 const preparation={createPointerEntriesForWorkspace(options){assert.equal(this,preparation);ports=options;return f.entries;}};
 const workspace=f.sessions.createPointerWorkspaceForEditing(preparation,{presentation,viewport:f.pointerOptions.viewport,interaction:{},readServices:{},clearSelection(){assert.fail('owner clearing must be shared');}});
 assert.equal(ports.interaction,f.foundation);assert.equal(ports.readServices,f.readServices);assert.equal(ports.clearSelection,f.probe.ports.clearSelection);assert.equal(reads,0);
 assert.throws(()=>workspace.createBoundInputForWorkspace({...f.source,commands:f.commands},()=>assert.fail('gesture must not be read'),f.bindingOptions),error=>error===marker);
 assert.equal(reads,1);assert.equal(f.cohort.binding,first);assert.deepEqual(f.trace,[]);f.move();assert.equal(f.trace.at(-1)[1],1);
 const independent=inputLifecycleFixture('pointer-workspace');assert.throws(independent.move,error=>error.name==='ReferenceError');assert.equal(f.modelScope.points[0],f.point);
});

test('Canvas package stages retain native interaction, Selection, pending session and input publication guards',()=>{
 const observations=[];
 for(const composed of [false,true]){
  const f=fixture({geometryWorkspace:true,canvasFeature:composed}),b=f.foundation,s=f.sessions;
  if(composed){assert.equal(f.canvasModel.interaction,b);assert.equal(f.canvasSessions.sessions,s);assert.ok(Object.isFrozen(f.canvasPrepared));
   for(const name of ['syncDimensionValueInput','hideDimensionValueInput'])assert.throws(f.canvasPrepared[name],{name:'ReferenceError',message:`Cannot access '${name}' before initialization`});
  }
  b.selection.set('points',[f.point]);b.lifecycle.setMode('line');s.preview.setPointer(f.point);s.pending.replace({type:'offset-value'});f.events.length=0;
  b.cancelPendingCommand('');assert.equal(s.pending.current,null);assert.equal(s.preview.pointer,null);assert.equal(b.selection.points[0],f.point);assert.equal(f.state.scope.points[0],f.point);
  observations.push(JSON.stringify({events:f.events,mode:b.lifecycle.readMode(),selected:b.selection.points.map(p=>p.id)}));
 }
 assert.equal(observations[1],observations[0]);
 const a=fixture({canvasFeature:true}),b=fixture({canvasFeature:true});a.sessions.pending.replace({type:'a'});assert.equal(b.sessions.pending.current,null);assert.notEqual(a.foundation,b.foundation);
});


test('Canvas Selection assembly keeps fixed-state reads and Offset editing scope live and distinct over the native owners',()=>{
 let fixedModel={constraints:[]},offsetModel={lines:[],arcs:[],constraints:[]},fixedReads=0,offsetReads=0;
 const editingScope={get current(){offsetReads++;return offsetModel;}};
 const f=fixture({canvasFeature:true,selectionAssembly:true,editingScope,readEditingScope:()=>{fixedReads++;return fixedModel;}}),assembled=f.selectionAssembly,g=f.w.GeometrySolver;
 assert.ok(Object.isFrozen(assembled));assert.equal(fixedReads,0);assert.equal(offsetReads,0);assert.equal(assembled.documentReset,f.presentation.documentReset);
 const a=f.point,b=new g.Point('P2',10,0),c=new g.Point('P3',20,0),first=new g.Line('L1',a,b),second=new g.Line('L2',b,c);first.sketchId=second.sketchId='S1';
 const fixed=new g.LineFixedConstraint(first);fixedModel={constraints:[fixed]};assert.equal(assembled.fixedState.findLineFixedConstraint(first),fixed);assert.equal(fixedReads,1);assert.equal(offsetReads,0);
 fixedModel={constraints:[]};assert.equal(assembled.fixedState.findLineFixedConstraint(first),undefined);assert.equal(fixedReads,2);
 offsetModel={lines:[first,second],arcs:[],constraints:[]};assert.equal(assembled.offset.add(first).ok,true);assert.equal(f.foundation.selection.lines[0],first);assert.equal(assembled.offset.add(second).ok,true);assert.equal(f.foundation.selection.lines[1],second);assert.ok(offsetReads>0);assert.equal(fixedReads,2);
 const selected=f.foundation.selection.lines;f.foundation.clearSelection();assert.equal(f.foundation.selection.lines.length,0);assert.equal(assembled.offset.entries[0].geometry,first);assert.equal(selected[0],first);
 assembled.offset.reset();assert.equal(assembled.offset.entries.length,0);assert.equal(offsetModel.lines[0],first);assert.equal(offsetModel.lines[1],second);
 const independent=fixture({canvasFeature:true,selectionAssembly:true,editingScope,readEditingScope:()=>fixedModel});assert.notEqual(independent.selectionAssembly.offset,assembled.offset);assert.equal(independent.selectionAssembly.offset.source,null);
});
