/* Own Hatch boundary resolution and face-search caches over current geometry. */
(() => {
  "use strict";
  const { Line, Circle, Arc, Spline } = window.GeometrySolver;
  const { geometryKindForItem } = window.GeometryObjects;
  const { id: geometryRefId } = window.GeometryRef;
  const { createRegionIndex: createHatchRegionIndex, findFaceInIndex: findHatchFaceInIndex,
    resolveBoundary: resolveHatchBoundaryLoops, boundaryGeometryRefs: hatchBoundaryGeometryRefs, containsPoint: hatchContainsPoint } = window.HatchRegionEngine;
  const { distancePointToSegmentPoints } = window.GeometryKernel;
  const HATCH_BOUNDARY_HIT_MARGIN_SCREEN_PX = 1;
  function create({ currentScope, boundaryGeometry, activeSketchId, effectiveAppearanceForElement, applicationText, defaultLineWidth, viewportScale }) {
    let hatchResolutionCache = new WeakMap();
    let hatchFaceCache = new Map();
    function hatchPrimitiveForElement(element) {
      if (element instanceof Line) return { kind: "line", id: element.id, p1: element.p1, p2: element.p2 };
      if (element instanceof Circle) return { kind: "circle", id: element.id, center: element.center, radius: element.radius() };
      if (element instanceof Arc) return { kind: "arc", id: element.id, center: element.center, radius: element.radius(), startAngle: element.startAngle, endAngle: element.endAngle };
      if (element instanceof Spline) return { kind: "spline", id: element.id, points: element.fitPoints, closed: element.closed };
      return null;
    }

    function hatchPrimitiveFingerprint(primitive) {
      if (!primitive) return "invalid";
      if (primitive.kind === "line") return `line:${primitive.id}:${primitive.p1.x}:${primitive.p1.y}:${primitive.p2.x}:${primitive.p2.y}`;
      if (primitive.kind === "spline") return `spline:${primitive.id}:${primitive.closed ? 1 : 0}:${(primitive.points || []).map((point) => `${point.x}:${point.y}`).join("|")}`;
      return `${primitive.kind}:${primitive.id}:${primitive.center?.x}:${primitive.center?.y}:${primitive.radius}:${primitive.startAngle ?? ""}:${primitive.endAngle ?? ""}`;
    }

    function hatchPrimitivesFromElements(elements, sketchId, { visibleOnly = false, includeConstruction = false } = {}) {
      return elements
        .filter((element) => String(element.sketchId) === String(sketchId) && (includeConstruction || !element.construction))
        .filter((element) => !visibleOnly || effectiveAppearanceForElement(element).visible !== false)
        .map(hatchPrimitiveForElement)
        .filter(Boolean);
    }

    function hatchPrimitivesForScope(scope, sketchId, options = {}) {
      const elements = scope === currentScope()
        ? boundaryGeometry()
        : [...(scope?.lines || []), ...(scope?.circles || []), ...(scope?.arcs || []), ...(scope?.splines || [])];
      return hatchPrimitivesFromElements(elements, sketchId, options);
    }

    function hatchBoundaryFingerprint(hatch, suppliedElements = null) {
      const elements = suppliedElements || boundaryGeometry();
      const byKey = new Map([
        ...elements.map((item) => [`${geometryKindForItem(item)}:${item.id}`, item]),
      ]);
      return JSON.stringify(hatch.boundaryLoops) + "|" + hatchBoundaryGeometryRefs(hatch.boundaryLoops).map((ref) => {
        const item = byKey.get(`${ref.kind}:${geometryRefId(ref)}`);
        if (!item) return `${ref.kind}:${geometryRefId(ref)}:missing`;
        if (item instanceof Line) return `line:${item.id}:${item.construction}:${item.p1.x}:${item.p1.y}:${item.p2.x}:${item.p2.y}`;
        if (item instanceof Spline) return `spline:${item.id}:${item.construction}:${item.closed}:${item.fitPoints.map((point) => `${point.x}:${point.y}`).join(":")}`;
        return `${ref.kind}:${item.id}:${item.construction}:${item.center.x}:${item.center.y}:${item.radius()}:${item instanceof Arc ? `${item.startAngle}:${item.endAngle}` : ""}`;
      }).join("|");
    }

    function resolvedHatchBoundary(hatch, suppliedElements = null) {
      if (!hatch) return { ok: false, code: "missing-hatch", reason: applicationText("塗りつぶしが見つかりません", "Fill not found") };
      if (hatch.blockProjection || hatch.derivedProjection) return hatch.resolvedBoundary || { ok: false, code: "invalid-boundary", reason: applicationText("投影内の境界が無効です", "The projected fill boundary is invalid") };
      const fingerprint = hatchBoundaryFingerprint(hatch, suppliedElements);
      const cached = hatchResolutionCache.get(hatch);
      if (cached?.fingerprint === fingerprint) return cached.result;
      const primitives = suppliedElements
        ? hatchPrimitivesFromElements(suppliedElements, hatch.sketchId, { includeConstruction: true })
        : hatchPrimitivesForScope(currentScope(), hatch.sketchId, { includeConstruction: true });
      const result = resolveHatchBoundaryLoops(hatch.boundaryLoops, primitives);
      hatchResolutionCache.set(hatch, { fingerprint, result });
      return result;
    }

    // A saved outer contour and its holes remain one selection, even when
    // later geometry divides the area into smaller selectable faces.
    function savedHatchRegions(hatch) {
      const groups = [];
      for (const loop of hatch.boundaryLoops || []) {
        if (loop.role === "outer") groups.push([loop]);
        else if (groups.length) groups.at(-1).push(loop);
      }
      const primitives = hatchPrimitivesForScope(currentScope(), hatch.sketchId, { includeConstruction: true });
      const regions = [];
      for (const boundaryLoops of groups) {
        const resolved = resolveHatchBoundaryLoops(boundaryLoops, primitives);
        if (!resolved.ok) continue;
        const seed = boundaryLoops === groups[0] && hatch.seed && hatchContainsPoint(resolved, hatch.seed)
          ? { ...hatch.seed } : window.HatchRegionEngine.interiorPoint(resolved.loops, resolved.epsilon);
        if (seed) regions.push({ seed, result: { ok: true, boundaryLoops, resolved } });
      }
      return regions;
    }

    function hatchFaceAt(pointer, { includeConstruction = false } = {}) {
      const sketchId = activeSketchId();
      const primitives = hatchPrimitivesForScope(currentScope(), sketchId, { visibleOnly: true, includeConstruction });
      const fingerprint = primitives.map(hatchPrimitiveFingerprint).join("|");
      let cached = hatchFaceCache.get(sketchId);
      if (!cached || cached.fingerprint !== fingerprint) {
        cached = { fingerprint, index: createHatchRegionIndex(primitives) };
        hatchFaceCache.set(sketchId, cached);
      }
      return findHatchFaceInIndex(cached.index, pointer);
    }


    function hatchBoundaryGeometryItems(hatch) {
      if (hatch?.derivedProjection) return [];
      const refIds = new Set(hatchBoundaryGeometryRefs(hatch?.boundaryLoops).map((ref) => `${ref.kind}:${geometryRefId(ref)}`));
      if (refIds.size === 0) return [];
      const geometry = boundaryGeometry();
      return geometry.filter((item) => {
        if (hatch?.blockProjection) {
          if (item.blockInstance !== hatch.blockInstance) return false;
          const local = item.localElement || item.sourceElement;
          return local && refIds.has(`${geometryKindForItem(local)}:${local.id}`);
        }
        return refIds.has(`${geometryKindForItem(item)}:${item.id}`);
      });
    }

    function hatchBoundaryHitExclusionScreenPx(hatch) {
      const widths = hatchBoundaryGeometryItems(hatch).map((item) => Number(effectiveAppearanceForElement(item).lineWidth)).filter(Number.isFinite);
      const boundaryLineWidth = widths.length > 0 ? Math.max(...widths) : defaultLineWidth();
      return Math.max(0.5, boundaryLineWidth / 2) + HATCH_BOUNDARY_HIT_MARGIN_SCREEN_PX;
    }

    function resolvedHatchBoundaryDistance(resolved, point) {
      let distance = Infinity;
      for (const loop of resolved?.loops || []) {
        const points = loop.points || [];
        for (let index = 0; index < points.length; index += 1) {
          const p1 = points[index];
          const p2 = points[(index + 1) % points.length];
          distance = Math.min(distance, distancePointToSegmentPoints(point.x, point.y, p1, p2));
        }
      }
      return distance;
    }

    function hatchContainsSelectablePoint(hatch, resolved, point) {
      return Boolean(resolved?.ok)
        && hatchContainsPoint(resolved, point)
        && resolvedHatchBoundaryDistance(resolved, point) > hatchBoundaryHitExclusionScreenPx(hatch) / viewportScale();
    }


    function forget(hatch) { hatchResolutionCache.delete(hatch); }
    function clear() { hatchResolutionCache = new WeakMap(); hatchFaceCache = new Map(); }
    return Object.freeze({ hatchPrimitivesFromElements, hatchPrimitivesForScope, resolvedHatchBoundary, savedHatchRegions, hatchContainsPoint, hatchFaceAt, hatchBoundaryGeometryItems, hatchBoundaryHitExclusionScreenPx, resolvedHatchBoundaryDistance, hatchContainsSelectablePoint, forget, clear });
  }
  window.HatchGeometryQuery = Object.freeze({ create });
})();
