/* Route sketch tree actions to selection, editing commands and expansion state. */
(() => {
  "use strict";
  function createWithDocumentObjects({ objectOptions, readServices, canvasHover, selectionHighlight, ...options }) {
    const { currentScope, sketchContext, applicationSettings, escapeHtml, canvasSelection } = options;
    const { sketchTreeObjectSelected } = canvasSelection;
    const { selectedConstraintReferenceElements, constraintDirectlyReferencesCanvasSelection,
      setSidebarHover, clearSidebarHover, sidebarHoverElementsForItem, sidebarHoverElementsForConstraint } = selectionHighlight;
    const objects = window.SketchTreeObjects.createForDocument({ ...objectOptions, readServices, sketchContext, applicationSettings,
      currentScope, escapeHtml, sketchTreeGutter: window.SketchTreeView.gutter, sketchTreeObjectSelected,
      readCanvasHover: () => canvasHover.current, readSidebarHover: () => selectionHighlight.current,
      selectedConstraintReferenceElements, constraintDirectlyReferencesCanvasSelection });
    const interaction = createWithDocumentView({ ...options, objects,
      sidebarGeometryItem: readServices.reads.scopeGeometryItem,
      hover: { ...options.hover, canvasHover, setSidebarHover, clearSidebarHover, sidebarHoverElementsForItem, sidebarHoverElementsForConstraint } });
    return Object.freeze({ objects, ...interaction });
  }
  function createWithDocumentView({ document, sketchOverlay = document.getElementById("sketchOverlay"),
    sketchOverlayResizeHandle = document.getElementById("sketchOverlayResizeHandle"), ...options }) {
    return createWithView({ ...options, document, sketchOverlay, sketchOverlayResizeHandle });
  }
  function createWithView({ document, window: windowTarget, sketchContext, applicationSettings, escapeHtml,
    sketchOverlay, sketchOverlayResizeHandle, getScopeKey, viewScope, ensureSketchState, objects, moveCommand,
    sketchHasSolveError, referenceConstraintErrorCountForSketch, constraintDuplicateCountForSketch, canvasSelection,
    ...controllerOptions }) {
    const { isRootSketch, activeSketchId } = sketchContext;
    const { applicationText } = applicationSettings;
    let controller;
    function finish() {
      if (moveCommand.active || sketchContext.isOverview()) return false;
      controllerOptions.setActiveSketch(window.SketchHierarchy.ROOT_SKETCH_ID);
      return true;
    }
    const view = window.SketchTreeView.create({ document, sketchOverlay, sketchOverlayResizeHandle, getScopeKey,
      currentScope: viewScope, ensureSketchState, isRootSketch, activeSketchId, applicationText, escapeHtml,
      objects, selectedSketchId: () => canvasSelection.sketchId, moveState: () => moveCommand.state(),
      pendingTool: () => controllerOptions.toolTarget?.label,
      sketchHasSolveError, referenceConstraintErrorCountForSketch, constraintDuplicateCountForSketch,
      actions: { finish, reorder: controllerOptions.reorderSketch,
        click: event => controller.click(event), doubleClick: event => controller.doubleClick(event),
        keyDown: event => controller.keyDown(event), pointerOver: event => controller.pointerOver(event), pointerOut: event => controller.pointerOut(event),
        leave: () => controller.leave() },
    });
    const interaction = createWithContextMenu({ ...controllerOptions, document, window: windowTarget, sketchContext, applicationSettings, escapeHtml,
      activeSketchId, canvasSelection, sketchTreeView: view, resolveSelectionEntry: objects.resolveSelectionEntry,
      move: { active: () => moveCommand.active, choose: moveCommand.choose, commit: moveCommand.commit, cancel: moveCommand.cancel },
    });
    controller = interaction.controller;
    return Object.freeze({ view, controller, menu: interaction.menu, finish });
  }
  function createWithContextMenu({ document, window: windowTarget, sketchContext, applicationSettings, escapeHtml,
    closeCanvasContextMenu, ...controllerOptions }) {
    const { isRootSketch, sketchById } = sketchContext;
    const { applicationText } = applicationSettings;
    const { renameSketch, activeSketchId } = controllerOptions;
    let menu;
    const controller = create({ ...controllerOptions, openContextMenu: (event, id) => {
      closeCanvasContextMenu();
      if (isRootSketch(sketchById(id))) { menu.close(); return; }
      menu.open({ event, target: { id }, items: [{ action: "sketch-edit", label: applicationText("編集", "Edit"), disabled: id === activeSketchId() },
        { action: "sketch-rename", label: applicationText("名前変更", "Rename"), disabled: Boolean(sketchById(id)?.locked) }] });
    } });
    menu = window.CanvasContextMenu.create({ document, window: windowTarget,
      canvas: document.getElementById("sketchList"), menu: document.getElementById("sketchContextMenu"),
      escapeHtml, applicationText, ariaLabel: () => applicationText("スケッチメニュー", "Sketch menu"),
      onOpen: event => controller.contextMenu(event),
      onAction: (action, target) => {
        if (action === "sketch-rename") renameSketch(target.id);
        else if (action === "sketch-edit") controller.editSketch(target.id);
      },
    });
    return Object.freeze({ controller, menu });
  }
  function create({ currentScope, activeSketchId, setActiveSketch, clearSelection, canvasSelection,
    sidebarGeometryItem, toggleBlockInstanceSelection, targetFromConstraint, updateUI, draw,
    sketchTreeView, updateSketchUI, toggleSketchVisibility, renameSketch, deleteSketch, deleteElements, deleteCurrentSelection, toggleSelectedVisibility, unfixPoint,
    toggleSketchLock = () => {}, guardSketchEdit = () => true, selectionSketchId = () => null,
    resolveSelectionEntry, updateSelectionUI = updateUI, hover = {}, move = {}, toolTarget, openContextMenu = () => {} }) {
    const { canvasHover, setSidebarHover, clearSidebarHover, sidebarHoverElementsForItem, sidebarHoverElementsForConstraint, elementSketchId, ROOT_SKETCH_ID } = hover;
    let hoveredSketchTreeId = null;
    function selectSketch(sketchId) {
      if (!currentScope().sketches.some((sketch) => sketch.id === sketchId)) return;
      clearSelection();
      canvasSelection.set("sketchId", sketchId);
      updateSelectionUI();
      draw();
    }

    function editSketch(sketchId) {
      if (toolTarget?.active || move.active?.() || !currentScope().sketches.some(sketch => sketch.id === sketchId)) return;
      setActiveSketch(sketchId);
      selectSketch(sketchId);
    }

    function inspectObject(row, additive) {
      const data = row.dataset, category = data.objectKind;
      const entry = resolveSelectionEntry(data);
      if (!entry) return;
      const item = category === "constraint" ? entry.point || entry.constraint : entry;
      const target = { item, category, kind: category === "constraint" && entry.point ? "geometry" : null };
      if (!canvasSelection.selectInspection(target, data.sketchId, additive)) return;
      const inspection = canvasSelection.inspection;
      clearSelection();
      canvasSelection.set("inspection", inspection);
      updateUI();
      draw();
    }

    function activateSketchTreeObject(row, additive) {
      const sketchId = row.dataset.sketchId;
      const category = row.dataset.objectKind;
      if (additive && selectionSketchId() && selectionSketchId() !== sketchId) return;
      if (sketchId !== activeSketchId()) return inspectObject(row, additive);
      const model = currentScope();
      if (additive && canvasSelection.inspection) return;
      if (canvasSelection.inspection || canvasSelection.sketchId) additive = false;
      if (!additive || canvasSelection.inspection || canvasSelection.sketchId) clearSelection();
      if (["point", "line", "circle", "arc", "spline"].includes(category)) {
        const item = sidebarGeometryItem(category, row.dataset.id);
        if (item) {
          const selectionKind = `${category}s`;
          if (additive) canvasSelection.toggleById(selectionKind, item); else canvasSelection.append(selectionKind, item);
        }
      } else if (category === "hatch") {
        const item = model.hatches.find((hatch) => hatch.id === row.dataset.id);
        if (item) additive ? canvasSelection.toggleById("hatches", item) : canvasSelection.append("hatches", item);
      } else if (category === "image") {
        const item = model.referenceImages.find((image) => image.id === row.dataset.id);
        if (item) additive ? canvasSelection.toggleById("referenceImages", item) : canvasSelection.append("referenceImages", item);
      } else if (category === "block") {
        const item = model.blockInstances.find((block) => block.id === row.dataset.id);
        if (item) additive ? toggleBlockInstanceSelection(item) : canvasSelection.append("blockInstances", item);
      } else if (category === "instance") {
        const item = model.geometryInstances.find((instance) => instance.id === row.dataset.id);
        if (item) {
          if (additive && canvasSelection.geometryInstances.includes(item)) canvasSelection.set("geometryInstances", canvasSelection.geometryInstances.filter((entry) => entry !== item));
          else if (!canvasSelection.geometryInstances.includes(item)) canvasSelection.append("geometryInstances", item);
          canvasSelection.set("instanceGeometry", null);
        }
      } else if (category === "annotation") {
        const item = model.annotations.find((annotation) => annotation.id === row.dataset.id);
        if (item) {
          if (additive) canvasSelection.toggleById("annotations", item); else canvasSelection.append("annotations", item);
        }
      } else if (row.dataset.fixedPointId) {
        clearSelection();
        const point = model.points.find((item) => item.id === row.dataset.fixedPointId);
        if (point) canvasSelection.set("points", [point]);
      } else {
        const constraint = model.constraints[Number(row.dataset.constraintIndex)];
        if (constraint) {
          if (targetFromConstraint(constraint)) { if (additive) canvasSelection.toggleDimensionConstraint(constraint); else canvasSelection.set("dimensionConstraint", constraint); }
          else { clearSelection(); canvasSelection.set("constraint", constraint); }
        }
      }
      updateUI();
      draw();
    }

    function handleSketchTreeClick(event) {
      const model = currentScope();
      const categoryRow = event.target.closest(".sketch-group-row");
      if (categoryRow) {
        sketchTreeView.toggleGroup(categoryRow.dataset.sketchId, categoryRow.dataset.category);
        updateSketchUI();
        return;
      }
      const action = event.target.closest("button");
      if (toolTarget?.active && !action?.classList.contains("sketchExpandBtn")) {
        if (action?.dataset.sketchToolAction === "cancel") return toolTarget.cancel();
        if (action?.dataset.sketchToolAction === "new") return toolTarget.choose(null);
        const row = event.target.closest(".sketch-item");
        if (row && (!action || action.classList.contains("sketchActivateBtn"))) toolTarget.choose(row.dataset.id);
        return;
      }
      const actionObjectRow = action?.closest(".sketch-object-row");
      if (actionObjectRow && !guardSketchEdit(actionObjectRow.dataset.sketchId)) return;
      if (action?.classList.contains("sketchLockBtn")) return void toggleSketchLock(action.dataset.id);
      if (action?.classList.contains("sketchExpandBtn")) {
        sketchTreeView.setSketchOpen(action.dataset.id, action.getAttribute("aria-expanded") !== "true");
        updateSketchUI();
        return;
      }
      if (move.active?.()) {
        if (action?.dataset.sketchMoveAction === "commit") move.commit();
        else if (action?.dataset.sketchMoveAction === "cancel") move.cancel();
        else if (!event.target.closest(".sketch-object-row") && (!action || action.classList.contains("sketchActivateBtn"))) {
          const row = event.target.closest(".sketch-item");
          if (row) move.choose(row.dataset.id);
        }
        return;
      }
      if (action?.classList.contains("sketchVisibilityBtn")) return void toggleSketchVisibility(action.dataset.id);
      if (action?.classList.contains("sketchEditBtn")) return void editSketch(action.dataset.id);
      if (action?.classList.contains("sketchRenameBtn")) return void renameSketch(action.dataset.id);
      if (action?.classList.contains("sketchDeleteBtn")) return void deleteSketch(action.dataset.id);
      if (actionObjectRow && action.classList.contains("objectVisibilityBtn")) {
        activateSketchTreeObject(actionObjectRow, false);
        return void toggleSelectedVisibility();
      }
      if (actionObjectRow && ["removeBlockBtn", "removeHatchBtn", "removeInstanceBtn"].some(name => action.classList.contains(name))) {
        activateSketchTreeObject(actionObjectRow, false);
        return void deleteCurrentSelection();
      }
      if (action?.classList.contains("removePointBtn")) return void deleteElements({ points: [model.points.find((item) => item.id === action.dataset.id)].filter(Boolean) });
      if (action?.classList.contains("removeLineBtn")) return void deleteElements({ lines: [model.lines.find((item) => item.id === action.dataset.id)].filter(Boolean) });
      if (action?.classList.contains("removeCircleBtn")) return void deleteElements({ circles: [model.circles.find((item) => item.id === action.dataset.id)].filter(Boolean) });
      if (action?.classList.contains("removeArcBtn")) return void deleteElements({ arcs: [model.arcs.find((item) => item.id === action.dataset.id)].filter(Boolean) });
      if (action?.classList.contains("removeSplineBtn")) return void deleteElements({ splines: [model.splines.find((item) => item.id === action.dataset.id)].filter(Boolean) });
      if (action?.classList.contains("removeConstraintBtn")) return void deleteElements({ constraints: [model.constraints[Number(action.dataset.idx)]].filter(Boolean) });
      if (action?.classList.contains("removeFixedPointBtn")) {
        const point = model.points.find((item) => item.id === action.dataset.id);
        if (point) unfixPoint(point);
        return;
      }
      const objectRow = event.target.closest(".sketch-object-row");
      if (objectRow) return void activateSketchTreeObject(objectRow, event.ctrlKey || event.shiftKey);
      const sketchRow = event.target.closest(".sketch-item");
      if (sketchRow) selectSketch(sketchRow.dataset.id);
    }

    function activateRow(event) {
      if (move.active?.()) return;
      const action = event.target.closest("button");
      if (action && !action.classList.contains("sketchActivateBtn")) return;
      const row = event.target.closest(".sketch-item");
      if (!row) return;
      editSketch(row.dataset.id);
    }

    function contextMenu(event) {
      event.preventDefault();
      if (toolTarget?.active || move.active?.() || event.target.closest(".sketch-object-row, .sketch-group-row")) return;
      const row = event.target.closest(".sketch-item");
      if (!row) return;
      selectSketch(row.dataset.id);
      openContextMenu(event, row.dataset.id);
    }

    function keyDown(event) {
      const button = event.target.closest(".sketchActivateBtn");
      if (!button || !["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (toolTarget?.active) { toolTarget.choose(button.dataset.id); return; }
      if (move.active?.()) { move.choose(button.dataset.id); return; }
      if (event.key === "Enter" && event.altKey) activateRow(event);
      else selectSketch(button.dataset.id);
    }

    function handleSketchTreePointerOver(event) {
      if (move.active?.()) return;
      const objectRow = event.target.closest(".sketch-object-row");
      if (objectRow && !objectRow.contains(event.relatedTarget) && objectRow.dataset.sketchId === activeSketchId()) {
        const category = objectRow.dataset.objectKind;
        if (category === "block") canvasHover.update({ block: currentScope().blockInstances.find((item) => item.id === objectRow.dataset.id) || null });
        else if (category === "instance") canvasHover.update({ geometryInstance: currentScope().geometryInstances.find((item) => item.id === objectRow.dataset.id) || null });
        else if (category === "hatch") canvasHover.update({ hatch: currentScope().hatches.find((item) => item.id === objectRow.dataset.id) || null });
        else if (category === "image") canvasHover.update({ referenceImage: currentScope().referenceImages.find((item) => item.id === objectRow.dataset.id) || null });
        else if (category === "annotation") canvasHover.update({ annotation: currentScope().annotations.find((item) => item.id === objectRow.dataset.id) || null });
        else if (objectRow.dataset.fixedPointId) {
          const point = currentScope().points.find((item) => item.id === objectRow.dataset.fixedPointId);
          setSidebarHover("fixed-point", point, sidebarHoverElementsForItem(point), { redraw: false });
        } else if (category === "constraint") {
          const constraint = currentScope().constraints[Number(objectRow.dataset.constraintIndex)];
          setSidebarHover("constraint", constraint, sidebarHoverElementsForConstraint(constraint), { redraw: false });
        } else {
          const item = sidebarGeometryItem(category, objectRow.dataset.id);
          setSidebarHover("geometry", item, sidebarHoverElementsForItem(item), { redraw: false });
        }
        draw();
        return;
      }
      const sketchRow = event.target.closest(".sketch-item");
      if (sketchRow && !sketchRow.contains(event.relatedTarget)) {
        hoveredSketchTreeId = sketchRow.dataset.id;
        draw();
      }
    }

    function handleSketchTreePointerOut(event) {
      let changed = false;
      const objectRow = event.target.closest(".sketch-object-row");
      if (objectRow && !objectRow.contains(event.relatedTarget)) {
        const canvasChanged = ["block", "geometryInstance", "annotation", "hatch", "referenceImage"].some(key => canvasHover.current?.[key] != null);
        changed = Boolean(clearSidebarHover(null, null, { redraw: false })) || canvasChanged;
        canvasHover.update({
          block: null, geometryInstance: null, annotation: null,
          hatch: null, referenceImage: null,
        });
      }
      const sketchRow = event.target.closest(".sketch-item");
      if (sketchRow && !sketchRow.contains(event.relatedTarget) && hoveredSketchTreeId === sketchRow.dataset.id) {
        hoveredSketchTreeId = null;
        changed = true;
      }
      if (changed) draw();
    }

    function isSidebarHighlightedElement(item) {
      if (!hoveredSketchTreeId || !item) return false;
      const itemSketchId = elementSketchId(item);
      return hoveredSketchTreeId === ROOT_SKETCH_ID ? itemSketchId !== ROOT_SKETCH_ID : itemSketchId === hoveredSketchTreeId;
    }


    function clearHoverSketch() { hoveredSketchTreeId = null; }
    function leave() {
      const sketchChanged = hoveredSketchTreeId !== null;
      clearHoverSketch();
      const sidebarChanged = clearSidebarHover(null, null, { redraw: false });
      const canvasChanged = ["block", "annotation", "hatch", "referenceImage"].some(key => canvasHover.current?.[key] != null);
      canvasHover.update({ block: null, annotation: null, hatch: null, referenceImage: null });
      if (sketchChanged || sidebarChanged || canvasChanged) draw();
    }
    return Object.freeze({ pointerOver: handleSketchTreePointerOver, pointerOut: handleSketchTreePointerOut, isHighlightedElement: isSidebarHighlightedElement, clearHoverSketch, leave, click: handleSketchTreeClick, doubleClick: activateRow, keyDown, contextMenu, editSketch, activateObject: activateSketchTreeObject });
  }
  // While choosing a destination, pointer and form input remain in the Sketch Tree.
  function createMoveInputBinding({ document, isMoving }) {
    const events = ["pointerdown", "click", "dblclick", "contextmenu", "input", "change"];
    function blockOutsideTree(event) {
      if (!isMoving() || event.target.closest("#sketchList, #sketchOverlayResizeHandle")) return;
      event.preventDefault(); event.stopImmediatePropagation();
    }
    let bound = false;
    function bind() {
      if (bound) return;
      bound = true;
      for (const name of events) document.addEventListener(name, blockOutsideTree, true);
    }
    function dispose() {
      if (!bound) return;
      for (const name of events) document.removeEventListener(name, blockOutsideTree, true);
      bound = false;
    }
    return Object.freeze({ bind, dispose });
  }

  window.SketchTreeController = Object.freeze({ create, createWithView, createWithDocumentView, createWithDocumentObjects, createWithContextMenu, createMoveInputBinding });
})();
