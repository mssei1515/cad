/* Coordinate Sketch solving and retain its transient result states. */
(() => {
  "use strict";
  const { vectorNorm } = window.GeometrySolver;
  function createResultAcceptance(acceptError) {
    return function resultIsAccepted(result) {
      return Boolean(result) && Number.isFinite(result.errorNorm) && result.errorNorm <= acceptError;
    };
  }
  function createEditingPolicy() {
    const acceptError = 1e-4;
    return Object.freeze({ acceptError, resultIsAccepted: window.SketchSolving.createResultAcceptance(acceptError) });
  }
  function createState(currentScope) {
    const sketchSolveStates = new Map();
    function clearSketchSolveState(sketchId) {
      sketchSolveStates.delete(sketchId);
    }

    function setSketchSolveOk(sketchId, result, sourceSketchId = sketchId) {
      const scope = currentScope?.();
      if (scope) {
        for (const c of scope.constraints) if (c.pendingConflictSketchId && c.sketchId === sketchId) delete c.pendingConflictSketchId;
        for (const p of scope.points) if (p.pendingConflictSketchId && p.sketchId === sketchId) delete p.pendingConflictSketchId;
      }
      sketchSolveStates.set(sketchId, { status: "ok", sourceSketchId, result });
    }

    function setSketchSolveError(sketchId, result, sourceSketchId = sketchId) {
      sketchSolveStates.set(sketchId, {
        status: "error",
        sourceSketchId,
        errorNorm: Number.isFinite(result?.errorNorm) ? result.errorNorm : Infinity,
        reason: result?.reason || "solve failed",
        result,
      });
    }

    function sketchSolveState(sketchId) {
      return sketchSolveStates.get(sketchId) || null;
    }

    function hasError(sketchId) { return sketchSolveState(sketchId)?.status === "error"; }
    function restore(snapshot) {
      sketchSolveStates.clear();
      for (const [id, entry] of snapshot) sketchSolveStates.set(id, entry);
    }
    return Object.freeze({ clearSketchSolveState, setSketchSolveOk, setSketchSolveError, sketchSolveState, hasError,
      capture: () => new Map(sketchSolveStates), restore, clearAll: () => sketchSolveStates.clear() });
  }
  function create({ currentScope, solver, scopeQuery, activeSketchId, elementSketchId, constraintSketchId,
    constraintGraphNodes, constraintIsOperational, geometryInstanceBundles, orderedSketches,
    synchronizeSketchProjectionMetadata, refreshReferenceConstraintValidity, normalizeArcSweeps,
    resultIsAccepted, snapshotModelState, restoreModelState, profileDependencies, acceptError, state = createState() }) {
    const { clearSketchSolveState, setSketchSolveOk, setSketchSolveError, sketchSolveState, clearAll } = state;
    const { sketchSolveVariables, sketchSolveConstraints, sketchSolveLines, localSolveContextFromSeeds } = scopeQuery;
    function solveActiveSketch(extra = []) {
      const sketchId = activeSketchId();
      synchronizeSketchProjectionMetadata(sketchId);
      return solver.solveSubset({
        variables: sketchSolveVariables(sketchId),
        constraints: sketchSolveConstraints(sketchId),
        lines: sketchSolveLines(sketchId),
        extra,
      });
    }

    function solveSketchById(sketchId, extra = [], variableAllowed = null) {
      synchronizeSketchProjectionMetadata(sketchId);
      const variables = variableAllowed ? sketchSolveVariables(sketchId).filter(variableAllowed) : sketchSolveVariables(sketchId);
      const context = { variables, constraints: sketchSolveConstraints(sketchId), lines: sketchSolveLines(sketchId), extra };
      if (extra.length) return solver.solveSubset(context);
      // A failed repair or dependent update must not leave intermediate coordinates.
      const previous = solver.clone(variables);
      const result = solver.solveSubset(context);
      if (!resultIsAccepted(result)) solver.restore(previous);
      return result;
    }

    function solveReferenceDependentSketches(rootSketchId) {
      return profileDependencies(() => solveReferenceDependentSketchesUnprofiled(rootSketchId));
    }

    function solveReferenceDependentSketchesUnprofiled(rootSketchId) {
      refreshReferenceConstraintValidity();
      const results = [];
      const dependentsBySource = new Map();
      const addDependency = (sourceSketchId, dependentSketchId) => {
        if (!sourceSketchId || !dependentSketchId || sourceSketchId === dependentSketchId) return;
        if (!dependentsBySource.has(sourceSketchId)) dependentsBySource.set(sourceSketchId, new Set());
        dependentsBySource.get(sourceSketchId).add(dependentSketchId);
      };
      for (const constraint of currentScope().constraints) {
        if (!constraintIsOperational(constraint) || !constraint.reference || !constraint.referenceSketchId) continue;
        const dependentSketchId = constraintSketchId(constraint);
        addDependency(constraint.referenceSketchId, dependentSketchId);
      }
      for (const bundle of geometryInstanceBundles()) {
        if (!bundle.valid) continue;
        const outputs = [...bundle.points, ...bundle.lines, ...bundle.circles, ...bundle.arcs, ...bundle.splines];
        for (const source of new Set(outputs.map((item) => item.sourceElement).filter(Boolean))) {
          addDependency(elementSketchId(source), bundle.instance.sketchId);
        }
      }

      const affected = new Set([rootSketchId]);
      const pending = [rootSketchId];
      while (pending.length > 0) {
        const sourceSketchId = pending.shift();
        for (const dependentSketchId of dependentsBySource.get(sourceSketchId) || []) {
          if (affected.has(dependentSketchId)) continue;
          affected.add(dependentSketchId);
          pending.push(dependentSketchId);
        }
      }

      const indegree = new Map([...affected].map((sketchId) => [sketchId, 0]));
      for (const [sourceSketchId, dependents] of dependentsBySource) {
        if (!affected.has(sourceSketchId)) continue;
        for (const dependentSketchId of dependents) {
          if (affected.has(dependentSketchId)) indegree.set(dependentSketchId, (indegree.get(dependentSketchId) || 0) + 1);
        }
      }
      const orderIndex = new Map(orderedSketches().map((sketch, index) => [sketch.id, index]));
      const ready = [...affected]
        .filter((sketchId) => (indegree.get(sketchId) || 0) === 0)
        .sort((a, b) => (orderIndex.get(a) ?? Infinity) - (orderIndex.get(b) ?? Infinity));
      const processed = new Set();
      while (ready.length > 0) {
        const sketchId = ready.shift();
        if (processed.has(sketchId)) continue;
        processed.add(sketchId);
        if (sketchId !== rootSketchId) {
          clearSketchSolveState(sketchId);
          const result = solveSketchById(sketchId);
          normalizeArcSweeps();
          const status = resultIsAccepted(result) ? "ok" : "error";
          if (status === "ok") setSketchSolveOk(sketchId, result, rootSketchId);
          else setSketchSolveError(sketchId, result, rootSketchId);
          results.push({ sketchId, result, status });
        }
        for (const dependentSketchId of dependentsBySource.get(sketchId) || []) {
          if (!affected.has(dependentSketchId)) continue;
          indegree.set(dependentSketchId, (indegree.get(dependentSketchId) || 0) - 1);
          if (indegree.get(dependentSketchId) === 0) {
            ready.push(dependentSketchId);
            ready.sort((a, b) => (orderIndex.get(a) ?? Infinity) - (orderIndex.get(b) ?? Infinity));
          }
        }
      }

      for (const sketchId of affected) {
        if (sketchId === rootSketchId || processed.has(sketchId)) continue;
        const result = { success: false, errorNorm: Infinity, iterations: 0, reason: "循環参照" };
        setSketchSolveError(sketchId, result, rootSketchId);
        results.push({ sketchId, result, status: "error" });
      }
      const failed = results.find((entry) => entry.status === "error");
      return { success: !failed, sketchId: failed?.sketchId || null, result: failed?.result || null, results };
    }

    // An independent unresolved group should not block repairing this one.
    // Use the actual edit's operands, including those of a just-deleted constraint.
    function solveRepair(sketchId, edits) {
      const scope = currentScope();
      const pending = scope.constraints.filter(c => c.pendingConflictSketchId && c.sketchId === sketchId);
      const fixed = scope.points.filter(p => p.pendingConflictSketchId && p.fixed && p.sketchId === sketchId);
      if (!pending.length && !fixed.length) return null;
      const seeds = edits.filter(c => c.sketchId === sketchId).flatMap(c =>
        c instanceof window.GeometrySolver.Point ? [c] : constraintGraphNodes(c));
      if (!seeds.length) return null;
      const local = localSolveContextFromSeeds(seeds, sketchId);
      const members = new Set(local.constraints);
      // Fixed-only constraints are excluded from the usual drag scope. They
      // still need to be checked if one of them is the dimension being edited.
      for (const c of scope.constraints) {
        if (c.sketchId !== sketchId || !constraintIsOperational(c) || members.has(c)) continue;
        const nodes = constraintGraphNodes(c);
        if (edits.includes(c) || (nodes.length && nodes.every(node => local.component.has(node)))) members.add(c);
      }
      if (!pending.some(c => !members.has(c)) && !fixed.some(p => !local.component.has(p))) return null;
      const previous = solver.clone(local.variables);
      const result = solver.solveSubset({ ...local, constraints: [...members] });
      if (!resultIsAccepted(result)) {
        solver.restore(previous);
        return null;
      }
      for (const c of members) if (c.pendingConflictSketchId) delete c.pendingConflictSketchId;
      for (const p of fixed) if (local.component.has(p)) delete p.pendingConflictSketchId;
      return result;
    }

    function retrySourceEdits(repairedId) {
      const scope = currentScope();
      const sources = new Set();
      for (const items of [scope.constraints, scope.points]) {
        for (const item of items) {
          if (item.pendingConflictSketchId === repairedId && item.sketchId !== repairedId) sources.add(item.sketchId);
        }
      }
      for (const id of sources) {
        // Keep the user's repair even if the original parent edit still fails.
        const snapshot = snapshotModelState();
        const retry = solveSketchAndDependents(id);
        if (!retry.success || !retry.dependent.success) restoreModelState(snapshot);
      }
    }

    function solveSketchAndDependents(sketchId = activeSketchId(), rollbackState = null, variableAllowed = null, edits = null) {
      refreshReferenceConstraintValidity();
      clearSketchSolveState(sketchId);
      const result = solveSketchById(sketchId, [], variableAllowed);
      normalizeArcSweeps();
      if (!resultIsAccepted(result)) {
        if (edits?.length && !rollbackState && !variableAllowed) {
          const repaired = solveRepair(sketchId, edits);
          if (repaired) {
            normalizeArcSweeps();
            setSketchSolveError(sketchId, result);
            return { success: true, sketchId, result: repaired, dependent: solveReferenceDependentSketches(sketchId) };
          }
        }
        if (rollbackState) {
          restoreModelState(rollbackState);
          if (!rollbackState.solveStates) clearSketchSolveState(sketchId);
        } else {
          setSketchSolveError(sketchId, result, sketchId);
        }
        return { success: false, sketchId, result, dependent: { success: true, results: [] } };
      }
      setSketchSolveOk(sketchId, result, sketchId);
      const dependent = solveReferenceDependentSketches(sketchId);
      if (edits?.length && dependent.success) retrySourceEdits(sketchId);
      return { success: true, sketchId, result, dependent };
    }

    function solveConstraintComponentAndDependents(constraint, rollbackState = null) {
      const sketchId = constraintSketchId(constraint);
      refreshReferenceConstraintValidity();
      clearSketchSolveState(sketchId);
      const context = localSolveContextFromSeeds(constraintGraphNodes(constraint), sketchId);
      let result = solver.solveSubset(context);
      normalizeArcSweeps();
      const globalConstraints = sketchSolveConstraints(sketchId);
      const globalErrorAfterLocal = vectorNorm(solver.computeErrorVectorForConstraints(globalConstraints));
      let fullFallback = false;
      if (resultIsAccepted(result) && globalErrorAfterLocal > acceptError) {
        result = solveSketchById(sketchId);
        normalizeArcSweeps();
        result.localErrorNorm = globalErrorAfterLocal;
        result.fullFallback = true;
        fullFallback = true;
      }
      if (!resultIsAccepted(result)) {
        if (rollbackState) {
          restoreModelState(rollbackState);
          if (!rollbackState.solveStates) clearSketchSolveState(sketchId);
        } else {
          setSketchSolveError(sketchId, result, sketchId);
        }
        return { success: false, sketchId, result, dependent: { success: true, results: [] }, local: !fullFallback, fullFallback };
      }
      setSketchSolveOk(sketchId, result, sketchId);
      const dependent = solveReferenceDependentSketches(sketchId);
      return { success: true, sketchId, result, dependent, local: !fullFallback, fullFallback };
    }


    return Object.freeze({ clearSketchSolveState, setSketchSolveOk, setSketchSolveError, sketchSolveState, solveActiveSketch, solveSketchById, solveReferenceDependentSketches, solveSketchAndDependents, solveConstraintComponentAndDependents, clearAll });
  }
  window.SketchSolving = Object.freeze({ createResultAcceptance, createEditingPolicy, createState, create });
})();
