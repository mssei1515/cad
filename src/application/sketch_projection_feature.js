/* Compose projection source selection and command interaction; retain shared legacy queries. */
(() => {
  "use strict";
  function create({ currentScope, queries, activeSketchId, geometryRefForItem, geometryRefsEqual,
    constraintIsOperational, constraintSketchId, geometryElementKey, geometryKindForItem, elementSketchId,
    isReferenceSourceSketchId, isVisibleSketchElement, operandElement, guardSketchEdit, readProjectionRectangle, geometry,
    selectedGeometryItems, cancelConstraintTargetCommand, cancelPendingCommand, canCreateInActiveSketch, rejectRootSketchCreation,
    clearSelection, getMode, setMode, clearSnap, updateToolbar, setHint, applicationText, updateUI, draw,
    normalizeGeometryInstance, nextId, canvasSelection, refreshConstraintAnalysis, recordHistory, clearHover }) {
    const sources = window.SketchProjectionQueries.createSources({
      currentScope, activeSketchId, geometryRefForItem, geometryRefsEqual, queries,
      constraintIsOperational, constraintSketchId, geometryElementKey, geometryKindForItem, elementSketchId,
      isReferenceSourceSketchId, isVisibleSketchElement, operandElement,
    });
    function sketchProjectionEntriesByRect(rect, crossing) {
      return readProjectionRectangle(rect, crossing, geometry, sources.sketchProjectionEntryFromItem);
    }
    function sketchProjectionShapeEditBlockedMessage(action = "") {
      const prefix = action ? `${action}: ` : "";
      return applicationText(
        `${prefix}旧形式の投影拘束を削除してから形状を編集してください`,
        `${prefix}Delete the legacy sketch projection constraint before editing the shape.`,
      );
    }
    function guardSketchProjectionShapeEdit(items, { includeSharedNodes = true, action = "" } = {}) {
      if (!items.filter(Boolean).every(item => guardSketchEdit(elementSketchId(item)))) return false;
      if (queries.sketchProjectionConstraintsAffectingItems(items, { includeSharedNodes }).length === 0) return true;
      setHint(sketchProjectionShapeEditBlockedMessage(action), "error");
      return false;
    }
    const command = window.SketchProjectionCommand.create({
      selectedGeometryItems, ...sources, sketchProjectionEntriesByRect,
      cancelConstraintTargetCommand, cancelPendingCommand, canCreateInActiveSketch, rejectRootSketchCreation,
      clearSelection, getMode, setMode, clearSnap, updateToolbar, setHint, applicationText, updateUI, draw,
      activeSketchId, normalizeGeometryInstance, nextId, geometryRefForItem, currentScope,
      canvasSelection, refreshConstraintAnalysis, recordHistory, clearHover,
    });
    return Object.freeze({ command, sources, sketchProjectionEntriesByRect,
      guardSketchProjectionShapeEdit, sketchProjectionShapeEditBlockedMessage });
  }
  function createForEditing({ currentScope, queries, sketches, readServices, referenceState, access, selection, lifecycle, ids, hover,
    operandElement, readProjectionRectangle, cancelConstraintTargetCommand, cancelPendingCommand, clearSelection, clearSnap,
    updateToolbar, setHint, applicationText, updateUI, draw, normalizeGeometryInstance, refreshConstraintAnalysis, recordHistory }) {
    const { geometryRefForItem, geometryKeyForItem: geometryElementKey, geometryKindForItem } = window.GeometryObjects;
    const { allGeometryPoints, allGeometryLines, allGeometryCircles, allGeometryArcs, allGeometrySplines, allHatches } = readServices.reads;
    return create({ currentScope, queries, activeSketchId: sketches.activeSketchId, geometryRefForItem, geometryRefsEqual: window.GeometryRef.equals,
      constraintIsOperational: referenceState.constraintIsOperational, constraintSketchId: sketches.constraintSketchId,
      geometryElementKey, geometryKindForItem, elementSketchId: sketches.elementSketchId, isReferenceSourceSketchId: sketches.isReferenceSourceSketchId,
      isVisibleSketchElement: readServices.geometryAppearance.isVisibleSketchElement, operandElement, guardSketchEdit: access.guardSketchEdit, readProjectionRectangle,
      geometry: { points: allGeometryPoints, lines: allGeometryLines, circles: allGeometryCircles, arcs: allGeometryArcs, splines: allGeometrySplines, hatches: allHatches },
      selectedGeometryItems: selection.selectedGeometryItems, cancelConstraintTargetCommand, cancelPendingCommand,
      canCreateInActiveSketch: access.canCreateInActiveSketch, rejectRootSketchCreation: access.rejectRootSketchCreation,
      clearSelection, getMode: lifecycle.readMode, setMode: lifecycle.setMode, clearSnap, updateToolbar, setHint, applicationText, updateUI, draw,
      normalizeGeometryInstance, nextId: () => ids.allocate("sketchProjection"), canvasSelection: selection, refreshConstraintAnalysis, recordHistory,
      clearHover: () => hover.update({ point: null, line: null, circle: null, arc: null, spline: null, sketchIdentity: null }) });
  }
  function createForWorkspace({ documentWorkspace, editingScope, readServices, referenceState, interaction, presentation,
    operandElement, readProjectionRectangle, cancelConstraintTargetCommand, cancelPendingCommand, clearSelection, clearSnap,
    updateToolbar, normalizeGeometryInstance, refreshConstraintAnalysis, recordHistory }) {
    const queries = window.SketchProjectionQueries.create({ currentScope: documentWorkspace.workspace.current,
      constraintIsOperational: referenceState.constraintIsOperational });
    const { applicationText } = presentation.settings;
    const feature = createForEditing({ currentScope: () => editingScope.current, queries, sketches: documentWorkspace.sketches, readServices, referenceState,
      access: interaction.access, selection: interaction.selection, lifecycle: interaction.lifecycle, ids: documentWorkspace.documentIds, hover: interaction.hover,
      operandElement, readProjectionRectangle, cancelConstraintTargetCommand, cancelPendingCommand, clearSelection, clearSnap, updateToolbar,
      setHint: presentation.setHint, applicationText, updateUI: presentation.updateUI, draw: presentation.draw,
      normalizeGeometryInstance, refreshConstraintAnalysis, recordHistory });
    function createModelEditing({ geometry, references }) {
      const { geometryRefForItem, geometryKindForItem } = window.GeometryObjects;
      return window.SketchProjectionEditing.create({ currentScope: documentWorkspace.workspace.current, queries,
        resolveGeometryRef: readServices.reads.resolveGeometryRef, geometryRefForItem, geometryKindForItem,
        constraintSketchId: documentWorkspace.sketches.constraintSketchId, constraintIsOperational: referenceState.constraintIsOperational,
        addPointToSketch: geometry.addPointToSketch, constraintReferencesPoint: references.constraintReferencesPoint,
        nextSeq: window.GeometryIds.nextSeq, normalizeAppearance: window.Appearance.normalizeAppearance });
    }
    function createDragInputs() {
      const { sketchProjectionShapeEditBlockedMessage } = feature;
      function projectionBlockedMessage() {
        return sketchProjectionShapeEditBlockedMessage(applicationText("ドラッグ", "Drag"));
      }
      return Object.freeze({ projectionQueries: queries, projectionBlockedMessage });
    }
    let constructionMetadata;
    function createModelEditingForConstruction(options) {
      const completed = createModelEditing(options);
      const synchronize = completed.synchronizeSketchProjectionMetadata;
      constructionMetadata = Object.freeze({ synchronize });
      return completed;
    }
    function synchronizeSketchProjectionMetadata() {
      if (constructionMetadata === undefined) throw new ReferenceError("Cannot access 'synchronizeSketchProjectionMetadata' before initialization");
      const { synchronize } = constructionMetadata;
      const changed = synchronize();
      const { current } = documentWorkspace.workspace;
      const { hatches } = current();
      if (hatches?.length) {
        const { allGeometryLines, allGeometryCircles, allGeometryArcs, allGeometrySplines } = readServices.reads;
        window.HatchData.rebuildConstructionBoundaries(hatches, [
          ...allGeometryLines(), ...allGeometryCircles(), ...allGeometryArcs(), ...allGeometrySplines(),
        ]);
      }
      return changed;
    }
    return Object.freeze({ ...feature, queries, createModelEditing, createDragInputs, createModelEditingForConstruction,
      synchronizeConstructionMetadata: synchronizeSketchProjectionMetadata });
  }
  window.SketchProjectionFeature = Object.freeze({ createForWorkspace, createForEditing, create });
})();
