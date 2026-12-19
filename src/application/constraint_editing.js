/* Connect selection capabilities, constraint targeting and dimension placement over shared sessions. */
(() => {
  "use strict";
  function createFailureReporter({ documentWorkspace, solvingWorkspace, presentation, insertion, recordHistory, sessions, clearSelection }) {
    const { workspace, sketches: { constraintSketchId, sketchName }, parameters } = documentWorkspace;
    const { scopeQuery, solveState, checkpoint, analysis } = solvingWorkspace;
    const { applicationText: t } = presentation.settings;
    return async function reportConstraintFailure({ attempts = [], fixedTargets = [], solved, retain, committed,
      allowRetention = true, ...details }) {
      if (solved.parameterError || solved.parameterNonConvergent || !(attempts.length || fixedTargets.length)) return;
      try {
        const scope = workspace.current();
        const points = scope.points;
        const expressions = attempts.map(c => c.expression);
        const failedSketchId = solved.dependent?.sketchId || solved.sketchId ||
          (attempts.length ? constraintSketchId(attempts[0]) : fixedTargets[0].sketchId);
        const canKeep = allowRetention && !details.duplicate && !details.collapse && !details.dependentOnly &&
          (!solved.success || solved.dependent?.success === false || solved.result.errorNorm > solvingWorkspace.acceptError);
        const related = scopeQuery.relatedConstraints(attempts, failedSketchId, fixedTargets);
        const alert = presentation.constraintFeedback.relatedAlert({
          ...details, ...related, attempts, fixedTargets, failedSketchId, sketchName, canKeep,
        });
        // Capture attempted values now, but let rollback and input refresh finish before taking focus.
        await Promise.resolve();
        const choice = await presentation.requestChoice(alert);
        if (!canKeep || choice !== "keep" || workspace.current() !== scope || scope.points !== points) return;

        // Reapply only the requested settings to the restored model. Never copy
        // positions from an unsuccessful solve, or run another solve on acceptance.
        const before = checkpoint.captureValues();
        try {
          let edits = attempts;
          if (retain) edits = retain();
          else if (details.editing) {
            attempts.forEach((c, i) => { c.expression = expressions[i]; });
          } else {
            for (const c of attempts) insertion.push(c, c.sketchId);
          }
          if (edits.some(window.DimensionQueries.isDimensionConstraint)) parameters.evaluateParameterNamespace(scope);
          for (const item of edits) {
            item.pendingConflictSketchId = failedSketchId;
            solveState.setSketchSolveError(item.sketchId, solved.dependent?.result || solved.result, failedSketchId);
          }
        } catch (error) {
          checkpoint.restoreValues(before);
          presentation.setHint(parameters.parameterErrorText(error), "error");
          return;
        }
        sessions.pending.cancel(null);
        sessions.targets.reset();
        clearSelection();
        analysis.invalidate();
        if (committed) committed();
        else recordHistory("未解決の拘束を保持");
        presentation.setHint(t("形状を維持しました。ツリーの警告を確認してください", "Geometry kept. Review the warnings in the tree."), "error");
        presentation.updateUI();
        presentation.draw();
      } catch (error) {
        // A diagnostic must never interrupt the failed command's recovery.
        presentation.log(error.message);
      }
    };
  }

  function prepare() {
    let feature;
    function requireFeature(binding) {
      if (feature === undefined) throw new ReferenceError(`Cannot access '${binding}' before initialization`);
      return feature;
    }
    function createPreparedWorkspace(options) {
      const completed = createForWorkspace(options);
      feature = completed;
      return completed;
    }
    function prepareForWorkspace({ documentWorkspace, interaction, sessions, presentation, viewport, placement, valueInput,
      bounds, minimumLineLength }) {
      const values = prepareDimensionValues({ workspace: documentWorkspace.workspace, sketches: documentWorkspace.sketches,
        bounds, minimumLineLength });
      function createDimensionValues(options) {
        return values.createForEditing({ ...options, parameters: documentWorkspace.parameters, interaction, pending: sessions.pending,
          presentation, viewport, placement, valueInput, addDistanceConstraintFromTarget });
      }
      function createDimensionValuesWithSolving({ solver, checkpoint, parameters: stabilization, acceptError }, options) {
        return createDimensionValues({ ...options, solver, checkpoint, stabilization, acceptError });
      }
      function createEditing(options) {
        const defaults = {};
        if (!Object.hasOwn(options, "isGeometryMode")) defaults.isGeometryMode = interaction.isGeometryMode;
        if (!Object.hasOwn(options, "clearSelection")) defaults.clearSelection = interaction.clearSelection;
        if (!Object.hasOwn(options, "updateToolbar")) defaults.updateToolbar = presentation.updateToolbar;
        if (!Object.hasOwn(options, "updateConstraintButtons")) defaults.updateConstraintButtons = updateConstraintButtons;
        return createPreparedWorkspace({ ...defaults, ...options, documentWorkspace, interaction, sessions, presentation, viewport, placement, valueInput });
      }
      return Object.freeze({ createDimensionValues, createDimensionValuesWithSolving, createEditing });
    }
    function cancelConstraintTargetCommand(message) { return requireFeature("constraintTargetCommand").targets.cancel(message); }
    function startDistanceValueInput(pointer) { return requireFeature("dimensionPlacementCommand").dimensions.startDistanceValueInput(pointer); }
    function startDistanceResolution(resolution, pointer) { return requireFeature("dimensionPlacementCommand").dimensions.startDistanceResolution(resolution, pointer); }
    function updateConstraintButtons() { requireFeature("constraintControlsView").controls.view.update(); }
    function commitNewConstraint(...args) { return requireFeature("constraintCommitCommand").commitCommand.ordinary(...args); }
    function addConstraintIfMissing(...args) { return requireFeature("constraintCommitCommand").commitCommand.ifMissing(...args); }
    function addDistanceConstraintFromTarget(...args) { return requireFeature("constraintCommitCommand").commitCommand.dimension(...args); }
    return Object.freeze({ prepareForWorkspace, createForWorkspace: createPreparedWorkspace, cancelConstraintTargetCommand, startDistanceValueInput,
      startDistanceResolution, updateConstraintButtons, commitNewConstraint, addConstraintIfMissing, addDistanceConstraintFromTarget });
  }
  function create({ session, selection, pending, candidates, lifecycle, valueInput,
    resolveConstraintIntent, constraintOperandsFromSelection, activeSketchId, isGeometryMode,
    elementSketchId, canEditSketch, findLineFixedConstraint, selectedGeometryItems,
    guardSketchEdit, guardSelectionEdit, startAnnotationAnchorConstraint,
    constraintLabel, clearSelection, trimConstraintSelection, commitConstraintResolution, syncSelectionFromConstraintOperands,
    updateToolbar, updateConstraintButtons, setHint, constraintTargetHint, draw, blurConstraintControl,
    addConstraint, annotationAnchorConstraints, hitConstraintOperand, invalidConstraintTargetHint,
    toggleGeometryFixedOperand, toggleSelectedFixed, updateGeometrySelectionUI, types,
    isPlacingInstance, geometryInstanceBundle, targetFromConstraint, cancelPendingCommand, selectedPrimitives,
    placement, angleDegrees, angleDimensionAngles, readOnlyDimensionConstraintForPlacement, addReadOnlyDimensionConstraint,
    makeConstraintOperand, sameConstraintOperand, applicationText, log }) {
    const selectionQuery = window.ConstraintSelectionQuery.create({ session, selection, candidates,
      resolveConstraintIntent, constraintOperandsFromSelection, activeSketchId, isGeometryMode,
      elementSketchId, canEditSketch, findLineFixedConstraint, selectedGeometryItems });
    function canStart() { return guardSketchEdit(activeSketchId(), "create") && guardSelectionEdit("constraint"); }
    const targets = window.ConstraintTargetCommand.create({ session, startAnnotationAnchorConstraint, canStart,
      prepareStart: lifecycle.prepareConstraintStart, prepareCancel: lifecycle.prepareConstraintCancel,
      constraintLabel, clearSelection, constraintOperandsFromSelection, trimConstraintSelection,
      resolveConstraintIntent, startDistanceResolution: (resolution, pointer) => dimensions.startDistanceResolution(resolution, pointer),
      commitConstraintResolution, syncSelectionFromConstraintOperands, updateToolbar, updateConstraintButtons, setHint, constraintTargetHint,
      draw, blurConstraintControl, canCompleteConstraintCommand: type => selectionQuery.canComplete(type),
      distanceTargetFromSelection: () => selectionQuery.distanceTarget(), startDistanceCommand: () => dimensions.startDistanceCommand(),
      addConstraint, annotationAnchorConstraints, hitConstraintOperand, invalidConstraintTargetHint,
      toggleGeometryFixedOperand, toggleSelectedFixed, updateGeometrySelectionUI,
      startDistanceValueInput: pointer => dimensions.startDistanceValueInput(pointer), types,
    });
    const dimensions = window.DimensionPlacementCommand.create({ session, selection, getPending: pending.read, setPending: pending.replace,
      guardSketchEdit, isPlacingInstance, geometryInstanceBundle, targetFromConstraint, cancelPendingCommand,
      cancelConstraintTargetCommand: message => targets.cancel(message), canStart, prepareStart: lifecycle.prepareDimensionStart,
      selectMode: lifecycle.selectMode, constraintOperandsFromSelection, constraintResolutionFromCurrentSelection: type => selectionQuery.resolution(type),
      selectedPrimitives, placement, angleDegrees, angleDimensionAngles, readOnlyDimensionConstraintForPlacement,
      addReadOnlyDimensionConstraint, activeSketchId, syncSelectionFromConstraintOperands,
      makeConstraintOperand, hitConstraintOperand, sameConstraintOperand, resolveConstraintIntent,
      hideDimensionValueInput: valueInput.hide, syncDimensionValueInput: valueInput.sync, focusDimensionValueInput: valueInput.focus,
      applicationText, setHint, log, updateConstraintButtons, updateToolbar, draw,
    });
    function createCommandInput({ canvasHover, canvasPoint, referenceTargetFromOperand }) {
      const hover = window.ConstraintCommandInput.createRetargetHover({
        getPending: pending.read, canvasHover, hitConstraintOperand, sameConstraintOperand,
        resolveConstraintIntent, referenceTargetFromOperand, Circle: types.Circle, Arc: types.Arc,
      });
      function createFeature() {
        return window.ConstraintCommandInput.createFeature({
          canvasHover, canvasPoint, pending, targets: session, placement: dimensions, constraints: targets,
        });
      }
      function createWithDragging({ viewport, currentScope, sketches, readServices, pointer, clearSnap, updateUI, recordHistory }) {
        const input = createFeature();
        const dragging = window.DimensionDragFeature.create({ placement, viewport, canvasSelection: selection, currentScope,
          constraintSketchId: sketches.constraintSketchId, isEditableSketchId: sketches.isEditableSketchId,
          isVisibleSketchId: readServices.geometryAppearance.isVisibleSketchId, effectiveDimensionAppearance: readServices.dimensionAppearance.effectiveDimensionAppearance,
          isVisibleValue: readServices.geometryAppearance.isVisibleValue, guardSketchEdit, commandInput: input.dimension, setHint, clearSnap, hypot2: window.GeometrySolver.hypot2,
          beginPointer: pointer.markThenCapture, endPointer: pointer.release,
          draw, updateUI, updateGeometrySelectionUI, syncDimensionValueInput: valueInput.sync, recordHistory });
        return Object.freeze({ input, dragging });
      }
      return Object.freeze({ updateHover: hover.update, createFeature, createWithDragging });
    }
    function createCommit({ isReferenceSourceSketchId, descendantSketchIds, wouldCreateReferenceCycle, ...options }) {
      const { command, readOnly } = window.ConstraintCommitCommand.createWithDimensions({ ...options,
        canvasSelection: selection, guardSketchEdit, activeSketchId, targetFromConstraint, clearSelection, setHint, draw, log, applicationText,
        resolveSelection: type => selectionQuery.resolution(type),
        startDistanceResolution: (resolution, pointer) => dimensions.startDistanceResolution(resolution, pointer),
        isReferenceSourceSketchId, descendantSketchIds, wouldCreateReferenceCycle });
      function createIntentResolver({ operands, types: intentTypes, isActiveSketchElement, isEditableSketchElement }) {
        return window.ConstraintIntentResolver.create({ candidates, operands, types: intentTypes, activeSketchId,
          isReferenceSourceSketchId, wouldCreateReferenceCycle, isActiveSketchElement, isEditableSketchElement,
          descendantSketchIds, applicationText, invalidConstraintTargetHint });
      }
      return Object.freeze({ command, readOnly, createIntentResolver });
    }
    function createFixedEditing({ operandElement, guardSketchProjectionShapeEdit, findArcEndpointFixedConstraint, arcEndpointPoint,
      currentScope, sameConstraintDisplayElement, deleteElements, commitNewConstraint, solveAndRefresh }) {
      const operand = window.FixedToggleCommand.createOperand({ modelTypes: window.GeometrySolver, guardSketchEdit, elementSketchId,
        operandElement, guardSketchProjectionShapeEdit, applicationText, findLineFixedConstraint, findArcEndpointFixedConstraint,
        arcEndpointPoint, currentScope, sameConstraintDisplayElement, deleteElements, commitNewConstraint, solveAndRefresh });
      function createSelection({ blockDefinitionById, updateUI, recordHistory, snapshotModelState, restoreModelState,
        pushModelConstraint, solveSketchAndDependents, acceptError, refreshConstraintAnalysis, reportConstraintFailure }) {
        return window.FixedToggleCommand.createSelection({ modelTypes: window.GeometrySolver, guardSelectionEdit, canvasSelection: selection,
          blockDefinitionById, setHint, clearSelection, updateUI, draw, recordHistory, findArcEndpointFixedConstraint, deleteElements,
          log, arcEndpointPoint, guardSketchProjectionShapeEdit, applicationText, snapshotModelState, commitNewConstraint, restoreModelState,
          selectedFixedBatchTargets: () => selectionQuery.fixedBatch(), fixedBatchIsFullyFixed: batch => selectionQuery.fullyFixed(batch),
          findLineFixedConstraint, pushModelConstraint, currentScope, solveSketchAndDependents, acceptError, refreshConstraintAnalysis, reportConstraintFailure });
      }
      return Object.freeze({ operand, createSelection });
    }
    function createControls({ document, constraintButtons, constraintMenuButtons, fixPointBtn, hasSelection, isOverview, translatedExactText }) {
      const view = window.ConstraintControlsView.create({ document, constraintButtons, constraintMenuButtons, fixPointBtn, isGeometryMode,
        prepareGeometryControls: () => {
          if (pending.current?.type?.startsWith("distance") && !pending.current.target?.annotationAnchor && !pending.current.target?.interval) {
            const target = selectionQuery.distanceTarget();
            if (!target || target.kind === "invalid") cancelPendingCommand("寸法入力をキャンセルしました");
          }
        },
        getCommandType: () => session.command?.type, fixedToggleAllowed: () => isOverview?.() || selectionQuery.fixedToggleAllowed(),
        hasSelection, translatedExactText, applicationText });
      function createBinding(withDrawingSketch) {
        const control = window.ConstraintControlCommand.create({ constraintTargetSession: session,
          cancelConstraintTargetCommand: message => targets.cancel(message), constraintLabel, startAnnotationAnchorConstraint,
          startConstraintTargetCommand: type => targets.start(type), canApplyConstraint: type => selectionQuery.canApply(type),
          startDistanceCommand: () => dimensions.startDistanceCommand(), cancelPendingCommand, updateToolbar, updateConstraintButtons,
          addConstraint, isGeometryMode, hasSelection, toggleSelectedFixed });
        return window.ConstraintControlsView.createBinding({ constraintButtons, constraintMenuButtons, fixPointBtn,
          onConstraint: withDrawingSketch ? type => withDrawingSketch(constraintLabel(type), () => control.activate(type)) : control.activate,
          onFixed: withDrawingSketch ? () => withDrawingSketch(constraintLabel("fixed"), control.activateFixed) : control.activateFixed });
      }
      function bindForEditing(withDrawingSketch) {
        const constraintControlBinding = createBinding(withDrawingSketch);
        constraintControlBinding.bind();
      }
      return Object.freeze({ view, createBinding, bindForEditing });
    }
    return Object.freeze({ selectionQuery, targets, dimensions, createControls, createCommit, createCommandInput, createFixedEditing });
  }
  // Construct feedback first and share its live session with editing and staged input.
  function createWithFeedback({ constraintButtons, feedback, readLanguage, session, applicationText, ...options }) {
    const presentation = window.ConstraintControlsView.createFeedback({
      constraintButtons, feedback, readLanguage, applicationText,
      readOperands: () => session.operands,
    });
    const editing = create({ ...options, session, applicationText, constraintLabel: presentation.label,
      constraintTargetHint: presentation.targetHint, invalidConstraintTargetHint: presentation.invalidTargetHint });
    return Object.freeze({ ...editing, constraintTargetHint: presentation.targetHint });
  }
  // Assemble control presentation and provisional input together; binding stays explicit.
  function createWithControls({ retargeting, controls, ...options }) {
    const editing = createWithFeedback(options);
    const input = editing.createCommandInput(retargeting);
    const controlPresentation = editing.createControls({ ...controls,
      constraintButtons: options.constraintButtons, hasSelection: options.selection.hasSelection });
    return Object.freeze({ ...editing, input, controls: controlPresentation });
  }
  function createForEditing({ document, controls, interaction, sessions, sketches, presentation, operands, viewport, annotationFeature, instances,
    valueInput, resolveConstraintIntent, isGeometryMode, findLineFixedConstraint, clearSelection, commitConstraintResolution,
    updateToolbar, updateConstraintButtons, blurConstraintControl = window.ConstraintControlsView.createFocus({ document }).blur, addConstraint, hitConstraintOperand,
    toggleGeometryFixedOperand, toggleSelectedFixed, geometryInstanceBundle, cancelPendingCommand, placement,
    readOnlyDimensionConstraintForPlacement, addReadOnlyDimensionConstraint }) {
    const { selection, access, lifecycle, hover } = interaction;
    const { activeSketchId, elementSketchId, canEditSketch } = sketches;
    const { settings, constraintFeedback: feedback, setHint, draw, updateGeometrySelectionUI, log } = presentation;
    const { applicationText, translatedExactText } = settings;
    const { candidates, operands: values, fromSelection: constraintOperandsFromSelection, syncSelection: syncSelectionFromConstraintOperands } = operands;
    const { referenceTargetFromOperand, makeConstraintOperand, sameConstraintOperand } = values;
    const { selectedGeometryItems, trimConstraintSelection, selectedPrimitives } = selection;
    const { guardSketchEdit, guardSelectionEdit } = access;
    const { Circle, Arc } = window.GeometrySolver;
    const { targetFromConstraint, angleDegrees, angleDimensionAngles } = window.DimensionQueries;
    const editing = createWithControls({
      retargeting: { canvasHover: hover, canvasPoint: viewport.canvasPoint, referenceTargetFromOperand },
      controls: { document, constraintMenuButtons: controls.constraintMenuButtons, fixPointBtn: controls.fixPointBtn, isOverview: sketches.isOverview, translatedExactText },
      constraintButtons: controls.constraintButtons, feedback, readLanguage: () => settings.language,
      session: sessions.targets, selection, pending: sessions.pending, candidates, lifecycle, valueInput,
      resolveConstraintIntent, constraintOperandsFromSelection, activeSketchId, isGeometryMode,
      elementSketchId, canEditSketch, findLineFixedConstraint, selectedGeometryItems, guardSketchEdit, guardSelectionEdit,
      startAnnotationAnchorConstraint: annotationFeature.startAnchorConstraint, clearSelection, trimConstraintSelection,
      commitConstraintResolution, syncSelectionFromConstraintOperands, updateToolbar, updateConstraintButtons, setHint, draw, blurConstraintControl,
      addConstraint, annotationAnchorConstraints: annotationFeature.anchors, hitConstraintOperand, toggleGeometryFixedOperand, toggleSelectedFixed,
      updateGeometrySelectionUI, types: { Circle, Arc }, isPlacingInstance: instances.isPlacing, geometryInstanceBundle, targetFromConstraint,
      cancelPendingCommand, selectedPrimitives, placement, angleDegrees, angleDimensionAngles, readOnlyDimensionConstraintForPlacement,
      addReadOnlyDimensionConstraint, makeConstraintOperand, sameConstraintOperand, applicationText, log,
    });
    function createCommitForWorkspace({ workspace, checkpoint, insertion, redundancy, solving, stabilization, referenceState,
      solvePreparation, lineCollapseQuery, acceptError, refreshConstraintAnalysis, recordHistory, now, reportConstraintFailure }) {
      const { constraintTargetsAreActive, constraintSketchId, isReferenceSourceSketchId, descendantSketchIds, sketchName } = sketches;
      const { isDimensionConstraint, isReadOnlyDimension, measuredConstraintTargetValue } = window.DimensionQueries;
      return editing.createCommit({
        linesAreParallel: candidates.linesAreParallel, assignSketch: insertion.assignSketch, probeRedundancy: redundancy.probeCandidate,
        currentScope: workspace.current, forgetConstraint: redundancy.forgetConstraint, constraintTargetsAreActive,
        snapshotModelState: checkpoint.captureValues, restoreModelState: checkpoint.restoreValues, solvePreparation, pushModelConstraint: insertion.push,
        solveConstraintComponentAndDependents: solving.solveConstraintComponentAndDependents,
        isDimensionConstraint, isReadOnlyDimension, stabilizeActiveParameterNamespace: stabilization.stabilize,
        constraintSketchId, lineCollapseQuery, redundantConstraintInfo: redundancy.redundantConstraintInfo, acceptError, measuredConstraintTargetValue,
        refreshConstraintAnalysis, updateUI: presentation.updateUI, recordHistory, isReferenceSourceSketchId, descendantSketchIds,
        wouldCreateReferenceCycle: referenceState.wouldCreateReferenceCycle, sketchName, now, reportConstraintFailure,
      });
    }
    function createCommitWithIntentForWorkspace(options) {
      const commit = createCommitForWorkspace(options);
      const { createIntentResolver } = commit;
      const { PointOnSplineConstraint, SplineLineTangentConstraint, SplineSplineTangentConstraint } = window.GeometrySolver;
      const intentResolver = createIntentResolver({ operands: values,
        types: { PointOnSplineConstraint, SplineLineTangentConstraint, SplineSplineTangentConstraint },
        isActiveSketchElement: sketches.isActiveSketchElement, isEditableSketchElement: sketches.isEditableSketchElement });
      return Object.freeze({ ...commit, intentResolver });
    }
    return Object.freeze({ ...editing, createCommitForWorkspace, createCommitWithIntentForWorkspace });
  }
  function createForWorkspace({ documentWorkspace, sessions, readServices, fixedState: sharedFixedState, ...options }) {
    const { operands, presentation } = options;
    let commit, fixedOperand, fixedSelection;
    function readCommit() { return commit?.result; }
    function readOnlyDimensionConstraintForPlacement(target, value, dimension, options = {}) {
      return readCommit().readOnly.forPlacement(target, value, dimension, options);
    }
    function addReadOnlyDimensionConstraint(...args) { return readCommit().command.readOnly(...args); }
    const readOnlyDimensions = Object.freeze({ forPlacement: readOnlyDimensionConstraintForPlacement, add: addReadOnlyDimensionConstraint });
    const editing = createForEditing({ ...options, sessions, sketches: documentWorkspace.sketches,
      geometryInstanceBundle: options.geometryInstanceBundle === undefined ? readServices?.reads?.geometryInstanceBundle : options.geometryInstanceBundle,
      findLineFixedConstraint: options.findLineFixedConstraint === undefined ? sharedFixedState?.findLineFixedConstraint : options.findLineFixedConstraint,
      readOnlyDimensionConstraintForPlacement, addReadOnlyDimensionConstraint,
      resolveConstraintIntent: (type, operands) => readCommit().intentResolver.resolve(type, operands),
      commitConstraintResolution: (...args) => readCommit().command.resolution(...args),
      addConstraint: type => readCommit().command.fromSelection(type),
      toggleGeometryFixedOperand: operand => fixedOperand.toggle(operand),
      toggleSelectedFixed: () => fixedSelection.toggle(),
      cancelPendingCommand: message => sessions.pending.cancel(message),
    });
    const { createCommitWithIntentForWorkspace: createCommit, createFixedEditing: createFixed } = editing;
    function createCommitWithIntentForWorkspace(input) {
      const inputs = { ...input, workspace: documentWorkspace.workspace };
      const result = createCommit(inputs);
      commit = Object.freeze({ result, inputs });
      return result;
    }
    function createCommitWithSolving({ checkpoint, solving, parameters: stabilization, acceptError }, options) {
      return createCommitWithIntentForWorkspace({ ...options, checkpoint, solving, stabilization, acceptError });
    }
    function createFixedEditing(input) {
      const result = createFixed(input);
      fixedOperand = result.operand;
      const { createSelection } = result;
      function createSelectionForWorkspace(input) {
        const command = createSelection(input);
        fixedSelection = command;
        return command;
      }
      return Object.freeze({ ...result, createSelection: createSelectionForWorkspace });
    }
    function createFixedForWorkspace({ projection, fixedState = sharedFixedState, selectionHighlight, deleteElements, commitNewConstraint, solveAndRefresh }) {
      const result = createFixedEditing({ operandElement: operands.operands.operandElement,
        guardSketchProjectionShapeEdit: projection.guardSketchProjectionShapeEdit,
        findArcEndpointFixedConstraint: fixedState.findArcEndpointFixedConstraint, arcEndpointPoint: window.GeometryKernel.arcEndpointPoint,
        currentScope: documentWorkspace.workspace.current, sameConstraintDisplayElement: selectionHighlight.sameConstraintDisplayElement,
        deleteElements, commitNewConstraint, solveAndRefresh });
      function createSelectionForWorkspace({ checkpoint, insertion, solving, acceptError, refreshConstraintAnalysis, recordHistory, reportConstraintFailure }) {
        return result.createSelection({ blockDefinitionById: readServices.catalog.blockDefinitionById,
          updateUI: presentation.updateUI, recordHistory, snapshotModelState: checkpoint.captureValues, restoreModelState: checkpoint.restoreValues,
          pushModelConstraint: insertion.push, solveSketchAndDependents: solving.solveSketchAndDependents, acceptError, refreshConstraintAnalysis, reportConstraintFailure });
      }
      return Object.freeze({ ...result, createSelectionForWorkspace });
    }
    function createFixedFromCommitForWorkspace(options) {
      const result = createFixedForWorkspace(options);
      function createSelectionForWorkspace() {
        if (commit === undefined) throw new ReferenceError("Cannot access 'constraintCommitCommand' before initialization");
        return result.createSelectionForWorkspace(commit.inputs);
      }
      return Object.freeze({ ...result, createSelectionForWorkspace });
    }
    function createWithDraggingForWorkspace({ pointer, clearSnap, recordHistory }) {
      return editing.input.createWithDragging({ viewport: options.viewport, currentScope: documentWorkspace.workspace.current,
        sketches: documentWorkspace.sketches, readServices, pointer, clearSnap, updateUI: presentation.updateUI, recordHistory });
    }
    return Object.freeze({ selectionQuery: editing.selectionQuery, targets: editing.targets, dimensions: editing.dimensions,
      createControls: editing.createControls, createCommandInput: editing.createCommandInput,
      constraintTargetHint: editing.constraintTargetHint, input: Object.freeze({ ...editing.input, createWithDraggingForWorkspace }), controls: editing.controls,
      createCommitWithIntentForWorkspace, createCommitWithSolving, createFixedEditing, createFixedForWorkspace, createFixedFromCommitForWorkspace, readOnlyDimensions,
      get commitCommand() {
        if (commit === undefined) throw new ReferenceError("Cannot access 'constraintCommitCommand' before initialization");
        return readCommit().command;
      } });
  }
  function prepareDimensionValues({ workspace, sketches, bounds, minimumLineLength }) {
    const { scaleSketchForFirstDimension } = window.FirstDimensionScaling.create({
      currentScope: workspace.current, activeSketchId: sketches.activeSketchId, constraintSketchId: sketches.constraintSketchId,
      elementSketchId: sketches.elementSketchId, sketchGeometryBounds: bounds.sketchGeometryBounds, minLength: minimumLineLength,
    });
    function createForEditing(options) {
      const { solver, modelQueries, offsetChainDraft, minimumOrientationLength: suppliedLength, parameters, interaction,
        pending, valueInput, checkpoint, presentation, annotationFeature, stabilization, viewport, placement,
        synchronizedInstanceEditing, acceptError, recordHistory, resetDimensionDrag, addDistanceConstraintFromTarget } = options;
      const minimumOrientationLength = "minimumOrientationLength" in options ? suppliedLength : window.GeometryKernel.MIN_ORIENTATION_LENGTH;
      const solvePreparation = window.ConstraintSolvePreparation.createForSolver({
        solver, hasDirectRadiusDimension: modelQueries.hasDirectRadiusDimension, offsetChainDraft,
        minimumOrientationLength, minimumLineLength,
      });
      const command = createDimensionValues({ parameters, sketches, interaction, pending, valueInput, checkpoint, presentation,
        annotationFeature, modelQueries, stabilization, viewport, bounds, placement, synchronizedInstanceEditing,
        solvePreparation, scaleSketchForFirstDimension, acceptError, recordHistory, resetDimensionDrag, addDistanceConstraintFromTarget,
        reportConstraintFailure: options.reportConstraintFailure });
      return Object.freeze({ command, solvePreparation });
    }
    return Object.freeze({ createForEditing });
  }
  function createDimensionValues({ parameters, sketches, interaction, pending, valueInput, checkpoint, presentation,
    annotationFeature, modelQueries, stabilization, viewport, bounds, placement, synchronizedInstanceEditing,
    solvePreparation, scaleSketchForFirstDimension, acceptError, recordHistory, resetDimensionDrag, addDistanceConstraintFromTarget, reportConstraintFailure }) {
    const { expressionFromUserInput, evaluateEditingExpressionDraft: evaluateDimensionExpressionDraft,
      renameDimension, parameterErrorText, expressionInputValue, numericDimensionExpression } = parameters;
    const { activeSketchId, constraintSketchId } = sketches;
    const { guardSketchEdit } = interaction.access;
    const { hide: hideDimensionValueInput, sync: syncDimensionValueInput, focus: focusDimensionValueInput } = valueInput;
    const { captureValues: snapshotModelState, restoreValues: restoreModelState } = checkpoint;
    const { settings: { applicationText }, setHint, draw, updateUI } = presentation;
    const { sketchGeometryBounds } = bounds;
    const { targetFromConstraint, isReadOnlyDimension } = window.DimensionQueries;
    return window.DimensionValueCommand.createWithEditingSupport({
      synchronizedInstanceEditing, annotationDimensions: annotationFeature.dimensions, annotationAnchorConstraints: annotationFeature.anchors,
      canvasSelection: interaction.selection, resetDimensionDrag, canEdit: (id, operation) => guardSketchEdit(id, operation), renameDimension,
      getPending: pending.read, setPending: pending.replace,
      expressionFromUserInput, evaluateDimensionExpressionDraft, applicationText, parameterErrorText,
      setHint, syncDimensionValueInput, draw, activeSketchId, sketchHasDimensionConstraint: modelQueries.sketchHasDimensionConstraint,
      captureSketchScreenFootprint: (sketchId = activeSketchId()) => viewport.captureBoundsFootprint(sketchGeometryBounds(sketchId)),
      snapshotModelState, restoreModelState, solvePreparation, stabilizeActiveParameterNamespace: stabilization.stabilize,
      constraintSketchId, acceptError, hideDimensionValueInput, recordHistory, updateUI, scaleSketchForFirstDimension, reportConstraintFailure,
      targetFromConstraint, isReadOnlyDimension, defaultDimensionForTarget: placement.defaultDimensionForTarget,
      expressionInputValue, numericDimensionExpression, focusDimensionValueInput, addDistanceConstraintFromTarget,
      restoreSketchScreenFootprint: (sketchId, footprint) => viewport.restoreBoundsFootprint(sketchGeometryBounds(sketchId), footprint),
    });
  }
  window.ConstraintEditing = Object.freeze({ createFailureReporter, prepare, create, createWithFeedback, createWithControls, createForEditing, createForWorkspace, prepareDimensionValues, createDimensionValues });
})();
