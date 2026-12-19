/* Paint resolved Hatch loops and compose their read-only layer presentation. */
(function () {
  "use strict";
  const { CSS_PX_PER_MM: HATCH_SCREEN_PX_PER_MM, DEFAULT_HATCH_APPEARANCE } = window.Appearance;
  const { resolvedLoopBounds, containsPoint } = window.HatchRegionEngine;
  function intersectBounds(a, b) {
    if (!a || !b) return null;
    const result = { x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), x2: Math.min(a.x2, b.x2), y2: Math.min(a.y2, b.y2) };
    return result.x1 <= result.x2 && result.y1 <= result.y2 ? result : null;
  }

  function traceResolvedHatchPath(resolved, targetContext) {
    targetContext.beginPath();
    for (const loop of resolved?.loops || []) {
      if (!loop.points?.length) continue;
      targetContext.moveTo(loop.points[0].x, loop.points[0].y);
      for (let index = 1; index < loop.points.length; index++) targetContext.lineTo(loop.points[index].x, loop.points[index].y);
      targetContext.closePath();
    }
  }

  // Work on the sampled loops only. A hole needs the opposite offset to an
  // outer loop, regardless of the winding after a mirror transformation.
  function traceSelectionPath(resolved, ctx, scale) {
    ctx.beginPath();
    const loops = resolved.loops;
    for (let index = 0; index < loops.length;) {
      let area = 0, perimeter = 0;
      const contours = [];
      do {
        const { points, role } = loops[index++];
        if (!points?.length) continue;
        const origin = points[0];
        let twiceArea = 0;
        const edges = [];
        for (let i = 0; i < points.length; i++) {
          const p = points[i], q = points[(i + 1) % points.length];
          const dx = q.x - p.x, dy = q.y - p.y;
          const length = Math.hypot(dx, dy);
          if (!length) continue;
          twiceArea += (p.x - origin.x) * dy - (p.y - origin.y) * dx;
          perimeter += length;
          edges.push({ p, nx: -dy / length, ny: dx / length });
        }
        const side = role === "hole" ? -1 : 1;
        area += side * Math.abs(twiceArea) / 2;
        if (edges.length >= 3) contours.push({ edges, direction: side * Math.sign(twiceArea) });
      } while (index < loops.length && loops[index].role === "hole");

      // For a thin strip or ring, twice the area / perimeter approximates its width.
      const width = perimeter ? 2 * Math.max(0, area) / perimeter : 0;
      const inset = Math.min(3.5 / scale, width / 3);
      for (const { edges, direction } of contours) {
        let prev = edges.at(-1);
        for (const edge of edges) {
          const nx = prev.nx + edge.nx, ny = prev.ny + edge.ny;
          // Intersect the two offset edges, limiting spikes at acute corners.
          const factor = direction * inset / Math.max(0.5, 1 + prev.nx * edge.nx + prev.ny * edge.ny);
          const x = edge.p.x + nx * factor, y = edge.p.y + ny * factor;
          if (edge === edges[0]) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          prev = edge;
        }
        ctx.closePath();
      }
    }
  }

  function create({ viewport, visibleWorldBounds, canvasThemeColor, readPixelRatio = () => 1, isVisibleValue = visible => visible !== false }) {
    function drawResolvedHatchContent(targetContext, resolved, appearance, origin, { selected = false, hovered = false, preview = false, outlineOnly = false, focused = false, alpha = 1 } = {}) {
      if (!resolved?.ok || !resolved.loops?.length || !isVisibleValue(appearance.visible)) return;
      const bounds = intersectBounds(resolvedLoopBounds(resolved), visibleWorldBounds());
      if (!bounds) return;
      targetContext.save();
      traceResolvedHatchPath(resolved, targetContext);
      targetContext.clip("evenodd");
      if (preview) {
        targetContext.fillStyle = "rgba(14, 165, 233, 0.10)";
        traceResolvedHatchPath(resolved, targetContext);
        targetContext.fill("evenodd");
      }
      targetContext.globalAlpha = alpha;
      if (!outlineOnly) {
        const color = canvasThemeColor(preview ? "#0ea5e9" : appearance.color);
        if (appearance.patternType === "solid") {
          targetContext.globalAlpha = alpha * Math.max(0, Math.min(1, Number(appearance.opacity)));
          targetContext.fillStyle = color;
          traceResolvedHatchPath(resolved, targetContext);
          targetContext.fill("evenodd");
        } else {
          targetContext.strokeStyle = color;
          targetContext.lineWidth = appearance.lineWidth / viewport.scale;
          drawPattern(targetContext, appearance, origin, bounds);
        }
      }
      if (selected || hovered) {
        // The even-odd clip keeps the inner rim out of holes and adjacent faces.
        targetContext.globalAlpha = alpha;
        targetContext.strokeStyle = canvasThemeColor(selected ? "#1565e8" : "#0ea5e9");
        targetContext.lineWidth = (selected ? (focused ? 1.75 : 1.25) : 4) / viewport.scale;
        targetContext.lineJoin = "round";
        if (selected) {
          // Canvas shadow blur uses bitmap pixels, independent of the world transform.
          targetContext.shadowColor = "rgba(21, 101, 232, 0.25)";
          targetContext.shadowBlur = 3 * readPixelRatio();
          traceSelectionPath(resolved, targetContext, viewport.scale);
        } else {
          traceResolvedHatchPath(resolved, targetContext);
        }
        targetContext.stroke();
      }
      targetContext.restore();
    }

    function drawPattern(targetContext, appearance, origin, bounds) {
      const spacing = Math.max(0.25, Number(appearance.spacing) || DEFAULT_HATCH_APPEARANCE.spacing) * HATCH_SCREEN_PX_PER_MM / viewport.scale;
      const corners = [
        { x: bounds.x1, y: bounds.y1 }, { x: bounds.x2, y: bounds.y1 },
        { x: bounds.x2, y: bounds.y2 }, { x: bounds.x1, y: bounds.y2 },
      ];
      const appendLineFamily = (angle) => {
        const direction = { x: Math.cos(angle), y: Math.sin(angle) };
        const normal = { x: -direction.y, y: direction.x };
        const normalProjection = corners.map((point) => (point.x - origin.x) * normal.x + (point.y - origin.y) * normal.y);
        const directionProjection = corners.map((point) => (point.x - origin.x) * direction.x + (point.y - origin.y) * direction.y);
        const first = Math.floor(Math.min(...normalProjection) / spacing) - 1;
        const last = Math.ceil(Math.max(...normalProjection) / spacing) + 1;
        const minAlong = Math.min(...directionProjection) - spacing * 2;
        const maxAlong = Math.max(...directionProjection) + spacing * 2;
        for (let index = first; index <= last; index++) {
          const offset = index * spacing;
          const base = { x: origin.x + normal.x * offset, y: origin.y + normal.y * offset };
          targetContext.moveTo(base.x + direction.x * minAlong, base.y + direction.y * minAlong);
          targetContext.lineTo(base.x + direction.x * maxAlong, base.y + direction.y * maxAlong);
        }
      };
      targetContext.beginPath();
      const angle = Number(appearance.angle) * Math.PI / 180;
      appendLineFamily(angle);
      if (appearance.patternType === "cross") appendLineFamily(angle + Math.PI / 2);
      targetContext.stroke();
    }

    return Object.freeze({ drawResolvedHatchContent });
  }
  // Compose Hatch content, boundary overlays and draft previews without editing model or interaction state.
  function createLayer({ ctx, drawResolvedHatchContent, hatchBoundaryGeometryItems, boundaryPainters, allHatches,
    isVisibleSketchId, isSidebarHighlightedElement, isOverview = () => false, hatchAppearanceForDisplay, isConstraintOperandSelected, canvasSelection, activeSketchId,
    readHover, resolvedHatchBoundary, hatchPatternOrigin, isExporting, readExportFilter = () => null, sketchAlpha, readMode, readCommand }) {
    function drawResolvedHatch(resolved, appearance, origin = { x: 0, y: 0 }, { hatch = null, ...state } = {}) {
      drawResolvedHatchContent(ctx, resolved, appearance, origin, state);
      if (!state.preview && hatch) drawHatchBoundaryOverlay(hatch);
    }

    function drawHatchBoundaryOverlay(hatch) {
      const boundary = hatchBoundaryGeometryItems(hatch);
      const includes = readExportFilter();
      const items = includes ? boundary.filter(includes) : boundary;
      // Boundary strokes preserve fill visibility, but their glow belongs to the geometry pass.
      for (const { type, draw } of boundaryPainters) draw(items.filter(item => item instanceof type), { selectionGlow: false });
    }

    function drawHatches(items = null, { includePreview = true } = {}) {
      for (const hatch of items || allHatches()) {
        if (!isVisibleSketchId(hatch.sketchId)) continue;
        if (!isExporting() && readMode() === "hatch-repair" && readCommand().repairTarget === hatch) continue;
        const appearance = hatchAppearanceForDisplay(hatch);
        const selected = isConstraintOperandSelected(hatch) || canvasSelection.inspectionContains(hatch) || canvasSelection.inspectionContains(hatch.blockInstance) || canvasSelection.inspectionContains(hatch.derivedInstance) || (hatch.derivedProjection ? canvasSelection.geometryInstances.includes(hatch.derivedInstance) : hatch.blockProjection ? canvasSelection.blockInstances.includes(hatch.blockInstance) : hatch.sketchId === activeSketchId() && canvasSelection.hatches.includes(hatch));
        const hovered = isSidebarHighlightedElement(hatch) || (hatch.derivedProjection ? readHover().geometryInstance === hatch.derivedInstance
          : hatch.blockProjection ? readHover().block === hatch.blockInstance : readHover().hatch === hatch && (isOverview() || hatch.sketchId === activeSketchId()));
        drawResolvedHatch(resolvedHatchBoundary(hatch), appearance, hatchPatternOrigin(hatch), { hatch, selected: !isExporting() && selected, hovered: !isExporting() && hovered, alpha: sketchAlpha(hatch) });
      }
      if (!isExporting() && includePreview && ["hatch", "hatch-repair"].includes(readMode())) {
        const { regions, preview, repairTarget, color } = readCommand();
        const base = repairTarget ? hatchAppearanceForDisplay(repairTarget) : DEFAULT_HATCH_APPEARANCE;
        const appearance = color && color !== base.color ? { ...base, color } : base;
        const origin = repairTarget ? hatchPatternOrigin(repairTarget) : { x: 0, y: 0 };
        for (const region of regions) {
          drawResolvedHatch(region.resolved, appearance, origin, { selected: true, focused: region.selected });
        }
        // Never paint another translucent fill over a draft or the just-created hatch.
        if (preview?.result?.ok && !regions.some(region => containsPoint(region.resolved, preview.pointer))
          && !canvasSelection.hatches.some(hatch => hatch !== repairTarget && containsPoint(resolvedHatchBoundary(hatch), preview.pointer))) {
          drawResolvedHatch(preview.result.resolved, DEFAULT_HATCH_APPEARANCE, origin, { hovered: true, outlineOnly: true });
        }
      }
    }

    return Object.freeze({ drawResolvedHatch, drawHatches });
  }
  window.HatchRenderer = Object.freeze({ create, createLayer });
})();
