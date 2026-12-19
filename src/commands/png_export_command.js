/* World-space PNG crop draft. Never modifies drawing geometry or history. */
(() => {
  "use strict";
  const DEFAULT_DPI = 300;
  function create({ text, resolvePoint, save, copy, readSelection, viewScale, refresh, begin, end, setHint }) {
    let active = false, busy = false, first = null, pointer = null, region = null, dpi = DEFAULT_DPI, error = "";
    function clear() { first = pointer = region = null; error = ""; }
    function open() { if (busy) return; clear(); dpi = DEFAULT_DPI; active = true; begin(); refresh(); }
    function cancel() { if (busy) return; active = false; clear(); end(); refresh(); }
    function move(point) { if (!active || busy) return; pointer = resolvePoint(point); refresh(); }
    function pick(point) {
      if (!active || busy) return;
      pointer = resolvePoint(point); error = "";
      if (!first) { first = pointer.point; region = null; }
      else {
        region = window.ExportRegion.fromPoints(first, pointer.point);
        if (region) first = pointer = null;
        else error = text("幅と高さのある範囲を指定してください", "Choose a region with width and height");
      }
      refresh();
    }
    function readState() {
      if (!active) return null;
      const size = window.ExportRegion.pixelSize(region, dpi / 96 * viewScale());
      return { id: "png-export", title: text("PNG出力", "Export PNG"),
        step: first ? text("対角の2点目をクリックしてください", "Click the opposite corner") : region ? text("出力範囲を指定しました", "Region selected") : text("対角の1点目をクリックしてください", "Click the first corner"),
        settings: [{ key: "dpi", label: text("解像度（DPI）", "Resolution (DPI)"), type: "number", min: 1, step: 1, value: dpi }],
        message: error || (busy ? text("PNGを生成しています…", "Preparing PNG…") : size ? `${size.width} × ${size.height} px — ${text("背景透過", "Transparent background")}` + (size.supported ? "" : text(" — 範囲またはDPIを小さくしてください", " — Reduce the region or DPI")) : text("96dpiを画面等倍として出力します", "96 DPI corresponds to the current on-screen size")),
        actions: [{ id: "clear", label: text("範囲をクリア", "Clear region"), disabled: busy },
          { id: "cancel", label: text("キャンセル", "Cancel"), disabled: busy },
          { id: "copy", label: text("PNGをコピー", "Copy PNG"), disabled: busy || !size?.supported },
          { id: "finish", label: text("PNGを保存", "Save PNG"), disabled: busy || !size?.supported }] };
    }
    function onSetting(key, value) { if (busy || key !== "dpi") return; dpi = Number(value); refresh(); }
    function onAction(action) {
      if (!active || busy) return;
      if (action === "cancel") return cancel();
      if (action === "clear") { clear(); refresh(); return; }
      if (!["finish", "copy"].includes(action) || !window.ExportRegion.pixelSize(region, dpi / 96 * viewScale())?.supported) return;
      return output(action);
    }
    function copySelection() {
      if (!busy && !active) return output("selection");
    }
    async function output(action) {
      const selectionOnly = action === "selection";
      busy = true; error = ""; refresh();
      try {
        let message;
        if (action === "finish") {
          const result = await save(region, dpi);
          message = result === "saved" ? text("PNGを保存しました", "PNG saved") : text("PNGのダウンロードを開始しました", "PNG download started");
        } else {
          const target = selectionOnly ? readSelection() : { region };
          if (!target?.region) throw new Error(text("選択範囲に出力できる図形がありません", "The selection contains no visible drawing objects"));
          const resolution = selectionOnly ? DEFAULT_DPI : dpi;
          if (selectionOnly && !window.ExportRegion.pixelSize(target.region, resolution / 96 * viewScale())?.supported) {
            throw new Error(text("出力サイズが大きすぎます。ズームアウトしてから再試行してください", "Output is too large. Zoom out and try again"));
          }
          await copy(target.region, resolution, target.includes);
          message = text("PNGをクリップボードにコピーしました", "PNG copied to clipboard");
        }
        if (!selectionOnly) { busy = false; cancel(); }
        setHint(message);
      } catch (failure) {
        if (action === "finish" && failure?.name === "AbortError") return;
        const prefix = action === "finish" ? text("PNG出力に失敗しました: ", "PNG export failed: ") : text("PNGをコピーできませんでした。", "Could not copy PNG. ");
        if (selectionOnly) setHint(prefix + failure.message, "error");
        else error = prefix + failure.message;
      } finally { busy = false; refresh(); }
    }
    function drawOverlay(ctx, scale) {
      if (!active) return;
      const box = first && pointer ? window.ExportRegion.fromPoints(first, pointer.point) : region;
      ctx.save(); ctx.strokeStyle = "#2563eb"; ctx.lineWidth = 1.5 / scale;
      if (box) { ctx.setLineDash([7 / scale, 4 / scale]); ctx.strokeRect(box.x, box.y, box.width, box.height); }
      ctx.setLineDash([]);
      if (first) { ctx.beginPath(); ctx.arc(first.x, first.y, 4 / scale, 0, Math.PI * 2); ctx.stroke(); }
      if (pointer?.snapped) {
        const p = pointer.point, r = 6 / scale;
        ctx.strokeStyle = "#f59e0b"; ctx.strokeRect(p.x - r, p.y - r, r * 2, r * 2);
      }
      ctx.restore();
    }
    return Object.freeze({ open, cancel, move, pick, readState, onSetting, onAction, copySelection, drawOverlay,
      get active() { return active; }, get busy() { return busy; } });
  }
  function createModeSession({ readMode, setMode, pendingCommandSession }) {
    let previousMode = null;
    function begin() {
      previousMode = readMode();
      setMode("png-export");
      pendingCommandSession.replace({ type: "png-export" });
    }
    function end() {
      if (pendingCommandSession.current?.type === "png-export") pendingCommandSession.clear();
      if (readMode() === "png-export") setMode(previousMode);
      previousMode = null;
    }
    return Object.freeze({ begin, end });
  }
  window.PngExportCommand = Object.freeze({ create, createModeSession });
})();
