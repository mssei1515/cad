/* Assemble Properties queries, editing commands, shared appearance UI and display around existing owners. */
(() => {
  "use strict";
  function prepare() {
    let completed;
    function readCompleted(binding) {
      if (completed === undefined) throw new ReferenceError(`Cannot access '${binding}' before initialization`);
      return completed;
    }
    const renderProperties = () => {
      const { view, selectedPropertiesTarget } = readCompleted("propertiesView");
      return view.render(selectedPropertiesTarget());
    };
    const readAppearance = () => readCompleted("appearanceEditing").appearanceEditing;
    function toggleSelectedVisibility() { return readCompleted("selectionVisibilityCommand").visibility.toggle(); }
    function createWorkspace(options) {
      const feature = window.PropertiesDisplay.createForWorkspace(options);
      const build = feature.createEditingWithViewForWorkspace;
      const buildForPresentation = feature.createEditingWithViewForPresentation;
      function publish(result) {
        const { editing: { appearanceEditing, visibility }, view } = result;
        const binding = Object.freeze({ appearanceEditing, visibility, view, selectedPropertiesTarget: feature.selection.selectedDisplayTarget });
        completed = binding;
        return result;
      }
      function createEditingWithViewForWorkspace(editingOptions, readViewOptions) {
        return publish(build(...arguments));
      }
      function createEditingWithViewForPresentation(editingOptions, readViewOwners) {
        return publish(buildForPresentation(...arguments));
      }
      function createEditingWithViewForBrowser(editingOptions, readViewOwners) {
        return publish(buildForPresentation(editingOptions, () => {
          const owners = { ...readViewOwners() };
          for (const name of ["HTMLTextAreaElement", "HTMLInputElement"]) {
            if (!Object.hasOwn(owners, name)) owners[name] = options.document.defaultView[name];
          }
          return owners;
        }));
      }
      return Object.freeze({ ...feature, createEditingWithViewForWorkspace, createEditingWithViewForPresentation, createEditingWithViewForBrowser });
    }
    return Object.freeze({ createForWorkspace: createWorkspace, render: renderProperties, readAppearance, toggleSelectedVisibility });
  }
  function createForWorkspace({ document, documentWorkspace, readServices, interaction, presentation, operations }) {
    const { document: documentModel, workspace, sketches: sketchContext, parameters: parameterNamespace } = documentWorkspace;
    const { hatchAppearanceForDisplay } = window.HatchData;
    const feature = createFeature({ document, documentModel, currentScope: workspace.current, canvasSelection: interaction.selection,
      readServices, sketchContext, hatchAppearanceForDisplay, operations: { ...operations, lifecycle: interaction.lifecycle } });
    function createEditingForWorkspace({ editingScope, viewport, checkpoint, parameters, projection, projectionEditing,
      annotationFeature, isGeometryMode, toggleSketchVisibility, recordHistory, escapeHtml }) {
      const { createEditing } = feature;
      const editor = createEditing({ appearanceScope: () => editingScope.current, viewport, checkpoint, parameterStabilization: parameters,
        guardSketchProjectionShapeEdit: projection.guardSketchProjectionShapeEdit,
        synchronizeSketchProjectionMetadata: projectionEditing.synchronizeSketchProjectionMetadata, materializeAnchor: annotationFeature.materialize,
        isGeometryMode, toggleSketchVisibility, guardSelectionEdit: interaction.access.guardSelectionEdit,
        applicationSettings: presentation.settings, escapeHtml, invalidateBlockProjectionCache: readServices.projections.invalidateBlockProjectionCache,
        recordHistory, updateUI: presentation.updateUI, updatePropertiesUI: presentation.updatePropertiesUI, draw: presentation.draw });
      function createViewForWorkspace({ analysis, selectionHighlight, snappedBlockRotation, hatchRegionErrorText, geometryInstanceTypeLabel,
        installExpressionInputHighlights, HTMLTextAreaElement, HTMLInputElement, changeFreeInstanceProperty, commitAnnotationParameterEdit,
        instanceTransform, blockConfiguration, dimensionValues, dimensions, referenceImages, hatch, splineEditing }) {
        const { createViewForEditing } = editor;
        return createViewForEditing({ sketchProjectionConstraintForTarget: projection.queries.sketchProjectionConstraintForTarget,
          constraintGeometryId: window.GeometryObjects.geometryIdForItem, constraintFeedback: presentation.constraintFeedback,
          constraintStatusOf: analysis.statusOf, snappedBlockRotation, constraintDefiningGeometryEntries: selectionHighlight.constraintDefiningGeometryEntries,
          resolvedHatchBoundary: readServices.hatches.resolvedHatchBoundary, hatchRegionErrorText, geometryInstanceTypeLabel,
          parameterNamespace, installExpressionInputHighlights, HTMLTextAreaElement, HTMLInputElement,
          changeFreeInstanceProperty, commitAnnotationParameterEdit, setHint: presentation.setHint, annotationCommand: annotationFeature.command,
          access: interaction.access, instanceTransform, blockConfiguration, dimensionValues, dimensions, referenceImages, hatch, splineEditing });
      }
      return Object.freeze({ ...editor, createViewForWorkspace });
    }
    function createEditingWithViewForWorkspace(editingOptions, readViewOptions) {
      const { editing, appearanceUI, createViewForWorkspace } = createEditingForWorkspace(editingOptions);
      const view = createViewForWorkspace(readViewOptions());
      return Object.freeze({ editing, appearanceUI, view });
    }
    function createEditingWithViewForPresentation(editingOptions, readViewOwners) {
      return createEditingWithViewForWorkspace(editingOptions, () => {
        const { analysis, selectionHighlight, layout, feedback, parameterEditor, ...options } = readViewOwners();
        return { analysis, selectionHighlight, snappedBlockRotation: layout.snappedBlockRotation,
          hatchRegionErrorText: feedback.hatchRegionErrorText, geometryInstanceTypeLabel: feedback.geometryInstanceTypeLabel,
          installExpressionInputHighlights: parameterEditor.installExpressionInputHighlights, ...options };
      });
    }
    return Object.freeze({ ...feature, createEditingForWorkspace, createEditingWithViewForWorkspace, createEditingWithViewForPresentation });
  }
  function createFeature({ document, documentModel, currentScope, canvasSelection, readServices, sketchContext,
    hatchAppearanceForDisplay, operations, selectionOperation = operations ? () => ({ mode: operations.lifecycle.mode,
      instanceSourceEdit: operations.sources.current, freeInstancePlacement: operations.placement.pending, blockPlacementDefinitionId: operations.blocks.definitionId }) : undefined }) {
    const selection = createSelection({ canvasSelection, documentModel, readServices, sketchContext,
      hatchAppearanceForDisplay, getOperation: selectionOperation });
    function createFeatureEditing({ applicationSettings, escapeHtml, updateUI, updatePropertiesUI, draw, ...options }) {
      const { editing, appearanceUI } = createEditing({ ...options, document, documentModel, currentScope,
        propertySelection: selection, readServices, sketchContext, applicationSettings, escapeHtml, updateUI, updatePropertiesUI, draw });
      function createView(options) {
        return createWithController({ ...options, document, documentModel, currentScope, canvasSelection,
          propertySelection: selection, readServices, sketchContext, applicationSettings, escapeHtml, hatchAppearanceForDisplay,
          propertyEditing: editing, appearanceUI, updateUI, updatePropertiesUI, draw });
      }
      function createViewForEditing({ access, instanceTransform, blockConfiguration, dimensionValues, dimensions, referenceImages, hatch, splineEditing, ...options }) {
        const { guardSketchEdit } = access, { elementSketchId } = sketchContext;
        return createView({ ...options,
          getOperation: () => ({ mode: operations.lifecycle.mode, freeInstancePlacement: operations.placement.pending, instanceSourceEdit: operations.sources.current,
            blockPlacementEnabledSketchIds: operations.blocks.enabledSketchIds, blockPlacementRotationLocked: operations.blocks.rotationLocked, blockPlacementMirrored: operations.blocks.mirrored }),
          canEditStructure: item => guardSketchEdit(elementSketchId(item), "structure"), commitDimensionPropertyEdit: dimensionValues.commitProperty,
          blockPlacement: operations.blocks, setBlockInstanceRotationLocked: instanceTransform.setBlockInstanceRotationLocked,
          setBlockInstanceEnabledSketchIds: blockConfiguration.setEnabledSketchIds, setBlockInstanceOrthogonalRotation: instanceTransform.setBlockInstanceOrthogonalRotation,
          startInstanceSourceEdit: operations.sources.startForInstance, startInstancePlacementEdit: operations.placement.startEdit,
          startInstanceAngleDimension: instance => dimensions.startInstanceAngleDimension(instance), startReferenceImageCalibration: referenceImages.startCalibration,
          startHatchBoundaryRepair: hatch.startHatchBoundaryRepair, startSplineEdit: spline => splineEditing.activate(spline) });
      }
      return Object.freeze({ editing, appearanceUI, createView, createViewForEditing });
    }
    return Object.freeze({ selection, createEditing: createFeatureEditing });
  }
  function createEditing({ document, documentModel, currentScope, appearanceScope, viewport, propertySelection, readServices, sketchContext,
    checkpoint, parameterStabilization, guardSketchProjectionShapeEdit, synchronizeSketchProjectionMetadata, materializeAnchor,
    isGeometryMode, toggleSketchVisibility, guardSelectionEdit, applicationSettings, escapeHtml,
    invalidateBlockProjectionCache, recordHistory, updateUI, updatePropertiesUI, draw }) {
    const { applicationText, localizeApplicationUI } = applicationSettings;
    const { annotationAppearance } = readServices;
    const editing = window.PropertyEditingFeature.create({ currentScope, viewport, guardSketchProjectionShapeEdit, applicationText,
      synchronizeSketchProjectionMetadata, snapshotModelState: checkpoint.captureValues, restoreModelState: checkpoint.restoreValues,
      stabilizeActiveParameterNamespace: (...args) => parameterStabilization.stabilize(...args), elementSketchId: sketchContext.elementSketchId,
      recordHistory, materializeAnchor, annotationAppearance, invalidateBlockProjectionCache, updateUI, updatePropertiesUI, draw,
      propertySelection, isGeometryMode, selectedVisibilityTargets: () => propertySelection.visibilityTargets(),
      selectionVisibilityIsHidden: targets => propertySelection.visibilityIsHidden(targets), toggleSketchVisibility, guardSelectionEdit });
    const appearanceUI = window.AppearanceUI.create({ document, documentModel, currentScope: appearanceScope, propertySelection,
      appearanceEditing: editing.appearanceEditing, appearancePropertyCommand: editing.appearance, applyMultipleProperty: editing.applyMultiple,
      applicationText, escapeHtml, localizeApplicationUI,
      effectiveLeaderAppearanceForSketch: sketch => annotationAppearance.effectiveLeaderAppearanceForSketch(sketch), readViewportScale: () => viewport.scale,
      invalidateBlockProjectionCache, recordHistory, updateUI, draw });
    return Object.freeze({ editing, appearanceUI });
  }
  function createSelection({ canvasSelection, getOperation, documentModel, readServices, sketchContext, hatchAppearanceForDisplay }) {
    const { Point, Line } = window.GeometrySolver;
    const { normalizeAppearance, normalizeAnnotationStyle, resolveGeometryAppearance } = window.Appearance;
    const { isDimensionConstraint } = window.DimensionQueries;
    const { geometryAppearance, annotationAppearance, dimensionAppearance, catalog, projections, reads } = readServices;
    const { sketchById, sketchName, activeSketchId, isRootSketch } = sketchContext;
    return window.PropertySelection.create({ Point, Line, canvasSelection, getOperation, documentModel,
      effectiveSelectedConstraint: canvasSelection.effectiveSelectedConstraint, selectedGeometryItems: canvasSelection.selectedGeometryItems,
      blockDefinitionById: catalog.blockDefinitionById, sketchById, sketchName, activeSketchId, blockProjectionBundle: projections.blockProjectionBundle,
      effectiveAppearanceForElement: (...args) => geometryAppearance.effectiveAppearanceForElement(...args), normalizeAppearance, hatchAppearanceForDisplay,
      normalizeAnnotationStyle, effectiveAnnotationStyle: element => annotationAppearance.effectiveAnnotationStyle(element),
      effectiveDimensionAppearance: (...args) => dimensionAppearance.effectiveDimensionAppearance(...args),
      isRootSketch, isDimensionConstraint, geometryInstanceBundle: reads.geometryInstanceBundle, resolveGeometryAppearance });
  }
  function create({ document, documentModel, currentScope, canvasSelection, getOperation, propertySelection,
    geometryAppearance, dimensionAppearance, annotationAppearance, catalog, projections, instances, geometryReads,
    appearanceControls, controller, sketchName, sketchById, isRootSketch, activeSketchId, constraintSketchId,
    sketchProjectionConstraintForTarget, constraintGeometryId, constraintStatusBadge, constraintStatusOf,
    snappedBlockRotation, constraintDefiningGeometryEntries, hatchAppearanceForDisplay, resolvedHatchBoundary,
    applicationText, escapeHtml, hatchRegionErrorText, geometryInstanceTypeLabel, expressionInputValue,
    numericDimensionExpression, localizedConstraintName, localizeApplicationUI, installExpressionInputHighlights }) {
    const { Point, Line, Circle, Arc, Spline, SketchProjectionConstraint } = window.GeometrySolver;
    const { formatDisplayNumber } = window.NumberDisplay;
    const { id: geometryRefId } = window.GeometryRef;
    const { normalizeAppearance, normalizeAnnotationStyle } = window.Appearance;
    const { targetFromConstraint, isReadOnlyDimension, measuredDimensionValue, angleDegrees } = window.DimensionQueries;
    const rows = window.PropertyRows.create({ Point, Line, Circle, Arc, Spline, applicationText, escapeHtml, formatDisplayNumber,
      isSplineShapeLocked: spline => Boolean(window.GeometrySolver.SplineShapeLockConstraint.find(currentScope(), spline)),
      multiplePropertySameType: propertySelection.multiplePropertySameType, multiplePropertySupports: propertySelection.multiplePropertySupports,
      multiplePropertyValue: propertySelection.multiplePropertyValue, multiplePropertyAppearance: propertySelection.multiplePropertyAppearance,
      mixedValue: window.PropertySelection.mixedValue, colorPickerValue: appearanceControls.colorPickerValue,
      sketchProjectionConstraintForTarget, sketchName, constraintGeometryId, constraintStatusBadge, constraintStatusOf, angleDegrees,
      blockInstanceEnabledSketchSet: catalog.blockInstanceEnabledSketchSet, blockDefinitionSketchRows: catalog.blockDefinitionSketchRows,
      snappedBlockRotation, constraintDefiningGeometryEntries, normalizeAnnotationStyle,
      effectiveAnnotationStyle: annotationAppearance.effectiveAnnotationStyle, leaderAppearancePropertyRows: appearanceControls.leaderAppearancePropertyRows,
    });
    const presentation = window.PropertyPresentation.create({ currentScope, documentModel, canvasSelection, getOperation,
      effectiveAppearanceForElement: geometryAppearance.effectiveAppearanceForElement, sketchName, hatchAppearanceForDisplay, resolvedHatchBoundary,
      blockDefinitionById: catalog.blockDefinitionById, blockProjectionBundle: projections.blockProjectionBundle, normalizeAppearance,
      emptyGeometryInstanceBundle: instances.emptyGeometryInstanceBundle, geometryInstanceBundle: geometryReads.geometryInstanceBundle,
      activeSketchId, targetFromConstraint, dimensionDisplayState: dimensionAppearance.dimensionDisplayState,
      constraintSketchId, isReadOnlyDimension, measuredDimensionValue, angleDegrees, sketchById, isRootSketch,
      effectiveAppearanceForSketch: geometryAppearance.effectiveAppearanceForSketch,
      effectiveConstructionAppearanceForSketch: geometryAppearance.effectiveConstructionAppearanceForSketch,
      effectiveDimensionAppearanceForSketch: dimensionAppearance.effectiveDimensionAppearanceForSketch,
      effectiveLeaderAppearanceForSketch: annotationAppearance.effectiveLeaderAppearanceForSketch, blockDefinitionSketchRows: catalog.blockDefinitionSketchRows,
    });
    const content = window.PropertiesContent.create({ presentation, rows, appearanceControls, Line, SketchProjectionConstraint,
      applicationText, escapeHtml, formatDisplayNumber, hatchRegionErrorText, geometryInstanceTypeLabel, geometryRefId,
      expressionInputValue, numericDimensionExpression, sketchName, localizedConstraintName,
      collapsibleSketchAppearanceSection: (...args) => view.collapsibleSketchAppearanceSection(...args),
    });
    const view = window.PropertiesView.create({ document, applicationText, localizeApplicationUI, installExpressionInputHighlights,
      content: content.render, prepareAffixInputs: appearanceControls.prepareAffixInputs,
      onInput: controller.input, onChange: controller.change, onClick: controller.click });
    return view;
  }
  function createWithController({ document, documentModel, currentScope, canvasSelection, getOperation, propertySelection,
    readServices, sketchContext, parameterNamespace, constraintFeedback, blockPlacement, applicationSettings,
    geometryAppearance = readServices?.geometryAppearance, dimensionAppearance = readServices?.dimensionAppearance,
    annotationAppearance = readServices?.annotationAppearance, catalog = readServices?.catalog, projections = readServices?.projections,
    instances = readServices?.instances, geometryReads = readServices?.reads,
    sketchName = sketchContext?.sketchName, sketchById = sketchContext?.sketchById, isRootSketch = sketchContext?.isRootSketch,
    activeSketchId = sketchContext?.activeSketchId, constraintSketchId = sketchContext?.constraintSketchId,
    sketchProjectionConstraintForTarget, constraintGeometryId, constraintStatusBadge = constraintFeedback?.constraintStatusBadge, constraintStatusOf,
    snappedBlockRotation, constraintDefiningGeometryEntries, hatchAppearanceForDisplay, resolvedHatchBoundary,
    applicationText = applicationSettings?.applicationText, escapeHtml, hatchRegionErrorText, geometryInstanceTypeLabel,
    expressionInputValue = parameterNamespace?.expressionInputValue, numericDimensionExpression = parameterNamespace?.numericDimensionExpression,
    localizedConstraintName = constraintFeedback?.localizedConstraintName, localizeApplicationUI = applicationSettings?.localizeApplicationUI, installExpressionInputHighlights,
    propertyEditing, appearanceUI, HTMLTextAreaElement, HTMLInputElement, canEditStructure,
    changeFreeInstanceProperty, commitDimensionPropertyEdit, commitAnnotationParameterEdit, updateUI, updatePropertiesUI, draw, setHint,
    setPlacementRotationLocked = blockPlacement?.setRotationLocked, setPlacementMirrored = blockPlacement?.setMirrored, setPlacementSketchIds = blockPlacement?.setEnabledSketchIds,
    setBlockInstanceRotationLocked, setBlockInstanceEnabledSketchIds, setBlockInstanceOrthogonalRotation,
    annotationCommand, startInstanceSourceEdit, startInstancePlacementEdit, startInstanceAngleDimension, startReferenceImageCalibration, startHatchBoundaryRepair, startSplineEdit }) {
    const { Spline } = window.GeometrySolver;
    const controller = window.PropertiesController.create({
      HTMLTextAreaElement, HTMLInputElement, Spline, selectedPropertiesTarget: propertySelection.selectedDisplayTarget, activeSketchId,
      canEditStructure,
      elementPropertyCommand: propertyEditing.element, appearancePropertyCommand: propertyEditing.appearance,
      geometryPropertyCommand: propertyEditing.geometry, applyMultipleProperty: propertyEditing.applyMultiple,
      changeFreeInstanceProperty, commitDimensionPropertyEdit, commitAnnotationParameterEdit, updateUI, updatePropertiesUI, draw,
      applicationText, setHint, setPlacementRotationLocked, setPlacementMirrored, setPlacementSketchIds,
      setBlockInstanceRotationLocked, setBlockInstanceEnabledSketchIds, setBlockInstanceOrthogonalRotation,
      annotationCommand, startInstanceSourceEdit, startInstancePlacementEdit, startInstanceAngleDimension, startReferenceImageCalibration, startHatchBoundaryRepair,
      startSplineEdit, openAppearanceColorPalette: appearanceUI.openPalette,
    });
    return create({
      document, documentModel, currentScope, canvasSelection, getOperation,
      propertySelection, geometryAppearance, dimensionAppearance, annotationAppearance,
      catalog, projections, instances, geometryReads, appearanceControls: appearanceUI.controls, controller,
      sketchName, sketchById, isRootSketch, activeSketchId, constraintSketchId, sketchProjectionConstraintForTarget,
      constraintGeometryId, constraintStatusBadge, constraintStatusOf, snappedBlockRotation, constraintDefiningGeometryEntries,
      hatchAppearanceForDisplay, resolvedHatchBoundary, applicationText, escapeHtml, hatchRegionErrorText,
      geometryInstanceTypeLabel, expressionInputValue, numericDimensionExpression, localizedConstraintName,
      localizeApplicationUI, installExpressionInputHighlights,
    });
  }
  window.PropertiesDisplay = Object.freeze({ prepare, create, createFeature, createForWorkspace, createSelection, createEditing, createWithController });
})();
