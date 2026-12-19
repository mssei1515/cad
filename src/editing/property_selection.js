/* Resolve property targets, supported fields and common effective values. */
(() => {
  "use strict";
  const MULTIPLE_PROPERTY_MIXED = Symbol("multiple-property-mixed");
  function create({ Point, Line, canvasSelection, getOperation, effectiveSelectedConstraint,
    selectedGeometryItems, blockDefinitionById, sketchById, sketchName, activeSketchId, blockProjectionBundle,
    effectiveAppearanceForElement, documentModel, normalizeAppearance, hatchAppearanceForDisplay,
    normalizeAnnotationStyle, effectiveAnnotationStyle = element => normalizeAnnotationStyle(element.style), effectiveDimensionAppearance = () => ({}),
    isRootSketch, isDimensionConstraint, geometryInstanceBundle, resolveGeometryAppearance }) {
    function visibilityTargets() {
      if (canvasSelection.inspection) return [];
      if (canvasSelection.sketchId) {
        const sketch = sketchById(canvasSelection.sketchId);
        return sketch && !isRootSketch(sketch) && sketch.id !== activeSketchId() ? [{ kind: "sketch", item: sketch }] : [];
      }
      return [
        ...selectedGeometryItems().filter(item => !item.blockProjection).map(item => ({ kind: "geometry", item })),
        ...canvasSelection.blockInstances.map(item => ({ kind: "block", item })),
        ...canvasSelection.geometryInstances.map(item => ({ kind: "geometryInstance", item })),
        ...canvasSelection.annotations.map(item => ({ kind: "annotation", item })),
        ...canvasSelection.hatches.map(item => ({ kind: "hatch", item })),
        ...canvasSelection.referenceImages.map(item => ({ kind: "referenceImage", item })),
        ...[...new Set([...canvasSelection.dimensionConstraints, effectiveSelectedConstraint()].filter(item => item && isDimensionConstraint(item)))].map(item => ({ kind: "constraint", item })),
      ];
    }

    function visibilityIsHidden(targets) {
      return targets.length > 0 && targets.every(target => {
        if (target.kind === "sketch") return target.item.visible === false;
        if (target.kind !== "geometryInstance") return multiplePropertyAppearance(target).visible === false;
        if (typeof target.item.appearanceOverride?.visible === "boolean") return !target.item.appearanceOverride.visible;
        const bundle = geometryInstanceBundle(target.item);
        const geometry = [...bundle.points, ...bundle.lines, ...bundle.circles, ...bundle.arcs, ...bundle.splines];
        const appearances = [...geometry.map(effectiveAppearanceForElement), ...(bundle.hatches || []).map(hatchAppearanceForDisplay)];
        if (appearances.length) return appearances.every(appearance => appearance.visible === false);
        return resolveGeometryAppearance({ defaults: documentModel.defaultAppearance,
          sketchAppearance: sketchById(target.item.sketchId)?.appearance,
          overrides: [target.item.appearanceOverride] }).visible === false;
      });
    }

    function selectedPropertiesTarget() {
      const { mode, instanceSourceEdit, freeInstancePlacement, blockPlacementDefinitionId } = getOperation();
      if (mode === "instance-sources" && instanceSourceEdit) return { kind: "geometryInstance", item: instanceSourceEdit.instance };
      if (freeInstancePlacement) return { kind: "geometryInstance", item: freeInstancePlacement };
      if (mode === "block-place" && blockPlacementDefinitionId) return { kind: "blockPlacement", item: blockDefinitionById(blockPlacementDefinitionId) };
      if (canvasSelection.inspection?.targets.length) {
        const targets = canvasSelection.inspection.targets;
        return targets.length === 1 ? { ...targets[0], readOnly: true }
          : { kind: "multiple", count: targets.length, items: targets, readOnly: true };
      }
      if (canvasSelection.sketchId) {
        const item = sketchById(canvasSelection.sketchId);
        return { kind: "sketch", item, active: !isRootSketch(item) && canvasSelection.sketchId === activeSketchId() };
      }
      const dimensions = canvasSelection.dimensionConstraints || (canvasSelection.dimensionConstraint ? [canvasSelection.dimensionConstraint] : []);
      const dimensionItems = [
        ...dimensions.map(item => ({ kind: "constraint", item })),
        ...selectedGeometryItems().map(item => ({ kind: "geometry", item })),
        ...canvasSelection.blockInstances.map(item => ({ kind: "block", item })),
        ...canvasSelection.geometryInstances.map(item => ({ kind: "geometryInstance", item })),
        ...canvasSelection.annotations.map(item => ({ kind: "annotation", item })),
        ...canvasSelection.hatches.map(item => ({ kind: "hatch", item })),
        ...canvasSelection.referenceImages.map(item => ({ kind: "referenceImage", item })),
      ];
      if (dimensions.length && dimensionItems.length > 1) return { kind: "multiple", count: dimensionItems.length, items: dimensionItems };
      const constraint = canvasSelection.dimensionConstraint || effectiveSelectedConstraint();
      if (constraint) return { kind: "constraint", item: constraint };
      if (canvasSelection.geometryInstances.length === 1 && canvasSelection.referenceImages.length === 0 && canvasSelection.hatches.length === 0 && canvasSelection.annotations.length === 0 && canvasSelection.blockInstances.length === 0 && selectedGeometryItems().length === 0) return { kind: "geometryInstance", item: canvasSelection.geometryInstances[0] };
      if (canvasSelection.referenceImages.length === 1 && canvasSelection.hatches.length === 0 && canvasSelection.annotations.length === 0 && canvasSelection.blockInstances.length === 0 && canvasSelection.geometryInstances.length === 0 && selectedGeometryItems().length === 0) return { kind: "referenceImage", item: canvasSelection.referenceImages[0] };
      if (canvasSelection.hatches.length === 1 && canvasSelection.referenceImages.length === 0 && canvasSelection.annotations.length === 0 && canvasSelection.blockInstances.length === 0 && canvasSelection.geometryInstances.length === 0 && selectedGeometryItems().length === 0) return { kind: "hatch", item: canvasSelection.hatches[0] };
      if (canvasSelection.annotations.length === 1 && canvasSelection.referenceImages.length === 0 && canvasSelection.hatches.length === 0 && canvasSelection.blockInstances.length === 0 && canvasSelection.geometryInstances.length === 0 && selectedGeometryItems().length === 0) return { kind: "annotation", item: canvasSelection.annotations[0] };
      if (canvasSelection.blockInstances.length === 1 && canvasSelection.referenceImages.length === 0 && canvasSelection.geometryInstances.length === 0 && selectedGeometryItems().length === 0 && canvasSelection.annotations.length === 0 && canvasSelection.hatches.length === 0) return { kind: "block", item: canvasSelection.blockInstances[0] };
      const geometry = selectedGeometryItems();
      if (geometry.length === 1 && canvasSelection.referenceImages.length === 0 && canvasSelection.blockInstances.length === 0 && canvasSelection.geometryInstances.length === 0 && canvasSelection.annotations.length === 0 && canvasSelection.hatches.length === 0) return { kind: "geometry", item: geometry[0] };
      const multipleItems = [
        ...geometry.map((item) => ({ kind: "geometry", item })),
        ...canvasSelection.blockInstances.map((item) => ({ kind: "block", item })),
        ...canvasSelection.geometryInstances.map((item) => ({ kind: "geometryInstance", item })),
        ...canvasSelection.annotations.map((item) => ({ kind: "annotation", item })),
        ...canvasSelection.hatches.map((item) => ({ kind: "hatch", item })),
      ];
      if (multipleItems.length > 1) return { kind: "multiple", count: multipleItems.length, items: multipleItems };
      const sketch = sketchById(activeSketchId());
      return { kind: "sketch", item: sketch, active: !isRootSketch(sketch) };
    }

    function selectedDisplayTarget() {
      const target = selectedPropertiesTarget();
      const items = target.kind === "multiple" ? target.items.map(entry => entry.item) : [target.item];
      const locked = items.some(item => sketchById(target.kind === "sketch" ? item?.id : item?.sketchId)?.locked);
      const ownerId = target.kind === "sketch" ? target.item?.id : items[0]?.sketchId;
      const ownerIds = canvasSelection.inspection?.sketchId === null ? [...new Set(items.map(item => item.sketchId))] : [ownerId];
      return { ...target, readOnly: target.readOnly || locked || Boolean(ownerId && ownerId !== activeSketchId()), locked,
        owningSketchLabel: ownerIds.filter(Boolean).map(id => `${sketchName(id)} (${id})`).join(", ") || null,
        drawingSketchLabel: isRootSketch(sketchById(activeSketchId())) ? null : `${sketchName(activeSketchId())} (${activeSketchId()})` };
    }

    function multiplePropertyTypeKey(target) {
      if (target.kind === "geometry") return `${target.kind}:${target.item?.constructor?.name || "Geometry"}`;
      if (target.kind === "annotation") return `${target.kind}:${target.item?.type || "annotation"}`;
      return target.kind;
    }

    function multiplePropertySameType(target) {
      return new Set((target.items || []).map(multiplePropertyTypeKey)).size === 1;
    }

    function blockPropertyAppearance(item) {
      const bundle = blockProjectionBundle(item);
      const projected = [...(bundle.points || []), ...(bundle.lines || []), ...(bundle.circles || []), ...(bundle.arcs || []), ...(bundle.splines || [])][0];
      return projected
        ? effectiveAppearanceForElement(projected)
        : { ...normalizeAppearance(documentModel.defaultAppearance, { partial: false }), ...normalizeAppearance(item.appearanceOverride) };
    }

    function multiplePropertyAppearance(target) {
      if (target.kind === "referenceImage") return { visible: target.item.visible !== false };
      if (target.kind === "constraint") return effectiveDimensionAppearance(target.item.dimension, target.item.sketchId);
      if (target.kind === "geometry") return effectiveAppearanceForElement(target.item);
      if (target.kind === "block") return blockPropertyAppearance(target.item);
      if (target.kind === "hatch") return hatchAppearanceForDisplay(target.item);
      if (target.kind === "annotation") return { ...effectiveAnnotationStyle(target.item), visible: target.item.visible !== false };
      return {};
    }

    function multiplePropertySupports(target, key) {
      if (key === "visible") return true;
      if (key === "modelRelativeSize") return target.kind === "annotation" || target.kind === "constraint" && Boolean(target.item.dimension);
      if (target.kind === "referenceImage") return false;
      if (key === "color") return true;
      if (key === "lineType") return target.kind === "geometry" || target.kind === "block" || (target.kind === "annotation" && target.item.type === "leader");
      if (key === "lineWidth") return target.kind === "constraint" || target.kind === "geometry" || target.kind === "block" || (target.kind === "hatch" && target.item.appearance?.patternType !== "solid") || (target.kind === "annotation" && target.item.type === "leader");
      if (key === "construction") return target.kind === "geometry" && !(target.item instanceof Point);
      if (key === "endpointOverhang" || key === "endpointMarkers") return target.kind === "geometry" && target.item instanceof Line && target.item.construction;
      if (target.kind === "constraint") return ["prefix", "suffix", "precision", "terminatorType", "dimensionTextHeight", "dimensionTextGap", "terminatorSize", "arrowheadAngle", "extensionLineOvershoot", "extensionLineOriginGap"].includes(key);
      if (["patternType", "angle", "spacing", "opacity"].includes(key)) return target.kind === "hatch";
      if (["textHeight", "fontFamily", "bold", "italic", "textAlign", "rotation"].includes(key)) return target.kind === "annotation";
      if (["terminatorType", "terminatorSize", "arrowheadAngle"].includes(key)) return target.kind === "annotation" && target.item.type === "leader";
      return false;
    }

    function multiplePropertyValue(target, key) {
      const values = (target.items || []).map((entry) => {
        if (key === "modelRelativeSize") return !window.Appearance.annotationDisplaySettings(entry.kind === "annotation" ? effectiveAnnotationStyle(entry.item) : entry.item.dimension?.display || {}).fixedDisplaySize;
        if (key === "construction") return Boolean(entry.item.construction);
        if (key === "rotation") return ((entry.item.type === "leader" || entry.item.appearanceInheritance) ? effectiveAnnotationStyle(entry.item).rotation || 0 : Number(entry.item.rotation) || 0) * 180 / Math.PI;
        const appearance = multiplePropertyAppearance(entry);
        return key === "opacity" ? Number(appearance.opacity) * 100 : appearance[key];
      });
      if (values.length === 0) return MULTIPLE_PROPERTY_MIXED;
      return values.every((value) => Object.is(value, values[0])) ? values[0] : MULTIPLE_PROPERTY_MIXED;
    }

    return Object.freeze({ visibilityTargets, visibilityIsHidden, selectedPropertiesTarget, selectedDisplayTarget, multiplePropertyTypeKey, multiplePropertySameType, blockPropertyAppearance, multiplePropertyAppearance, multiplePropertySupports, multiplePropertyValue });
  }
  window.PropertySelection = Object.freeze({ create, mixedValue: MULTIPLE_PROPERTY_MIXED });
})();
