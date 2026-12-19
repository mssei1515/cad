/* Present sketch-owned objects and constraint summaries without owning UI or edit state. */
(() => {
  "use strict";
  function visibilityQuery(isHidden) {
    return (category, entry) => !isHidden([{
      kind: category === "constraint" ? "constraint" : ["point", "line", "circle", "arc", "spline"].includes(category) ? "geometry"
        : category === "instance" ? "geometryInstance" : category,
      item: category === "constraint" ? entry.constraint : entry,
    }]);
  }
  function create({ readServices, sketchContext, applicationSettings, constraintFeedback,
    sidebarGeometryItem = readServices?.reads?.scopeGeometryItem, currentScope,
    getLanguage = applicationSettings && (() => applicationSettings.language), ensureAnalysis, types,
    isExplicitPoint, isPointUsedByLine, elementSketchId = sketchContext?.elementSketchId, constraintSketchId = sketchContext?.constraintSketchId,
    constraintStatusOf, blockProjectionBundle = readServices?.projections?.blockProjectionBundle,
    applicationText = applicationSettings?.applicationText, escapeHtml, formatDisplayNumber,
    toolbarSvgMarkup, constraintToolbarIcon, sketchTreeGutter, isSketchProjectedGeometry,
    findLineFixedConstraint, blockDefinitionById = readServices?.catalog?.blockDefinitionById, geometryInstanceTypeLabel,
    geometryInstanceBundle = readServices?.reads?.geometryInstanceBundle,
    resolvedHatchBoundary, hatchPatternTypeLabel, hatchAppearanceForDisplay,
    isDimensionConstraint = () => false, localizedConstraintName = constraintFeedback?.localizedConstraintName, constraintGeometryId, isReadOnlyDimension,
    constraintIsRedundant, referenceConstraintErrorInfo, sketchTreeObjectSelected, readCanvasHover, readSidebarHover,
    constraintDirectlyReferencesCanvasSelection, selectedConstraintReferenceElements, activeSketchId = sketchContext?.activeSketchId,
    conflictMarkers, isHidden, objectVisible = isHidden === undefined ? () => true : visibilityQuery(isHidden) }) {
    const { ParallelLinesCenterlineConstraint, PointPairCenterlineConstraint, SketchProjectionConstraint } = types;
    function sketchTreeObjectHovered(category, entry) {
      if (category === "hatch") return readCanvasHover().hatch === entry;
      if (category === "image") return readCanvasHover().referenceImage === entry;
      if (category === "block") return readCanvasHover().block === entry;
      if (category === "instance") return readCanvasHover().geometryInstance === entry;
      if (category === "annotation") return readCanvasHover().annotation === entry;
      const item = category === "constraint" ? (entry.kind === "fixed-point" ? entry.point : entry.constraint) : entry;
      return readSidebarHover()?.item === item;
    }

    function sketchTreeObjectIndex() {
      const model = currentScope();
      const index = new Map(model.sketches.map((sketch) => [sketch.id, { point: [], line: [], circle: [], arc: [], spline: [], hatch: [], image: [], block: [], instance: [], dimension: [], constraint: [], annotation: [] }]));
      const group = (sketchId, category) => index.get(sketchId)?.[category];
      for (const point of model.points) if ((isExplicitPoint(point) || isPointUsedByLine(point)) && group(elementSketchId(point), "point")) group(elementSketchId(point), "point").push(point);
      for (const line of model.lines) group(elementSketchId(line), "line")?.push(line);
      for (const circle of model.circles) group(elementSketchId(circle), "circle")?.push(circle);
      for (const arc of model.arcs) group(elementSketchId(arc), "arc")?.push(arc);
      for (const spline of model.splines) group(elementSketchId(spline), "spline")?.push(spline);
      for (const hatch of model.hatches) group(hatch.sketchId, "hatch")?.push(hatch);
      for (const image of model.referenceImages) group(image.sketchId, "image")?.push(image);
      for (const block of model.blockInstances) group(block.sketchId, "block")?.push(block);
      for (const instance of model.geometryInstances) group(instance.sketchId, "instance")?.push(instance);
      model.constraints.forEach((constraint, modelIndex) => group(constraintSketchId(constraint), isDimensionConstraint(constraint) ? "dimension" : "constraint")?.push({ kind: "constraint", constraint, modelIndex }));
      for (const point of model.points.filter((item) => item.fixed)) group(elementSketchId(point), "constraint")?.push({ kind: "fixed-point", point });
      for (const annotation of model.annotations) group(annotation.sketchId, "annotation")?.push(annotation);
      return index;
    }

    function sketchConstraintSummaryCounts(sketchId, groups) {
      const model = currentScope();
      ensureAnalysis();
      const statuses = [
        ...groups.point.map(constraintStatusOf), ...groups.line.map(constraintStatusOf), ...groups.circle.map(constraintStatusOf), ...groups.arc.map(constraintStatusOf), ...groups.spline.map(constraintStatusOf),
        ...model.blockInstances.filter((instance) => instance.sketchId === sketchId).flatMap((instance) => {
          const bundle = blockProjectionBundle(instance);
          return [...bundle.lines, ...bundle.circles, ...bundle.arcs, ...(bundle.splines || [])].map(constraintStatusOf);
        }),
      ];
      const count = (status) => statuses.filter((item) => item === status).length;
      return { full: count("full"), support: count("support"), under: count("under"), conflict: count("conflict") };
    }

    function sketchConstraintSummaryText(sketchId, groups) {
      const counts = sketchConstraintSummaryCounts(sketchId, groups);
      return getLanguage() === "en"
        ? `Fully constrained: ${counts.full} / Supported position: ${counts.support} / Under-constrained: ${counts.under} / Conflict: ${counts.conflict}`
        : `完全拘束: ${counts.full} / 支持位置拘束: ${counts.support} / 未拘束: ${counts.under} / 矛盾: ${counts.conflict}`;
    }

    function sketchConstraintSummaryMarkup(sketchId, groups, segments) {
      const counts = sketchConstraintSummaryCounts(sketchId, groups);
      const items = getLanguage() === "en"
        ? [["full", "Full"], ["support", "Support"], ["under", "Under"], ["conflict", "Conflict"]]
        : [["full", "完全"], ["support", "支持"], ["under", "未拘束"], ["conflict", "矛盾"]];
      const content = items.map(([status, label]) => `<span class="sketch-tree-summary-item status-${status}"><span class="sketch-tree-summary-dot" aria-hidden="true"></span><span>${label}</span><strong>${counts[status]}</strong></span>`).join("");
      return `<div class="sketch-tree-summary" title="${escapeHtml(sketchConstraintSummaryText(sketchId, groups))}">${sketchTreeGutter(segments)}<span class="sketch-tree-summary-content">${content}</span></div>`;
    }

    function sketchTreeObjectRow(category, entry, segments, sketchId, conflict) {
      if (category === "dimension") category = "constraint";
      const model = currentScope();
      const deleteSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/></svg>';
      let icon = "";
      let primary = "";
      let secondary = "";
      let badges = "";
      let action = "";
      let data = `data-object-kind="${category}"`;
      if (category === "point") {
        icon = toolbarSvgMarkup("#toolPoint"); primary = entry.id; secondary = `X ${formatDisplayNumber(entry.x)} / Y ${formatDisplayNumber(entry.y)}`;
        if (entry.fixed) badges += `<span class="badge">${applicationText("固定", "Fixed")}</span>`;
        if (isSketchProjectedGeometry(entry)) badges += `<span class="badge">${applicationText("投影", "Projected")}</span>`;
        action = `<button data-id="${escapeHtml(entry.id)}" class="removePointBtn icon-delete-btn" title="${applicationText("削除", "Delete")}" aria-label="${applicationText("削除", "Delete")}">${deleteSvg}</button>`;
        data += ` data-id="${escapeHtml(entry.id)}"`;
      } else if (category === "line") {
        const isCenterline = model.constraints.some((constraint) =>
          (constraint instanceof ParallelLinesCenterlineConstraint || constraint instanceof PointPairCenterlineConstraint) && constraint.centerline === entry);
        icon = toolbarSvgMarkup(isCenterline ? "#toolCenterline" : "#toolLine"); primary = entry.id; secondary = `${entry.p1.id}–${entry.p2.id}`;
        if (isCenterline) badges += `<span class="badge">${applicationText("中心線", "Centerline")}</span>`;
        else if (entry.construction) badges += `<span class="badge">${applicationText("補助", "Construction")}</span>`;
        if (findLineFixedConstraint(entry)) badges += `<span class="badge">${applicationText("固定", "Fixed")}</span>`;
        if (isSketchProjectedGeometry(entry)) badges += `<span class="badge">${applicationText("投影", "Projected")}</span>`;
        action = `<button data-id="${escapeHtml(entry.id)}" class="removeLineBtn icon-delete-btn" title="${applicationText("削除", "Delete")}" aria-label="${applicationText("削除", "Delete")}">${deleteSvg}</button>`;
        data += ` data-id="${escapeHtml(entry.id)}"`;
      } else if (category === "circle" || category === "arc") {
        icon = toolbarSvgMarkup(category === "circle" ? "#toolCircle" : "#toolArc"); primary = entry.id; secondary = `${applicationText("中心", "Center")} ${entry.center.id} / R ${formatDisplayNumber(entry.radius())}`;
        if (entry.construction) badges += `<span class="badge">${applicationText("補助", "Construction")}</span>`;
        if (isSketchProjectedGeometry(entry)) badges += `<span class="badge">${applicationText("投影", "Projected")}</span>`;
        action = `<button data-id="${escapeHtml(entry.id)}" class="${category === "circle" ? "removeCircleBtn" : "removeArcBtn"} icon-delete-btn" title="${applicationText("削除", "Delete")}" aria-label="${applicationText("削除", "Delete")}">${deleteSvg}</button>`;
        data += ` data-id="${escapeHtml(entry.id)}"`;
      } else if (category === "spline") {
        icon = toolbarSvgMarkup("#toolSpline"); primary = entry.id; secondary = `${entry.fitPoints.length} ${applicationText("通過点", "fit points")}${entry.closed ? ` / ${applicationText("閉じる", "Closed")}` : ""}`;
        if (entry.construction) badges += `<span class="badge">${applicationText("補助", "Construction")}</span>`;
        if (isSketchProjectedGeometry(entry)) badges += `<span class="badge">${applicationText("投影", "Projected")}</span>`;
        action = `<button data-id="${escapeHtml(entry.id)}" class="removeSplineBtn icon-delete-btn" title="${applicationText("削除", "Delete")}" aria-label="${applicationText("削除", "Delete")}">${deleteSvg}</button>`;
        data += ` data-id="${escapeHtml(entry.id)}"`;
      } else if (category === "block") {
        icon = toolbarSvgMarkup("#toolCreateBlock"); primary = entry.id; secondary = blockDefinitionById(entry.definitionId)?.name || entry.definitionId;
        if (entry.fixed) badges += `<span class="badge">${applicationText("固定", "Fixed")}</span>`;
        data += ` data-id="${escapeHtml(entry.id)}"`;
      } else if (category === "instance") {
        icon = toolbarSvgMarkup(entry.type === "mirror" ? "#toolMirror" : entry.type === "circularPattern" ? "#toolCircularPattern" : Boolean(entry.placement) ? "#toolPattern" : "#toolSketchProjection");
        primary = entry.id;
        secondary = geometryInstanceTypeLabel(entry.type) + (Boolean(entry.placement) ? ` (${entry.count})` : "");
        const bundle = geometryInstanceBundle(entry);
        if (!bundle.valid) badges += `<span class="badge constraint-reference-error-badge">${applicationText("参照エラー", "Reference error")}</span>`;
        data += ` data-id="${escapeHtml(entry.id)}"`;
      } else if (category === "hatch") {
        const resolved = resolvedHatchBoundary(entry);
        icon = toolbarSvgMarkup("#toolHatch"); primary = entry.id; secondary = hatchPatternTypeLabel(hatchAppearanceForDisplay(entry).patternType);
        if (!resolved.ok) badges += `<span class="badge constraint-reference-error-badge">${applicationText("境界エラー", "Boundary error")}</span>`;
        data += ` data-id="${escapeHtml(entry.id)}"`;
      } else if (category === "image") {
        icon = toolbarSvgMarkup("#importReferenceImageBtn"); primary = entry.name; secondary = `${entry.pixelWidth} × ${entry.pixelHeight}px`;
        if (entry.visible === false) badges += `<span class="badge">${applicationText("非表示", "Hidden")}</span>`;
        if (entry.locked) badges += `<span class="badge">${applicationText("固定", "Locked")}</span>`;
        data += ` data-id="${escapeHtml(entry.id)}"`;
      } else if (category === "annotation") {
        icon = toolbarSvgMarkup(entry.type === "leader" ? "#annotationLeaderIcon" : "#annotationTextBtn"); primary = entry.id;
        secondary = `${entry.type === "leader" ? applicationText("引出線", "Leader") : applicationText("テキスト", "Text")} ${String(entry.text || "").slice(0, 28)}`;
        data += ` data-id="${escapeHtml(entry.id)}"`;
      } else if (entry.kind === "fixed-point") {
        icon = constraintToolbarIcon(null, true); primary = entry.point.id; secondary = applicationText("固定", "Fixed");
        action = `<button data-id="${escapeHtml(entry.point.id)}" class="removeFixedPointBtn icon-delete-btn" title="${applicationText("固定解除", "Unfix")}" aria-label="${applicationText("固定解除", "Unfix")}">${deleteSvg}</button>`;
        data += ` data-fixed-point-id="${escapeHtml(entry.point.id)}"`;
      } else {
        const constraint = entry.constraint;
        icon = constraintToolbarIcon(constraint);
        primary = constraint instanceof SketchProjectionConstraint
          ? applicationText("スケッチ投影", "Sketch Projection")
          : isDimensionConstraint(constraint) ? constraint.annotationOwner ? constraint.annotationOwner.id + " / " + applicationText("距離", "Distance") : constraint.parameterName || "—" : localizedConstraintName(constraint.name);
        secondary = constraint instanceof SketchProjectionConstraint
          ? `${constraintGeometryId(constraint.source) || "—"} → ${constraintGeometryId(constraint.target) || "—"}`
          : isDimensionConstraint(constraint) ? localizedConstraintName(constraint.name) : "";
        if (isReadOnlyDimension(constraint)) badges += `<span class="badge">${applicationText("読み取り専用", "Read-only")}</span>`;
        if (constraintIsRedundant(constraint)) badges += `<span class="badge">${applicationText("重複", "Duplicate")}</span>`;
        if (referenceConstraintErrorInfo(constraint)) badges += `<span class="badge constraint-reference-error-badge">${applicationText("参照エラー", "Reference error")}</span>`;
        action = `<button data-idx="${entry.modelIndex}" class="removeConstraintBtn" title="${applicationText("削除", "Delete")}" aria-label="${applicationText("削除", "Delete")}">${deleteSvg}</button>`;
        data += ` data-constraint-index="${entry.modelIndex}"`;
      }
      const deleteClass = { block: "removeBlockBtn", hatch: "removeHatchBtn", instance: "removeInstanceBtn" }[category];
      if (deleteClass) action = `<button type="button" data-id="${escapeHtml(entry.id)}" class="${deleteClass} icon-delete-btn" title="${applicationText("削除", "Delete")}" aria-label="${applicationText("削除", "Delete")}">${deleteSvg}</button>`;
      if (["point", "line", "circle", "arc", "spline", "hatch", "block", "instance"].includes(category) || category === "constraint" && entry.constraint && isDimensionConstraint(entry.constraint)) {
        const visible = objectVisible(category, entry);
        action = `<button type="button" class="objectVisibilityBtn icon-small-btn" title="${visible ? applicationText("非表示にする", "Hide") : applicationText("表示する", "Show")}" aria-label="${visible ? applicationText("非表示にする", "Hide") : applicationText("表示する", "Show")}" aria-pressed="${visible}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.6"/>${visible ? "" : '<path d="M4 4l16 16"/>'}</svg></button>${action}`;
      }
      const selected = sketchTreeObjectSelected(category, entry);
      if (sketchId !== activeSketchId() || currentScope().sketches.find(sketch => sketch.id === sketchId)?.locked) action = action.replaceAll("<button ", "<button disabled ");
      const hovered = sketchTreeObjectHovered(category, entry);
      const related = category === "constraint" && entry.kind !== "fixed-point"
        ? constraintDirectlyReferencesCanvasSelection(entry.constraint, selectedConstraintReferenceElements())
        : false;
      let warning = "";
      if (conflict) {
        warning = conflict === "pending" ? applicationText("未解決の変更", "Unresolved edit")
          : applicationText("関連する拘束の候補", "Possibly related constraint");
        badges = `<span class="constraint-warning ${conflict}" aria-label="${warning}">${conflict === "pending" ? "!" : "⚠︎"}</span>` + badges;
        const c = entry.constraint;
        if (c && isDimensionConstraint(c)) {
          const target = window.DimensionQueries.targetFromConstraint(c);
          const actual = window.DimensionQueries.measuredDimensionValue(target, c.dimension);
          const angle = target?.kind === "angle";
          const unit = angle ? "°" : " mm";
          const requested = angle ? c.target * 180 / Math.PI : c.target;
          secondary = applicationText("設定 ", "Target ") + formatDisplayNumber(requested) + unit;
          if (Number.isFinite(actual)) secondary += applicationText(" / 実測 ", " / Actual ") + formatDisplayNumber(actual) + unit;
        }
      }
      const title = `${warning ? warning + " — " : ""}${primary}${secondary ? ` — ${secondary}` : ""}`;
      return `<div class="sketch-object-row ${selected ? "selected sidebar-selected" : ""} ${hovered || related ? "sidebar-related" : ""}" ${data} data-sketch-id="${escapeHtml(sketchId)}" title="${escapeHtml(title)}">${sketchTreeGutter(segments)}${icon}<span class="sketch-object-content"><span class="sketch-object-primary">${escapeHtml(primary)}</span><span class="sketch-object-secondary">${escapeHtml(secondary)}</span>${badges}</span><span class="sketch-object-actions">${action}</span></div>`;
    }

    function resolveSelectionEntry(data) {
      const model = currentScope();
      const category = data.objectKind;
      let entry = null;
      if (["point", "line", "circle", "arc", "spline"].includes(category)) {
        entry = sidebarGeometryItem(category, data.id);
      } else if (category === "block") {
        entry = model.blockInstances.find((item) => item.id === data.id) || null;
      } else if (category === "hatch") {
        entry = model.hatches.find((item) => item.id === data.id) || null;
      } else if (category === "annotation") {
        entry = model.annotations.find((item) => item.id === data.id) || null;
      } else if (category === "image") {
        entry = model.referenceImages.find((item) => item.id === data.id) || null;
      } else if (category === "instance") {
        entry = model.geometryInstances.find((item) => item.id === data.id) || null;
      } else if (data.fixedPointId) {
        const point = model.points.find((item) => item.id === data.fixedPointId) || null;
        if (point) entry = { kind: "fixed-point", point };
      } else if (category === "constraint") {
        const modelIndex = Number(data.constraintIndex);
        const constraint = model.constraints[modelIndex] || null;
        if (constraint) entry = { kind: "constraint", constraint, modelIndex };
      }
      return entry;
    }
    return Object.freeze({ conflictMarkers, resolveSelectionEntry, selectedReferenceElements: selectedConstraintReferenceElements, related: constraintDirectlyReferencesCanvasSelection, index: sketchTreeObjectIndex, row: sketchTreeObjectRow,
      summary: sketchConstraintSummaryMarkup, summaryCounts: sketchConstraintSummaryCounts,
      selected: (category, entry) => sketchTreeObjectSelected(category === "dimension" ? "constraint" : category, entry),
      hovered: (category, entry) => sketchTreeObjectHovered(category === "dimension" ? "constraint" : category, entry) });
  }
  // Keep Document object-row readers with the row presentation; explicit ports still override defaults.
  function createForDocument({ pointUsage, analysis, redundancy, referenceState, projectionQueries, ...options }) {
    return create({
      types: window.GeometrySolver,
      isExplicitPoint: pointUsage?.isExplicitPoint, isPointUsedByLine: pointUsage?.isPointUsedByLine,
      ensureAnalysis: analysis?.ensure, constraintStatusOf: analysis?.statusOf, conflictMarkers: analysis?.conflictMarkers,
      isSketchProjectedGeometry: projectionQueries?.isSketchProjectedGeometry,
      resolvedHatchBoundary: options.readServices?.hatches?.resolvedHatchBoundary,
      formatDisplayNumber: window.NumberDisplay?.formatDisplayNumber,
      hatchAppearanceForDisplay: window.HatchData?.hatchAppearanceForDisplay,
      isDimensionConstraint: window.DimensionQueries?.isDimensionConstraint,
      constraintGeometryId: window.GeometryObjects?.geometryIdForItem,
      isReadOnlyDimension: window.DimensionQueries?.isReadOnlyDimension,
      constraintIsRedundant: redundancy?.constraintIsRedundant,
      referenceConstraintErrorInfo: referenceState?.referenceConstraintErrorInfo,
      ...options,
    });
  }
  window.SketchTreeObjects = Object.freeze({ create, createForDocument });
})();
