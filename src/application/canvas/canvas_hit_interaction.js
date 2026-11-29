/* Compose press queries and hover updates from the same scene hit readers. */
(() => {
  "use strict";
  // Policy is needed before scene queries; neither phase reads the scene on construction.
  function createScene({ currentScope, dimensionScope, viewport, pointUsage, sketchContext, geometryAppearance,
    geometryReads, catalog, projections, hatches, dimensions, effectiveDimensionAppearance, dimensionLabelForConstraint,
    dimensionUsesExpression, annotationBounds, hitAnnotationElement, hatchAppearanceForDisplay, targetFromConstraint,
    drawingOrderOwner, referenceImageWorldToLocal, pointInExpandedBox, readMode, readPendingCommand, readConstraintCommand, operandValues }) {
    const { activeSketchId, elementSketchId, isEditableSketchId, isActiveSketchConstraint, constraintSketchId,
      operandRelationForSketch, referenceSourceSketchIds } = sketchContext;
    const isVisibleSketchId = (...args) => geometryAppearance.isVisibleSketchId(...args);
    const isVisibleSketchElement = (...args) => geometryAppearance.isVisibleSketchElement(...args);
    const isVisibleValue = (...args) => geometryAppearance.isVisibleValue(...args);
    const policy = window.GeometryHitQuery.createScopePolicy({ readMode, readPendingCommand, readConstraintCommand,
      isVisibleSketchId, isVisibleSketchElement, elementSketchId, activeSketchId, isEditableSketchId });
    function createQueries() {
      const { ordinarySelectionMode, hitSketchAllowed, hitElementAllowed } = policy;
      const { resolvedHatchBoundary, hatchContainsSelectablePoint } = hatches;
      const { allHatches, geometryInstanceBundles, blockProjectionBundles, allGeometryPoints, allGeometryLines, allGeometryCircles,
        allGeometryArcs, allGeometrySplines } = geometryReads;
      const { isExplicitPoint, isSelectableEndpointPoint, isPointUsedByPrimitive, isReferencePoint } = pointUsage;
      const { blockProjectionBundle } = projections;
      const viewportScale = () => viewport.scale;
      const regions = window.GeometryHitQuery.createRegions({ currentScope, ordinarySelectionMode, allHatches,
        isVisibleSketchId, isVisibleValue, hatchAppearanceForDisplay, activeSketchId, drawingOrderOwner,
        resolvedHatchBoundary, hatchContainsSelectablePoint, referenceImageWorldToLocal });
      const dimensionQueries = window.GeometryHitQuery.createDimensions({ currentScope: dimensionScope, viewportScale,
        ordinarySelectionMode, isActiveSketchConstraint, isVisibleSketchId, constraintSketchId, targetFromConstraint,
        defaultDimensionForTarget: dimensions.placement.defaultDimensionForTarget, isVisibleValue, effectiveDimensionAppearance,
        dimensionLayout: (...args) => dimensions.layout(...args), dimensionLabelForConstraint,
        dimensionTextDrawingMetrics: dimensions.metrics.dimensionTextDrawingMetrics, dimensionTextWidth: dimensions.metrics.dimensionTextWidth,
        dimensionUsesExpression, pointInExpandedBox });
      const instances = window.GeometryHitQuery.createInstances({ currentScope, viewportScale, hitSketchAllowed,
        isVisibleSketchId, blockProjectionBundle, annotationBounds, resolvedHatchBoundary, isVisibleValue,
        hatchAppearanceForDisplay, hatchContainsSelectablePoint, geometryInstanceBundles });
      const geometry = window.GeometryHitQuery.create({ currentScope, viewportScale,
        isEditableSketchElement: hitElementAllowed, isSelectableEndpointPoint, isExplicitPoint, preferredSketchId: activeSketchId,
        hitDimension: (...args) => dimensionQueries.hitDimension(...args), constraintSketchId, elementSketchId, isVisibleSketchElement,
        hitBlockInstance: (...args) => instances.hitBlockInstance(...args), blockDefinitionById: catalog.blockDefinitionById,
        hitGeometryInstance: (...args) => instances.hitGeometryInstance(...args), hitAnnotationElement: (...args) => hitAnnotationElement(...args),
        hitHatchAt: (...args) => regions.hitHatchAt(...args), hitReferenceImageAt: (...args) => regions.hitReferenceImageAt(...args) });
      const operands = window.OperandHitQuery.create({ viewportScale,
        geometry: { geometryInstanceBundles, blockProjectionBundles, allGeometryPoints, allGeometryLines, allGeometryCircles, allGeometryArcs, allGeometrySplines },
        sketches: { isVisibleSketchId, operandRelationForSketch, referenceSourceSketchIds, elementSketchId, isVisibleSketchElement },
        points: { isExplicitPoint, isPointUsedByPrimitive, isReferencePoint },
        makeConstraintOperand: operandValues.makeConstraintOperand, operandFromReferenceTarget: operandValues.operandFromReferenceTarget,
        hits: geometry });
      function createInteraction({ canvasHover, sameArcEndpoint, hitBlockRotationHandle = instances.hitBlockRotationHandle, hitAnnotationTarget,
        blankCanvasGesture, instanceSourceCommand, hatchCommand }) {
        const interaction = create({ canvasHover, sameArcEndpoint, isActiveSketchConstraint, geometry,
          scene: { hitHatchAt: (...args) => regions.hitHatchAt(...args), hitReferenceImageAt: (...args) => regions.hitReferenceImageAt(...args),
            hitDimension: (...args) => dimensionQueries.hitDimension(...args), hitBlockRotationHandle,
            hitBlockInstance: (...args) => instances.hitBlockInstance(...args),
            hitDerivedGeometryForDrag: (...args) => instances.hitDerivedGeometryForDrag(...args),
            hitGeometryInstance: (...args) => instances.hitGeometryInstance(...args), hitSketchIdentityElement: geometry.hitSketchIdentityElement,
            hitAnnotationElement, hitAnnotationTarget, activeSketchId,
            hitDerivedProjectionOperand: operands.hitDerivedProjectionOperand, hitBlockProjectionOperand: operands.hitBlockProjectionOperand,
            hitReferenceTarget: operands.hitReferenceTarget } });
        if (!blankCanvasGesture) return interaction;
        const { hitReferenceTarget } = operands;
        function isBlankCommandPanelPoint(point) {
          const hits = interaction.press.read(point);
          if (!blankCanvasGesture.isBlank({ ...hits, annotationHit: hits.blankAnnotationHit })) return false;
          if ((readMode() === "sketch-projection" || readMode() === "instance-sources" && instanceSourceCommand.instance?.type === "sketchProjection")
            && hitReferenceTarget(point.x, point.y)) return false;
          if (["hatch", "hatch-repair"].includes(readMode())
            && hatches.hatchFaceAt(point, { includeConstruction: hatchCommand.includeConstruction }).ok) return false;
          return true;
        }
        return Object.freeze({ ...interaction, isBlankCommandPanelPoint });
      }
      function createContextQuery({ editedFitPoints, canvasContextAnnotationHit }) {
        return window.CanvasContextQuery.create({
          currentScope, viewportScale, selectionScope: { sketch: isVisibleSketchId, element: isVisibleSketchElement },
          hitReferenceImageAt: (...args) => regions.hitReferenceImageAt(...args), isVisibleValue,
          canvasContextPointIsSelectable: point => isExplicitPoint(point) || isSelectableEndpointPoint(point), editedFitPoints,
          sketches: { isEditableSketchId, isVisibleSketchId, isEditableSketchElement: sketchContext.isEditableSketchElement,
            isVisibleSketchElement, activeSketchId, isActiveSketchConstraint, constraintSketchId },
          projections: { blockProjectionBundle, geometryInstanceBundle: geometryReads.geometryInstanceBundle },
          dimensions: { targetFromConstraint, defaultDimensionForTarget: dimensions.placement.defaultDimensionForTarget,
            effectiveDimensionAppearance, dimensionLayout: (...args) => dimensions.layout(...args) },
          annotations: { canvasContextAnnotationHit }, hatches: { resolvedHatchBoundary, hatchAppearanceForDisplay, hatchContainsSelectablePoint },
        });
      }
      return Object.freeze({ regions, dimensions: dimensionQueries, instances, geometry, operands, createInteraction, createContextQuery });
    }
    return Object.freeze({ policy, createQueries });
  }
  function createWorkspaceScene({ documentWorkspace, readServices, interaction, sessions, viewport, dimensionScope,
    dimensions, dimensionLabelForConstraint, annotationBounds, hitAnnotationElement, operandValues }, publishRegions) {
    const { reads: geometryReads, catalog, projections, hatches, geometryAppearance, dimensionAppearance } = readServices;
    const { sketches: sketchContext } = documentWorkspace;
    const { readMode } = interaction.lifecycle;
    const { hatchAppearanceForDisplay } = window.HatchData;
    const scene = createScene({ currentScope: documentWorkspace.workspace.current, dimensionScope, viewport, pointUsage: interaction.pointUsage,
      sketchContext, geometryAppearance, geometryReads, catalog, projections, hatches, dimensions,
      effectiveDimensionAppearance: dimensionAppearance.effectiveDimensionAppearance, dimensionLabelForConstraint,
      dimensionUsesExpression: documentWorkspace.parameters.dimensionUsesExpression, annotationBounds, hitAnnotationElement, hatchAppearanceForDisplay,
      targetFromConstraint: window.DimensionQueries.targetFromConstraint, drawingOrderOwner: window.DrawingOrder.drawingOrderOwner,
      referenceImageWorldToLocal: window.ReferenceImageGeometry.referenceImageWorldToLocal, pointInExpandedBox: window.GeometryBounds.pointInExpandedBox,
      readMode, readPendingCommand: () => sessions.pending.current, readConstraintCommand: () => sessions.targets.command, operandValues });
    function createQueries() {
      const queries = scene.createQueries();
      const { dimensions: dimensionHitQuery, instances: instanceHitQuery,
        operands: { hitConstraintOperand: queryConstraintOperand } } = queries;
      const { targets: constraintTargetSession } = sessions;
      function hitDimension(...args) { return dimensionHitQuery.hitDimension(...args); }
      function hitBlockInstance(...args) { return instanceHitQuery.hitBlockInstance(...args); }
      function hitConstraintOperand(pointer, type, hits = {}) { return queryConstraintOperand(pointer, type, constraintTargetSession.operands, hits); }
      const result = Object.freeze({ ...queries, hitDimension, hitBlockInstance, hitConstraintOperand });
      if (publishRegions) publishRegions(result.regions);
      return result;
    }
    function createRectangleSelection({ dimensionBounds, instanceSourceCommand, geometryInstanceCommand, sketchProjection, canvas, clearSelection, presentation }) {
      return window.RectangleSelectionFeature.create({ currentScope: dimensionScope, viewport,
        canvasSelection: interaction.selection, selectionScope: interaction.scope, sketches: sketchContext, pointUsage: interaction.pointUsage,
        appearance: geometryAppearance, geometryReads, projections, hatches, dimensionBounds, annotationBounds, hatchAppearanceForDisplay,
        readMode, instanceSourceCommand, geometryInstanceCommand, sketchProjection,
        releasePointer: id => { try { canvas.releasePointerCapture(id); } catch (_) {} },
        clearSelection, setHint: presentation.setHint, updateGeometrySelectionUI: presentation.updateGeometrySelectionUI, draw: presentation.draw });
    }
    function createRectangleWithDimensions(createTraversal, readDraggedDimension, selectionOptions) {
      const { selectionBounds, layer } = createTraversal({ currentScope: dimensionScope, readDraggedDimension });
      const selection = createRectangleSelection({ dimensionBounds: selectionBounds, ...selectionOptions });
      return Object.freeze({ ...selection, dimensionLayer: layer });
    }
    return Object.freeze({ ...scene, createQueries, createRectangleSelection, createRectangleWithDimensions });
  }
  function createSceneForWorkspace(options) { return createWorkspaceScene(options); }
  function create({ canvasHover, sameArcEndpoint, isActiveSketchConstraint,
    geometry: { hitPoint, hitEndpointPoint, hitExplicitPoint, hitLine, hitCircle, hitArcEndpoint, hitArc, hitSpline },
    scene: { hitHatchAt, hitReferenceImageAt, hitDimension, hitBlockRotationHandle, hitBlockInstance,
      hitDerivedGeometryForDrag, hitGeometryInstance, hitSketchIdentityElement, hitAnnotationElement, hitAnnotationTarget, activeSketchId,
      hitDerivedProjectionOperand, hitBlockProjectionOperand, hitReferenceTarget } }) {
    const press = window.CanvasPressQuery.create({
      geometry: { hitPoint, hitLine, hitCircle, hitArcEndpoint, hitArc, hitSpline },
      scene: { hitHatchAt, hitReferenceImageAt, hitDimension, hitBlockRotationHandle, hitBlockInstance,
        hitDerivedGeometryForDrag, hitGeometryInstance, hitSketchIdentityElement, hitAnnotationElement, hitAnnotationTarget, activeSketchId },
    });
    const hover = window.PointerHover.create({
      canvasHover, sameArcEndpoint, isActiveSketchConstraint,
      geometry: { hitEndpointPoint, hitExplicitPoint, hitLine, hitCircle, hitArcEndpoint, hitArc, hitSpline },
      scene: { hitDimension, hitDerivedProjectionOperand, hitBlockProjectionOperand, hitReferenceTarget, hitSketchIdentityElement,
        hitBlockInstance, hitGeometryInstance, hitAnnotationElement, hitHatchAt, hitReferenceImageAt,
        hitAnnotationInteraction: (x, y, anchorsOnly) => {
          const hit = hitAnnotationElement(x, y);
          return hit && !hit.element.blockProjection && (hit.part === "anchor" || !anchorsOnly && (["frame", "frame-enable"].includes(hit.part) || hit.textBody)) ? hit : null;
        } },
    });

    return Object.freeze({ press, hover });
  }
  function createAnnotatedWorkspaceScene({ annotationSpatial, ...options }, publishRegions) {
    const { hitAnnotationElement: queryAnnotationElement } = annotationSpatial;
    const scene = createWorkspaceScene({ ...options, hitAnnotationElement }, publishRegions);
    const { ordinarySelectionMode } = scene.policy;
    function hitAnnotationElement(x, y, options = {}) {
      return queryAnnotationElement(x, y, { activeOnly: !ordinarySelectionMode(), ...options });
    }
    return Object.freeze({ ...scene, hitAnnotationElement });
  }
  function createSceneWithAnnotationsForWorkspace(options) { return createAnnotatedWorkspaceScene(options); }
  function prepareSceneWithAnnotationsForWorkspace(shared = {}) {
    let completedRegions;
    function hitReferenceImageAt(...args) {
      if (completedRegions === undefined) throw new ReferenceError("Cannot access 'regionHitQuery' before initialization");
      return completedRegions.value.hitReferenceImageAt(...args);
    }
    function publishRegions(regions) { completedRegions = { value: regions }; }
    function createScene(options) { return createAnnotatedWorkspaceScene({ ...options, ...shared }, publishRegions); }
    return Object.freeze({ hitReferenceImageAt, createScene });
  }
  function prepareAuthoringSceneForWorkspace(shared = {}) {
    let completedGeometry;
    function readGeometry(binding) {
      if (completedGeometry === undefined) throw new ReferenceError(`Cannot access '${binding}' before initialization`);
      return completedGeometry.value;
    }
    function hitPoint(x, y) { const { hitPoint } = readGeometry("hitPoint"); return hitPoint(x, y); }
    function hitLine(x, y) { const { hitLine } = readGeometry("hitLine"); return hitLine(x, y); }
    function hitCircle(x, y) { const { hitCircle } = readGeometry("hitCircle"); return hitCircle(x, y); }
    function hitArc(x, y) { const { hitArc } = readGeometry("hitArc"); return hitArc(x, y); }
    function hitEndpointPoint(x, y) { const { hitEndpointPoint } = readGeometry("hitEndpointPoint"); return hitEndpointPoint(x, y); }
    function hitExplicitPoint(x, y) { const { hitExplicitPoint } = readGeometry("hitExplicitPoint"); return hitExplicitPoint(x, y); }
    function forSessions(sessions) {
      const preparation = prepareSceneWithAnnotationsForWorkspace({ ...shared, sessions });
      function createScene(options) {
        const scene = preparation.createScene(options);
        function createQueries() {
          const queries = scene.createQueries();
          const { hitPoint, hitLine, hitCircle, hitArc, hitEndpointPoint, hitExplicitPoint } = queries.geometry;
          completedGeometry = { value: { hitPoint, hitLine, hitCircle, hitArc, hitEndpointPoint, hitExplicitPoint } };
          return queries;
        }
        return Object.freeze({ ...scene, createQueries });
      }
      return Object.freeze({ ...preparation, createScene });
    }
    return Object.freeze({ previewHits: Object.freeze({ hitPoint, hitLine, hitCircle, hitArc }),
      endpointHits: Object.freeze({ hitEndpointPoint, hitExplicitPoint }), forSessions });
  }
  window.CanvasHitInteraction = Object.freeze({ prepareAuthoringSceneForWorkspace, create, createScene, createSceneForWorkspace, createSceneWithAnnotationsForWorkspace, prepareSceneWithAnnotationsForWorkspace });
})();
