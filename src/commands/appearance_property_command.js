/* Coordinates external appearance changes without owning selection or DOM inputs. */
(() => {
  "use strict";
  function create({ editing, normalizeHatchAppearance, normalizeAnnotationStyle,
    invalidateBlockProjectionCache, recordHistory, updateUI, updatePropertiesUI, draw, viewport, materializeAnchor = () => {}, effectiveAnnotationStyle = element => element.style, effectiveLeaderAppearanceForSketch = sketch => sketch.leaderAppearance }) {
    function owner(target) {
      if (target.kind === "block" || target.kind === "geometryInstance") return (target.item.appearanceOverride ||= {});
      if (target.kind === "hatch") return (target.item.appearance ||= normalizeHatchAppearance());
      if (target.kind === "annotation") return (target.item.style ||= normalizeAnnotationStyle());
      if (target.kind === "geometry" || target.kind === "sketch") return (target.item.appearance ||= {});
      return null;
    }

    function apply(target, { category, key, value, context = null }, { commit = true } = {}) {
      let label;
      let refresh = "all";
      if (category === "leader") {
        if (target.kind === "annotation" && (key.startsWith("frame") || key === "textAlign")) materializeAnchor(target.item);
        const appearance = target.kind === "sketch" ? (target.item.leaderAppearance ||= {}) : target.kind === "annotation" ? editing.prepareLeaderStyle(target.item) : null;
        if (!appearance) return false;
        if (target.kind === "annotation" && target.item.type === "leader" && !["text", "anchor"].includes(target.item.textPlacement) && key === "textGap") target.item.textPlacement = "shelf";
        editing.applyLeaderAppearanceValue(appearance, key, value, { viewportScale: viewport.scale,
          effective: target.kind === "sketch" ? effectiveLeaderAppearanceForSketch(target.item) : effectiveAnnotationStyle(target.item) });
        label = "注記外観変更";
      } else if (category === "annotationDisplay") {
        const displayOwner = target.kind === "annotation" ? (target.item.style ||= normalizeAnnotationStyle())
          : target.kind === "constraint" && target.item.dimension ? (target.item.dimension.display ||= {}) : null;
        if (!displayOwner || !window.Appearance.applyAnnotationDisplaySetting(displayOwner, key, value, viewport.scale)) return false;
        label = "注記表示倍率変更";
      } else if (category === "annotation" && target.kind === "annotation") {
        editing.applyAnnotationStyleValue(target.item, key, value);
        label = "注記外観変更";
        if (["prefix", "suffix"].includes(key)) refresh = null;
      } else if (category === "hatch" && target.kind === "hatch") {
        editing.applyHatchAppearanceInput(target.item, key, value);
        label = "塗りつぶし外観変更";
      } else if (category === "appearance") {
        const construction = target.kind === "sketch" && context === "construction";
        editing.applyAppearanceInput(construction ? (target.item.constructionAppearance ||= {}) : owner(target), key, value);
        if (target.kind === "block") invalidateBlockProjectionCache(target.item.id);
        label = construction ? "Sketch Default Construction Appearance変更"
          : target.kind === "block" || target.kind === "geometryInstance" ? "Appearance Override変更" : "Appearance変更";
      } else if (category === "dimension") {
        let appearance;
        if (target.kind === "sketch" && context === "dimension") {
          appearance = (target.item.dimensionAppearance ||= {});
          label = "Sketch Default Dimension Appearance変更";
        } else if (target.kind === "constraint" && target.item.dimension) {
          appearance = (target.item.dimension.display ||= {});
          label = "寸法外観変更";
        } else return false;
        editing.applyDimensionAppearanceValue(appearance, key, value);
        refresh = ["prefix", "valueOverride", "suffix"].includes(key) ? null : "properties";
      } else return false;
      if (commit) {
        recordHistory(label);
        if (refresh === "all") updateUI();
        else if (refresh === "properties") updatePropertiesUI();
      }
      draw();
      return true;
    }
    return Object.freeze({ owner, apply });
  }
  window.AppearancePropertyCommand = Object.freeze({ create });
})();
