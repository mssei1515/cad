const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const sandbox = { window: {} }; vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../src/editing/pointer_interaction_controller.js'), 'utf8'), sandbox);

test('pointer session shares raw coordinates before binding and preserves pan precedence and move failure state',()=>{
  const session=sandbox.window.PointerInteractionController.createSession(),read=session.readLastPointer,set=session.setLastPointer,clear=session.clearLastPointer;
  assert.equal(read(),null);const initial={x:1,y:2};assert.equal(set(initial),undefined);assert.equal(session.lastWorld,initial);
  initial.x=3;assert.equal(read().x,3);
  let pan=true,mode='pattern-placement-mirror';const calls=[],marker=new Error('mode read failed');
  assert.equal(session.bind({canvasNavigation:{movePan(){calls.push('pan');return pan;}},getMode(){if(mode==='fail')throw marker;return mode;},
    setLastPointer:()=>assert.fail('session owns the pointer'),drawingPreview:{updateFreeInstance(point){calls.push(point);}}}),session);
  assert.deepEqual(calls,[]);assert.equal(read(),initial);
  const point={x:5,y:6};session.move({},point,false);assert.equal(read(),initial);assert.deepEqual(calls,['pan']);
  pan=false;calls.length=0;session.move({},point,false);assert.equal(read(),point);assert.deepEqual(calls,['pan',point]);
  mode='fail';const next={x:7,y:8};assert.throws(()=>session.move({},next,false),error=>error===marker);assert.equal(read(),next);
  assert.equal(clear(),undefined);assert.equal(read(),null);
});

test('pointer press records the same world point before hit queries while right and middle buttons retain it',()=>{
  const session=sandbox.window.PointerInteractionController.createSession(),calls=[],point={x:11,y:12},marker=new Error('hit query failed');
  session.bind({canvasNavigation:{beginPan:()=>calls.push('pan')},press:{closeContextMenu:()=>calls.push('close'),worldPoint:()=>{calls.push('world');return point;},query:{read(value){assert.equal(value,point);assert.equal(session.lastWorld,point);throw marker;}}}});
  const previous={x:1,y:2};session.setLastPointer(previous);
  session.down({button:2,preventDefault:()=>calls.push('prevent')});assert.equal(session.lastWorld,previous);assert.deepEqual(calls,['prevent']);
  calls.length=0;session.down({button:1});assert.equal(session.lastWorld,previous);assert.deepEqual(calls,['close','pan']);
  calls.length=0;assert.throws(()=>session.down({button:0}),error=>error===marker);assert.equal(session.lastWorld,point);assert.deepEqual(calls,['close','world']);
});

test('pointer leave clears hover and pending movement without discarding the remembered raw world position',()=>{
  const session=sandbox.window.PointerInteractionController.createSession(),point={x:2,y:3},calls=[];
  session.setLastPointer(point);const geometry={active:true};
  session.bind({geometryDrag:geometry,dimensionDrag:{active:false},annotationDrag:{active:false},selectionRectangle:{active:false},canvasNavigation:{panning:false},
    press:{discardMove:()=>calls.push('discard')},canvasHover:{clear:()=>calls.push('hover')},draw:()=>calls.push('draw')});
  session.leave();assert.deepEqual(calls,[]);assert.equal(session.lastWorld,point);
  geometry.active=false;session.leave();assert.deepEqual(calls,['discard','hover','draw']);assert.equal(session.lastWorld,point);
});
function fixture() {
  const f={calls:[],mode:'select',pan:false,authoring:false,ordinary:true,constraint:true,pending:null,pendingConstraint:null,last:null,dimensionHit:null,identity:null};
  const record=name=>(...args)=>{f.calls.push(name);};
  f.hover={current:{spline:{id:'kept'}},update:values=>{Object.assign(f.hover.current,values);f.calls.push('hover');},clear:()=>{f.hover.current={};f.calls.push('clearHover');}};
  f.rectangle={active:false,update:record('rectangle')}; f.annotation={active:false,update:record('annotation')};
  f.image={dragging:false,calibrating:false,updateDrag:record('image')};f.dimension={active:false,update:record('dimension')};f.geometry={active:false,update:record('geometry')};
  const controller=sandbox.window.PointerInteractionController.create({canvasNavigation:{movePan:()=>{f.calls.push('pan');return f.pan;}},
    drawingPreview:{updateFreeInstance:record('free'),setPointer:record('pointer'),updateAuthoring:(mode,p,shift)=>{f.calls.push('authoring');f.authoringArgs=[mode,p,shift];return f.authoring;},updateTrim:record('trim'),updateOffset:(p,value)=>{f.calls.push('offset');f.offsetValue=value;}},
    canvasHover:f.hover,clearSnap:record('clearSnap'),draw:record('draw'),selectionRectangle:f.rectangle,annotationDrag:f.annotation,
    referenceImageInteraction:f.image,dimensionDrag:f.dimension,geometryDrag:f.geometry,
    pointerHover:{updateConstraint:(p,type)=>{f.calls.push('constraint:'+type);return f.constraint;},updateOrdinary:()=>{f.calls.push('ordinary');return f.ordinary;}},
    getMode:()=>f.mode,getPendingCommand:()=>f.pending,getPendingConstraintCommand:()=>f.pendingConstraint,
    setLastPointer:p=>{f.last=p;f.calls.push('last');},updateHatchPreview:record('hatch'),updateFilletRadiusPlacement:record('fillet'),
    updatePendingDistanceRetargetHover:record('retarget'),hitDimension:()=>{f.calls.push('hitDimension');return f.dimensionHit;},
    hitSketchIdentityElement:(x,y,options)=>{assert.equal(options.allowInactiveGeometry,true);return f.identity;}});
  f.point={x:3,y:4};f.move=()=>controller.move({x:30,y:40},f.point,true);return f;
}
test('pan consumes input before last pointer and free-instance placement takes priority over dragging',()=>{
  const f=fixture();f.pan=true;f.annotation.active=true;f.move();assert.deepEqual(f.calls,['pan']);assert.equal(f.last,null);
  f.pan=false;f.mode='pattern-placement-mirror';f.calls=[];f.move();assert.deepEqual(f.calls,['pan','last','free']);assert.equal(f.last,f.point);
});
test('hatch, rectangle, annotation, image and calibration preserve exclusive precedence',()=>{
  const f=fixture();f.mode='hatch-repair';f.rectangle.active=true;f.annotation.active=true;f.image.dragging=true;f.image.calibrating=true;
  f.move();assert.deepEqual(f.calls,['pan','last','clearSnap','clearHover','pointer','hatch','draw']);
  f.calls=[];f.mode='select';f.move();assert.deepEqual(f.calls,['pan','last','clearSnap','hover','rectangle','draw']);
  f.calls=[];f.rectangle.active=false;f.move();assert.deepEqual(f.calls,['pan','last','clearSnap','annotation']);
  f.calls=[];f.annotation.active=false;f.move();assert.deepEqual(f.calls,['pan','last','clearSnap','image']);
  f.calls=[];f.image.dragging=false;f.move();assert.deepEqual(f.calls,['pan','last','clearSnap','clearHover','draw']);
});
test('annotation and fillet placement precede dimension dragging and retain partial hover clearing',()=>{
  const f=fixture();f.pending={type:'annotation-text-place'};f.dimension.active=true;f.move();
  assert.equal(f.pending.pointer,f.point);assert.deepEqual(f.calls,['pan','last','hover','draw']);assert.equal(f.hover.current.spline.id,'kept');
  f.calls=[];f.pending={type:'fillet-radius-place'};f.move();assert.deepEqual(f.calls,['pan','last','clearSnap','hover','fillet','draw']);
  f.calls=[];f.pending=null;f.move();assert.deepEqual(f.calls,['pan','last','dimension']);
});
test('authoring consumption skips later stages while fallthrough allows distance placement before Trim',()=>{
  const f=fixture();f.mode='trim';f.pending={type:'distance-place',dimension:{}};f.authoring=true;f.move();
  assert.deepEqual(f.calls,['pan','last','authoring']);assert.equal(f.pending.pointer,undefined);
  f.authoring=false;f.calls=[];const c={id:'D'};f.dimensionHit={constraint:c};f.identity={id:'other'};f.move();
  assert.deepEqual(f.calls,['pan','last','authoring','clearSnap','hitDimension','hover','retarget','hover','draw']);
  assert.equal(f.pending.pointer,f.point);assert.equal(f.pending.dimension,null);assert.equal(f.hover.current.dimension,c);assert.equal(f.hover.current.sketchIdentity,f.identity);
  assert.equal(f.authoringArgs[2],true);
});
test('Trim and Offset consume input before hover and Offset receives value-entry state',()=>{
  const f=fixture();f.mode='trim';f.move();assert.deepEqual(f.calls,['pan','last','authoring','trim']);
  f.calls=[];f.mode='offset';f.pending={type:'offset-value'};f.move();assert.deepEqual(f.calls,['pan','last','authoring','offset']);assert.equal(f.offsetValue,true);
});
test('constraint hover consumes idle moves while ordinary hover falls through to geometry drag update',()=>{
  const f=fixture();f.pendingConstraint={type:'distance'};f.move();assert.deepEqual(f.calls,['pan','last','authoring','constraint:distance','draw']);
  f.calls=[];f.geometry.active=true;f.move();assert.deepEqual(f.calls,['pan','last','authoring','geometry']);
  f.calls=[];f.geometry.active=false;f.pendingConstraint=null;f.move();assert.deepEqual(f.calls,['pan','last','authoring','ordinary','draw','geometry']);
  f.calls=[];f.ordinary=false;f.move();assert.deepEqual(f.calls,['pan','last','authoring','ordinary','geometry']);
});


test('completion stops at the consuming interaction and forwards the original pointer event', () => {
  const names = ['pan', 'image', 'annotation', 'dimension', 'rectangle', 'geometry'];
  for (const consumed of names) {
    const calls = [];
    const event = { pointerId: 7, type: 'pointerup' };
    const finish = name => input => { assert.equal(input, event); calls.push(name); return name === consumed; };
    const controller = sandbox.window.PointerInteractionController.create({
      canvasNavigation: { endPan: finish('pan') }, referenceImageInteraction: { finishDrag: finish('image') },
      annotationDrag: { finish: finish('annotation') }, dimensionDrag: { finish: finish('dimension') },
      selectionRectangle: { finish: finish('rectangle') }, geometryDrag: { finish: finish('geometry') },
      transientAuthoring: { hasLineStart: false }, recordHistory: () => assert.fail('consumed interaction must own its history'),
    });
    controller.finish(event);
    assert.deepEqual(calls, names.slice(0, names.indexOf(consumed) + 1));
  }
});

test('unconsumed completion records history except while a provisional line endpoint exists', () => {
  const history = [];
  const transientAuthoring = { hasLineStart: true };
  const idle = () => false;
  const controller = sandbox.window.PointerInteractionController.create({
    canvasNavigation: { endPan: idle }, referenceImageInteraction: { finishDrag: idle },
    annotationDrag: { finish: idle }, dimensionDrag: { finish: idle },
    selectionRectangle: { finish: idle }, geometryDrag: { finish: idle },
    transientAuthoring, recordHistory: label => history.push(label),
  });
  controller.finish({ pointerId: 3 });
  assert.deepEqual(history, []);
  transientAuthoring.hasLineStart = false;
  controller.finish({ pointerId: 3 });
  assert.deepEqual(history, ['操作']);
});


vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../src/editing/canvas_press_query.js'), 'utf8'), sandbox);
function pressFixture() {
  const f={calls:[],mode:'select',pending:null,consume:null,repeat:false,calibrating:false,hits:{},point:{x:1,y:2}};
  const stage=name=>(...args)=>{f.calls.push(name);f[name+'Args']=args;return f.consume===name;};
  const input=name=>({click:stage(name)});
  const controller=sandbox.window.PointerInteractionController.create({getMode:()=>f.mode,getPendingCommand:()=>f.pending,
    getPendingConstraintCommand:()=>null,
    canvasNavigation:{beginPan:stage('pan')},referenceImageInteraction:{get calibrating(){return f.calibrating;}},
    canvasHover:{update:stage('hover')},setLastPointer:stage('last'),press:{
      closeContextMenu:stage('close'),worldPoint:()=>{f.calls.push('world');return f.point;},screenPoint:()=>({x:10,y:20}),
      query:{read:p=>{assert.equal(p,f.point);f.calls.push('query');return f.hits;}},insertDimensionParameter:stage('parameter'),commitHatch:stage('hatch'),calibrateImage:stage('calibration'),
      blankGesture:{isRepeated:()=>{f.calls.push('repeat');return f.repeat;},handle:stage('blank'),suppressNext:stage('suppress')},
      placeFilletRadius:stage('fillet'),placeBlock:stage('block'),inputs:{instance:input('instance'),annotation:{place:stage('annotationPlace'),select:stage('annotationSelect')},constraint:input('constraint'),drawing:input('drawing'),selection:{begin:stage('selection')}}}});
  f.event={button:0,preventDefault:()=>f.calls.push('prevent')};f.down=()=>controller.down(f.event);return f;
}
test('press buttons return before world query and normal presses traverse the established input order',()=>{
  const f=pressFixture();f.event.button=2;f.down();assert.deepEqual(f.calls,['prevent']);
  f.event.button=1;f.calls=[];f.down();assert.deepEqual(f.calls,['close','pan']);
  f.event.button=0;f.calls=[];f.down();assert.deepEqual(f.calls,['close','world','last','query','hover','instance','repeat','annotationPlace','annotationSelect','constraint','drawing','selection']);
});
test('each consumed press stops subsequent command input',()=>{
  const order=['instance','repeat','annotationPlace','annotationSelect','constraint','drawing','selection'];
  for(const consumer of order.filter(x=>x!=='repeat')){const f=pressFixture();f.consume=consumer;f.down();assert.deepEqual(f.calls.slice(5),order.slice(0,order.indexOf(consumer)+1));}
});
test('dimension parameter insertion precedes Hatch and calibration while Hatch wins over calibration',()=>{
  const f=pressFixture();f.hits.hitD={};f.mode='hatch';f.calibrating=true;f.consume='parameter';f.down();assert.equal(f.calls.at(-1),'parameter');
  f.consume=null;f.calls=[];f.down();assert.deepEqual(f.calls.slice(5),['parameter','prevent','hatch']);
  f.mode='select';f.calls=[];f.down();assert.deepEqual(f.calls.slice(5),['parameter','prevent','calibration']);
});
test('blank double click suppresses native duplicate and Fillet and Block placement retain their positions',()=>{
  const f=pressFixture();f.repeat=true;f.consume='blank';f.down();assert.deepEqual(f.calls.slice(5),['instance','repeat','blank','suppress','prevent']);
  f.repeat=false;f.consume=null;f.pending={type:'fillet-radius-place'};f.calls=[];f.down();assert.deepEqual(f.calls.slice(5),['instance','repeat','annotationPlace','prevent','fillet']);
  f.pending=null;f.mode='block-place';f.calls=[];f.down();assert.deepEqual(f.calls.slice(5),['instance','repeat','annotationPlace','annotationSelect','constraint','prevent','block']);
});
test('press hit snapshot preserves handle and derived-geometry short circuits and direct classification',()=>{
  const values={},calls=[];
  const hit=name=>(x,y,options)=>{assert.equal(x,1);assert.equal(y,2);calls.push(name);if(name==='hitSketchIdentityElement')assert.equal(options.allowInactiveGeometry,true);return values[name]||null;};
  const geometry=Object.fromEntries(['hitPoint','hitLine','hitCircle','hitArcEndpoint','hitArc','hitSpline'].map(n=>[n,hit(n)]));
  const scene=Object.fromEntries(['hitHatchAt','hitReferenceImageAt','hitDimension','hitBlockRotationHandle','hitBlockInstance','hitDerivedGeometryForDrag','hitGeometryInstance','hitSketchIdentityElement','hitAnnotationElement','hitAnnotationTarget'].map(n=>[n,hit(n)]));
  const query=sandbox.window.CanvasPressQuery.create({geometry,scene}),point={x:1,y:2};
  values.hitPoint={blockProjection:true};values.hitBlockRotationHandle={id:'B'};values.hitDerivedGeometryForDrag={instance:{id:'I'}};
  const result=query.read(point);assert.equal(result.hitBlock,values.hitBlockRotationHandle);assert.equal(result.hitDerivedInstance,values.hitDerivedGeometryForDrag.instance);assert.equal(result.directGeometryHit,true);
  assert.equal(calls.includes('hitBlockInstance'),false);assert.equal(calls.includes('hitGeometryInstance'),false);assert.equal(result.inactiveHit,null);
  values.hitDerivedGeometryForDrag=null;values.hitBlockRotationHandle=null;calls.length=0;assert.equal(query.read(point).directGeometryHit,false);assert.ok(calls.includes('hitBlockInstance'));assert.ok(calls.includes('hitGeometryInstance'));
  values.hitSpline={id:'S'};assert.equal(query.read(point).directGeometryHit,true);
});


function activationFixture() {
  const f={calls:[],mode:'select',pending:null,constraint:null,suppressed:false,selected:null,derived:null,hits:{},consume:null};
  const action=name=>(...args)=>{f.calls.push(name);f[name+'Args']=args;return f.consume===name;};
  const interaction={active:false};f.guards=[interaction,{active:false},{active:false},{active:false},{panning:false}];
  f.controller=sandbox.window.PointerInteractionController.create({getMode:()=>f.mode,getPendingCommand:()=>f.pending,getPendingConstraintCommand:()=>f.constraint,
    geometryDrag:f.guards[0],dimensionDrag:f.guards[1],annotationDrag:f.guards[2],selectionRectangle:f.guards[3],canvasNavigation:f.guards[4],canvasHover:{clear:action('clearHover')},draw:action('draw'),
    press:{discardMove:action('discard'),worldPoint:()=>{f.calls.push('world');return f.point;},blankGesture:{takeSuppression:()=>f.suppressed,handle:action('blank')},
      query:{read:()=>{if(f.pending?.type==='annotation-value')f.calls.push('read');return f.hits;},derivedGeometryAt:()=>{f.calls.push('derived');return f.derived;},readDoubleClick:()=>{f.calls.push('query');return f.hits;}},
      activation:{selection:{get instanceGeometry(){return f.selected;},get hatches(){return f.hatches || [];}},startHatchBoundaryRepair:action('editHatch'),finalizeSpline:action('spline'),submitOffset:action('offset'),startDimensionEdit:action('dimension'),startDistanceValue:action('value'),submitDistance:action('distance'),constraintDoubleClick:action('constraint'),enterBlock:action('block'),beginSplineEdit:action('editSpline')}}});
  f.point={x:1,y:2};f.event={preventDefault:action('prevent')};f.click=()=>f.controller.doubleClick(f.event);return f;
}
test('double click edits the directly selected hatch only in idle selection mode',()=>{
  const f=activationFixture(), hatch={id:'H1'};
  f.hits={hatchHit:hatch,hitBlock:{definitionId:'B1'}};
  f.click();assert.ok(f.calls.includes('block'));assert.ok(!f.calls.includes('editHatch'));
  f.hatches=[hatch];f.calls=[];f.click();
  assert.deepEqual(f.calls,['world','query','constraint','prevent','editHatch']);
  assert.equal(f.editHatchArgs[0],hatch);
  f.hits={hatchHit:hatch};
  for(const state of [{pending:{type:'distance-place'}},{constraint:{}},{mode:'line'},{event:{...f.event,altKey:true}}]){
    const blocked=activationFixture();
    Object.assign(blocked,{hits:f.hits,hatches:[hatch]},state);
    blocked.click();assert.ok(!blocked.calls.includes('editHatch'));
  }
});

test('double click suppresses native duplicates and selected derived geometry before querying ordinary hits',()=>{
  const f=activationFixture();f.suppressed=true;f.click();assert.deepEqual(f.calls,['prevent']);
  f.suppressed=false;f.selected={instanceId:'I'};f.derived={instance:{id:'I'}};f.calls=[];f.click();assert.deepEqual(f.calls,['world','derived','prevent']);
});
test('double click preserves spline, offset, dimension and distance placement precedence',()=>{
  const f=activationFixture();f.mode='spline';f.pending={type:'offset-value'};f.click();assert.deepEqual(f.calls,['world','query','prevent','spline']);
  f.mode='select';f.calls=[];f.click();assert.deepEqual(f.calls,['world','query','prevent','offset']);
  f.pending=null;f.hits.hitD={};f.consume='dimension';f.calls=[];f.click();assert.deepEqual(f.calls,['world','query','dimension','prevent']);
  f.pending={type:'distance-place'};f.calls=[];f.click();assert.deepEqual(f.calls,['world','query','prevent','value','distance']);
});
test('double click constraint handling wins over Block and Spline editing, then falls back to blank gestures',()=>{
  const f=activationFixture();f.hits={hitBlock:{definitionId:'D'},hitS:{id:'S'}};f.consume='constraint';f.click();assert.deepEqual(f.calls,['world','query','constraint','prevent']);
  f.consume=null;f.calls=[];f.click();assert.deepEqual(f.calls,['world','query','constraint','prevent','block']);assert.equal(f.blockArgs[0],'D');
  f.hits.hitBlock=null;f.calls=[];f.click();assert.deepEqual(f.calls,['world','query','constraint','prevent','editSpline']);assert.equal(f.editSplineArgs[0],f.hits.hitS);
  f.hits.hitS.blockProjection=true;f.consume='blank';f.calls=[];f.click();assert.deepEqual(f.calls,['world','query','constraint','blank','prevent']);
});
test('pointer leave retains active interactions and otherwise discards pending moves before clearing hover',()=>{
  const f=activationFixture();for(let i=0;i<f.guards.length;i++){const key=i===4?'panning':'active';f.guards[i][key]=true;f.controller.leave();assert.deepEqual(f.calls,[]);f.guards[i][key]=false;}
  f.controller.leave();assert.deepEqual(f.calls,['discard','clearHover','draw']);
});

test('annotation editing routes the complete hit snapshot to blank confirmation and consumes the double click',()=>{
  const f=activationFixture();f.pending={type:'annotation-value'};
  f.hits={blankAnnotationHit:{id:'A'},hatchHit:{id:'H'},referenceImageHit:{id:'I'},inactiveHit:{id:'S'}};
  f.click();assert.deepEqual(f.calls,['world','read','blank','prevent']);
  assert.equal(f.blankArgs[0],f.point);assert.equal(f.blankArgs[1].annotationHit,f.hits.blankAnnotationHit);
  for(const key of ['hatchHit','referenceImageHit','inactiveHit'])assert.equal(f.blankArgs[1][key],f.hits[key]);
  f.pending={annotationDraft:true};f.calls=[];f.click();assert.deepEqual(f.calls,['world','prevent']);
});
