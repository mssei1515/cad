/* Read-only selection of constraint components and solver inputs. */
(() => {
  "use strict";
  const { Point } = window.GeometrySolver;
  function create({ currentScope, geometryReads, activeSketchId, elementSketchId, constraintSketchId, isVisibleSketchElement, constraintIsOperational, constraintGraphNodes, geometryInstanceDependencyRefs, minimumLength, additionalVariables = () => [] }) {
    const { allGeometryPoints, allGeometryLines, allGeometryCircles, allGeometryArcs, allGeometrySplines, resolveGeometryRef } = geometryReads;
    function addIntrinsicGraphEdges(adjacency, a, b) {
      if (!a || !b) return;
      if (!adjacency.has(a)) adjacency.set(a, new Set());
      if (!adjacency.has(b)) adjacency.set(b, new Set());
      adjacency.get(a).add(b);
      adjacency.get(b).add(a);
    }

    function buildConstraintAdjacency(withinSketches) {
      const adjacency = new Map();
      for (const p of allGeometryPoints()) {
        if (!adjacency.has(p)) adjacency.set(p, new Set());
        if (p.blockInstance) addIntrinsicGraphEdges(adjacency, p, p.blockInstance);
        if (p.derivedInstance) addIntrinsicGraphEdges(adjacency, p, p.derivedInstance);
      }
      for (const line of allGeometryLines()) {
        addIntrinsicGraphEdges(adjacency, line, line.p1);
        addIntrinsicGraphEdges(adjacency, line, line.p2);
        if (line.blockInstance) addIntrinsicGraphEdges(adjacency, line, line.blockInstance);
        if (line.derivedInstance) addIntrinsicGraphEdges(adjacency, line, line.derivedInstance);
      }
      for (const circle of allGeometryCircles()) {
        addIntrinsicGraphEdges(adjacency, circle, circle.center);
        if (circle.blockInstance) addIntrinsicGraphEdges(adjacency, circle, circle.blockInstance);
        if (circle.derivedInstance) addIntrinsicGraphEdges(adjacency, circle, circle.derivedInstance);
      }
      for (const arc of allGeometryArcs()) {
        addIntrinsicGraphEdges(adjacency, arc, arc.center);
        if (arc.blockInstance) addIntrinsicGraphEdges(adjacency, arc, arc.blockInstance);
        if (arc.derivedInstance) addIntrinsicGraphEdges(adjacency, arc, arc.derivedInstance);
      }
      for (const spline of allGeometrySplines()) {
        for (const point of spline.fitPoints) addIntrinsicGraphEdges(adjacency, spline, point);
        if (spline.blockInstance) addIntrinsicGraphEdges(adjacency, spline, spline.blockInstance);
        if (spline.derivedInstance) addIntrinsicGraphEdges(adjacency, spline, spline.derivedInstance);
      }
      for (const instance of currentScope().geometryInstances) {
        if (!adjacency.has(instance)) adjacency.set(instance, new Set());
        for (const ref of geometryInstanceDependencyRefs(instance)) addIntrinsicGraphEdges(adjacency, instance, resolveGeometryRef(ref));
      }

      for (const constraint of currentScope().constraints) {
        if (!constraintIsOperational(constraint)) continue;
        if (withinSketches && (constraint.readOnlyDimension || !withinSketches.has(constraint.sketchId || constraintSketchId(constraint)))) continue;
        const nodes = constraintGraphNodes(constraint);
        for (const node of nodes) {
          if (!adjacency.has(node)) adjacency.set(node, new Set());
        }
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) addIntrinsicGraphEdges(adjacency, nodes[i], nodes[j]);
        }
      }
      return adjacency;
    }

    function connectedComponentFromSeeds(seeds, withinSketches = null) {
      const adjacency = buildConstraintAdjacency(withinSketches);
      const seen = new Set();
      const queue = [];
      for (const seed of seeds) {
        if (!seed || seen.has(seed)) continue;
        seen.add(seed);
        queue.push(seed);
      }
      while (queue.length > 0) {
        const node = queue.shift();
        // A fixed point is a kinematic boundary: it contributes a constant to
        // constraints on either side, but motion cannot propagate through it to
        // otherwise independent geometry. Stopping here keeps large anchored
        // sketches local during interactive dragging.
        if (node instanceof Point && node.fixed) continue;
        if (withinSketches && node.sketchId && !withinSketches.has(node.sketchId)) continue;
        for (const next of adjacency.get(node) || []) {
          if (seen.has(next)) continue;
          seen.add(next);
          queue.push(next);
        }
      }
      return seen;
    }

    // Read the graph only on failure. A rejected addition may already be absent
    // from the restored model, so start from its operands, not its array index.
    function relatedConstraints(attempts, failedSketchId, fixedTargets = []) {
      const scope = currentScope();
      const owners = new Set(attempts.map(c => c.sketchId || constraintSketchId(c)));
      for (const item of fixedTargets) owners.add(elementSketchId(item));
      const scan = new Set(owners);
      if (failedSketchId && !owners.has(failedSketchId)) {
        // A dependent sketch may be several reference steps away.
        const parents = new Map(scope.sketches.map(s => [s.id, s.parentSketchId]));
        for (let id = failedSketchId; id && !scan.has(id); id = parents.get(id)) scan.add(id);
        owners.add(failedSketchId);
      }
      const seeds = new Set(fixedTargets);
      for (const constraint of attempts) {
        for (const node of constraintGraphNodes(constraint)) seeds.add(node);
      }
      const component = connectedComponentFromSeeds(seeds, scan);
      const direct = [], indirect = [];
      const excluded = new Set(attempts);
      for (const constraint of scope.constraints) {
        if (excluded.has(constraint) || !constraintIsOperational(constraint) || constraint.readOnlyDimension) continue;
        const sketchId = constraint.sketchId || constraintSketchId(constraint);
        if (!owners.has(sketchId)) continue;
        const nodes = constraintGraphNodes(constraint);
        const shared = nodes.filter(node => component.has(node) && (!(node instanceof Point && node.fixed) || fixedTargets.includes(node)));
        if (!shared.length) continue;
        const group = shared.some(node => seeds.has(node)) ? direct : indirect;
        group.push({ constraint, sketchId });
      }
      // Fixed points and instance locks are model flags, not constraint records.
      for (const item of [...scope.points, ...scope.blockInstances]) {
        if (!component.has(item) || fixedTargets.includes(item) || !(item.fixed || item.rotationLocked)) continue;
        const sketchId = elementSketchId(item);
        if (owners.has(sketchId) || seeds.has(item)) {
          (seeds.has(item) ? direct : indirect).push({ fixed: item, sketchId });
        }
      }
      return { direct, indirect };
    }

    // Retained edits are explicit. A dependent sketch or block placement can also
    // fail without a local edit. In that case use unsatisfied rows only as leads.
    function conflictMarkers(hasError, tolerance) {
      const scope = currentScope();
      const markers = new Map();
      const affected = new Set(scope.sketches.filter(s => hasError(s.id)).map(s => s.id));
      for (const c of scope.constraints) if (c.pendingConflictSketchId) affected.add(c.sketchId);
      for (const point of scope.points) if (point.fixed && point.pendingConflictSketchId) affected.add(point.sketchId);
      for (const sketchId of affected) {
        const constraints = scope.constraints.filter(c => c.sketchId === sketchId && !c.readOnlyDimension && constraintIsOperational(c));
        const attempts = constraints.filter(c => c.pendingConflictSketchId);
        const fixed = scope.points.filter(p => p.sketchId === sketchId && p.fixed && p.pendingConflictSketchId);
        const retained = attempts.length || fixed.length;
        if (!retained) {
          for (const c of constraints) {
            const error = c.error();
            const norm = Math.hypot(...(Array.isArray(error) ? error : [error]));
            if (!Number.isFinite(norm) || norm > tolerance) attempts.push(c);
          }
        }
        if (!attempts.length && !fixed.length) continue;
        // A parent dimension can be rolled back because a child failed. Its
        // original coordinates alone no longer reveal which branch to inspect.
        const groups = new Map();
        for (const item of [...attempts, ...fixed]) {
          markers.set(item, retained ? "pending" : "related");
          const id = item.pendingConflictSketchId || sketchId;
          if (!groups.has(id)) groups.set(id, { constraints: [], points: [] });
          const group = groups.get(id);
          (item instanceof Point ? group.points : group.constraints).push(item);
        }
        for (const [id, group] of groups) {
          const { direct, indirect } = relatedConstraints(group.constraints, id, group.points);
          for (const row of [...direct, ...indirect]) {
            const item = row.constraint || row.fixed;
            if (!markers.has(item)) markers.set(item, "related");
          }
        }
      }
      return markers;
    }

    function localSolveVariables(component, sketchId = activeSketchId()) {
      const vars = [];
      for (const instance of currentScope().geometryInstances) {
        if (!instance.placement || instance.sketchId !== sketchId || !component.has(instance)) continue;
        vars.push(...window.PatternInstanceModel.variables(instance));
      }
      for (const p of currentScope().points) {
        if (!isVisibleSketchElement(p)) continue;
        if (component.has(p) && elementSketchId(p) === sketchId && !p.fixed) {
          vars.push({ object: p, prop: "x", label: `${p.id}.x` });
          vars.push({ object: p, prop: "y", label: `${p.id}.y` });
        }
      }
      for (const c of currentScope().circles) {
        if (component.has(c) && elementSketchId(c) === sketchId) vars.push({ object: c, prop: "radiusValue", label: `${c.id}.r`, min: minimumLength });
      }
      for (const a of currentScope().arcs) {
        if (component.has(a) && elementSketchId(a) === sketchId) {
          vars.push({ object: a, prop: "radiusValue", label: `${a.id}.r`, min: minimumLength });
          vars.push({ object: a, prop: "startAngle", label: `${a.id}.startAngle` });
          vars.push({ object: a, prop: "endAngle", label: `${a.id}.endAngle` });
        }
      }
      for (const instance of currentScope().blockInstances) {
        if (!component.has(instance) || instance.sketchId !== sketchId || instance.fixed) continue;
        vars.push({ object: instance, prop: "x", label: `${instance.id}.x` });
        vars.push({ object: instance, prop: "y", label: `${instance.id}.y` });
        if (!instance.rotationLocked) vars.push({ object: instance, prop: "rotation", label: `${instance.id}.rotation` });
      }
      vars.push(...additionalVariables().filter(variable => constraintSketchId(variable.object) === sketchId && constraintGraphNodes(variable.object).some(node => component.has(node))));
      return vars;
    }

    function localSolveConstraints(component, sketchId = activeSketchId()) {
      return currentScope().constraints.filter((constraint) =>
        constraintIsOperational(constraint)
        && constraintSketchId(constraint) === sketchId
        && constraintGraphNodes(constraint).some((node) => component.has(node) && !(node instanceof Point && node.fixed)),
      );
    }

    function localSolveLines(component, sketchId = activeSketchId()) {
      return currentScope().lines.filter((line) => component.has(line) && elementSketchId(line) === sketchId);
    }

    function sketchSolveVariables(sketchId = activeSketchId()) {
      const vars = [];
      for (const instance of currentScope().geometryInstances) {
        if (!instance.placement || instance.sketchId !== sketchId) continue;
        vars.push(...window.PatternInstanceModel.variables(instance));
      }
      for (const p of currentScope().points) {
        if (elementSketchId(p) === sketchId && !p.fixed) {
          vars.push({ object: p, prop: "x", label: `${p.id}.x` });
          vars.push({ object: p, prop: "y", label: `${p.id}.y` });
        }
      }
      for (const c of currentScope().circles) {
        if (elementSketchId(c) === sketchId) vars.push({ object: c, prop: "radiusValue", label: `${c.id}.r`, min: minimumLength });
      }
      for (const a of currentScope().arcs) {
        if (elementSketchId(a) === sketchId) {
          vars.push({ object: a, prop: "radiusValue", label: `${a.id}.r`, min: minimumLength });
          vars.push({ object: a, prop: "startAngle", label: `${a.id}.startAngle` });
          vars.push({ object: a, prop: "endAngle", label: `${a.id}.endAngle` });
        }
      }
      for (const instance of currentScope().blockInstances) {
        if (instance.sketchId !== sketchId || instance.fixed) continue;
        vars.push({ object: instance, prop: "x", label: `${instance.id}.x` });
        vars.push({ object: instance, prop: "y", label: `${instance.id}.y` });
        if (!instance.rotationLocked) vars.push({ object: instance, prop: "rotation", label: `${instance.id}.rotation` });
      }
      vars.push(...additionalVariables().filter(variable => constraintSketchId(variable.object) === sketchId));
      return vars;
    }

    function sketchSolveConstraints(sketchId = activeSketchId()) {
      return currentScope().constraints.filter((constraint) => constraintIsOperational(constraint) && constraintSketchId(constraint) === sketchId);
    }

    function sketchSolveLines(sketchId = activeSketchId()) {
      return currentScope().lines.filter((line) => elementSketchId(line) === sketchId);
    }

    function localSolveContextFromSeeds(seeds, sketchId = activeSketchId()) {
      const component = connectedComponentFromSeeds(seeds);
      return {
        component,
        variables: localSolveVariables(component, sketchId),
        constraints: localSolveConstraints(component, sketchId),
        lines: localSolveLines(component, sketchId),
      };
    }

    return Object.freeze({ connectedComponentFromSeeds, relatedConstraints, conflictMarkers, localSolveVariables, localSolveConstraints, localSolveLines, sketchSolveVariables, sketchSolveConstraints, sketchSolveLines, localSolveContextFromSeeds });
  }
  window.SolveScopeQuery = Object.freeze({ create });
})();
