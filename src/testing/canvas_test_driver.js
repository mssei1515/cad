/* Browser-test viewport focus and world-to-client positions through existing display owners. */
(() => {
  "use strict";
  function prepareBrowserSupportForWorkspace({ documentWorkspace, geometry, presentation, modelTypes, ...dragOptions }) {
    const { execution: dragExecutionSupport, createResponsiveFromPersistence } = window.GeometryDragTestDriver.createForWorkspace({ documentWorkspace, geometry, modelTypes, ...dragOptions });
    function createScene(options) {
      const support = createBrowserSupportForWorkspace({ ...options, documentWorkspace, geometry, presentation });
      function createSupportRecord(responsiveOptions, canvasRenderProbe) {
        const responsiveDragFixture = createResponsiveFromPersistence({ ...responsiveOptions, presentation, modelTypes,
          fit: options.display.fit, resetModelState: options.resetModelState });
        return Object.freeze({ support, responsiveDragFixture, dragExecutionSupport, canvasRenderProbe });
      }
      return Object.freeze({ display: support.display, createSupportRecord });
    }
    function createSceneForCanvas({ view, scene }, options) {
      return api.createScene({ ...options, document: view.document, canvas: view.canvas, viewport: view.viewport,
        interaction: view.interaction, display: scene, ctx: view.ctx, resizeCanvas: view.layout.resizeCanvas,
        observations: { ...options.observations, viewControls: view.controls, scheduler: view.scheduler } });
    }
    const api = Object.freeze({ createScene, createSceneForCanvas });
    return api;
  }
  function createBrowserSupportForWorkspace(options) {
    const { document, canvas, viewport, documentWorkspace, readServices, geometry, interaction, sessions, authoring, presentation,
    display, ctx, selectionRectangle, layers, blocks, blockPlacement, annotations, frame, sceneQueries,
    resizeCanvas, resetModelState, cssPxPerMm: suppliedCssPxPerMm, observations } = options;
    const cssPxPerMm = Object.hasOwn(options, "cssPxPerMm") ? suppliedCssPxPerMm : window.Appearance.CSS_PX_PER_MM;
    const { ROOT_SKETCH_ID: rootSketchId, DEFAULT_SKETCH_ID: defaultSketchId } = window.SketchHierarchy;
    const { geometry: hits } = sceneQueries;
    return createBrowserSupportForScene({ document, canvas, viewport, documentWorkspace, readServices, geometry, interaction, sessions, presentation, authoring,
      display, ctx, selectionRectangle, layers,
      blocks: { createEmptyBlockDefinition: blocks.editing.empty, blockPlacementCommand: blockPlacement, drawBlockInstanceHandles: display.geometry.drawBlockInstanceHandles },
      drawSelectionRect: frame.overlays.drawSelectionRect, drawAnnotationLeader: annotations.drawAnnotationLeader,
      resizeCanvas, resetModelState, rootSketchId, defaultSketchId, cssPxPerMm, types: window.GeometrySolver,
      evaluateSpline: window.SplineGeometry.evaluate,
      hits: { hitArcEndpoint: hits.hitArcEndpoint, hitPoint: hits.hitPoint, hitLine: hits.hitLine, hitCircle: hits.hitCircle,
        hitArc: hits.hitArc, hitSpline: hits.hitSpline, hitDimension: sceneQueries.hitDimension }, observations });
  }
  function createBrowserSupportForScene({ observations, ...options }) {
    const scene = createForScene(options);
    const { documentWorkspace, interaction, sessions, authoring, presentation } = options;
    const { viewControls, centerlineCommand, commit, persistence, readSelectedGeometry, scheduler } = observations;
    const viewObservation = createViewObservation({ viewState: viewControls.state, constraintStatusView: viewControls.constraintStatus });
    const authoringObservation = createAuthoringObservation({
      readMode: interaction.lifecycle.readMode, constraintTargetSession: sessions.targets, pendingCommandSession: sessions.pending,
      drawingSnap: authoring.snap, centerlineCommand, currentScope: documentWorkspace.workspace.current,
      decorateSerializedConstraint: persistence.decorateSerializedConstraint, serializeConstraint: persistence.serializeConstraint,
      readPerformance: commit.readPerformance, readSelectedGeometry,
    });
    const interactionProfilingTestApi = createInteractionProfiling({ profiler: presentation.profiler, scheduler });
    return Object.freeze({ ...scene, viewObservation, authoringObservation, interactionProfilingTestApi });
  }
  function createDisplaySupport({ viewport, canvas, resizeCanvas, draw, resetModelState, geometry, currentScope, rootSketchId,
    fitAllGeometryToViewport, allGeometryBounds, visibleGeometryBounds, isVisibleSketchId, updateUI, readUnits, cssPxPerMm,
    snapCandidates, hits, evaluateSpline, elementFromPoint }) {
    const { clampZoom, currentCanvasCenterWorld, worldToCanvasScreen, screenBoxForBounds, formatZoom } = viewport;
    const { addPoint, addLine } = geometry;
    const allFit = createAllGeometryFitFixture({ resetModelState, addPoint, addLine, currentScope, rootSketchId, viewport,
      fitAllGeometryToViewport, allGeometryBounds, screenBoxForBounds, canvas });
    const middleFit = createMiddleButtonFitFixture({ resetModelState, addPoint, addLine, currentScope, rootSketchId, viewport, updateUI, draw, canvas });
    const fitObservation = createFitObservation({ canvas, viewport, screenBoxForBounds, visibleGeometryBounds, isVisibleSketchId });
    const fitOperation = createFitOperation({ fitAllGeometryToViewport, draw });
    const focus = create({ viewport, clampZoom, resizeCanvas, draw, canvas, currentCanvasCenterWorld, worldToCanvasScreen });
    const fixedPoint = createFixedPointFixture({ resetModelState, viewport, addPoint, updateUI, fitAllGeometryToViewport, draw, canvas, clientPosition: focus.clientPosition });
    const snap = createSnapObservation({ viewport, snapCandidates });
    const selectableLine = createSelectableLinePosition({ currentScope, canvas, hitPoint: hits.hitPoint, hitLine: hits.hitLine,
      hitDimension: hits.hitDimension, worldToCanvasScreen, elementFromPoint });
    const hitObservation = createHitObservation(hits);
    const position = createGeometryPosition({ currentScope, evaluateSpline, clientPosition: focus.clientPosition });
    const zoom = createZoomObservation({ viewport, clampZoom, readUnits, formatZoom, cssPxPerMm });
    const publicAPI = Object.freeze({
      focusWorldForTest: focus.focus, displayZoomStateForTest: zoom.state, worldClientPositionForTest: focus.clientPosition,
      hitGeometryAtWorldForTest: hitObservation.hit, geometryClientPositionForTest: position.position, snapLabelsAtWorldForTest: snap.labels,
      selectableLineClientPositionForTest: selectableLine.position, fitAllGeometryForTest: fitOperation.fit,
      resetForAllGeometryFit: allFit.reset, resetForMiddleButtonFit: middleFit.reset, middleButtonFitState: fitObservation.state,
      resetForFixedPointDisplayTest: fixedPoint.reset,
    });
    return Object.freeze({ focus: focus.focus, clientPosition: focus.clientPosition, publicAPI });
  }
  function createForScene({ document, canvas, viewport, documentWorkspace, readServices, geometry, interaction, sessions, authoring, presentation,
    display, ctx, selectionRectangle, layers, blocks, drawSelectionRect, drawAnnotationLeader, resizeCanvas, resetModelState,
    rootSketchId, defaultSketchId, cssPxPerMm, types, hits, evaluateSpline }) {
    const { document: model, workspace, sketches: { activeSketchId } } = documentWorkspace;
    const { reads, projections, geometryAppearance } = readServices;
    const { draw, updateUI } = presentation, { bounds, fit, geometry: geometryDisplay } = display;
    const displaySupport = createDisplaySupport({ viewport, canvas, resizeCanvas, draw, resetModelState, geometry, currentScope: workspace.current, rootSketchId,
      fitAllGeometryToViewport: fit.fitAllGeometryToViewport, allGeometryBounds: bounds.allGeometryBounds, visibleGeometryBounds: bounds.visibleGeometryBounds,
      isVisibleSketchId: geometryAppearance.isVisibleSketchId, updateUI, readUnits: () => model.units, cssPxPerMm,
      snapCandidates: authoring.snap.candidates, hits, evaluateSpline, elementFromPoint: (x, y) => document.elementFromPoint(x, y) });
    const { line: lineCommand, rectangle: rectangleCommand, slot: slotCommand, circular: circularCommands } = authoring.tools;
    const { authoringPreviewLayer, offsetPreviewLayer, placementPreviewLayer } = layers;
    const { createEmptyBlockDefinition, blockPlacementCommand, drawBlockInstanceHandles } = blocks, { Point, Line } = types;
    const renderingSupport = window.CanvasRenderTestDriver.createRenderingSupport({ setMode: interaction.lifecycle.setMode,
      lineCommand, rectangleCommand, slotCommand, circularCommands, offsetSelection: authoring.offsetSelection, drawingPreview: sessions.preview,
      addLine: geometry.addLine, addPoint: geometry.addPoint, authoringPreviewLayer, offsetPreviewLayer, placementPreviewLayer,
      createEmptyBlockDefinition, Point, Line, defaultSketchId, appendDefinition: definition => model.blockDefinitions.push(definition),
      blockPlacementCommand, activeSketchId, currentScope: workspace.current, canvasSelection: interaction.selection, drawBlockInstanceHandles,
      resetModelState, viewport, selectionRectangle, ctx, drawSelectionRect, drawAnnotationLeader, draw, drawLines: geometryDisplay.drawLines,
      canvasHover: interaction.hover, invalidateBlockProjectionCache: projections.invalidateBlockProjectionCache,
      blockProjectionBundle: projections.blockProjectionBundle, allGeometryLines: reads.allGeometryLines,
      effectiveAppearanceForElement: geometryAppearance.effectiveAppearanceForElement });
    return Object.freeze({ display: displaySupport, rendering: renderingSupport });
  }
  function create({ viewport, clampZoom, resizeCanvas, draw, canvas, currentCanvasCenterWorld, worldToCanvasScreen }) {
    function focus(center, scale = 1) {
      viewport.update({ scale: clampZoom(Number(scale) || 1) });
      resizeCanvas({ centerWorld: { x: Number(center?.x) || 0, y: Number(center?.y) || 0 } });
      draw();
      const rect = canvas.getBoundingClientRect();
      return {
        scale: viewport.scale,
        center: currentCanvasCenterWorld(),
        canvas: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      };
    }

    function clientPosition(point) {
      const rect = canvas.getBoundingClientRect();
      const screen = worldToCanvasScreen({ x: Number(point?.x) || 0, y: Number(point?.y) || 0 });
      return { x: rect.left + screen.x, y: rect.top + screen.y };
    }
    return Object.freeze({ focus, clientPosition });
  }
  function createZoomObservation({ viewport, clampZoom, readUnits, formatZoom, cssPxPerMm }) {
    function state(zoomRatio = null) {
      if (zoomRatio != null) viewport.update({ scale: clampZoom(Number(zoomRatio) * cssPxPerMm) });
      return {
        units: { ...readUnits() },
        zoomRatio: viewport.scale / cssPxPerMm,
        formatted: formatZoom(viewport.scale),
        cssPixelsPerMillimeter: cssPxPerMm,
        viewportScale: viewport.scale,
      };
    }
    return Object.freeze({ state });
  }

  function createHitObservation({ hitArcEndpoint, hitPoint, hitLine, hitCircle, hitArc, hitSpline }) {
    function hit(point) {
      const x = Number(point?.x) || 0;
      const y = Number(point?.y) || 0;
      const arcEndpoint = hitArcEndpoint(x, y);
      return {
        point: hitPoint(x, y)?.id || null,
        line: hitLine(x, y)?.id || null,
        circle: hitCircle(x, y)?.id || null,
        arc: hitArc(x, y)?.id || null,
        spline: hitSpline(x, y)?.id || null,
        arcEndpoint: arcEndpoint ? { id: arcEndpoint.arc.id, endpoint: arcEndpoint.endpoint } : null,
      };
    }
    return Object.freeze({ hit });
  }

  function createGeometryPosition({ currentScope, evaluateSpline, clientPosition }) {
    function position(kind, id, detail = null) {
      let point = null;
      if (kind === "point") point = currentScope().points.find((item) => item.id === id) || null;
      if (kind === "line") {
        const line = currentScope().lines.find((item) => item.id === id);
        if (line) point = { x: (line.p1.x + line.p2.x) / 2, y: (line.p1.y + line.p2.y) / 2 };
      }
      if (kind === "circle") {
        const circle = currentScope().circles.find((item) => item.id === id);
        if (circle) point = { x: circle.center.x + circle.radius(), y: circle.center.y };
      }
      if (kind === "arc") {
        const arc = currentScope().arcs.find((item) => item.id === id);
        if (arc) {
          const angle = detail === "start" ? arc.startAngle : detail === "end" ? arc.endAngle : arc.startAngle + (arc.endAngle - arc.startAngle) / 2;
          point = { x: arc.center.x + arc.radius() * Math.cos(angle), y: arc.center.y + arc.radius() * Math.sin(angle) };
        }
      }
      if (kind === "spline") {
        const spline = currentScope().splines.find((item) => item.id === id);
        if (spline) point = evaluateSpline(spline.curve(), detail === "start" ? 0 : detail === "end" ? 1 : 0.5);
      }
      return point ? clientPosition(point) : null;
    }
    return Object.freeze({ position });
  }

  function createSnapObservation({ viewport, snapCandidates }) {
    function labels(point) {
      const source = { x: Number(point?.x) || 0, y: Number(point?.y) || 0 };
      const threshold = 10 / viewport.scale;
      return snapCandidates(source).filter((candidate) => candidate.distance <= threshold).map((candidate) => candidate.label);
    }
    return Object.freeze({ labels });
  }

  function createAuthoringObservation({ readMode, constraintTargetSession, pendingCommandSession, drawingSnap, centerlineCommand, currentScope, decorateSerializedConstraint, serializeConstraint, readPerformance, readSelectedGeometry }) {
    function state() {
      return {
        mode: readMode(),
        pendingConstraintType: constraintTargetSession.command?.type || null,
        pendingCommandType: pendingCommandSession.current?.type || null,
        pendingPlacementPoint: pendingCommandSession.current?.type === "distance-place" && pendingCommandSession.current.pointer
          ? { x: pendingCommandSession.current.pointer.x, y: pendingCommandSession.current.pointer.y }
          : null,
        pendingCommandPreview: pendingCommandSession.current?.type === "fillet-radius-place"
          ? pendingCommandSession.current.preview
          : null,
        activeSnapLabel: drawingSnap.active?.label || null,
        centerlineTargetIds: centerlineCommand.targets.map((item) => item.id),
        centerlineFirstPoint: centerlineCommand.firstPoint ? { ...centerlineCommand.firstPoint } : null,
        pointCount: currentScope().points.length,
        lineCount: currentScope().lines.length,
        circleCount: currentScope().circles.length,
        arcCount: currentScope().arcs.length,
        splineCount: currentScope().splines.length,
        constraintCount: currentScope().constraints.length,
        fixedPointIds: currentScope().points.filter((point) => point.fixed).map((point) => point.id),
        lastLine: currentScope().lines.length > 0 ? { id: currentScope().lines[currentScope().lines.length - 1].id, construction: Boolean(currentScope().lines[currentScope().lines.length - 1].construction) } : null,
        lastConstraint: currentScope().constraints.length > 0 ? decorateSerializedConstraint(serializeConstraint(currentScope().constraints[currentScope().constraints.length - 1]), currentScope().constraints[currentScope().constraints.length - 1]) : null,
        lastPerformance: readPerformance() ? { ...readPerformance() } : null,
        selected: readSelectedGeometry(),
      };
    }
    return Object.freeze({ state });
  }

  function createSelectableLinePosition({ currentScope, canvas, hitPoint, hitLine, hitDimension, worldToCanvasScreen, elementFromPoint }) {
    function position() {
      const rect = canvas.getBoundingClientRect();
      for (const line of currentScope().lines) {
        for (const t of [0.37, 0.63, 0.5]) {
          const world = {
            x: line.p1.x + (line.p2.x - line.p1.x) * t,
            y: line.p1.y + (line.p2.y - line.p1.y) * t,
          };
          if (hitPoint(world.x, world.y) || hitLine(world.x, world.y) !== line || hitDimension(world.x, world.y)) continue;
          const screen = worldToCanvasScreen(world);
          const x = rect.left + screen.x;
          const y = rect.top + screen.y;
          if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue;
          if (elementFromPoint(x, y) !== canvas) continue;
          return { id: line.id, x, y };
        }
      }
      return null;
    }
    return Object.freeze({ position });
  }

  function createAllGeometryFitFixture({ resetModelState, addPoint, addLine, currentScope, rootSketchId, viewport, fitAllGeometryToViewport, allGeometryBounds, screenBoxForBounds, canvas }) {
    function reset() {
      resetModelState();
      const p1 = addPoint(-50000, -25000, false, "endpoint");
      const p2 = addPoint(-40000, -25000, false, "endpoint");
      addLine(p1, p2);
      const secondSketchId = "S2";
      currentScope().sketches.push({ id: secondSketchId, name: "Sketch-2", parentSketchId: rootSketchId, kind: "sketch" });
      currentScope().activeSketchId = secondSketchId;
      const p3 = addPoint(45000, 30000, false, "endpoint");
      const p4 = addPoint(50000, 30000, false, "endpoint");
      addLine(p3, p4);
      viewport.update({ scale: 10 });
      viewport.update({ x: -100000 });
      viewport.update({ y: 50000 });
      fitAllGeometryToViewport();
      const bounds = allGeometryBounds();
      const screen = screenBoxForBounds(bounds);
      const rect = canvas.getBoundingClientRect();
      return {
        screen,
        canvas: { width: rect.width, height: rect.height },
        scale: viewport.scale,
      };
    }
    return Object.freeze({ reset });
  }

  function createMiddleButtonFitFixture({ resetModelState, addPoint, addLine, currentScope, rootSketchId, viewport, updateUI, draw, canvas }) {
    function reset() {
      resetModelState();
      const nearLine = addLine(addPoint(0, 0, true, "endpoint"), addPoint(100, 0, true, "endpoint"));
      const hiddenSketchId = "S2";
      currentScope().sketches.push({ id: hiddenSketchId, name: "Sketch-2", parentSketchId: rootSketchId, kind: "sketch", visible: false });
      const previousActive = currentScope().activeSketchId;
      currentScope().activeSketchId = hiddenSketchId;
      addLine(addPoint(10000, 0, true, "endpoint"), addPoint(10100, 0, true, "endpoint"));
      currentScope().activeSketchId = previousActive;
      viewport.update({ scale: 0.02 });
      viewport.update({ x: 10 });
      viewport.update({ y: 10 });
      updateUI();
      draw();
      const rect = canvas.getBoundingClientRect();
      return {
        click: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
        nearLineId: nearLine.id,
      };
    }
    return Object.freeze({ reset });
  }

  function createFitObservation({ canvas, viewport, screenBoxForBounds, visibleGeometryBounds, isVisibleSketchId }) {
    function state() {
      const rect = canvas.getBoundingClientRect();
      return {
        scale: viewport.scale,
        visibleScreen: screenBoxForBounds(visibleGeometryBounds()),
        canvas: { width: rect.width, height: rect.height },
        hiddenVisible: isVisibleSketchId("S2"),
      };
    }
    return Object.freeze({ state });
  }

  function createFitOperation({ fitAllGeometryToViewport, draw }) {
    function fit(padding = 120) {
      const fitted = fitAllGeometryToViewport(Number(padding) || 120);
      draw();
      return fitted;
    }
    return Object.freeze({ fit });
  }

  function createFixedPointFixture({ resetModelState, viewport, addPoint, updateUI, fitAllGeometryToViewport, draw, canvas, clientPosition }) {
    function reset() {
      resetModelState();
      viewport.update({ scale: 1 });
      const point = addPoint(0, 0, true, "explicit");
      updateUI();
      fitAllGeometryToViewport(220);
      draw();
      const rect = canvas.getBoundingClientRect();
      return {
        pointId: point.id,
        point: clientPosition(point),
        blank: { x: rect.left + rect.width - 30, y: rect.top + rect.height - 30 },
      };
    }
    return Object.freeze({ reset });
  }

  function createInteractionProfiling({ profiler, scheduler }) {
    return Object.freeze({
      startInteractionProfileForTest() {
        scheduler.flush();
        profiler.start();
      },
      stopInteractionProfileForTest() { return profiler.stop(); },
      resetInteractionFrameStatsForTest() { return scheduler.resetStats(); },
      interactionFrameStatsForTest() { return scheduler.stats(); },
    });
  }

  function createViewObservation({ viewState, constraintStatusView }) {
    function state() {
      return {
        ...viewState,
        mouseLatched: constraintStatusView.mouseLatched,
        spaceHeld: constraintStatusView.spaceHeld,
      };
    }
    return Object.freeze({ state });
  }

  window.CanvasTestDriver = Object.freeze({ prepareBrowserSupportForWorkspace, createBrowserSupportForWorkspace, createBrowserSupportForScene, create, createDisplaySupport, createForScene, createZoomObservation, createHitObservation, createGeometryPosition, createSnapObservation, createAuthoringObservation, createSelectableLinePosition, createAllGeometryFitFixture, createMiddleButtonFitFixture, createFitObservation, createFitOperation, createFixedPointFixture, createViewObservation, createInteractionProfiling });
})();
