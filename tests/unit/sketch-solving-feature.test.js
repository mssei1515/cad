const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test');
function fixture(withSharedState=false,withWorkspace=false,buildFeature=null){
 const sandbox={window:{},structuredClone};vm.createContext(sandbox);
 const sources=vm.runInNewContext(fs.readFileSync('index.html','utf8').match(/const sources = (\[[\s\S]*?\]);/)[1]);
 for(const file of sources.filter(p=>p.startsWith('src/')))vm.runInContext(fs.readFileSync(file,'utf8'),sandbox,{filename:file});
 const events=[],state={ready:false,scope:{activeSketchId:'A',constraints:[]},editing:{id:'previous'},profiling:false,
  result:{success:true,errorNorm:0},failure:null,restoringOnDraw:false};
 const read=()=>{assert.equal(state.ready,true,'no state reads during construction');return state.scope;};
 const history={restoring:false},variable={prop:'x'},analysis={status:'ok'};
 const profiler={get active(){read();return state.profiling;},work:function(label,work){'use strict';assert.equal(this,undefined);events.push(['profile',label]);return work();}};
 const namespace={ensureParameterNamespace:scope=>{assert.equal(scope,read());},referenceDimensionValues:()=>new Map(),
  dimensionConstraintsInNamespace:scope=>scope.constraints,evaluateParameterNamespace:scope=>{assert.equal(scope,read());},parameterErrorText:error=>error.message};
 const solver={solveSubset(options){assert.equal(this,solver);read();events.push(['solve',options]);if(state.failure?.stage==='solve')throw state.failure.error;return state.result;}};
 const solveState=withSharedState?sandbox.window.SketchSolving.createState():undefined;
 const input={solveState,currentScope:read,solver,scopeQuery:{sketchSolveVariables:()=>[variable],
  sketchSolveConstraints:()=>read().constraints,sketchSolveLines:()=>[],localSolveContextFromSeeds:()=>({})},activeSketchId:()=>read().activeSketchId,
  elementSketchId:item=>item.sketchId,constraintSketchId:item=>item.sketchId,constraintGraphNodes:()=>new Set(),constraintIsOperational:()=>true,
  geometryInstanceBundles:()=>[],orderedSketches:()=>[{id:read().activeSketchId}],synchronizeSketchProjectionMetadata:id=>events.push(['sync',id]),
  refreshReferenceConstraintValidity:()=>events.push(['validity']),normalizeArcSweeps:()=>events.push(['normalize']),
  resultIsAccepted:result=>result.success&&result.errorNorm<=0.01,snapshotModelState:()=>({}),restoreModelState:()=>events.push(['restore']),acceptError:0.01,
  namespace,currentParameterNamespace:read,maxPasses:3,relativeTolerance:1e-8,applicationText:(_ja,en)=>{read();return en;},profiler,
  readEditingScope:()=>{read();return state.editing;},activateEditingScope:scope=>{events.push(['activate',scope]);state.scope=scope;state.editing=scope;},
  nextHatchIndex:()=>7,drawableSketchIds:definition=>{assert.equal(definition,state.scope);return [definition.activeSketchId];},
  refreshConstraintAnalysis:()=>{events.push(['analysis']);return analysis;},setSolveResultHint:(...args)=>events.push(['hint',...args]),
  updateUI:options=>events.push(['ui',options]),draw:()=>{events.push(['draw']);if(state.restoringOnDraw)history.restoring=true;if(state.failure?.stage==='draw')throw state.failure.error;},
  historyController:history,recordHistory:label=>events.push(['history',label])};
 const editingScope={solver,get current(){return input.readEditingScope();},activate(...args){assert.equal(this,editingScope);return input.activateEditingScope(...args);}};
 const analysisOwner={refresh(options){assert.equal(this,analysisOwner);state.analysisOptions=options;return input.refreshConstraintAnalysis(options);}};
 const ids={peek(kind){assert.equal(this,ids);assert.equal(kind,'hatch');read();return input.nextHatchIndex();}};
 const owners={documentWorkspace:{workspace:{current:read},parameters:namespace,documentIds:ids,
  sketches:{activeSketchId:input.activeSketchId,elementSketchId:input.elementSketchId,constraintSketchId:input.constraintSketchId,orderedSketches:input.orderedSketches}},
  scopeQuery:input.scopeQuery,references:{constraintGraphNodes:input.constraintGraphNodes},referenceState:{constraintIsOperational:input.constraintIsOperational,refreshReferenceConstraintValidity:input.refreshReferenceConstraintValidity},
  readServices:{reads:{geometryInstanceBundles:input.geometryInstanceBundles},catalog:{blockDefinitionDrawableSketchIds:input.drawableSketchIds}},
  projectionEditing:{synchronizeSketchProjectionMetadata:input.synchronizeSketchProjectionMetadata},geometry:{normalizeArcSweeps:input.normalizeArcSweeps},checkpoint:{captureValues:input.snapshotModelState,restoreValues:input.restoreModelState},
  editingScope,analysis:analysisOwner,presentation:{settings:{applicationText:input.applicationText},profiler,setSolveResultHint:input.setSolveResultHint,updateUI:input.updateUI,draw:input.draw},
  historyController:history,recordHistory:input.recordHistory,resultIsAccepted:input.resultIsAccepted,acceptError:input.acceptError,solveState,maxPasses:input.maxPasses,relativeTolerance:input.relativeTolerance};
 const api=buildFeature?buildFeature({w:sandbox.window,owners,input,state,events,read,solver}):withWorkspace?sandbox.window.SketchSolvingFeature.createForWorkspace(owners):sandbox.window.SketchSolvingFeature.create(input);
 assert.deepEqual(events,[]);assert.equal(Object.isFrozen(api),true);state.ready=true;
 return {api,state,events,history,analysis,variable,solveState,owners};
}

test('solving feature shares actual solve state through parameters and refresh, with live mode, profiling and ordered feedback',()=>{
 const f=fixture(),{api,state,events}=f;
 assert.equal(api.refresh.run('edit'),state.result);const hint=events.find(e=>e[0]==='hint');
 assert.equal(hint[2].result,state.result);assert.equal(hint[3],f.analysis);assert.equal(api.solving.sketchSolveState('A').result,state.result);
 assert.equal(events.find(e=>e[0]==='solve')[1].variables[0],f.variable);assert.equal(events.some(e=>e[0]==='profile'),false);
 assert.deepEqual(events.slice(-5).map(e=>e[0]),['analysis','hint','ui','draw','history']);assert.equal(events.at(-1)[1],'edit');
 state.scope={activeSketchId:'B',constraints:[]};state.profiling=true;events.length=0;
 api.refresh.run('next');assert.equal(events.find(e=>e[0]==='sync')[1],'B');assert.equal(api.solving.sketchSolveState('B').result,state.result);
 assert.deepEqual(events.filter(e=>e[0]==='profile').map(e=>e[1]),['parameters','dependencies']);
});

function contextFixture(composed, failureAt=null, configure=null) {
 const probe={order:[],error:new Error(failureAt || 'failure')};
 const f=fixture(true,true,({w,owners,input,state,events,read,solver})=>{
  const empty=()=>({activeSketchId:'A',sketches:[{id:'A'}],points:[],lines:[],circles:[],arcs:[],splines:[],constraints:[],blockInstances:[],geometryInstances:[]});
  state.scope=empty();state.virtual=empty();
  const point=new w.GeometrySolver.Point('virtual',1,2);point.sketchId='A';state.virtual.points.push(point);
  state.extra={object:{sketchId:'A',value:3},prop:'value'};
  const annotationDrag={scope:()=>{read();return state.virtual;},additionalVariables:()=>{read();return [state.extra];}};
  Object.assign(owners.documentWorkspace.sketches,{membershipQuery:()=>{read();return {activeSketchId:'A',elementSketchId:input.elementSketchId};},
   descendantSketchIds:()=>[],isEditableSketchElement:()=>true,isRootSketch:()=>false,isReferenceSourceSketchId:()=>true});
  const reads={resolveGeometryRef:ref=>ref.target};for(const name of ['Points','Lines','Circles','Arcs','Splines'])reads['allGeometry'+name]=()=>{read();return state.virtual[name.toLowerCase()];};
  Object.assign(owners.readServices,{reads:{...reads,geometryInstanceBundles:()=>[],blockProjectionBundles:()=>[]},instances:{geometryInstanceSourcePoints:()=>[]},geometryAppearance:{isVisibleSketchElement:()=>true}});
  owners.references.geometryInstanceDependencyRefs=item=>item.refs||[];
  solver.analyzeConstraintState=function(options){assert.equal(this,solver);read();events.push(['analyze',options]);return {stable:true,variableFreedom:new Map(),variableIndex:new Map(),nullspaceBasis:[],variables:options.variables};};
  solver.constraintRedundancyState=function(){assert.equal(this,solver);read();return {stable:true,byConstraint:new Map()};};
  const originalQuery=w.SolveScopeQuery,originalAnalysis=w.ConstraintAnalysis;
  w.SolveScopeQuery={...originalQuery,create(options){probe.order.push('query');probe.queryPorts=options;if(failureAt==='query')throw probe.error;return probe.query=originalQuery.create(options);}};
  w.ConstraintAnalysis={...originalAnalysis,createWithRedundancy(options){probe.order.push('analysis');probe.analysisPorts=options;if(failureAt==='analysis')throw probe.error;return probe.parts=originalAnalysis.createWithRedundancy(options);}};
  let context;try {
   const contextInput={documentWorkspace:owners.documentWorkspace,readServices:owners.readServices,references:owners.references,referenceState:owners.referenceState,
    annotationDrag,solver,pointUsage:{isExplicitPoint:()=>true},presentation:owners.presentation,solveState:owners.solveState,minimumLength:0.001,acceptError:owners.acceptError};
   probe.contextInput=contextInput;
   configure?.({w,owners,input,state,read,probe,contextInput});
   if(composed==='prepared'||composed==='reference-prepared') {
    const prepared=composed==='reference-prepared'
     ?w.SketchSolvingFeature.prepareWithReferencesForWorkspace(contextInput)
     :w.SketchSolvingFeature.prepareForWorkspace(contextInput);probe.preparation=prepared;
    if(composed==='reference-prepared')owners.referenceState=prepared.referenceState;
    assert.throws(()=>prepared.solveAndRefresh(),e=>e.name==='ReferenceError'&&e.message==="Cannot access 'solveRefreshCommand' before initialization");
    owners.solveState=prepared.solveState;
    context=prepared.createContextForWorkspace(contextInput);
   }
   else if(composed)context=w.SketchSolvingFeature.createContextForWorkspace(contextInput);
   else {
    const scopeQuery=w.SolveScopeQuery.create({currentScope:annotationDrag.scope,additionalVariables:annotationDrag.additionalVariables,geometryReads:owners.readServices.reads,
     activeSketchId:input.activeSketchId,elementSketchId:input.elementSketchId,constraintSketchId:input.constraintSketchId,isVisibleSketchElement:owners.readServices.geometryAppearance.isVisibleSketchElement,
     constraintIsOperational:input.constraintIsOperational,constraintGraphNodes:c=>c.annotationGeometryNodes||input.constraintGraphNodes(c),geometryInstanceDependencyRefs:owners.references.geometryInstanceDependencyRefs,minimumLength:0.001});
    const {analysis,redundancy}=w.ConstraintAnalysis.createWithRedundancy({currentScope:input.currentScope,solver,scopeQuery,sketchContext:owners.documentWorkspace.sketches,readServices:owners.readServices,
     constraintIsOperational:input.constraintIsOperational,refreshReferenceConstraintValidity:input.refreshReferenceConstraintValidity,sketchHasSolveError:owners.solveState.hasError,isExplicitPoint:contextInput.pointUsage.isExplicitPoint,
     minimumLength:0.001,acceptError:owners.acceptError,profileAnalysis:work=>input.profiler.active?input.profiler.work.call(undefined,'analysis',work):work()});
    context={scopeQuery,analysis,redundancy,createSolving:late=>w.SketchSolvingFeature.createForWorkspace({...owners,...late,scopeQuery,analysis})};
   }
  } finally {w.SolveScopeQuery=originalQuery;w.ConstraintAnalysis=originalAnalysis;}
  probe.context=context;probe.owners=owners;probe.point=point;probe.earlySolver=solver;probe.window=w;
  const lateSolver={solveSubset(options){read();assert.equal(this,lateSolver);events.push(['late-solve',options]);if(state.failure)throw state.failure.error;return state.result;}};
  Object.defineProperty(owners.editingScope,'solver',{get(){probe.order.push('late-solver');return lateSolver;}});
  assert.deepEqual(probe.order,['query','analysis']);
  const api=context.createSolving({projectionEditing:owners.projectionEditing,geometry:owners.geometry,checkpoint:owners.checkpoint,editingScope:owners.editingScope,
   historyController:owners.historyController,recordHistory:owners.recordHistory,resultIsAccepted:owners.resultIsAccepted,maxPasses:owners.maxPasses,relativeTolerance:owners.relativeTolerance});
  assert.deepEqual(probe.order,['query','analysis','late-solver']);return api;
 });return {...f,probe};
}

test('solving context keeps actual query and analysis owners cold, with virtual annotation scope distinct from Workspace scope and late solver',()=>{
 for(const composed of [false,true]){
  const f=contextFixture(composed),{context,queryPorts,analysisPorts,point}=f.probe;
  assert.equal(context.scopeQuery,f.probe.query);assert.equal(context.analysis,f.probe.parts.analysis);assert.equal(context.redundancy,f.probe.parts.redundancy);
  assert.notEqual(queryPorts.currentScope,analysisPorts.currentScope);assert.equal(analysisPorts.solver,f.probe.earlySolver);
  const variables=context.scopeQuery.sketchSolveVariables('A');assert.ok(variables.some(v=>v.object===point));assert.ok(variables.includes(f.state.extra));
  const nodes=[point];assert.equal(queryPorts.constraintGraphNodes({annotationGeometryNodes:nodes}),nodes);
  f.api.refresh.run('edit');assert.ok(f.events.some(e=>e[0]==='late-solve'));assert.ok(f.events.some(e=>e[0]==='analyze'));
  assert.equal(f.solveState.sketchSolveState('A').result,f.state.result);assert.equal(f.events.at(-1)[0],'history');
  if(composed)assert.equal(Object.isFrozen(context),true);
 }
});

function collapseContextFixture(){
 const f=contextFixture('prepared',null,({w,owners,state,probe})=>{
  const a=new w.GeometrySolver.Point('collapse-start',0,0),b=new w.GeometrySolver.Point('collapse-end',0.001,0),line=new w.GeometrySolver.Line('collapse-line',a,b);
  for(const item of [a,b,line])item.sketchId='A';
  const constraint=Object.assign(Object.create(w.GeometrySolver.HorizontalConstraint.prototype),{sketchId:'A',nodes:[a,b],annotationGeometryNodes:[state.virtual.points[0]]});
  state.virtual.points.push(a,b);state.virtual.lines.push(line);state.virtual.constraints.push(constraint);
  probe.graphCalls=[];probe.collapseInputs=[];probe.collapseResults=[];probe.collapseFailure=new Error('collapse failure');
  const rawGraph=function(item){'use strict';assert.equal(this,undefined);probe.graphCalls.push(item);if(probe.failGraph)throw probe.collapseFailure;return item.nodes;};
  owners.references.constraintGraphNodes=rawGraph;
  Object.assign(probe,{a,b,line,constraint,rawGraph,nativeCollapse:w.LineCollapseQuery});w.LineCollapseQuery=undefined;
 });
 const {probe}=f,w=probe.window;
 w.LineCollapseQuery={create:function(options){assert.equal(this,w.LineCollapseQuery);assert.equal(arguments.length,1);probe.collapseInputs.push(options);
  if(probe.failBuild)throw probe.collapseFailure;const actual=Reflect.apply(probe.nativeCollapse.create,this,[options]);probe.collapseResults.push(actual);return actual;}};
 return f;
}

test('solving context creates a cold native collapse query using raw seeds, the shared virtual scope and the existing minimum length',()=>{
 const f=collapseContextFixture(),p=f.probe;assert.deepEqual(p.collapseInputs,[]);assert.deepEqual(p.graphCalls,[]);
 const query=p.context.createLineCollapseQuery();assert.equal(query,p.collapseResults[0]);assert.equal(Object.isFrozen(query),true);
 const options=p.collapseInputs[0];assert.deepEqual(Object.keys(options),['connectedComponentFromSeeds','constraintGraphNodes','localSolveLines','minLineLength']);
 assert.equal(options.connectedComponentFromSeeds,p.context.scopeQuery.connectedComponentFromSeeds);assert.equal(options.localSolveLines,p.context.scopeQuery.localSolveLines);
 assert.equal(options.constraintGraphNodes,p.rawGraph);assert.notEqual(options.constraintGraphNodes,p.queryPorts.constraintGraphNodes);assert.equal(options.minLineLength,0.001);
 const snapshot=Object.freeze({points:Object.freeze([Object.freeze({point:p.a,x:0,y:0}),Object.freeze({point:p.b,x:10,y:0})])});
 const found=query.find(p.constraint,snapshot,'A');assert.equal(found.line,p.line);assert.equal(found.before,10);assert.equal(found.after,0.001);
 assert.equal(p.b.x,0.001);assert.equal(snapshot.points[1].x,10);assert.equal(f.state.scope.lines.length,0);
 assert.equal(query.find(p.constraint,snapshot,'B'),null);
 const current=f.state.virtual;f.state.virtual={...current,lines:[]};assert.equal(query.find(p.constraint,snapshot,'A'),null);f.state.virtual=current;
 const longSnapshot={points:[{point:p.a,x:0,y:0},{point:p.b,x:1000,y:0}]};p.b.x=0.006;assert.equal(query.find(p.constraint,longSnapshot,'A'),null);
 p.b.x=0.005;assert.equal(query.find(p.constraint,longSnapshot,'A').line,p.line);
});

test('collapse query construction and later graph failures retain original errors without replacing existing queries or reading unrelated constraints',()=>{
 const f=collapseContextFixture(),p=f.probe,first=p.context.createLineCollapseQuery();
 p.failBuild=true;assert.throws(()=>p.context.createLineCollapseQuery(),error=>error===p.collapseFailure);
 p.failBuild=false;const second=p.context.createLineCollapseQuery();assert.notEqual(first,second);assert.equal(second,p.collapseResults.at(-1));
 const snapshot={points:[{point:p.a,x:0,y:0},{point:p.b,x:10,y:0}]};assert.equal(first.find(p.constraint,snapshot,'A').line,p.line);
 const before=p.graphCalls.length;p.failGraph=true;assert.equal(second.find({},snapshot,'A'),null);assert.equal(p.graphCalls.length,before);
 assert.throws(()=>second.find(p.constraint,snapshot,'A'),error=>error===p.collapseFailure);
 assert.equal(p.b.x,0.001);assert.equal(snapshot.points[1].x,10);assert.deepEqual(f.events,[]);
});

test('solving context preserves live profiling, failed result diagnostics and exception boundaries',()=>{
 for(const composed of [false,true]){
  const f=contextFixture(composed);f.state.profiling=true;f.api.refresh.run('edit');assert.ok(f.events.some(e=>e[0]==='profile'&&e[1]==='analysis'));
  f.events.length=0;f.state.result={success:false,errorNorm:2};f.api.refresh.run('failed');assert.equal(f.solveState.hasError('A'),true);assert.equal(f.events.some(e=>e[0]==='history'),false);
  const error=new Error('late solver failed');f.state.failure={error};f.events.length=0;assert.throws(()=>f.api.refresh.run('exception'),e=>e===error);assert.equal(f.events.some(e=>e[0]==='draw'||e[0]==='history'),false);
  for(const stage of ['query','analysis'])assert.throws(()=>contextFixture(composed,stage),e=>e.message===stage);
 }
});

test('solving feature retains failed-solve feedback and skips history, while draw exceptions keep identity and partial state',()=>{
 const f=fixture(),{api,state,events}=f;state.result={success:false,errorNorm:2};
 assert.equal(api.refresh.run('failed'),state.result);assert.equal(api.solving.sketchSolveState('A').status,'error');
 assert.deepEqual(events.slice(-4).map(e=>e[0]),['analysis','hint','ui','draw']);assert.equal(events.some(e=>e[0]==='history'),false);
 state.result={success:true,errorNorm:0};const marker=new Error('draw failed');state.failure={stage:'draw',error:marker};events.length=0;
 assert.throws(()=>api.refresh.run('throw'),error=>error===marker);assert.equal(api.solving.sketchSolveState('A').result,state.result);
 assert.equal(events.at(-1)[0],'draw');assert.equal(events.some(e=>e[0]==='history'),false);
 state.failure=null;state.restoringOnDraw=true;events.length=0;api.refresh.run('restoring');assert.equal(events.some(e=>e[0]==='history'),false);
});

test('stored-definition stabilization uses the editing scope and always restores it, without application feedback or history',()=>{
 const f=fixture(),{api,state,events}=f,previous={activeSketchId:'previous',constraints:[]},definition={activeSketchId:'D',constraints:[],nextHatchIndex:2};
 state.editing=previous;assert.notEqual(state.scope,previous);const result=api.storedDefinitions.stabilize(definition);
 assert.equal(result.success,true);assert.equal(result.result,state.result);assert.equal(state.scope,previous);assert.equal(state.editing,previous);assert.equal(definition.nextHatchIndex,7);
 assert.equal(events[0][1],definition);assert.equal(events.at(-1)[1],previous);assert.equal(events.some(e=>['analysis','hint','ui','draw','history'].includes(e[0])),false);
 const marker=new Error('solver failed');state.failure={stage:'solve',error:marker};events.length=0;definition.nextHatchIndex=9;
 assert.throws(()=>api.storedDefinitions.stabilize(definition),error=>error===marker);assert.equal(state.editing,previous);assert.equal(definition.nextHatchIndex,9);
 assert.equal(events.at(-1)[1],previous);
});

test('solving feature connects the same explicit result owner to parameter stabilization, refresh and model reset',()=>{
 const f=fixture(true),{api,state,solveState}=f;assert.equal(solveState.sketchSolveState('A'),null);
 solveState.setSketchSolveError('A',{errorNorm:2});assert.equal(api.solving.sketchSolveState('A'),solveState.sketchSolveState('A'));
 api.parameters.stabilize();assert.equal(solveState.hasError('A'),false);assert.equal(solveState.sketchSolveState('A').result,state.result);
 state.result={success:false,errorNorm:1};api.refresh.run('failed');assert.equal(solveState.hasError('A'),true);assert.equal(solveState.sketchSolveState('A').result,state.result);
 api.solving.clearAll();assert.equal(solveState.sketchSolveState('A'),null);
});

test('Workspace solving composition matches raw owners through live scope, profiling, feedback and shared result state',()=>{
 const results=[];for(const composed of [false,true]){
  const f=fixture(true,composed);assert.equal(f.solveState.sketchSolveState('A'),null);f.api.refresh.run('edit');
  assert.equal(f.solveState.sketchSolveState('A').result,f.state.result);assert.equal(f.events.find(e=>e[0]==='hint')[3],f.analysis);
  f.state.scope={activeSketchId:'B',constraints:[]};f.state.profiling=true;f.events.length=0;f.api.refresh.run('other');
  assert.equal(f.solveState.sketchSolveState('B').result,f.state.result);assert.equal(f.events.find(e=>e[0]==='solve')[1].variables[0],f.variable);
  if(composed)assert.deepEqual(Object.keys(f.state.analysisOptions),[]);
  results.push(JSON.stringify({events:f.events,a:f.solveState.sketchSolveState('A'),b:f.solveState.sketchSolveState('B')}));
 }assert.equal(results[1],results[0]);
});

test('Workspace solving composition restores the distinct editing scope for stored definitions on success and failure',()=>{
 const results=[];for(const composed of [false,true]){
  const f=fixture(true,composed),previous={activeSketchId:'previous',constraints:[]},definition={activeSketchId:'D',constraints:[],nextHatchIndex:2};
  f.state.editing=previous;assert.notEqual(f.state.scope,previous);f.api.storedDefinitions.stabilize(definition);
  assert.equal(f.state.scope,previous);assert.equal(f.state.editing,previous);assert.equal(definition.nextHatchIndex,7);
  const marker=new Error('definition solve failed');f.state.failure={stage:'solve',error:marker};definition.nextHatchIndex=9;f.events.length=0;
  assert.throws(()=>f.api.storedDefinitions.stabilize(definition),error=>error===marker);assert.equal(f.state.editing,previous);assert.equal(definition.nextHatchIndex,9);
  assert.equal(f.events.some(e=>['analysis','ui','draw','history'].includes(e[0])),false);results.push(JSON.stringify({events:f.events,scope:f.state.scope,definition}));
 }assert.equal(results[1],results[0]);
});

test('Workspace solving composition retains failed result state, draw exception and history suppression during restore',()=>{
 const results=[];for(const composed of [false,true]){
  const f=fixture(true,composed);f.state.result={success:false,errorNorm:2};f.api.refresh.run('failed');assert.equal(f.solveState.hasError('A'),true);assert.equal(f.events.some(e=>e[0]==='history'),false);
  f.state.result={success:true,errorNorm:0};const marker=new Error('draw failed');f.state.failure={stage:'draw',error:marker};f.events.length=0;
  assert.throws(()=>f.api.refresh.run('draw'),error=>error===marker);assert.equal(f.solveState.sketchSolveState('A').result,f.state.result);assert.equal(f.events.at(-1)[0],'draw');assert.equal(f.events.some(e=>e[0]==='history'),false);
  f.state.failure=null;f.state.restoringOnDraw=true;f.events.length=0;f.api.refresh.run('restoring');assert.equal(f.history.restoring,true);assert.equal(f.events.some(e=>e[0]==='history'),false);
  results.push(JSON.stringify({events:f.events,result:f.solveState.sketchSolveState('A')}));
 }assert.equal(results[1],results[0]);
});

test('prepared solving shares its real state through cold context and solving phases, preserving refresh defaults, live scope and failure recovery',()=>{
 const run=kind=>{
  const f=contextFixture(kind),run=f.probe.preparation?.solveAndRefresh||((...args)=>f.api.refresh.run(...args)),state=f.owners.solveState;
  assert.equal(f.probe.analysisPorts.sketchHasSolveError,state.hasError);
  assert.equal(run(),f.state.result);assert.equal(state.sketchSolveState('A').result,f.state.result);
  f.state.profiling=true;f.state.result={success:false,errorNorm:2};assert.equal(run('failed','A'),f.state.result);assert.equal(state.hasError('A'),true);
  f.state.result={success:true,errorNorm:0};f.history.restoring=true;assert.equal(run('restoring'),f.state.result);f.history.restoring=false;
  const marker=new Error('late solver failure');f.state.failure={error:marker};assert.throws(()=>run('exception'),e=>e===marker);
  return JSON.parse(JSON.stringify({events:f.events,solveState:state.sketchSolveState('A')}));
 };
 assert.deepEqual(run('prepared'),run(true));
});

test('prepared solving publishes only completed construction and retains previous refresh through context and solving failures',()=>{
 const f=contextFixture('prepared'),w=f.probe.window,p=f.probe.preparation,marker=new Error('build failed'),state=p.solveState;
 for(const [namespace,method,build]of [['SolveScopeQuery','create',()=>p.createContextForWorkspace(f.probe.contextInput)],
   ['ConstraintAnalysis','createWithRedundancy',()=>p.createContextForWorkspace(f.probe.contextInput)],
   ['SolveRefreshCommand','create',()=>f.probe.context.createSolving(f.owners)]]){
  const original=w[namespace];w[namespace]={...original,[method](){throw marker;}};f.events.length=0;
  try{assert.throws(build,e=>e===marker);}finally{w[namespace]=original;}
  assert.deepEqual(f.events,[]);assert.equal(p.solveState,state);assert.equal(p.solveAndRefresh('retained'),f.state.result);
 }
 const fresh=w.SketchSolvingFeature.prepareForWorkspace(f.probe.contextInput),context=fresh.createContextForWorkspace(f.probe.contextInput),original=w.SolveRefreshCommand;
 w.SolveRefreshCommand={create(){throw marker;}};
 try{assert.throws(()=>context.createSolving(f.owners),e=>e===marker);}finally{w.SolveRefreshCommand=original;}
 assert.throws(()=>fresh.solveAndRefresh(),e=>e.name==='ReferenceError'&&e.message==="Cannot access 'solveRefreshCommand' before initialization");
});

test('prepared refresh forwards all arguments to the completed command with its receiver, result and original exception',()=>{
 const f=contextFixture('prepared'),w=f.probe.window,p=f.probe.preparation,original=w.SolveRefreshCommand,calls=[],result={},marker=new Error('refresh failed');let fail=false;
 const refresh={run(...args){assert.equal(this,refresh);calls.push(args);if(fail)throw marker;return result;}};
 w.SolveRefreshCommand={create:()=>refresh};
 try{const api=f.probe.context.createSolving(f.owners);assert.equal(api.refresh,refresh);}finally{w.SolveRefreshCommand=original;}
 const run=p.solveAndRefresh;assert.equal(run(undefined,null,'extra'),result);assert.deepEqual(calls,[[undefined,null,'extra']]);
 fail=true;assert.throws(()=>run('next'),e=>e===marker);assert.deepEqual(calls[1],['next']);
});

test('reference-aware solving preparation stays cold and owns independent live reference diagnostics and solve results',()=>{
 const f=contextFixture('prepared'),w=f.probe.window;let ready=false,current={constraints:[]};
 const read=()=>{assert.equal(ready,true);return current;};
 const options={...f.probe.contextInput,documentWorkspace:{workspace:{current:read},sketches:{
  constraintSketchId:c=>c.sketchId,isReferenceSourceSketchId:(source,target)=>source!==target}}};
 const first=w.SketchSolvingFeature.prepareWithReferencesForWorkspace(options);
 const second=w.SketchSolvingFeature.prepareWithReferencesForWorkspace(options);
 assert.ok(Object.isFrozen(first));assert.notEqual(first.referenceState,second.referenceState);assert.notEqual(first.solveState,second.solveState);
 assert.throws(first.solveAndRefresh,e=>e.name==='ReferenceError'&&e.message==="Cannot access 'solveRefreshCommand' before initialization");
 ready=true;const a={reference:true,sketchId:'A',referenceSketchId:'B'},b={reference:true,sketchId:'B',referenceSketchId:'A'};
 current={constraints:[a,b]};first.referenceState.refreshReferenceConstraintValidity();
 assert.equal(first.referenceState.constraintIsOperational(a),true);assert.equal(first.referenceState.referenceConstraintErrorInfo(b),'循環参照');
 assert.equal(second.referenceState.constraintIsOperational(b),true);assert.equal(second.referenceState.errorCount,0);
 first.solveState.setSketchSolveError('A',{errorNorm:1});assert.equal(second.solveState.hasError('A'),false);
 current={constraints:[]};first.referenceState.refreshReferenceConstraintValidity();assert.equal(first.referenceState.errorCount,0);
 assert.equal(first.solveState.hasError('A'),true);
});

test('reference-aware preparation shares the actual reference owner through query, analysis and completed solving',()=>{
 const f=contextFixture('reference-prepared'),p=f.probe.preparation,reference=p.referenceState;
 assert.equal(f.probe.queryPorts.constraintIsOperational,reference.constraintIsOperational);
 assert.equal(f.probe.analysisPorts.constraintIsOperational,reference.constraintIsOperational);
 assert.equal(f.probe.analysisPorts.refreshReferenceConstraintValidity,reference.refreshReferenceConstraintValidity);
 assert.equal(f.probe.analysisPorts.sketchHasSolveError,p.solveState.hasError);
 const invalid={reference:true,referenceSketchId:'A',sketchId:'A',enabled:true};f.state.scope.constraints=[invalid];
 reference.refreshReferenceConstraintValidity();assert.equal(reference.constraintIsOperational(invalid),false);
 f.state.scope.constraints=[];assert.equal(p.solveAndRefresh('same owner'),f.state.result);
 assert.equal(reference.errorCount,0);assert.equal(p.solveState.sketchSolveState('A').result,f.state.result);
 assert.equal(f.probe.preparation.referenceState,reference);
});

test('reference-aware preparation preserves original construction failures and creates no solve state after reference failure',()=>{
 const f=contextFixture('prepared'),w=f.probe.window,referenceFactory=w.ReferenceConstraintState,solving=w.SketchSolving;
 const marker=new Error('construction failed'),order=[];let failReference=true;
 w.ReferenceConstraintState={create(options){order.push('references');if(failReference)throw marker;return referenceFactory.create(options);}};
 w.SketchSolving={...solving,createState(){order.push('results');throw marker;}};
 try{
  assert.throws(()=>w.SketchSolvingFeature.prepareWithReferencesForWorkspace(f.probe.contextInput),e=>e===marker);
  assert.deepEqual(order,['references']);failReference=false;
  assert.throws(()=>w.SketchSolvingFeature.prepareWithReferencesForWorkspace(f.probe.contextInput),e=>e===marker);
  assert.deepEqual(order,['references','references','results']);
 }finally{w.ReferenceConstraintState=referenceFactory;w.SketchSolving=solving;}
});

function annotationContextFixture(owned) {
 const f=contextFixture('prepared'),w=f.probe.window,p=f.probe.preparation,events=[],geometryDrag={
  build(kind,point,pointer){assert.equal(kind,'point');assert.equal(point,auxiliary);events.push('plan');return plan={pointer};},
  begin(event,value){assert.equal(value,plan);events.push('begin');return true;}};
 const auxiliary=new w.GeometrySolver.Point('annotation-point',20,30);auxiliary.sketchId='A';
 const extra={object:{sketchId:'A',value:7},prop:'value'},geometry={valid:true,point:auxiliary,variables:[{}, {},extra],constraints:[]};
 let plan,drag,ports,context;
 w.AnnotationAnchorConstraints={...w.AnnotationAnchorConstraints,createDragGeometry(){return geometry;}};
 function createAnnotationDrag(options){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,1);ports=options;
  assert.equal(options.buildPlan,geometryDrag.build);assert.equal(options.beginGeometryDrag,geometryDrag.begin);
  return drag=w.AnnotationDrag.createConstrained({...options,currentScope:f.owners.documentWorkspace.workspace.current,
   placementAnchor:item=>item.anchor,resolveGeometryRef:f.owners.readServices.reads.resolveGeometryRef,
   leaderDisplay:()=>({shelfScale:2}),leaderAnchor:()=>null,applicationText:(_ja,en)=>en,
   setHint:()=>events.push('hint'),updateUI:()=>events.push('ui'),draw:()=>events.push('draw')});}
 f.state.ready=false;
 if(owned)context=p.createContextWithAnnotationDrag({createAnnotationDrag,geometryDrag,minimumLength:0.001,acceptError:f.owners.acceptError});
 else {const annotationDrag=createAnnotationDrag({buildPlan:geometryDrag.build,beginGeometryDrag:geometryDrag.begin,invalidateAnalysis:()=>constraintAnalysis.invalidate()});
  context=p.createContextForWorkspace({...f.probe.contextInput,annotationDrag});}
 const constraintAnalysis=context.analysis;
 assert.deepEqual(events,[]);assert.deepEqual(f.events,[]);f.state.ready=true;
 return {...f,w,p,events,auxiliary,extra,geometryDrag,drag,ports,context,get plan(){return plan;}};
}

test('annotation solving context preserves the actual drag lifecycle, auxiliary variables, live Workspace and unchanged model identities',()=>{
 const observations=[];
 for(const owned of [false,true]){
  const f=annotationContextFixture(owned),{context,drag,auxiliary,extra}=f,original=f.state.scope;
  if(owned){assert.equal(context.annotationDrag,drag);assert.ok(Object.isFrozen(context));}
  assert.equal(drag.scope(),original);assert.equal(drag.additionalVariables().length,0);
  const annotation={type:'text',anchor:{x:1,y:2},anchorConstraints:[{type:'coincident'}]};
  assert.equal(drag.begin({pointerId:1},annotation,{x:5,y:6}),true);
  assert.equal(drag.scope().points.at(-1),auxiliary);assert.equal(original.points.includes(auxiliary),false);
  const variables=context.scopeQuery.sketchSolveVariables('A');assert.ok(variables.some(v=>v.object===auxiliary));assert.ok(variables.includes(extra));
  auxiliary.x=44;auxiliary.y=55;f.plan.syncAnnotation();assert.equal(annotation.x,44);assert.equal(annotation.y,55);
  const next={...original,points:[],constraints:[]};f.state.scope=next;assert.equal(drag.scope().points.at(-1),auxiliary);
  f.events.length=0;f.plan.onEnd();assert.deepEqual(f.events,['ui','draw']);
  assert.equal(drag.scope(),next);assert.equal(drag.additionalVariables().length,0);
  assert.equal(context.scopeQuery.sketchSolveVariables('A').some(v=>v.object===auxiliary||v===extra),false);
  assert.equal(original.points.includes(auxiliary),false);
  observations.push(JSON.stringify({events:f.events,annotation,scopePoints:next.points.length}));
 }
 assert.equal(observations[1],observations[0]);
});

test('annotation context publishes only completed analysis and preserves actor calls, construction failures and independent invalidation ports',()=>{
 const f=contextFixture('prepared'),w=f.probe.window,p=f.probe.preparation,rawQuery=w.SolveScopeQuery,rawAnalysis=w.ConstraintAnalysis;
 const events=[],captures=[],marker={},failure=new Error('annotation context');let failAt=null,methodFailure=false,bad=false,badValue;
 const geometryDrag={build(){},begin(){}};
 function unready(port){assert.throws(()=>port(),{name:'ReferenceError',message:"Cannot access 'constraintAnalysis' before initialization"});}
 function createAnnotationDrag(options){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,1);events.push('annotation');
  assert.deepEqual(Object.keys(options),['buildPlan','beginGeometryDrag','invalidateAnalysis']);
  assert.equal(options.buildPlan,geometryDrag.build);assert.equal(options.beginGeometryDrag,geometryDrag.begin);
  captures.push(options);unready(options.invalidateAnalysis);if(failAt==='annotation')throw failure;return f.probe.contextInput.annotationDrag;}
 w.SolveScopeQuery={...rawQuery,create(options){events.push('query');unready(captures.at(-1).invalidateAnalysis);if(failAt==='query')throw failure;return rawQuery.create(options);}};
 let reads=0,calls=0;
 w.ConstraintAnalysis={...rawAnalysis,createWithRedundancy(options){events.push('analysis');unready(captures.at(-1).invalidateAnalysis);if(failAt==='analysis')throw failure;
  const parts=rawAnalysis.createWithRedundancy(options);let analysis;
  analysis=Object.freeze({...parts.analysis,get invalidate(){reads++;return function(){'use strict';assert.equal(this,analysis);assert.equal(arguments.length,0);calls++;if(methodFailure)throw failure;return marker;};}});
  return Object.freeze({...parts,analysis:bad?badValue:analysis});}};
 const build=()=>p.createContextWithAnnotationDrag({createAnnotationDrag,geometryDrag,minimumLength:0.001,acceptError:f.owners.acceptError});
 try{
  f.state.ready=false;const first=build(),port=captures[0].invalidateAnalysis;
  assert.deepEqual(events,['annotation','query','analysis']);assert.equal(reads,0);assert.equal(first.annotationDrag,f.probe.contextInput.annotationDrag);
  assert.equal(port('ignored'),marker);assert.equal(reads,1);assert.equal(calls,1);
  for(const stage of ['annotation','query','analysis']){failAt=stage;events.length=0;assert.throws(build,error=>error===failure);
   assert.deepEqual(events,['annotation','query','analysis'].slice(0,['annotation','query','analysis'].indexOf(stage)+1));
   unready(captures.at(-1).invalidateAnalysis);assert.equal(port(),marker);}
  failAt=null;methodFailure=true;assert.throws(port,error=>error===failure);methodFailure=false;
  const second=build();assert.notEqual(second.analysis,first.analysis);assert.notEqual(captures.at(-1).invalidateAnalysis,port);assert.equal(port(),marker);
  for(badValue of [undefined,null]){bad=true;build();assert.throws(captures.at(-1).invalidateAnalysis,error=>error.name==='TypeError');assert.equal(port(),marker);}
 }finally{w.SolveScopeQuery=rawQuery;w.ConstraintAnalysis=rawAnalysis;}
});

test('early analysis preparation is cold and retains the pre-context refresh guard without creating native owners',()=>{
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync('src/application/sketch_solving_feature.js','utf8'),sandbox);const w=sandbox.window,marker=new Error('native preparation');
 for(const name of ['ReferenceConstraintState','SketchSolving','SolveScopeQuery','ConstraintAnalysis'])Object.defineProperty(w,name,{get(){throw marker;}});
 const prepared=w.SketchSolvingFeature.prepare(),independent=w.SketchSolvingFeature.prepare();assert.ok(Object.isFrozen(prepared));
 assert.equal(prepared.refreshConstraintAnalysis.name,'refreshConstraintAnalysis');assert.equal(prepared.refreshConstraintAnalysis.length,0);
 for(const owner of [prepared,independent])assert.throws(()=>owner.refreshConstraintAnalysis(),{name:'ReferenceError',message:"Cannot access 'constraintAnalysis' before initialization"});
 assert.throws(()=>prepared.prepareWithReferencesForWorkspace({}),error=>error===marker);
 assert.throws(prepared.refreshConstraintAnalysis,error=>error.name==='ReferenceError');
});

test('analysis publication returns native contexts and preserves refresh defaults, receiver, return, errors and previous completed owners',()=>{
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync('src/application/sketch_solving_feature.js','utf8'),sandbox);const w=sandbox.window,original=w.SketchSolvingFeature;
 const early=original.prepare(),other=original.prepare(),input={},contextInput={},marker={},failure=new Error('analysis publication');
 let failAt=null,currentAnalysis,methodReads=0,analysisReads=0;const calls=[];
 function analysis(value){let owner;owner=Object.freeze({get refresh(){methodReads++;if(failAt==='method-get')throw failure;return function(options){'use strict';assert.equal(this,owner);assert.equal(arguments.length,1);calls.push(options);if(failAt==='refresh')throw failure;return value;};}});return owner;}
 const first=analysis(marker);currentAnalysis=first;
 const context=Object.freeze({get analysis(){analysisReads++;if(failAt==='analysis-get')throw failure;return currentAnalysis;}});
 function build(options){'use strict';assert.equal(this,undefined);assert.equal(arguments.length,1);assert.equal(options,contextInput);if(failAt==='context')throw failure;return context;}
 const raw=Object.freeze({referenceState:{},solveState:{},solveAndRefresh(){},createContextForWorkspace:build,createContextWithAnnotationDrag:build});
 const namespace={...original,prepareWithReferencesForWorkspace(options){assert.equal(this,namespace);assert.equal(arguments.length,1);assert.equal(options,input);if(failAt==='prepare')throw failure;return raw;}};w.SketchSolvingFeature=namespace;
 const prepared=early.prepareWithReferencesForWorkspace(input);assert.ok(Object.isFrozen(prepared));assert.deepEqual(Object.keys(prepared),Object.keys(raw));
 for(const key of ['referenceState','solveState','solveAndRefresh'])assert.equal(prepared[key],raw[key]);
 assert.throws(early.refreshConstraintAnalysis,error=>error.name==='ReferenceError');assert.equal(prepared.createContextForWorkspace(contextInput),context);
 assert.equal(analysisReads,1);assert.equal(methodReads,0);
 for(const args of [[],[undefined],[null],[input,'ignored']])assert.equal(early.refreshConstraintAnalysis(...args),marker);
 assert.deepEqual(Object.keys(calls[0]),[]);assert.deepEqual(Object.keys(calls[1]),[]);assert.notEqual(calls[0],calls[1]);assert.equal(calls[2],null);assert.equal(calls[3],input);
 for(const stage of ['prepare','context','analysis-get']){failAt=stage;
  assert.throws(()=>stage==='prepare'?early.prepareWithReferencesForWorkspace(input):prepared.createContextWithAnnotationDrag(contextInput),error=>error===failure);
  failAt=null;assert.equal(early.refreshConstraintAnalysis(input),marker);}
 for(const stage of ['method-get','refresh']){failAt=stage;assert.throws(early.refreshConstraintAnalysis,error=>error===failure);}failAt=null;
 const second={};currentAnalysis=analysis(second);assert.equal(prepared.createContextWithAnnotationDrag(contextInput),context);assert.equal(early.refreshConstraintAnalysis(),second);
 assert.throws(other.refreshConstraintAnalysis,error=>error.name==='ReferenceError');
 for(const value of [undefined,null]){currentAnalysis=value;prepared.createContextForWorkspace(contextInput);assert.throws(early.refreshConstraintAnalysis,error=>error.name==='TypeError');}
});

test('early publication shares actual reference, solve and analysis owners through both native context routes and failed reconstruction',()=>{
 for(const withAnnotation of [false,true]){
  const f=contextFixture('prepared'),w=f.probe.window,early=w.SketchSolvingFeature.prepare(),rawReference=w.ReferenceConstraintState,rawSolving=w.SketchSolving,rawAnalysis=w.ConstraintAnalysis,rawQuery=w.SolveScopeQuery;
  const order=[],calls=[],failure=new Error('context query');let nativeParts,actualAnalysis,nativeResult;
  w.ReferenceConstraintState={...rawReference,create(options){order.push('reference');return rawReference.create(options);}};
  w.SketchSolving={...rawSolving,createState(){order.push('state');return rawSolving.createState();}};
  w.ConstraintAnalysis={...rawAnalysis,createWithRedundancy(options){order.push('analysis');assert.throws(early.refreshConstraintAnalysis,error=>error.name==='ReferenceError');
   nativeParts=rawAnalysis.createWithRedundancy(options);actualAnalysis=Object.freeze({...nativeParts.analysis,refresh(options){assert.equal(this,actualAnalysis);assert.equal(arguments.length,1);calls.push(options);return nativeResult=nativeParts.analysis.refresh(options);}});
   return {...nativeParts,analysis:actualAnalysis};}};
  try{
   f.state.ready=false;assert.deepEqual(order,[]);const prepared=early.prepareWithReferencesForWorkspace(f.probe.contextInput);assert.deepEqual(order,['reference','state']);
   const context=withAnnotation?prepared.createContextWithAnnotationDrag({createAnnotationDrag(){order.push('annotation');return f.probe.contextInput.annotationDrag;},geometryDrag:{build(){},begin(){}},minimumLength:0.001,acceptError:f.owners.acceptError})
    :prepared.createContextForWorkspace(f.probe.contextInput);
   assert.equal(context.analysis,actualAnalysis);assert.deepEqual(order,withAnnotation?['reference','state','annotation','analysis']:['reference','state','analysis']);assert.deepEqual(f.events,[]);
   f.state.ready=true;const options={ifStale:false};assert.equal(early.refreshConstraintAnalysis(options),nativeResult);assert.equal(calls[0],options);
   w.SolveScopeQuery={...rawQuery,create(){throw failure;}};assert.throws(()=>prepared.createContextForWorkspace(f.probe.contextInput),error=>error===failure);
   assert.equal(early.refreshConstraintAnalysis(options),nativeResult);assert.equal(context.analysis,actualAnalysis);
  }finally{w.ReferenceConstraintState=rawReference;w.SketchSolving=rawSolving;w.ConstraintAnalysis=rawAnalysis;w.SolveScopeQuery=rawQuery;}
 }
});

test('prepared duplicate count shares native cached redundancy and feedback across Workspace replacement without refreshing on read', () => {
  for (const withAnnotation of [false, true]) {
    const f = contextFixture('prepared'), w = f.probe.window, early = w.SketchSolvingFeature.prepare();
    assert.throws(early.readDuplicateCount, { name: 'ReferenceError', message: "Cannot access 'constraintRedundancy' before initialization" });
    f.state.ready = false;
    const prepared = early.prepareWithReferencesForWorkspace(f.probe.contextInput);
    const context = withAnnotation ? prepared.createContextWithAnnotationDrag({
      createAnnotationDrag: () => f.probe.contextInput.annotationDrag, geometryDrag: { build() {}, begin() {} }, minimumLength: 0.001, acceptError: f.owners.acceptError,
    }) : prepared.createContextForWorkspace(f.probe.contextInput);
    assert.ok(Object.isFrozen(context));
    assert.equal(Object.getOwnPropertyDescriptor(context, 'redundancy').value, context.redundancy);
    const before = f.events.length;
    assert.equal(early.readDuplicateCount(), 0); assert.equal(f.events.length, before);
    f.state.ready = true;
    const constraint = { sketchId: 'A' };
    f.state.scope.constraints.push(constraint);
    const target = { dataset: {}, textContent: '', classList: { toggle(name, value) { assert.equal(name, 'error'); target.error = value; } } };
    const feedback = w.ApplicationFeedback.create({ document: { getElementById: id => id === 'hint' ? target : null },
      settings: { applicationText: (_ja, en) => en, translatedHintText: message => message, language: 'en' },
      interactionProfiler: { active: false }, readDuplicateCount: early.readDuplicateCount });
    const solved = Object.freeze({ success: true, errorNorm: 0 }), analysis = Object.freeze({ analysis: Object.freeze({ stable: true }) });
    function display(count) {
      feedback.solveResult('edit', solved, analysis, null);
      assert.equal(target.dataset.hintSource, feedback.constraints.resultHint('edit', solved, analysis, null, count).message);
      assert.equal(target.error, count > 0);
    }
    assert.equal(early.readDuplicateCount(), 0); display(0);
    context.redundancy.refreshConstraintRedundancy(new Map([['A', { stable: true, byConstraint: new Map([[constraint, { redundant: true, rankBefore: 1, rankAfter: 1 }]]) }]]));
    assert.equal(early.readDuplicateCount(), 1); display(1);
    f.state.scope = { ...f.state.scope, activeSketchId: 'B', sketches: [{ id: 'B' }], constraints: [] };
    // Reading the count preserves cached display timing until the normal analysis updates it.
    assert.equal(early.readDuplicateCount(), 1); display(1);
    context.redundancy.refreshConstraintRedundancy(new Map([['B', { stable: true, byConstraint: new Map() }]]));
    assert.equal(early.readDuplicateCount(), 0); display(0);
    assert.equal(f.state.virtual.points[0], f.probe.point);
  }
});

test('duplicate count publication preserves cold native contexts, live getter receiver, values, failures and independent preparations', () => {
  const sandbox = { window: {} }; vm.runInNewContext(fs.readFileSync('src/application/sketch_solving_feature.js', 'utf8'), sandbox);
  const w = sandbox.window, original = w.SketchSolvingFeature, early = original.prepare(), other = original.prepare();
  const marker = new Error('duplicate count failed'), input = {}, contextInput = {};
  let count = 3, reads = 0, failure, current;
  const owner = Object.freeze({ get count() { assert.equal(this, owner); reads++; if (failure === 'count') throw marker; return count; } });
  const context = Object.freeze({ analysis: {}, redundancy: owner }); current = context;
  function build(options) { assert.equal(options, contextInput); if (failure === 'build') throw marker; return current; }
  w.SketchSolvingFeature = { ...original, prepareWithReferencesForWorkspace(options) {
    assert.equal(options, input); if (failure === 'prepare') throw marker;
    return { createContextForWorkspace: build, createContextWithAnnotationDrag: build };
  } };
  const prepared = early.prepareWithReferencesForWorkspace(input), read = early.readDuplicateCount;
  assert.equal(read.name, 'readDuplicateCount'); assert.equal(read.length, 0);
  assert.throws(read, error => error.name === 'ReferenceError'); assert.equal(reads, 0);
  assert.equal(prepared.createContextForWorkspace(contextInput), context); assert.equal(reads, 0);
  for (const value of [3, 0, undefined, null, {}]) { count = value; assert.equal(read('ignored'), value); }
  for (const stage of ['prepare', 'build', 'analysis']) {
    failure = stage;
    if (stage === 'analysis') current = Object.freeze({ get analysis() { throw marker; }, redundancy: owner });
    assert.throws(() => stage === 'prepare' ? early.prepareWithReferencesForWorkspace(input) : prepared.createContextWithAnnotationDrag(contextInput), error => error === marker);
    failure = null; assert.equal(read(), count); current = context;
  }
  failure = 'count'; assert.throws(read, error => error === marker); failure = null;
  assert.throws(other.readDuplicateCount, error => error.name === 'ReferenceError');
  for (const value of [undefined, null]) {
    current = Object.freeze({ analysis: {}, redundancy: value }); prepared.createContextWithAnnotationDrag(contextInput);
    assert.throws(read, error => error.name === 'TypeError');
  }
});

test('solving editing roles remain cold and retain the initial Solver separately from the late editing-scope backend',()=>{
 const f=contextFixture('prepared');f.state.ready=false;const before=f.events.length;
 const api=f.probe.context.createSolvingWithEditing(f.owners),editing=api.editing;
 assert.ok(Object.isFrozen(api));assert.ok(Object.isFrozen(editing));assert.equal(f.events.length,before);
 for(const key of ['checkpoint','geometry','editingScope'])assert.equal(editing[key],f.owners[key],key);
 assert.equal(editing.solver,f.probe.earlySolver);assert.equal(editing.scopeQuery,f.probe.context.scopeQuery);assert.equal(editing.analysis,f.probe.context.analysis);
 assert.equal(editing.solveState,f.probe.preparation.solveState);assert.equal(editing.acceptError,f.owners.acceptError);
 assert.equal(editing.solving,api.solving);assert.equal(editing.parameters,api.parameters);
 assert.deepEqual(Object.keys(editing),['solver','scopeQuery','solveState','analysis','acceptError','checkpoint','geometry','editingScope','solving','parameters']);
 f.state.ready=true;api.solving.solveSketchAndDependents('A');assert.ok(f.events.some(e=>e[0]==='late-solve'));assert.ok(!f.events.some(e=>e[0]==='solve'));
 const checkpoint={...f.owners.checkpoint};f.state.ready=false;const next=f.probe.context.createSolvingWithEditing({...f.owners,checkpoint});
 assert.equal(editing.checkpoint,f.owners.checkpoint);assert.equal(next.editing.checkpoint,checkpoint);assert.equal(next.editing.solving,next.solving);assert.notEqual(next.solving,api.solving);
});

test('solving editing assembly propagates native errors and retains the prior refresh publication',()=>{
 const f=contextFixture('prepared'),w=f.probe.window,raw=w.SolveRefreshCommand,marker=new Error('editing assembly failed');
 w.SolveRefreshCommand={...raw,create(){throw marker;}};f.state.ready=false;
 try{assert.throws(()=>f.probe.context.createSolvingWithEditing(f.owners),error=>error===marker);}finally{w.SolveRefreshCommand=raw;}
 assert.deepEqual(f.events,[]);f.state.ready=true;const result=f.probe.preparation.solveAndRefresh('prior');assert.equal(result,f.state.result);
 assert.ok(f.events.some(e=>e[0]==='late-solve'));assert.equal(f.events.at(-1)[1],'prior');
});
