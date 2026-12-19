/* Compose Canvas command routing and staged pointer/keyboard bindings. */
(() => {
  "use strict";
  function create(options) { return createFeature(options).inputs; }
  function createFeature({ readMode, readPending, readPendingConstraint, document, canvas, canvasSelection, clearSelection, canvasHover, draw, updateUI, updateGeometrySelectionUI, setHint, applicationText,
    annotationCommand, annotationDrag, startAnnotationAnchorConstraint, selectedDimensionLineGroup, isDimensionConstraintCommandActive, beginDimensionDrag,
    retargetDistancePlaceWithOperand, startDistanceValueInput, constraintTargetHint, handleConstraintOperandClick, constraintInputFeature, dimensionDragging,
    instanceSourceCommand, geometryInstanceCommand, sceneQueries, hitReferenceTarget, hitDerivedProjectionOperand, hitBlockProjectionOperand, operandElement, toggleSketchProjectionSource,
    clearSnap, selectionRectangle, hitHatchAt, drawingSnap, viewport, geometryRefForItem, resolveGeometryRef, snapForDrawing,
    createDrawingInput, transientAuthoring, addPoint, addPointSnapConstraints, solveAndRefresh, rejectRootSketchCreation, basicDrawingInput, handleLineClick, handleCenterlineClick, handleCircleCenterCrossClick,
    handleRectangleClick, handleSlotClick, handleFilletClick, handleCircleClick, handleArcClick, handleThreePointArcClick, handleSplineClick, executeTrimAt, offsetCommand,
    sameArcEndpoint, topmostDrawingOrderOwner, drawingOrderOwner, beginDerivedGeometryDrag, beginBlockDrag, beginReferenceImageDrag, buildDragSession, geometryDrag }) {
    const releasePanelFocus = () => { if (document.activeElement?.closest("#commandPanel")) document.activeElement.blur(); };
    const capturePointer = id => canvas.setPointerCapture(id);
    const annotationCommandInput = window.AnnotationCommandInput.create({
      getMode: readMode, getPending: readPending, getPendingConstraint: readPendingConstraint,
      annotationCommand, canvasSelection, clearSelection, annotationDrag, updateUI, draw,
      startAnchorConstraint: startAnnotationAnchorConstraint,
      releasePanelFocus,
    });
    const constraintCommandInput = constraintInputFeature ? constraintInputFeature.createInput({
      dragging: dimensionDragging, canvasSelection, constraintTargetHint, setHint, updateGeometrySelectionUI, draw,
    }) : window.ConstraintCommandInput.create({
      canDragDimensionGroup: hit => Boolean(selectedDimensionLineGroup(hit.constraint)),
      getPending: readPending, getPendingConstraint: readPendingConstraint, canvasSelection, canvasHover, isDimensionConstraintCommandActive,
      beginDimensionDrag, retargetDistancePlaceWithOperand, startDistanceValueInput, constraintTargetHint,
      handleConstraintOperandClick, setHint, updateGeometrySelectionUI, draw,
    });

    const operandHits = sceneQueries ? sceneQueries.operands : { hitReferenceTarget, hitDerivedProjectionOperand, hitBlockProjectionOperand };
    const regionHits = sceneQueries?.regions;
    const hitHatch = sceneQueries
      ? p => regionHits.hitHatchAt(p.x, p.y, { activeOnly: false })
      : p => hitHatchAt(p.x, p.y, { activeOnly: false });
    const instanceCommandInput = window.InstanceCommandInput.create({
      getMode: readMode, instanceSourceCommand, geometryInstanceCommand, hitReferenceTarget: operandHits.hitReferenceTarget,
      hitDerivedProjectionOperand: operandHits.hitDerivedProjectionOperand, hitBlockProjectionOperand: operandHits.hitBlockProjectionOperand,
      operandElement, toggleSketchProjectionSource, clearSnap, selectionRectangle, hitHatch,
      capturePointer,
      snapForDrawing: point => geometryInstanceCommand.activeInput === "origin"
        ? drawingSnap.resolve(point, 10 / viewport.scale, snap => Boolean(window.PatternInstanceModel.relationFromSnap(geometryInstanceCommand.pending, snap, geometryRefForItem, resolveGeometryRef)))
        : snapForDrawing(point),
      getSnap: () => drawingSnap.active, setHint, applicationText,
      releasePanelFocus,
    });

    const basicInput = basicDrawingInput || { line: handleLineClick, rectangle: handleRectangleClick, slot: handleSlotClick,
      circle: handleCircleClick, arc: handleArcClick, threePointArc: handleThreePointArcClick };
    const drawingCommandInput = createDrawingInput ? createDrawingInput() : window.BasicDrawingTools.createCanvasInput({
      point: { transientAuthoring, snapForDrawing, drawingSnap, addPoint, addPointSnapConstraints, clearSnap, canvasSelection, solveAndRefresh },
      drawing: { getMode: readMode, rejectRootSketchCreation, handleLineClick: basicInput.line, handleCenterlineClick,
      handleCircleCenterCrossClick, handleRectangleClick: basicInput.rectangle, handleSlotClick: basicInput.slot, handleFilletClick,
      handleCircleClick: basicInput.circle, handleArcClick: basicInput.arc, handleThreePointArcClick: basicInput.threePointArc,
      handleSplineClick, executeTrimAt, offsetCommand },
    });

    const canvasSelectionInteraction = window.CanvasSelectionInteraction.create({
      canvasSelection, clearSelection, sameArcEndpoint, topmostDrawingOrderOwner, drawingOrderOwner,
      beginDerivedGeometryDrag, beginBlockDrag, beginDimensionDrag, beginReferenceImageDrag,
      buildDragSession, geometryDrag, selectionRectangle,
      capturePointer, setHint, applicationText, updateGeometrySelectionUI, draw,
    });

    function overviewIdentity(hit, target) {
      if (hit || target?.kind !== "arc-endpoint") return hit;
      // 円弧の端点は本体より少し広い範囲でドラッグを開始できる。
      const arc = target.item.arc;
      return { kind: "arc", item: arc, sketchId: arc.sketchId };
    }
    function overviewHoverTarget(point) {
      const hit = sceneQueries.geometry.hitSketchIdentityElement(point.x, point.y, { allowInactiveGeometry: true });
      return hit || overviewIdentity(hit, sceneQueries.geometry.overviewDragTarget(point, hit));
    }
    function beginOverviewSelection(event, pointer, hit, inspect) {
      const target = sceneQueries.geometry.overviewDragTarget(pointer, hit);
      const selected = overviewIdentity(hit, target);
      if (!selected) return false;
      inspect(event, selected);
      if (target) {
        const plan = buildDragSession(target.kind, target.item, pointer);
        if (plan) geometryDrag.begin(event, plan);
        else setHint(applicationText("固定またはロックされた図形は動かせません", "Fixed or locked geometry cannot be moved"));
      }
      return true;
    }

    const inputs = Object.freeze({ instance: instanceCommandInput, annotation: annotationCommandInput, constraint: constraintCommandInput, drawing: drawingCommandInput, selection: canvasSelectionInteraction });
    function bindPointer(pointer, { canvasNavigation, drawingPreview, recordHistory, referenceImageInteraction,
      dimensionDrag = dimensionDragging?.command, pointerHover, updateHatchPreview, updateFilletRadiusPlacement, updatePendingDistanceRetargetHover,
      hitDimension, hitSketchIdentityElement, press }) {
      return pointer.bind({ canvasNavigation, drawingPreview, canvasHover, clearSnap, draw, transientAuthoring, recordHistory,
        selectionRectangle, annotationDrag, referenceImageInteraction, dimensionDrag, geometryDrag, pointerHover,
        getMode: readMode, getPendingCommand: readPending, getPendingConstraintCommand: readPendingConstraint,
        updateHatchPreview, updateFilletRadiusPlacement, updatePendingDistanceRetargetHover, hitDimension, hitSketchIdentityElement,
        press: { ...press, isOverview: sceneQueries?.isOverview, overviewHoverTarget,
          beginOverviewSelection: (event, point, hit) => beginOverviewSelection(event, point, hit, press.selectInactive),
          activation: { ...press.activation, selection: canvasSelection },
          worldPoint: viewport.canvasPoint, screenPoint: viewport.canvasScreenPoint, inputs } });
    }
    function bindPointerForEditing(pointer, { canvasNavigation, drawingPreview, recordHistory, referenceImageInteraction, pointerHover,
      hatch, fillet, offset, spline, splineEditing, blockPlacement, annotationInput, dimensionValues, dimensions,
      identity, expressions, discardMoves, enterBlock, activateSketch, finishSketch, query, closeContextMenu, blankGesture,
      updatePendingDistanceRetargetHover, hitDimension, hitSketchIdentityElement }) {
      return bindPointer(pointer, { canvasNavigation, drawingPreview, recordHistory, referenceImageInteraction, pointerHover,
        updateHatchPreview: hatch.updateHatchPreview, updateFilletRadiusPlacement: fillet.update, updatePendingDistanceRetargetHover, hitDimension, hitSketchIdentityElement,
        press: { discardMove: () => discardMoves({ discard: true }), selectInactive: identity.selectInactive, prepareSelection: identity.prepareSelection,
          activation: { finishSketch, finalizeSpline: spline.doubleClick, submitOffset: offset.submit, startAnnotationEdit: annotationInput.start,
            editOverviewTarget(point, hit) {
              const selected = hit || overviewIdentity(hit, sceneQueries.geometry.overviewDragTarget(point, hit));
              if (!selected) return false;
              activateSketch(selected.sketchId);
              if (!sceneQueries.isOverview()) identity.selectIdentity(selected);
              return true;
            },
            startHatchBoundaryRepair: hatch.startHatchBoundaryRepair,
            startDimensionEdit: hit => dimensionValues.startEdit(hit), startDistanceValue: point => dimensions.startDistanceValueInput(point), submitDistance: dimensionValues.submit,
            constraintDoubleClick: (hitP, hitL, point) => dimensions.targetDoubleClick(hitP, hitL, point), enterBlock, beginSplineEdit: splineEditing.begin },
          query, closeContextMenu, ...expressions.pointerReferences, commitHatch: hatch.commitHatchAt, calibrateImage: referenceImageInteraction.calibrationClick,
          placeFilletRadius: fillet.submit, placeBlock: blockPlacement.click, blankGesture } });
    }
    function createKeyboard({ window: browserWindow, menus, sketchMove, constraintStatusView, dimensionInput, shortcuts,
      isGeometryMode, projection, referenceImage, splineEditing, blockPlacement,
      pendingCommandSession, cancelPendingCommand, constraintTargetSession, cancelConstraintTargetCommand, drawing,
      finishSpline, finishProjection, finishHatch, removeSplinePoint, offset, readPointer,
      deleteSelection, completeLineLength, isTextEditingTarget }) {
      return window.KeyboardInput.create({ window: browserWindow, menus, sketchMove, constraintStatusView, dimensionInput, shortcuts,
        readMode, isGeometryMode, instances: geometryInstanceCommand, projection, referenceImage, splineEditing, blockPlacement, annotationDrag,
        pendingCommandSession, cancelPendingCommand, constraintTargetSession, cancelConstraintTargetCommand, drawing,
        hasSelection: canvasSelection.hasSelection, clearSelection, annotation: annotationCommand, finishSources: instanceSourceCommand.finish,
        finishSpline, finishProjection, finishHatch, removeSplinePoint, offset, readPointer, deleteSelection, completeLineLength,
        isTextEditingTarget, setHint, updateUI, draw });
    }
    return Object.freeze({ inputs, bindPointer, bindPointerForEditing, createKeyboard });
  }
  window.CanvasCommandInputs = Object.freeze({ create, createFeature });
})();
