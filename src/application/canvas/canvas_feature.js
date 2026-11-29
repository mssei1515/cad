/* Compose Canvas browser, model and session stages over the existing owners. */
(() => {
  "use strict";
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
          function prepareRendering({ annotations, pngExport }) {
            return window.CanvasDisplay.prepareRenderingForWorkspace({ presentation, readServices, interaction, sessions, annotations, pngExport });
          }
          function createDisplay() {
            return prepareDisplay({ canvas, document, window: browserWindow, ctx, documentWorkspace, readServices, interaction, sessions, presentation });
          }
          return Object.freeze({ sessions, prepareRendering, createDisplay });
        }
        return Object.freeze({ interaction, createContextMenu, createOperationSessions });
      }
      return Object.freeze({ canvas, ctx, createForWorkspace });
    }
    return Object.freeze({ createForBrowser, syncDimensionValueInput, hideDimensionValueInput });
  }
  window.CanvasFeature = Object.freeze({ prepare });
})();
