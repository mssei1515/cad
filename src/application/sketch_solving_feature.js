/* Assemble solving, parameter feedback and application refresh around the same owners. */
(() => {
  "use strict";
  function prepare() {
    let completedAnalysis;
    function refreshConstraintAnalysis(options = {}) {
      if (completedAnalysis === undefined) throw new ReferenceError("Cannot access 'constraintAnalysis' before initialization");
      return completedAnalysis.value.refresh(options);
    }
    function readDuplicateCount() {
      if (completedAnalysis === undefined) throw new ReferenceError("Cannot access 'constraintRedundancy' before initialization");
      const constraintRedundancy = completedAnalysis.context.redundancy;
      return constraintRedundancy.count;
    }
    function publishContext(build, options) {
      const context = build(options);
      completedAnalysis = { value: context.analysis, context };
      return context;
    }
    function prepareWithReferences(options) {
      const prepared = window.SketchSolvingFeature.prepareWithReferencesForWorkspace(options);
      const { createContextForWorkspace: buildContext, createContextWithAnnotationDrag: buildWithAnnotationDrag } = prepared;
      return Object.freeze({ ...prepared,
        createContextForWorkspace(options) { return publishContext(buildContext, options); },
        createContextWithAnnotationDrag(options) { return publishContext(buildWithAnnotationDrag, options); },
      });
    }
    return Object.freeze({ refreshConstraintAnalysis, readDuplicateCount, prepareWithReferencesForWorkspace: prepareWithReferences });
  }
  function prepareWithReferencesForWorkspace({ documentWorkspace, readServices, references, solver, pointUsage, presentation }) {
    const referenceState = window.ReferenceConstraintState.create({
      currentScope: documentWorkspace.workspace.current,
      constraintSketchId: documentWorkspace.sketches.constraintSketchId,
      isReferenceSourceSketchId: documentWorkspace.sketches.isReferenceSourceSketchId,
    });
    const prepared = prepareForWorkspace({ documentWorkspace, readServices, references, referenceState, solver, pointUsage, presentation });
    return Object.freeze({ referenceState, ...prepared });
  }
  function prepareForWorkspace({ documentWorkspace, readServices, references, referenceState, solver, pointUsage, presentation }) {
    const solveState = window.SketchSolving.createState(documentWorkspace.workspace.current);
    let feature = null;
    function solveAndRefresh(...args) {
      if (!feature) throw new ReferenceError("Cannot access 'solveRefreshCommand' before initialization");
      return feature.refresh.run(...args);
    }
    function createContext({ annotationDrag, minimumLength, acceptError }) {
      const context = createContextForWorkspace({ documentWorkspace, readServices, references, referenceState, solver, pointUsage, presentation,
        solveState, annotationDrag, minimumLength, acceptError });
      const build = context.createSolving;
      function createSolving(options) {
        const completed = build(options);
        feature = completed;
        return completed;
      }
      function createSolvingWithEditing(options) {
        const completed = createSolving(options);
        const editing = Object.freeze({ solver, scopeQuery: context.scopeQuery, solveState, analysis: context.analysis, acceptError,
          checkpoint: options.checkpoint, geometry: options.geometry, editingScope: options.editingScope,
          solving: completed.solving, parameters: completed.parameters });
        return Object.freeze({ ...completed, editing });
      }
      return Object.freeze({ ...context, createSolving, createSolvingWithEditing });
    }
    function createContextWithAnnotationDrag({ createAnnotationDrag, geometryDrag, minimumLength, acceptError }) {
      let completedAnalysis;
      function invalidateAnalysis() {
        if (completedAnalysis === undefined) throw new ReferenceError("Cannot access 'constraintAnalysis' before initialization");
        return completedAnalysis.value.invalidate();
      }
      const annotationDrag = createAnnotationDrag({ buildPlan: geometryDrag.build, beginGeometryDrag: geometryDrag.begin, invalidateAnalysis });
      const context = createContext({ annotationDrag, minimumLength, acceptError });
      const result = Object.freeze({ ...context, annotationDrag });
      completedAnalysis = { value: result.analysis };
      return result;
    }
    return Object.freeze({ solveState, solveAndRefresh, createContextForWorkspace: createContext, createContextWithAnnotationDrag });
  }
  // Query/analysis precede Canvas construction; solving waits for the editing owners.
  function createContextForWorkspace({ documentWorkspace, readServices, references, referenceState, annotationDrag,
    solver, pointUsage, presentation, solveState, minimumLength, acceptError }) {
    const { workspace, sketches } = documentWorkspace;
    const { constraintGraphNodes, geometryInstanceDependencyRefs } = references;
    const { constraintIsOperational, refreshReferenceConstraintValidity } = referenceState;
    const scopeQuery = window.SolveScopeQuery.create({
      currentScope: annotationDrag.scope, additionalVariables: annotationDrag.additionalVariables,
      geometryReads: readServices.reads, activeSketchId: sketches.activeSketchId, elementSketchId: sketches.elementSketchId, constraintSketchId: sketches.constraintSketchId,
      isVisibleSketchElement: readServices.geometryAppearance.isVisibleSketchElement, constraintIsOperational,
      constraintGraphNodes: constraint => constraint.annotationGeometryNodes || constraintGraphNodes(constraint), geometryInstanceDependencyRefs, minimumLength,
    });
    const { profiler } = presentation, { work: profileWork } = profiler;
    const { analysis, redundancy } = window.ConstraintAnalysis.createWithRedundancy({
      currentScope: workspace.current, solver, scopeQuery, sketchContext: sketches, readServices, constraintIsOperational,
      refreshReferenceConstraintValidity, sketchHasSolveError: solveState.hasError, isExplicitPoint: pointUsage.isExplicitPoint, minimumLength, acceptError,
      profileAnalysis: work => profiler.active ? profileWork("analysis", work) : work(),
    });
    function createSolving({ projectionEditing, geometry, checkpoint, editingScope, historyController, recordHistory, resultIsAccepted, maxPasses = 20, relativeTolerance = 1e-7 }) {
      return createForWorkspace({ documentWorkspace, scopeQuery, references, referenceState, readServices, analysis, presentation, solveState, acceptError,
        projectionEditing, geometry, checkpoint, editingScope, historyController, recordHistory, resultIsAccepted, maxPasses, relativeTolerance });
    }
    function createLineCollapseQuery() {
      return window.LineCollapseQuery.create({
        connectedComponentFromSeeds: scopeQuery.connectedComponentFromSeeds, constraintGraphNodes,
        localSolveLines: scopeQuery.localSolveLines, minLineLength: minimumLength,
      });
    }
    return Object.freeze({ scopeQuery, analysis, redundancy, createSolving, createLineCollapseQuery });
  }
  function create({ currentScope, solver, scopeQuery, activeSketchId, elementSketchId, constraintSketchId,
    constraintGraphNodes, constraintIsOperational, geometryInstanceBundles, orderedSketches,
    synchronizeSketchProjectionMetadata, refreshReferenceConstraintValidity, normalizeArcSweeps,
    resultIsAccepted, snapshotModelState, restoreModelState, acceptError, solveState, namespace, currentParameterNamespace,
    maxPasses, relativeTolerance, applicationText, profiler, readEditingScope, activateEditingScope, nextHatchIndex,
    drawableSketchIds, refreshConstraintAnalysis, setSolveResultHint, updateUI, draw, historyController, recordHistory, setHint }) {
    const { work: profileWork } = profiler;
    const solving = window.SketchSolving.create({ currentScope, solver, scopeQuery, activeSketchId, elementSketchId,
      constraintSketchId, constraintGraphNodes, constraintIsOperational, geometryInstanceBundles, orderedSketches,
      synchronizeSketchProjectionMetadata, refreshReferenceConstraintValidity, normalizeArcSweeps,
      resultIsAccepted, snapshotModelState, restoreModelState, acceptError, state: solveState,
      profileDependencies: work => profiler.active ? profileWork("dependencies", work) : work() });
    const parameters = window.ParameterStabilization.create({ namespace, currentParameterNamespace, activeSketchId,
      solveSketchAndDependents: solving.solveSketchAndDependents, captureValues: snapshotModelState, restoreValues: restoreModelState,
      maxPasses, relativeTolerance, nonConvergenceReason: () => applicationText("Parameter計算が収束しません", "Parameter calculation did not converge"),
      profile: work => profiler.active ? profileWork("parameters", work) : work() });
    const storedDefinitions = window.ParameterStabilization.createStoredDefinition({ currentScope: readEditingScope,
      activateScope: activateEditingScope, nextHatchIndex, drawableSketchIds, stabilizeNamespace: parameters.stabilize });
    function stabilizeForRefresh(id, releasedPoint) {
      if (id !== window.SketchHierarchy.ROOT_SKETCH_ID) return parameters.stabilize(id, { repairTarget: releasedPoint });
      const allSketches = orderedSketches().filter(sketch => !window.SketchHierarchy.isRootSketch(sketch)).map(sketch => sketch.id);
      return parameters.stabilize(id, { allSketches });
    }
    function restorePending() {
      const scope = currentScope();
      solveState.clearAll();
      const pending = new Set(scope.constraints.filter(c => c.pendingConflictSketchId).map(c => c.sketchId));
      for (const p of scope.points) if (p.fixed && p.pendingConflictSketchId) pending.add(p.sketchId);
      if (!pending.size) return false;
      // Loading and history replay must reproduce the stored geometry exactly.
      // Detect additional failures (e.g. a block placement) without moving it.
      refreshReferenceConstraintValidity();
      for (const sketch of scope.sketches) {
        const constraints = scopeQuery.sketchSolveConstraints(sketch.id);
        const errorNorm = window.GeometrySolver.vectorNorm(solver.computeErrorVectorForConstraints(constraints));
        if (pending.has(sketch.id) || !resultIsAccepted({ errorNorm })) {
          solveState.setSketchSolveError(sketch.id, { success: false, errorNorm });
        }
      }
      setHint(applicationText("未解決の拘束があります。ツリーの警告を確認してください", "Review unresolved constraints in the tree."), "error");
      return true;
    }
    const refresh = window.SolveRefreshCommand.create({ activeSketchId, stabilizeActiveParameterNamespace: stabilizeForRefresh, restorePending,
      refreshConstraintAnalysis, setSolveResultHint, updateUI, draw, historyController, recordHistory });
    return Object.freeze({ solving, parameters, storedDefinitions, refresh });
  }
  // Preserve the distinction between Workspace scope and the last activated editing scope.
  function createForWorkspace({ documentWorkspace, scopeQuery, references, referenceState, readServices, projectionEditing, geometry, checkpoint,
    editingScope, analysis, presentation, historyController, recordHistory, resultIsAccepted, acceptError, solveState, maxPasses, relativeTolerance }) {
    const { workspace, sketches, parameters: namespace, documentIds } = documentWorkspace;
    const { activeSketchId, elementSketchId, constraintSketchId, orderedSketches } = sketches;
    const { constraintGraphNodes } = references, { constraintIsOperational, refreshReferenceConstraintValidity } = referenceState;
    const { geometryInstanceBundles } = readServices.reads, { blockDefinitionDrawableSketchIds: drawableSketchIds } = readServices.catalog;
    const { synchronizeSketchProjectionMetadata } = projectionEditing, { normalizeArcSweeps } = geometry;
    const { captureValues: snapshotModelState, restoreValues: restoreModelState } = checkpoint;
    const { settings: { applicationText }, profiler, setSolveResultHint, updateUI, draw } = presentation;
    return create({ currentScope: workspace.current, solver: editingScope.solver, scopeQuery, activeSketchId, elementSketchId,
      constraintSketchId, constraintGraphNodes, constraintIsOperational, geometryInstanceBundles, orderedSketches,
      synchronizeSketchProjectionMetadata, refreshReferenceConstraintValidity, normalizeArcSweeps,
      resultIsAccepted, snapshotModelState, restoreModelState, acceptError, solveState,
      namespace, currentParameterNamespace: workspace.current, maxPasses, relativeTolerance, applicationText, profiler,
      readEditingScope: () => editingScope.current, activateEditingScope: (...args) => editingScope.activate(...args), nextHatchIndex: () => documentIds.peek("hatch"),
      drawableSketchIds, refreshConstraintAnalysis: (options = {}) => analysis.refresh(options), setSolveResultHint, updateUI, draw, historyController, recordHistory,
      setHint: presentation.setHint });
  }
  window.SketchSolvingFeature = Object.freeze({ prepareWithReferencesForWorkspace, prepareForWorkspace, create, createForWorkspace, createContextForWorkspace, prepare });
})();
