/* Dimension display traversal and selection bounds; editing remains with commands. */
(() => {
  "use strict";
  function angleDimensionArc(layout, label, appearance, dimension, expressionMark, metrics,
    shaftFactor = window.DimensionLayout.DIMENSION_OUTSIDE_SHAFT_LENGTH_FACTOR) {
    const { start, end, signed, radius, labelRotation = 0 } = layout;
    const direction = signed < 0 ? -1 : 1;
    const outside = metrics.shouldPlaceDimensionTerminatorsOutside(Math.abs(signed) * radius, label, appearance, dimension, expressionMark);
    const shaft = outside ? metrics.dimensionMillimetersToWorld(appearance.terminatorSize * shaftFactor, appearance) / Math.max(radius, 1e-12) : 0;
    // 矢印長を弦とする中心角。矢羽が寸法円の直径を超えても軸線の範囲内に収める。
    const wingSweep = outside ? direction * Math.min(shaft, 2 * Math.asin(Math.min(1, shaft / (2 * shaftFactor)))) : 0;
    // 矢印の位置と反転判定は計測区間のまま、文字の端がはみ出す側だけ延長する。
    const offset = direction * labelRotation;
    const halfWidth = offset ? metrics.dimensionTextWidth(label, appearance, expressionMark, dimension) / 2 : 0;
    const reach = Math.abs(offset) + Math.atan2(halfWidth, radius) - Math.abs(signed) / 2;
    return {
      outside, wingSweep,
      arcStart: start - direction * (offset < 0 ? Math.max(shaft, reach) : shaft),
      arcEnd: end + direction * (offset > 0 ? Math.max(shaft, reach) : shaft),
    };
  }
  function createSelectionBounds({ isActiveSketchConstraint, isVisibleSketchId, constraintSketchId,
    targetFromConstraint, defaultDimensionForTarget, effectiveDimensionAppearance, isVisibleValue, dimensionLayout,
    dimensionTextDrawingMetrics, dimensionLabelForConstraint, dimensionTextWidth, dimensionUsesExpression, layouts, metrics }) {
    function read(constraint, { includeInactive = false, forExport = false } = {}) {
      if ((!includeInactive && !isActiveSketchConstraint(constraint)) || !isVisibleSketchId(constraintSketchId(constraint))) return null;
      const target = targetFromConstraint(constraint);
      if (!target) return null;
      const dimension = constraint.dimension || defaultDimensionForTarget(target);
      const appearance = effectiveDimensionAppearance(dimension, constraintSketchId(constraint));
      if (!isVisibleValue(appearance.visible)) return null;
      const layout = dimensionLayout(target, dimension, appearance);
      if (!layout) return null;
      const textMetrics = dimensionTextDrawingMetrics(appearance);
      const label = dimensionLabelForConstraint(constraint, target, dimension, appearance);
      const mark = !forExport && dimensionUsesExpression(constraint);
      const width = dimensionTextWidth(label, appearance, mark, dimension);
      const top = -textMetrics.gap - textMetrics.height * (1 + (String(label).split(/\r\n|\r|\n/).length - 1) * 1.2);
      const angle = Number(layout.textAngle) || 0;
      const points = [layout.hitA, layout.hitB, ...[-width / 2, width / 2].flatMap(x => [top, -textMetrics.gap].map(y => ({ x: layout.text.x + x * Math.cos(angle) - y * Math.sin(angle), y: layout.text.y + x * Math.sin(angle) + y * Math.cos(angle) })))].filter(Boolean);
      if (target.kind === "angle") {
        const { arcStart, arcEnd } = angleDimensionArc(layout, label, appearance, dimension, mark, metrics);
        if (forExport) {
          for (const segment of layouts.angleDimensionExtensionSegments(layout, appearance)) points.push(segment.start, segment.end);
        }
        const arc = window.GeometryBounds.arcBounds(layout.vertex, layout.radius, arcStart, arcEnd);
        return window.GeometryBounds.mergeBounds(boundsOf(points), arc);
      }
      if (forExport) return exportBounds(points, layout, target, dimension, label, appearance);
      return boundsOf(points);
    }
    function boundsOf(points) {
      return { x1: Math.min(...points.map(p => p.x)), y1: Math.min(...points.map(p => p.y)), x2: Math.max(...points.map(p => p.x)), y2: Math.max(...points.map(p => p.y)) };
    }
    // The selection hit box intentionally omits extensions. PNG needs their full span.
    function exportBounds(points, layout, target, dimension, label, appearance) {
      const { arcBounds, mergeBounds } = window.GeometryBounds;
      for (const point of layout.points) if (point.showExtension !== false) points.push(point.extensionStart, point.extensionEnd);
      const plan = layouts.linearDimensionRenderPlan(target, layout, label, appearance, dimension, false);
      for (const shaft of plan.shafts) points.push(shaft.start, shaft.end);
      const extension = layouts.arcRadiusDimensionExtensionSegment(target, layout, appearance);
      const arc = extension && arcBounds(extension.center, extension.radius, extension.startAngle, extension.endAngle);
      return mergeBounds(boundsOf(points), arc);
    }
    return Object.freeze({ read });
  }
  function createLayer({ ctx, currentScope, isActiveSketchConstraint, isVisibleSketchId, constraintSketchId,
    targetFromConstraint, defaultDimensionForTarget, effectiveDimensionAppearance, isVisibleValue, canvasSelection,
    readHoverDimension, readDraggedDimension, readPending, readExportFrame, sketchAlpha = () => 1, readConstraintStatus, inactiveColor,
    dimensionLabelForConstraint, drawDimension, dimensionUsesExpression }) {
    function draw(includes) {
      const activeByConstraint = new Map();
      function active(constraint) {
        if (!activeByConstraint.has(constraint)) activeByConstraint.set(constraint, isActiveSketchConstraint(constraint));
        return activeByConstraint.get(constraint);
      }
      const constraints = currentScope().constraints;
      const items = includes ? constraints.filter(includes) : constraints;
      for (const c of items.sort((a, b) => Number(active(a)) - Number(active(b)))) {
        if (!isVisibleSketchId(constraintSketchId(c))) continue;
        const target = targetFromConstraint(c);
        if (!target) continue;
        const dimension = c.dimension || defaultDimensionForTarget(target);
        const sketchId = constraintSketchId(c);
        const appearance = effectiveDimensionAppearance(dimension, sketchId);
        if (!isVisibleValue(appearance.visible)) continue;
        const highlighted = canvasSelection.inspectionContains(c) || c === readHoverDimension() || canvasSelection.constraintSelectedInCanvas(c) || c === readDraggedDimension();
        const label = dimensionLabelForConstraint(c, target, dimension, appearance);
        const editing = readPending()?.type === "distance-value" && readPending().constraint === c;
        const alpha = sketchAlpha(c);
        const colorOverride = !readExportFrame() && (readConstraintStatus() || alpha < 1) && !active(c) ? inactiveColor : null;
        ctx.save();
        ctx.globalAlpha = alpha;
        drawDimension(target, dimension, label, false, !readExportFrame() && (highlighted || editing), !readExportFrame() && editing ? { hidden: true } : null, colorOverride, sketchId, !readExportFrame() && dimensionUsesExpression(c), appearance);
        ctx.restore();
      }
    }
    return Object.freeze({ draw });
  }
  function createPainter({ renderer, layouts, metrics, dimensionLayout, effectiveDimensionAppearance, activeSketchId, outsideShaftLengthFactor }) {
    const { linearDimensionRenderPlan, arcRadiusDimensionExtensionSegment, angleDimensionLayout, angleDimensionExtensionSegments } = layouts;
    function drawDimension(target, dimension, label, preview = false, highlighted = false, editState = null, colorOverride = null, sketchId = activeSketchId(), expressionMark = false, resolvedAppearance) {
      if (!target || !dimension) return;
      if (target.kind === "angle") return drawAngleDimension(target, dimension, label, preview, highlighted, editState, colorOverride, sketchId, expressionMark, resolvedAppearance);
      const appearance = resolvedAppearance || effectiveDimensionAppearance(dimension, sketchId);
      const layout = dimensionLayout(target, dimension, appearance);
      if (!layout) return;
      const renderPlan = linearDimensionRenderPlan(target, layout, label, appearance, dimension, expressionMark);
      const arcExtension = arcRadiusDimensionExtensionSegment(target, layout, appearance);
      renderer.drawLinear({ layout, renderPlan, arcExtension, appearance, label, preview, highlighted, editState, colorOverride, expressionMark });
    }

    function drawAngleDimension(target, dimension, label, preview = false, highlighted = false, editState = null, colorOverride = null, sketchId = activeSketchId(), expressionMark = false, resolvedAppearance) {
      const layout = angleDimensionLayout(target, dimension);
      if (!layout) return;
      const appearance = resolvedAppearance || effectiveDimensionAppearance(dimension, sketchId);
      const extensions = angleDimensionExtensionSegments(layout, appearance);
      const arc = angleDimensionArc(layout, label, appearance, dimension, expressionMark, metrics, outsideShaftLengthFactor);
      renderer.drawAngle({ layout, extensions, ...arc, appearance, label, preview, highlighted, editState, colorOverride, expressionMark });
    }
    return Object.freeze({ drawDimension, drawAngleDimension });
  }
  function createLabel({ isReadOnlyDimension, measuredDimensionValue, angleDegrees, dimensionDisplayState, constraintSketchId,
    formatDimensionLabel, formatMeasuredDimensionLabel }) {
    function dimensionLabelForConstraint(constraint, target, dimension, resolvedAppearance) {
      const readOnly = isReadOnlyDimension(constraint);
      const value = readOnly ? measuredDimensionValue(target, dimension) : target.interval ? constraint.target * 180 / Math.PI : target.kind === "angle" ? angleDegrees(constraint.target) : constraint.target;
      const formatLabel = readOnly ? formatMeasuredDimensionLabel : formatDimensionLabel;
      const display = resolvedAppearance
        ? window.GeometryAppearanceQuery.dimensionDisplayStateForAppearance(resolvedAppearance)
        : dimensionDisplayState(dimension, constraintSketchId(constraint));
      const valueText = dimension?.display?.valueOverride || (display.precision == null ? formatLabel(value) : Number(value).toFixed(display.precision));
      const unit = target.kind === "angle" ? "°" : "";
      const tolerance = display.toleranceUpper !== "" || display.toleranceLower !== ""
        ? ` +${display.toleranceUpper === "" ? "0" : display.toleranceUpper}/-${display.toleranceLower === "" ? "0" : Math.abs(Number(display.toleranceLower))}`
        : "";
      const label = `${display.prefix}${valueText}${unit}${display.suffix}${tolerance}`;
      return readOnly ? `(${label})` : label;
    }
    return Object.freeze({ label: dimensionLabelForConstraint });
  }
  window.DimensionPresentation = Object.freeze({ createSelectionBounds, createLayer, createPainter, createLabel, angleDimensionArc });
})();
