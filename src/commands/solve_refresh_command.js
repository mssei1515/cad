/* Complete solve feedback and history in the original order; solver recovery remains delegated. */
(() => {
  "use strict";
  function create({ activeSketchId, stabilizeActiveParameterNamespace, refreshConstraintAnalysis,
    setSolveResultHint, updateUI, draw, historyController, recordHistory, restorePending }) {
    function run(label = "自動solve", sketchId = activeSketchId(), { restoring = false, releasedPoint } = {}) {
      if ((restoring || historyController.restoring) && restorePending?.()) {
        refreshConstraintAnalysis();
        updateUI({ refreshAnalysis: false });
        draw();
        return;
      }
      const solved = stabilizeActiveParameterNamespace(sketchId, releasedPoint);
      const result = solved.result;
      const analysis = refreshConstraintAnalysis();
      setSolveResultHint(label, solved, analysis, solved.dependent);
      updateUI({ refreshAnalysis: false });
      draw();
      if ((solved.success || releasedPoint) && !historyController.restoring) recordHistory(label);
      return result;
    }
    return Object.freeze({ run });
  }
  window.SolveRefreshCommand = Object.freeze({ create });
})();
