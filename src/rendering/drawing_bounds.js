/* Aggregate current drawing extents without changing the viewport or model. */
(() => {
  "use strict";
  const { mergeBounds, lineBBox, primitiveBBox, splineBBox } = window.GeometryBounds;
  const { referenceImageBounds } = window.ReferenceImageGeometry;
  function create({ currentScope, geometryReads, activeSketchId, elementSketchId, isVisibleSketchElement, isExplicitPoint, lineDisplaySegment,
    isVisibleSketchId, annotationBounds, resolvedLoopBounds, resolvedHatchBoundary, hatchAppearanceForDisplay, isVisibleValue = visible => visible !== false }) {
    const { allGeometryLines, allGeometryCircles, allGeometryArcs, allGeometrySplines, allGeometryPoints, allAnnotations, allHatches } = geometryReads;
    function sketchGeometryBounds(sketchId = activeSketchId()) {
      let bounds = null;
      for (const line of allGeometryLines()) {
        if (elementSketchId(line) === sketchId) bounds = mergeBounds(bounds, lineBBox(line));
      }
      for (const circle of allGeometryCircles()) {
        if (elementSketchId(circle) === sketchId) bounds = mergeBounds(bounds, primitiveBBox(circle));
      }
      for (const arc of allGeometryArcs()) {
        if (elementSketchId(arc) === sketchId) bounds = mergeBounds(bounds, primitiveBBox(arc));
      }
      for (const spline of allGeometrySplines()) {
        if (elementSketchId(spline) === sketchId) bounds = mergeBounds(bounds, splineBBox(spline));
      }
      for (const point of allGeometryPoints()) {
        if (elementSketchId(point) === sketchId) bounds = mergeBounds(bounds, { x1: point.x, y1: point.y, x2: point.x, y2: point.y });
      }
      for (const annotation of allAnnotations()) if (annotation.sketchId === sketchId) bounds = mergeBounds(bounds, annotationBounds(annotation));
      for (const hatch of allHatches()) if (hatch.sketchId === sketchId) bounds = mergeBounds(bounds, resolvedLoopBounds(resolvedHatchBoundary(hatch)));
      for (const image of currentScope().referenceImages) if (image.sketchId === sketchId) bounds = mergeBounds(bounds, referenceImageBounds(image));
      return bounds;
    }

    function allGeometryBounds() {
      let bounds = null;
      for (const line of allGeometryLines()) bounds = mergeBounds(bounds, lineBBox(line));
      for (const circle of allGeometryCircles()) bounds = mergeBounds(bounds, primitiveBBox(circle));
      for (const arc of allGeometryArcs()) bounds = mergeBounds(bounds, primitiveBBox(arc));
      for (const spline of allGeometrySplines()) bounds = mergeBounds(bounds, splineBBox(spline));
      for (const point of allGeometryPoints()) bounds = mergeBounds(bounds, { x1: point.x, y1: point.y, x2: point.x, y2: point.y });
      for (const annotation of allAnnotations()) bounds = mergeBounds(bounds, annotationBounds(annotation));
      for (const hatch of allHatches()) bounds = mergeBounds(bounds, resolvedLoopBounds(resolvedHatchBoundary(hatch)));
      for (const image of currentScope().referenceImages) bounds = mergeBounds(bounds, referenceImageBounds(image));
      return bounds;
    }

    function visibleGeometryBounds(includes = null) {
      let bounds = null;
      const visible = item => (!includes || includes(item)) && isVisibleSketchElement(item);
      for (const line of allGeometryLines()) {
        if (visible(line)) bounds = mergeBounds(bounds, lineBBox(includes ? lineDisplaySegment(line) : line));
      }
      for (const circle of allGeometryCircles()) {
        if (visible(circle)) bounds = mergeBounds(bounds, primitiveBBox(circle));
      }
      for (const arc of allGeometryArcs()) {
        if (visible(arc)) bounds = mergeBounds(bounds, includes
          ? window.GeometryBounds.arcBounds(arc.center, arc.radius(), arc.startAngle, arc.endAngle) : primitiveBBox(arc));
      }
      for (const spline of allGeometrySplines()) {
        if (visible(spline)) bounds = mergeBounds(bounds, splineBBox(spline));
      }
      for (const point of allGeometryPoints()) {
        if (visible(point) && (!includes || isExplicitPoint(point))) bounds = mergeBounds(bounds, { x1: point.x, y1: point.y, x2: point.x, y2: point.y });
      }
      for (const annotation of allAnnotations()) if ((!includes || includes(annotation)) && isVisibleValue(annotation.visible) && isVisibleSketchId(annotation.sketchId)) bounds = mergeBounds(bounds, annotationBounds(annotation));
      for (const hatch of allHatches()) if ((!includes || includes(hatch)) && isVisibleValue(hatchAppearanceForDisplay(hatch).visible) && isVisibleSketchId(hatch.sketchId)) bounds = mergeBounds(bounds, resolvedLoopBounds(resolvedHatchBoundary(hatch)));
      for (const image of currentScope().referenceImages) if ((!includes || includes(image)) && isVisibleValue(image.visible) && isVisibleSketchId(image.sketchId)) bounds = mergeBounds(bounds, referenceImageBounds(image));
      return bounds;
    }




    return Object.freeze({ sketchGeometryBounds, allGeometryBounds, visibleGeometryBounds });
  }
  window.DrawingBounds = Object.freeze({ create });
})();
