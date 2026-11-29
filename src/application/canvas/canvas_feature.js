/* Compose Canvas browser, model and session stages over the existing owners. */
(() => {
  "use strict";
  function prepareScenes(workspace, { annotations, drawing, prepareHatchFrame, browserView, controls }) {
    const { createSceneWithAppearance, createSceneLayersForEditing, createDimensionTraversal } = workspace;
    function createScene({ solveState, analysis, instances, projection, operands, selection, navigation, dragging }) {
      const scene = createSceneWithAppearance({
        solveState, analysis, instanceSources: instances.sources, projection: projection.command, instances: instances.command,
        operandElement: operands.operands.operandElement, selectionHighlight: selection.highlight,
        isSidebarHighlightedElement: navigation.isSidebarHighlightedElement,
        sameArcEndpoint: operands.candidates.sameArcEndpoint, arcEndpointPoint: window.GeometryKernel.arcEndpointPoint, fixedState: selection.fixedState,
        editingQueries: { ...dragging.queries, editedSpline: drawing.editingQueries.editedSpline }, annotationBounds: annotations.annotationBounds,
      });
      const view = Object.freeze({ document: browserView.document, canvas: browserView.canvas, ctx: browserView.ctx,
        viewport: browserView.viewport, interaction: browserView.interaction, controls, scheduler: browserView.scheduler,
        layout: workspace.layout, dimensions: workspace.dimensions, draw: browserView.presentation.draw });
      function createLayers(options) {
        return createSceneLayersForEditing({ ...options, scene, prepareHatchFrame, geometryInstanceCommand: instances.command });
      }
      function createHitScene(create, options) {
        return create({ annotationBounds: annotations.annotationBounds, ...options });
      }
      function createSelectionFrame(create, { selectionScene, readDraggedDimension }, { snap, authoringPreview, offsetPreview }) {
        return create({ selectionScene, createTraversal: createDimensionTraversal, readDraggedDimension,
          selection: { instanceSourceCommand: instances.sources, geometryInstanceCommand: instances.command, sketchProjection: projection,
            canvas: browserView.canvas, clearSelection: browserView.interaction.clearSelection, presentation: browserView.presentation } }, {
          snap, recordDraw: () => browserView.scheduler.recordDraw(), readPngCommand: browserView.pngExport.readCommand, authoringPreview, offsetPreview,
        });
      }
      function createOffsetForAuthoring(authoring, options) {
        return authoring.createOffsetForEditing({ ...options, placement: workspace.dimensions.display.placement,
          valueInput: workspace.dimensions.input.controller, ctx: browserView.ctx, surface: workspace.surface,
          drawDimension: workspace.dimensions.display.painter.drawDimension });
      }
      function createCenterlineWithPreview(options) {
        return drawing.createCenterlineWithPreview(options, { ctx: browserView.ctx, surface: workspace.surface, geometry: scene.geometry, canvas: browserView.canvas });
      }
      function createStartup(options) {
        return browserView.presentation.createStartup({ ...options, canvasSurface: workspace.surface, resizeCanvas: workspace.layout.resizeCanvas });
      }
      function createAnnotationEditor(options) {
        return annotations.createEditorForCheckpoint({ ...options, document: browserView.document, host: browserView.canvas.parentElement });
      }
      function startContextInteraction(start, options) {
        return start({ ...options, viewport: browserView.viewport, projection: projection.command,
          sameArcEndpoint: operands.candidates.sameArcEndpoint, clearSelection: browserView.interaction.clearSelection,
          findLineFixedConstraint: selection.fixedState.findLineFixedConstraint, findArcEndpointFixedConstraint: selection.fixedState.findArcEndpointFixedConstraint,
          visibleGeometryBounds: scene.bounds.visibleGeometryBounds, isGeometryMode: browserView.interaction.isGeometryMode,
          showSelectedObjectProperties: workspace.layout.showSelectedObjectProperties, fitVisibleGeometryToViewport: browserView.fitVisibleGeometryToViewport });
      }
      function bindInput(create, options, readGestureOptions, { readKeyboardOwners, ...bindingOptions }) {
        return create({ ...options, document: browserView.document, canvas: browserView.canvas,
          instanceSourceCommand: instances.sources, geometryInstanceCommand: instances.command, operandElement: operands.operands.operandElement,
          sameArcEndpoint: operands.candidates.sameArcEndpoint }, readGestureOptions, {
          ...bindingOptions, canvasNavigation: browserView.navigation, discardMoves: browserView.flush,
          createCanvasInputBinding: workspace.createInputBinding, readPngExportCommand: browserView.pngExport.readCommand, scheduler: browserView.scheduler,
          readKeyboardOwners: () => ({ ...readKeyboardOwners(), dimensionInput: workspace.dimensions.input.controller }), dimensionInput: workspace.dimensions.input,
        });
      }
      function startContextScene(contextScene, options) {
        const { startInteraction } = contextScene;
        return startContextInteraction(startInteraction, options);
      }
      function bindSceneInput(create, { contextScene, ...options }, readGestureOptions, bindingOptions) {
        return bindInput(create, { ...options, topmostDrawingOrderOwner: contextScene.drawingOrder.topmostOwner,
          drawingOrderOwner: window.DrawingOrder.drawingOrderOwner }, readGestureOptions, bindingOptions);
      }
      return Object.freeze({ scene, view, createLayers, createHitScene, createSelectionFrame, createOffsetForAuthoring, createCenterlineWithPreview, createStartup, createAnnotationEditor, startContextInteraction, bindInput, startContextScene, bindSceneInput });
    }
    return Object.freeze({ workspace, createScene });
  }
  function prepare() {
    const { prepareForWorkspace: prepareDisplay, syncDimensionValueInput, hideDimensionValueInput } = window.CanvasDisplay.prepare();
    function createForBrowser({ document, window: browserWindow }) {
      const canvas = document.getElementById("canvas");
      const ctx = canvas.getContext("2d");
      function createForWorkspace({ documentWorkspace, readServices, references, drawing, presentation, clearSnap, clearPointerPreview }) {
        const interaction = window.CanvasInteractionFeature.createGeometryWorkspace({
          sketches: documentWorkspace.sketches, readServices, constraintReferencesPoint: references.constraintReferencesPoint,
          editedFitPoints: drawing.editingQueries.editedFitPoints, setHint: presentation.setHint,
          applicationText: presentation.settings.applicationText, clearSnap, clearPointerPreview,
          updateGeometrySelectionUI: presentation.updateGeometrySelectionUI, draw: presentation.draw,
        });
        const { createOperationSessionsWithSceneForAuthoring: buildSessions } = interaction;
        function createContextMenu({ escapeHtml }) {
          return window.CanvasContextInteraction.createMenuForWorkspace({ document, window: browserWindow, canvas, escapeHtml,
            documentWorkspace, readServices, interaction, presentation });
        }
        function createOperationSessions(options) {
          const sessions = buildSessions(options);
          function createSelectionForEditing({ editingScope }) {
            const { createSelectionPresentation } = sessions;
            const { highlight, documentReset } = createSelectionPresentation({ projections: readServices.projections, constraintReferences: references });
            const fixedState = window.ConstraintReferences.createFixedState({
              currentScope: documentWorkspace.readEditingScope, sameConstraintDisplayElement: highlight.sameConstraintDisplayElement,
            });
            const offset = window.OffsetFeature.createSelectionForEditing({ editingScope, sketches: documentWorkspace.sketches, selection: interaction.selection });
            return Object.freeze({ highlight, documentReset, fixedState, offset });
          }
          function prepareRendering({ annotations, pngExport }) {
            return window.CanvasDisplay.prepareRenderingForWorkspace({ presentation, readServices, interaction, sessions, annotations, pngExport });
          }
          function createDisplay() {
            return prepareDisplay({ canvas, document, window: browserWindow, ctx, documentWorkspace, readServices, interaction, sessions, presentation });
          }
          function prepareRenderingForScene({ annotations, pngExport, readGeometry, readDimensions }) {
            const probe = window.CanvasRenderProbe.createForScene({ ctx, readServices, readGeometry, readDimensions });
            const { drawCanvas, prepareHatchFrame } = prepareRendering({ annotations, pngExport });
            function prepareView() {
              const scheduler = sessions.createMoveSchedulerForBrowser({
                window: browserWindow, profilePhase: presentation.profiler.phase,
                withGeometryReadCache: readServices.reads.withGeometryReadCache, syncDimensionValueInput,
              });
              const { flush } = scheduler;
              const { controls, canvasThemeColor, createForBrowser: createViewport } = createDisplay();
              function createViewportForEditing({ minimumLength }) {
                const { viewport, navigation, createWorkspaceForPanel, fitVisibleGeometryToViewport } = createViewport({
                  minLength: minimumLength, flushPointerMoves: scheduler.flush,
                });
                function createWorkspace(panel, { syncHighlight, startDistanceValueInput, submitOffsetValue, submitDistanceValue, closeContextMenu, applySketchTreeWidth }) {
                  return createWorkspaceForPanel(panel, {
                    dimensionScene: { onExpressionMark: probe.captureExpressionMark },
                    dimensionInput: { syncHighlight, startDistanceValueInput, submitOffsetValue, submitDistanceValue },
                    drawCanvas, closeContextMenu, applySketchTreeWidth,
                  });
                }
                function createSceneWorkspace(panel, options) {
                  const workspace = createWorkspace(panel, options);
                  return prepareScenes(workspace, { annotations, drawing, prepareHatchFrame, controls,
                    browserView: Object.freeze({ document, canvas, ctx, presentation, navigation, scheduler, flush, pngExport, viewport, interaction, fitVisibleGeometryToViewport }) });
                }
                return Object.freeze({ viewport, navigation, fitVisibleGeometryToViewport, createWorkspace, createSceneWorkspace });
              }
              return Object.freeze({ scheduler, flush, controls, canvasThemeColor, createViewport: createViewportForEditing });
            }
            return Object.freeze({ probe, drawCanvas, prepareHatchFrame, prepareView });
          }
          return Object.freeze({ sessions, createSelectionForEditing, prepareRendering, createDisplay, prepareRenderingForScene });
        }
        return Object.freeze({ interaction, createContextMenu, createOperationSessions });
      }
      return Object.freeze({ canvas, ctx, createForWorkspace });
    }
    return Object.freeze({ createForBrowser, syncDimensionValueInput, hideDimensionValueInput });
  }
  window.CanvasFeature = Object.freeze({ prepare });
})();
