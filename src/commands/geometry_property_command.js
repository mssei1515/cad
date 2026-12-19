/* Geometry property transactions. Results describe the required UI refresh;
 * DOM controls and rendering remain with the caller. */
(() => {
  "use strict";
  function create({ currentScope, SplineLineTangentConstraint, SplineSplineTangentConstraint, SplineShapeLockConstraint,
    guardSketchProjectionShapeEdit, applicationText, synchronizeSketchProjectionMetadata,
    snapshotModelState, restoreModelState, stabilizeActiveParameterNamespace, elementSketchId, recordHistory }) {
    function setConstruction(item, checked) {
      if (!guardSketchProjectionShapeEdit([item], {
        includeSharedNodes: false,
        action: applicationText("通常／補助作図切替", "Construction toggle"),
      })) return { success: false, checked: Boolean(item.construction), refresh: "properties" };
      item.construction = checked;
      synchronizeSketchProjectionMetadata();
      recordHistory("補助線変更");
      return { success: true, refresh: "all" };
    }

    function setSplineShapeLocked(item, checked) {
      const scope = currentScope();
      const lock = SplineShapeLockConstraint.find(scope, item);
      if (!scope.splines.includes(item) || item.derivedProjection || item.blockProjection ||
          !guardSketchProjectionShapeEdit([item], { action: applicationText("スプライン形状ロック", "Lock spline shape") })) {
        return { success: false, checked: Boolean(lock), refresh: "properties" };
      }
      if (Boolean(lock) === checked) return { success: true };
      if (checked && !item.curve().valid) {
        return { success: false, checked: false, message: applicationText("無効なスプラインはロックできません", "Cannot lock an invalid spline.") };
      }
      const sketchId = elementSketchId(item);
      const snapshot = snapshotModelState();
      const previous = scope.constraints;
      scope.constraints = checked
        ? [...previous, Object.assign(new SplineShapeLockConstraint(item), { sketchId })]
        : previous.filter(c => c !== lock);
      const stabilized = stabilizeActiveParameterNamespace(sketchId);
      if (!stabilized.success || stabilized.dependent?.success === false) {
        scope.constraints = previous;
        restoreModelState(snapshot);
        return { success: false, checked: Boolean(lock), refresh: "all",
          message: applicationText("拘束を維持できないため形状ロックの変更を戻しました", "Could not change the shape lock while preserving constraints.") };
      }
      recordHistory(checked ? "スプライン形状ロック" : "スプライン形状ロック解除");
      return { success: true, refresh: "all" };
    }

    function setSplineClosed(item, checked) {
      if (SplineShapeLockConstraint?.find(currentScope(), item)) return { success: false, checked: item.closed, refresh: "properties" };
      if (!guardSketchProjectionShapeEdit([item], {
        action: applicationText("スプライン開閉変更", "Change spline open/closed state"),
      })) return { success: false, checked: Boolean(item.closed), refresh: "properties" };
      if (checked && currentScope().constraints.some(constraint =>
        (constraint instanceof SplineLineTangentConstraint && constraint.spline === item)
        || (constraint instanceof SplineSplineTangentConstraint && (constraint.a === item || constraint.b === item)))) {
        return { success: false, checked: false, message: applicationText("端点接線拘束があるスプラインは閉じられません", "A spline with endpoint tangent constraints cannot be closed.") };
      }
      const snapshot = snapshotModelState();
      const previousClosed = item.closed;
      item.closed = checked;
      item._curveCache = null;
      if (!item.curve().valid) {
        item.closed = previousClosed;
        item._curveCache = null;
        return { success: false, checked: previousClosed, message: applicationText("この通過点配置では開閉状態を変更できません", "The spline cannot change its open/closed state with these fit points.") };
      }
      const stabilized = stabilizeActiveParameterNamespace(elementSketchId(item));
      if (!stabilized.success || stabilized.dependent?.success === false) {
        restoreModelState(snapshot);
        return { success: false, refresh: "all", message: applicationText("拘束を維持できないためスプラインの開閉変更を戻しました", "The spline open/closed change was restored because its constraints could not be maintained.") };
      }
      recordHistory("スプライン開閉変更");
      return { success: true, refresh: "all" };
    }
    return Object.freeze({ setConstruction, setSplineClosed, setSplineShapeLocked });
  }
  window.GeometryPropertyCommand = Object.freeze({ create });
})();
