/* Apply ordinary canvas hits to selection and start the appropriate interaction. */
(() => {
  "use strict";
  function create({ canvasSelection, clearSelection, sameArcEndpoint, topmostDrawingOrderOwner, drawingOrderOwner,
    beginDerivedGeometryDrag, beginBlockDrag, beginDimensionDrag, beginReferenceImageDrag,
    buildDragSession, geometryDrag, selectionRectangle,
    capturePointer, setHint, applicationText, updateGeometrySelectionUI, draw }) {
    function hitIsSelected(hitP, hitL, hitC, hitA, hitArcEnd) {
      if (hitP && canvasSelection.points.includes(hitP)) return true;
      if (hitL && canvasSelection.lines.includes(hitL)) return true;
      if (hitC && canvasSelection.circles.includes(hitC)) return true;
      if (hitA && canvasSelection.arcs.includes(hitA)) return true;
      if (hitArcEnd && sameArcEndpoint(canvasSelection.arcEndpoint, { arc: hitArcEnd.arc, endpoint: hitArcEnd.endpoint })) return true;
      return false;
    }

    function beginDrag(e, hitP, hitL, hitC, hitA, hitArcEnd, pointer) {
      let plan = null;
      canvasSelection.set("constraint", null);
      const preserveMixedSelection = canvasSelection.selectedElementCount() > 1 && hitIsSelected(hitP, hitL, hitC, hitA, hitArcEnd);
      if (preserveMixedSelection) {
        plan = buildDragSession("selection", canvasSelection.selectedDragPoints(), pointer);
        if (!e.shiftKey && !e.ctrlKey) canvasSelection.set("dimensionConstraint", null);
      } else {
        canvasSelection.set("blockInstances", []);
        canvasSelection.set("annotations", []);
        canvasSelection.set("hatches", []);
        canvasSelection.set("referenceImages", []);
        canvasSelection.set("splines", []);
      }
      if (!preserveMixedSelection && hitP) {
        canvasSelection.set("points", [hitP]);
        canvasSelection.set("lines", []);
        canvasSelection.set("circles", []);
        canvasSelection.set("arcs", []);
        canvasSelection.set("arcEndpoint", null);
        plan = buildDragSession("point", hitP, pointer);
      } else if (!preserveMixedSelection && hitArcEnd) {
        canvasSelection.set("arcs", [hitArcEnd.arc]);
        canvasSelection.set("arcEndpoint", { arc: hitArcEnd.arc, endpoint: hitArcEnd.endpoint });
        canvasSelection.set("points", []);
        canvasSelection.set("lines", []);
        canvasSelection.set("circles", []);
        plan = buildDragSession("arc-endpoint", hitArcEnd, pointer);
      } else if (!preserveMixedSelection && hitL) {
        canvasSelection.set("lines", [hitL]);
        canvasSelection.set("points", []);
        canvasSelection.set("circles", []);
        canvasSelection.set("arcs", []);
        canvasSelection.set("arcEndpoint", null);
        plan = buildDragSession("line", hitL, pointer);
      } else if (!preserveMixedSelection && hitC) {
        canvasSelection.set("circles", [hitC]);
        canvasSelection.set("points", []);
        canvasSelection.set("lines", []);
        canvasSelection.set("arcs", []);
        canvasSelection.set("arcEndpoint", null);
        plan = buildDragSession("circle", hitC, pointer);
      } else if (!preserveMixedSelection && hitA) {
        canvasSelection.set("arcs", [hitA]);
        canvasSelection.set("points", []);
        canvasSelection.set("lines", []);
        canvasSelection.set("circles", []);
        canvasSelection.set("arcEndpoint", null);
        plan = buildDragSession("arc", hitA, pointer);
      }

      if (geometryDrag.begin(e, plan)) {
        setHint(`${geometryDrag.label}中: 拘束を保ちながら自動solveしています`);
      }
    }

    function begin(e, p, { hitP, hitL, hitC, hitA, hitS, hitArcEnd, hitD, hitDerivedGeometry, hitDerivedInstance, hitBlock, hitBlockHandle, hatchHit, referenceImageHit, directGeometryHit }) {
      const multiSelect = e.shiftKey || e.ctrlKey;
      const topDrawingOwner = topmostDrawingOrderOwner([
        hitDerivedGeometry?.instance,
        hitDerivedInstance,
        hitBlock,
        hitL,
        hitC,
        hitA,
        hitS,
        hatchHit,
      ]);
      const drawingHitIsTop = (item) => Boolean(item && drawingOrderOwner(item) === topDrawingOwner);

      if (hitDerivedGeometry && drawingHitIsTop(hitDerivedGeometry.instance)) {
        if (multiSelect) {
          canvasSelection.set("instanceGeometry", null);
          if (!canvasSelection.geometryInstances.includes(hitDerivedGeometry.instance)) canvasSelection.append("geometryInstances", hitDerivedGeometry.instance);
          else canvasSelection.set("geometryInstances", canvasSelection.geometryInstances.filter((instance) => instance !== hitDerivedGeometry.instance));
          if (!e.shiftKey && !e.ctrlKey) canvasSelection.set("dimensionConstraint", null);
          canvasSelection.set("constraint", null);
          updateGeometrySelectionUI();
          draw();
        } else {
          beginDerivedGeometryDrag(e, hitDerivedGeometry, p);
        }
      } else if (hitDerivedInstance && drawingHitIsTop(hitDerivedInstance)) {
        if (!multiSelect) clearSelection();
        const index = canvasSelection.geometryInstances.indexOf(hitDerivedInstance);
        if (multiSelect && index >= 0) canvasSelection.removeAt("geometryInstances", index, 1);
        else if (!canvasSelection.geometryInstances.includes(hitDerivedInstance)) canvasSelection.append("geometryInstances", hitDerivedInstance);
        if (!e.shiftKey && !e.ctrlKey) canvasSelection.set("dimensionConstraint", null);
        canvasSelection.set("constraint", null);
        setHint(applicationText(`派生インスタンス ${hitDerivedInstance.id} を選択`, `Selected derived instance ${hitDerivedInstance.id}`));
        updateGeometrySelectionUI();
        draw();
      } else if (hitBlock && !hitP && !hitArcEnd && drawingHitIsTop(hitBlock)) {
        if (multiSelect) {
          if (!e.shiftKey && !e.ctrlKey) canvasSelection.set("dimensionConstraint", null);
          canvasSelection.set("constraint", null);
          canvasSelection.toggleBlockInstanceSelection(hitBlock);
          setHint(`ブロックインスタンスを${canvasSelection.blockInstances.length}個選択`);
          updateGeometrySelectionUI();
          draw();
        } else beginBlockDrag(e, hitBlock, p, Boolean(hitBlockHandle));
      } else if (hitD && !directGeometryHit && !multiSelect) {
        canvasSelection.set("points", []);
        canvasSelection.set("lines", []);
        canvasSelection.set("circles", []);
        canvasSelection.set("arcs", []);
        canvasSelection.set("splines", []);
        canvasSelection.set("arcEndpoint", null);
        beginDimensionDrag(e, hitD, p);
      } else if (hitP) {
        if (!e.shiftKey && !e.ctrlKey) canvasSelection.set("dimensionConstraint", null);
        if (multiSelect) canvasSelection.togglePointSelection(hitP);
        else beginDrag(e, hitP, null, null, null, null, p);
      } else if (hitArcEnd) {
        if (!e.shiftKey && !e.ctrlKey) canvasSelection.set("dimensionConstraint", null);
        if (multiSelect) {
          const next = { arc: hitArcEnd.arc, endpoint: hitArcEnd.endpoint };
          if (canvasSelection.arcEndpoint && !sameArcEndpoint(canvasSelection.arcEndpoint, next)) canvasSelection.set("arcEndpointPair", [canvasSelection.arcEndpoint, next]);
          canvasSelection.set("arcEndpoint", next);
          if (!canvasSelection.arcs.includes(hitArcEnd.arc)) canvasSelection.append("arcs", hitArcEnd.arc);
        } else {
          beginDrag(e, null, null, null, null, hitArcEnd, p);
        }
      } else if (hitL && drawingHitIsTop(hitL)) {
        if (!e.shiftKey && !e.ctrlKey) canvasSelection.set("dimensionConstraint", null);
        if (multiSelect) canvasSelection.toggleLineSelection(hitL);
        else beginDrag(e, null, hitL, null, null, null, p);
      } else if (hitC && drawingHitIsTop(hitC)) {
        if (!e.shiftKey && !e.ctrlKey) canvasSelection.set("dimensionConstraint", null);
        if (multiSelect) canvasSelection.toggleCircleSelection(hitC);
        else beginDrag(e, null, null, hitC, null, null, p);
      } else if (hitA && drawingHitIsTop(hitA)) {
        if (!e.shiftKey && !e.ctrlKey) canvasSelection.set("dimensionConstraint", null);
        if (multiSelect) canvasSelection.toggleArcSelection(hitA);
        else beginDrag(e, null, null, null, hitA, null, p);
      } else if (hitS && drawingHitIsTop(hitS)) {
        if (!e.shiftKey && !e.ctrlKey) canvasSelection.set("dimensionConstraint", null);
        if (multiSelect) canvasSelection.toggleSplineSelection(hitS);
        else {
          let plan = null;
          const preserveMixedSelection = canvasSelection.selectedElementCount() > 1 && canvasSelection.splines.includes(hitS);
          if (preserveMixedSelection) plan = buildDragSession("selection", canvasSelection.selectedDragPoints(), p);
          else {
            clearSelection();
            canvasSelection.set("splines", [hitS]);
            plan = buildDragSession("spline", hitS, p);
          }
          if (geometryDrag.begin(e, plan)) {
            setHint(`${geometryDrag.label}中: 拘束を保ちながら自動solveしています`);
          }
        }
      } else if (hatchHit && drawingHitIsTop(hatchHit)) {
        if (hatchHit.derivedProjection) {
          if (!multiSelect) clearSelection();
          if (multiSelect) canvasSelection.toggleById("geometryInstances", hatchHit.derivedInstance);
          else canvasSelection.set("geometryInstances", [hatchHit.derivedInstance]);
        } else if (hatchHit.blockProjection) {
          if (!multiSelect) clearSelection();
          if (multiSelect) canvasSelection.toggleBlockInstanceSelection(hatchHit.blockInstance);
          else canvasSelection.set("blockInstances", [hatchHit.blockInstance]);
        } else {
          if (!multiSelect) clearSelection();
          if (multiSelect) canvasSelection.toggleById("hatches", hatchHit);
          else canvasSelection.set("hatches", [hatchHit]);
        }
      } else if (referenceImageHit) {
        if (multiSelect) {
          canvasSelection.toggleById("referenceImages", referenceImageHit);
        } else {
          beginReferenceImageDrag(e, referenceImageHit, p);
          return;
        }
      } else {
        selectionRectangle.begin(p, { additive: multiSelect });
        capturePointer(e.pointerId);
      }

      // Selection does not change the model, so keep the most recent constraint
      // analysis instead of repeating the expensive redundancy scan.
      updateGeometrySelectionUI();
      draw();
    }
    return Object.freeze({ begin });
  }
  function createIdentitySelection({ canvasSelection, selectionSketchId, clearSelection, updateGeometrySelectionUI, draw, sketchById, guardSketchEdit }) {
    function selectIdentity(identity, additive = false) {
      let item = identity.item, kind = identity.kind;
      if (item.blockInstance) { item = item.blockInstance; kind = "block"; }
      else if (item.derivedInstance) { item = item.derivedInstance; kind = "instance"; }
      if (additive && selectionSketchId() && selectionSketchId() !== identity.sketchId) return false;
      if (!additive) clearSelection();
      const field = { point: "points", line: "lines", circle: "circles", arc: "arcs", spline: "splines",
        block: "blockInstances", instance: "geometryInstances", "geometry-instance": "geometryInstances",
        dimension: "dimensionConstraints", annotation: "annotations", hatch: "hatches", image: "referenceImages" }[kind];
      if (!field) return false;
      if (additive) canvasSelection.toggleById(field, item); else canvasSelection.set(field, [item]);
      updateGeometrySelectionUI(); draw(); return true;
    }
    function selectInactive(event, identity) {
      const item = identity.item.blockInstance || identity.item.derivedInstance || identity.item;
      const category = identity.item.blockInstance ? "block" : identity.item.derivedInstance ? "instance"
        : identity.kind === "dimension" ? "constraint" : identity.kind;
      clearSelection();
      canvasSelection.selectInspection({ item, category }, identity.sketchId);
      updateGeometrySelectionUI();
      draw();
    }
    function prepareSelection(event, hits) {
      const identity = hits.inactiveHit ? null : hits.sketchIdentity;
      if ((event.ctrlKey || event.shiftKey) && identity && selectionSketchId() && selectionSketchId() !== identity.sketchId) return true;
      if (identity && sketchById(identity.sketchId)?.locked) {
        selectIdentity(identity, event.ctrlKey || event.shiftKey);
        guardSketchEdit(identity.sketchId); return true;
      }
      if (canvasSelection.inspection && (event.ctrlKey || event.shiftKey)) return true;
      if (canvasSelection.inspection || canvasSelection.sketchId) clearSelection();
      return false;
    }
    return Object.freeze({ selectIdentity, selectInactive, prepareSelection });
  }
  function createRectangleSelection({ canvasSelection, selectionSketchId, activeSketchId, isOverview, query }) {
    function select(rect, crossing, additive = false) {
      if (isOverview?.()) {
        canvasSelection.inspectRectangle(query.read(rect, crossing, { overview: true }), additive);
        return;
      }
      if (additive && selectionSketchId() && selectionSketchId() !== activeSketchId()) return;
      canvasSelection.set("instanceGeometry", null);
      canvasSelection.applyRectangle(query.read(rect, crossing), additive);
    }
    return Object.freeze({ select });
  }
  // Clear selection-related presentation through its existing owners, without canceling a command.
  function createClearing({ canvasSelection, constraintTargetSession, canvasHover, selectionHighlight }) {
    function clear() {
      canvasSelection.clear();
      constraintTargetSession.clearOperands();
      canvasHover.update({
        sketchIdentity: null, block: null, geometryInstance: null,
      });
      selectionHighlight.reset();
      canvasHover.update({
        annotation: null, hatch: null, referenceImage: null,
        spline: null,
      });
    }
    return Object.freeze({ clear });
  }
  // Reset Canvas presentation for document replacement, independently of command cancellation.
  function createDocumentReset({ canvasSelection, canvasHover, selectionHighlight, clearPointer, clearSnap }) {
    function reset() {
      canvasHover.update({
        point: null, endpointPoint: null, line: null,
        circle: null, arc: null, spline: null,
        arcEndpoint: null, dimension: null,
      });
      selectionHighlight.reset();
      canvasHover.update({ sketchIdentity: null });
      clearPointer();
      clearSnap();
      canvasSelection.set("arcEndpoint", null);
      canvasSelection.set("arcEndpointPair", null);
      canvasSelection.set("dimensionConstraint", null);
      canvasSelection.set("constraint", null);
      canvasSelection.set("annotations", []);
      canvasSelection.set("hatches", []);
      canvasSelection.set("referenceImages", []);
      canvasSelection.set("splines", []);
      canvasSelection.set("blockInstances", []);
      canvasSelection.set("geometryInstances", []);
      canvasHover.update({ block: null });
      canvasSelection.set("instanceGeometry", null);
      canvasHover.update({
        geometryInstance: null, hatch: null, referenceImage: null,
      });
    }
    return Object.freeze({ reset });
  }
  window.CanvasSelectionInteraction = Object.freeze({ create, createIdentitySelection, createRectangleSelection, createClearing, createDocumentReset });
})();
