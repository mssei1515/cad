/* PNG crop geometry is transient and never becomes drawing geometry. */
(() => {
  "use strict";
  function fromPoints(a, b) {
    if (![a?.x, a?.y, b?.x, b?.y].every(Number.isFinite)) return null;
    const region = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
    return region.width > 0 && region.height > 0 ? region : null;
  }
  function pixelSize(region, pixelsPerMm) {
    if (!region || !Number.isFinite(pixelsPerMm) || pixelsPerMm <= 0 || ![region.x, region.y, region.width, region.height].every(Number.isFinite)
      || region.width <= 0 || region.height <= 0) return null;
    const width = Math.max(1, Math.round(region.width * pixelsPerMm));
    const height = Math.max(1, Math.round(region.height * pixelsPerMm));
    return { width, height, supported: width <= 16384 && height <= 16384 && width * height <= 33554432 };
  }
  function forSelection(items, viewScale, geometryBounds, dimensionBounds) {
    const selected = new Set(items);
    const includes = item => selected.has(item) || selected.has(window.DrawingOrder.drawingOrderOwner(item));
    const bounds = window.GeometryBounds.mergeBounds(geometryBounds(includes), dimensionBounds(includes));
    if (!bounds) return null;
    const margin = 8 / viewScale;
    const region = fromPoints({ x: bounds.x1 - margin, y: bounds.y1 - margin }, { x: bounds.x2 + margin, y: bounds.y2 + margin });
    return { region, includes };
  }
  window.ExportRegion = Object.freeze({ fromPoints, pixelSize, forSelection });
})();
