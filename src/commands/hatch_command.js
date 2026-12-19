/* Own Hatch creation and boundary-repair preview state and command transitions. */
(() => {
  "use strict";
  const { DEFAULT_HATCH_APPEARANCE } = window.Appearance;
  function create({ currentScope, hatchGeometryQuery, getMode, setMode, lastPointer, getPointerPreview, setPointerPreview,
    activeSketchId, setActiveSketch, canCreateInActiveSketch, rejectRootSketchCreation, nextHatchId, hatchSequence,
    cancelConstraintTargetCommand, cancelPendingCommand, clearSnap, clearSelection, canvasSelection,
    updateToolbar, updateStatusUI, updateUI, setHint, draw, recordHistory, applicationText, hatchRegionErrorText }) {
    const { hatchFaceAt } = hatchGeometryQuery;
    let hatchPreview = null;
    let hatchRepairTarget = null;
    let draftColor = null;
    let regions = [];
    let sequence = 0;
    let selectedRegion = null;
    let includeConstruction = false;
    const faceAt = pointer => hatchFaceAt(pointer, { includeConstruction });
    function pickRegion(pointer) {
      const face = faceAt(pointer);
      if (face.code === "point-on-boundary") return face;
      const saved = regions.find(region => region.saved && hatchGeometryQuery.hatchContainsPoint(region.result.resolved, pointer));
      return saved?.result || face;
    }
    const regionKey = loops => JSON.stringify(loops.map(loop => ({ role: loop.role, spans: loop.spans
      .map(span => JSON.stringify(span)).sort() })).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
    function refresh() { updateStatusUI(); draw(); }
    function updateHatchPreview(pointer) {
      if (!pointer || !["hatch", "hatch-repair"].includes(getMode())) return;
      hatchPreview = { pointer: { x: pointer.x, y: pointer.y }, result: pickRegion(pointer) };
    }

    function startHatchCreation() {
      cancelConstraintTargetCommand("");
      cancelPendingCommand("");
      if (!canCreateInActiveSketch()) {
        rejectRootSketchCreation();
        return;
      }
      setMode("hatch");
      includeConstruction = false;
      hatchRepairTarget = null;
      draftColor = null;
      regions = []; selectedRegion = null; sequence = 0;
      setPointerPreview(lastPointer());
      hatchPreview = null;
      if (getPointerPreview()) updateHatchPreview(getPointerPreview());
      clearSnap();
      updateToolbar();
      updateStatusUI();
      setHint(applicationText("閉領域をクリックして追加・解除します。空白をダブルクリック、Enterまたは完了で確定、Escで取消", "Click regions to toggle them. Double-click blank space, press Enter or click Finish to confirm. Esc cancels."));
      draw();
    }

    function startHatchBoundaryRepair(hatch) {
      if (!hatch || hatch.blockProjection || !currentScope().hatches.includes(hatch)) return false;
      if (hatch.sketchId !== activeSketchId()) {
        setHint(applicationText("境界を変更するには所属スケッチの「編集」を選んでください", "Choose Edit for the owning sketch to change boundaries"), "error");
        return false;
      }
      if (!canCreateInActiveSketch()) { rejectRootSketchCreation(); return false; }
      setMode("hatch-repair");
      includeConstruction = false;
      hatchRepairTarget = hatch;
      draftColor = null;
      regions = []; selectedRegion = null; sequence = 0;
      if (hatch.boundaryLoops?.length) {
        for (const { seed, result } of hatchGeometryQuery.savedHatchRegions(hatch)) {
          regions.push({ id: ++sequence, saved: true, key: regionKey(result.boundaryLoops), seed, result });
        }
      }
      hatchPreview = null;
      setPointerPreview(lastPointer());
      if (getPointerPreview()) updateHatchPreview(getPointerPreview());
      updateToolbar();
      updateStatusUI();
      setHint(applicationText(`${hatch.id} の領域を追加・解除し、空白をダブルクリック、Enterまたは完了で確定してください`, `Update regions for ${hatch.id}. Double-click blank space, press Enter or click Finish to confirm.`));
      draw();
      return true;
    }

    function commitHatchAt(pointer) {
      if (!["hatch", "hatch-repair"].includes(getMode())) return false;
      const result = pickRegion(pointer);
      hatchPreview = { pointer: { x: pointer.x, y: pointer.y }, result };
      if (!result.ok) {
        setHint(hatchRegionErrorText(result), "error");
        draw();
        return false;
      }
      const key = regionKey(result.boundaryLoops);
      const index = regions.findIndex(region => region.key === key);
      if (index >= 0) {
        const [removed] = regions.splice(index, 1);
        if (removed.saved) updateHatchPreview(pointer);
      } else regions.push({ id: ++sequence, key, seed: { x: pointer.x, y: pointer.y }, result });
      selectedRegion = index >= 0 ? null : regions.at(-1).id;
      setHint(applicationText(`${regions.length} 個の領域を選択中。空白をダブルクリック、Enterまたは完了で確定します`, `${regions.length} regions selected. Double-click blank space, press Enter or click Finish to confirm.`));
      refresh();
      return true;
    }

    function finish() {
      if (!regions.length || !["hatch", "hatch-repair"].includes(getMode())) return false;
      // Revalidate against current geometry before applying one atomic edit.
      const checked = regions.map(region => {
        if (!region.saved) return faceAt(region.seed);
        const { boundaryLoops } = region.result;
        const resolved = hatchGeometryQuery.resolvedHatchBoundary({ sketchId: hatchRepairTarget.sketchId, boundaryLoops });
        return { ok: resolved.ok, boundaryLoops };
      });
      if (checked.some((result, index) => !result.ok || regionKey(result.boundaryLoops) !== regions[index].key)) {
        setHint(applicationText("選択した領域の境界が変わりました。領域を選び直してください", "Selected boundaries changed. Select the regions again."), "error");
        refresh(); return false;
      }
      const pointer = regions[0].seed;
      const boundaryLoops = checked.flatMap(result => result.boundaryLoops);
      if (getMode() === "hatch-repair" && hatchRepairTarget) {
        const hatch = hatchRepairTarget;
        hatch.seed = { x: pointer.x, y: pointer.y };
        hatch.boundaryLoops = boundaryLoops;
        if (draftColor !== null) hatch.appearance = { ...hatch.appearance, color: draftColor };
        hatchGeometryQuery.forget(hatch);
        clearSelection();
        canvasSelection.set("hatches", [hatch]);
        reset();
        setPointerPreview(null);
        setMode("select");
        updateUI({ refreshAnalysis: false });
        draw();
        recordHistory("塗りつぶし境界編集");
        setHint(applicationText(`${hatch.id} の境界を編集しました`, `Edited the boundary of ${hatch.id}`));
        return true;
      }
      const hatch = {
        id: nextHatchId(),
        sketchId: activeSketchId(),
        seed: { x: pointer.x, y: pointer.y },
        boundaryLoops,
        appearance: { ...DEFAULT_HATCH_APPEARANCE, color: draftColor ?? DEFAULT_HATCH_APPEARANCE.color },
      };
      currentScope().hatches.push(hatch);
      currentScope().nextHatchIndex = hatchSequence();
      clearSelection();
      canvasSelection.set("hatches", [hatch]);
      regions = []; selectedRegion = null; hatchPreview = null;
      updateUI({ refreshAnalysis: false });
      draw();
      recordHistory("塗りつぶし追加");
      setHint(applicationText(`${hatch.id} を作成しました。続けて領域を選択できます`, `Created ${hatch.id}. Select regions to continue.`));
      return true;
    }


    function reset() { hatchPreview = null; hatchRepairTarget = null; draftColor = null; regions = []; selectedRegion = null; }
    function select(index) { selectedRegion = regions[index]?.id ?? null; refresh(); }
    function remove(index) {
      if (!regions[index]) return;
      const [removed] = regions.splice(index, 1);
      if (removed.saved) hatchPreview = null;
      selectedRegion = null;
      refresh();
    }
    function changeSetting(key, value) {
      if (!["hatch", "hatch-repair"].includes(getMode())) return false;
      if (key === "color") {
        const color = String(value).trim().toLowerCase();
        if (!/^#[0-9a-f]{6}$/.test(color)) return false;
        if (color !== draftColor) {
          draftColor = color;
          refresh();
        }
        return true;
      }
      if (key !== "includeConstruction") return false;
      includeConstruction = Boolean(value);
      // Rebuild selected faces under the new boundary rule, merging duplicate faces.
      const next = new Map();
      for (const region of regions) {
        const result = region.saved ? region.result : faceAt(region.seed);
        if (result.ok) {
          const key = regionKey(result.boundaryLoops);
          if (!next.has(key)) next.set(key, { ...region, key, result });
        }
      }
      regions = [...next.values()]; selectedRegion = null;
      updateHatchPreview(getPointerPreview());
      refresh();
      return true;
    }
    return Object.freeze({ updateHatchPreview, startHatchCreation, startHatchBoundaryRepair, commitHatchAt, finish, reset, select, remove, changeSetting,
      get includeConstruction() { return includeConstruction; },
      get color() { return draftColor ?? hatchRepairTarget?.appearance?.color ?? DEFAULT_HATCH_APPEARANCE.color; },
      get repairTarget() { return hatchRepairTarget; },
      get regions() { return regions.map(region => ({ id: region.id, selected: selectedRegion === region.id, area: region.result.resolved?.area, resolved: region.result.resolved })); },
      get preview() { return hatchPreview ? { pointer: { ...hatchPreview.pointer }, result: hatchPreview.result } : null; },
    });
  }
  window.HatchCommand = Object.freeze({ create });
})();
