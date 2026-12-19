/* src/solver/constraint_solver.js: 2D geometry constraint solver core */
(function () {
  "use strict";

  const {
    MIN_ORIENTATION_LENGTH, hypot2,
    normalizeAngleSigned,
    arcEndpointPoint,
    signedPointLineDistance,
    signedPointDirectedLineDistance,
    reflectedPointAcrossLine,
  } = window.GeometryKernel;

  const MIN_MODEL_LENGTH = 1e-6;
  const GUIDED_DRAG_BACKGROUND_WEIGHT = 1e-4;
  const GUIDED_DRAG_TARGET_CONSTRAINT_WEIGHT = 1;
  const GUIDED_DRAG_SINGLE_TARGET_MOTION_FACTOR = 1;
  const GUIDED_DRAG_MULTI_TARGET_MOTION_FACTOR = 2;
  const GUIDED_DRAG_ACTIVITY_TOLERANCE = 1e-4;
  const GUIDED_DRAG_FAST_TARGET_STEP = 10;
  // Preview correction stays below the constraint-status error threshold.
  const GUIDED_DRAG_SMALL_ERROR_TOLERANCE = 1e-5;

  function vectorNorm(v) {
    let s = 0;
    for (const x of v) s += x * x;
    return Math.sqrt(s);
  }

  function variableDeltaInBasis(object, prop, basis, analysis) {
    const index = analysis.variableIndex?.get(object)?.[prop];
    return index >= 0 ? basis[index] || 0 : 0;
  }

  function normalizeAxisAngle(angle) {
    let a = Math.abs(normalizeAngleSigned(angle));
    return clamp(a, 0, Math.PI);
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function dot(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  }

  function centerOf(item) {
    return item.center || item;
  }

  function radiusOf(item) {
    return typeof item.radius === "function" ? item.radius() : 0;
  }

  class Point {
    constructor(id, x, y, fixed = false, kind = "explicit") {
      this.id = id;
      this.x = x;
      this.y = y;
      this.fixed = fixed;
      this.kind = kind;
    }
  }

  class Line {
    constructor(id, p1, p2, construction = false) {
      this.id = id;
      this.p1 = p1;
      this.p2 = p2;
      this.construction = Boolean(construction);
      this.orientationHint = null;
    }

    dx() {
      return this.p2.x - this.p1.x;
    }

    dy() {
      return this.p2.y - this.p1.y;
    }

    length() {
      return hypot2(this.dx(), this.dy());
    }
  }

  class Circle {
    constructor(id, center, radiusValue, construction = false) {
      this.id = id;
      this.center = center;
      this.radiusValue = Math.max(Number(radiusValue) || 0, MIN_MODEL_LENGTH);
      this.construction = Boolean(construction);
    }

    radius() {
      return this.radiusValue;
    }
  }

  class Arc {
    constructor(id, center, radiusValue, startAngle, endAngle, construction = false) {
      this.id = id;
      this.center = center;
      this.radiusValue = Math.max(Number(radiusValue) || 0, MIN_MODEL_LENGTH);
      this.startAngle = Number(startAngle) || 0;
      this.endAngle = Number(endAngle) || 0;
      this.construction = Boolean(construction);
    }

    radius() {
      return this.radiusValue;
    }

    startPoint() {
      return {
        x: this.center.x + Math.cos(this.startAngle) * this.radiusValue,
        y: this.center.y + Math.sin(this.startAngle) * this.radiusValue,
      };
    }

    endPoint() {
      return {
        x: this.center.x + Math.cos(this.endAngle) * this.radiusValue,
        y: this.center.y + Math.sin(this.endAngle) * this.radiusValue,
      };
    }
  }

  class Constraint {
    constructor(name, weight = 1) {
      this.name = name;
      this.weight = weight;
      this.enabled = true;
    }

    rawError() {
      throw new Error("rawError() is not implemented");
    }

    error() {
      const e = this.rawError();
      return Array.isArray(e) ? e.map((v) => v * this.weight) : e * this.weight;
    }
  }

  class DistanceConstraint extends Constraint {
    constructor(p1, p2, target) {
      super(`寸法 ${p1.id}-${p2.id} = ${target}`, 1);
      this.p1 = p1;
      this.p2 = p2;
      this.target = target;
    }

    rawError() {
      return hypot2(this.p2.x - this.p1.x, this.p2.y - this.p1.y) - this.target;
    }
  }

  function lineAxisAngle(line1, line2, startFlip = 0, endFlip = 0) {
    const flip1 = startFlip ? -1 : 1;
    const flip2 = endFlip ? -1 : 1;
    const ax = line1.dx() * flip1;
    const ay = line1.dy() * flip1;
    const bx = line2.dx() * flip2;
    const by = line2.dy() * flip2;
    const la = hypot2(ax, ay);
    const lb = hypot2(bx, by);
    if (la < MIN_ORIENTATION_LENGTH || lb < MIN_ORIENTATION_LENGTH) return 0;
    const cos = (ax * bx + ay * by) / (la * lb);
    return Math.acos(clamp(cos, -1, 1));
  }

  class PointAxisDistanceConstraint extends Constraint {
    constructor(p1, p2, target, axis = "x", sign = null) {
      super(`${axis === "y" ? "垂直寸法" : "水平寸法"} ${p1.id}-${p2.id} = ${target}`, 1);
      this.p1 = p1;
      this.p2 = p2;
      this.target = target;
      this.axis = axis === "y" ? "y" : "x";
      const current = this.p2[this.axis] - this.p1[this.axis];
      this.sign = sign || (current < 0 ? -1 : 1);
    }

    rawError() {
      return (this.p2[this.axis] - this.p1[this.axis]) * this.sign - this.target;
    }
  }

  class LineMinimumLengthConstraint extends Constraint {
    constructor(line, target) {
      super(`最小線長 ${line.id}`, 1);
      this.line = line;
      this.target = target;
    }

    rawError() {
      const length = this.line.length();
      return length >= this.target ? 0 : this.target - length;
    }
  }

  class PointLineDistanceConstraint extends Constraint {
    constructor(point, line, target, sign = null) {
      super(`点-線寸法 ${point.id}-${line.id} = ${target}`, 1);
      this.point = point;
      this.line = line;
      this.target = target;
      const current = signedPointLineDistance(point, line);
      this.sign = sign || (current < 0 ? -1 : 1);
    }

    rawError() {
      return signedPointLineDistance(this.point, this.line) * this.sign - this.target;
    }
  }

  class LineLineDistanceConstraint extends Constraint {
    constructor(line1, line2, target, sign = null) {
      super(`線-線寸法 ${line1.id}-${line2.id} = ${target}`, 1);
      this.line1 = line1;
      this.line2 = line2;
      this.target = target;
      const current = signedPointLineDistance(line2.p1, line1);
      this.sign = sign || (current < 0 ? -1 : 1);
    }

    rawError() {
      const ax = this.line1.dx();
      const ay = this.line1.dy();
      const bx = this.line2.dx();
      const by = this.line2.dy();
      const la = hypot2(ax, ay);
      const lb = hypot2(bx, by);
      const parallel = la < MIN_ORIENTATION_LENGTH || lb < MIN_ORIENTATION_LENGTH ? 0 : ((ax * by - ay * bx) / (la * lb)) * Math.max(this.target, 1);
      return [signedPointLineDistance(this.line2.p1, this.line1) * this.sign - this.target, parallel];
    }
  }

  class LineCircleDistanceConstraint extends Constraint {
    constructor(line, circle, target, sign = null) {
      super(`線-円中心寸法 ${line.id}-${circle.id} = ${target}`, 1);
      this.line = line;
      this.circle = circle;
      this.target = target;
      const current = signedPointLineDistance(circle.center, line);
      this.sign = sign || (current < 0 ? -1 : 1);
    }

    rawError() {
      return signedPointLineDistance(this.circle.center, this.line) * this.sign - this.target;
    }
  }

  class ConcentricRadiusDifferenceConstraint extends Constraint {
    constructor(a, b, target, sign = null) {
      super(`同心半径差寸法 ${a.id}-${b.id} = ${target}`, 1);
      this.a = a;
      this.b = b;
      this.target = target;
      const current = radiusOf(b) - radiusOf(a);
      this.sign = sign || (current < 0 ? -1 : 1);
    }

    rawError() {
      const a = centerOf(this.a);
      const b = centerOf(this.b);
      return [
        a.x - b.x,
        a.y - b.y,
        (radiusOf(this.b) - radiusOf(this.a)) * this.sign - this.target,
      ];
    }
  }

  class OffsetConstraint extends Constraint {
    constructor(source, offset, target, sign = null) {
      super(`オフセット寸法 ${source.id}-${offset.id} = ${target}`, 1);
      this.source = source;
      this.offset = offset;
      this.target = target;
      if (source instanceof Line && offset instanceof Line) {
        const current = signedPointDirectedLineDistance(offset.p1, source);
        this.sign = sign || (current < 0 ? -1 : 1);
      } else {
        const current = radiusOf(offset) - radiusOf(source);
        this.sign = sign || (current < 0 ? -1 : 1);
      }
    }

    rawError() {
      if (this.source instanceof Line && this.offset instanceof Line) {
        const sx = this.source.dx();
        const sy = this.source.dy();
        const sourceLength = hypot2(sx, sy);
        const offsetX = this.offset.dx();
        const offsetY = this.offset.dy();
        const offsetLength = hypot2(offsetX, offsetY);
        const parallel = sourceLength < MIN_ORIENTATION_LENGTH || offsetLength < MIN_ORIENTATION_LENGTH
          ? 0
          : ((sx * offsetY - sy * offsetX) / (sourceLength * offsetLength)) * Math.max(this.target, 1);
        return [
          signedPointDirectedLineDistance(this.offset.p1, this.source) * this.sign - this.target,
          parallel,
        ];
      }

      const errors = [
        this.offset.center.x - this.source.center.x,
        this.offset.center.y - this.source.center.y,
        (radiusOf(this.offset) - radiusOf(this.source)) * this.sign - this.target,
      ];
      if (this.source instanceof Arc && this.offset instanceof Arc) {
        errors.push(normalizeAngleSigned(this.offset.startAngle - this.source.startAngle));
        errors.push(normalizeAngleSigned(this.offset.endAngle - this.source.endAngle));
      }
      return errors;
    }
  }

  class LineAngleConstraint extends Constraint {
    constructor(line1, line2, target, startFlip = 0, endFlip = 0) {
      super(`角度 ${line1.id}-${line2.id} = ${target}`, 1);
      this.line1 = line1;
      this.line2 = line2;
      this.target = normalizeAxisAngle(target);
      this.startFlip = startFlip ? 1 : 0;
      this.endFlip = endFlip ? 1 : 0;
    }

    rawError() {
      return lineAxisAngle(this.line1, this.line2, this.startFlip, this.endFlip) - this.target;
    }
  }

  class LineMidpointCoincidentConstraint extends Constraint {
    constructor(point, line) { super(`中点一致 ${point.id}-${line.id}`, 1); this.point = point; this.line = line; }
    rawError() { return [this.point.x - (this.line.p1.x + this.line.p2.x) / 2, this.point.y - (this.line.p1.y + this.line.p2.y) / 2]; }
  }

  class InstanceAxisOffsetConstraint extends Constraint {
    constructor(point, anchor, target, axis) { super(`相対配置 ${point.id}`, 1); this.p1 = anchor; this.p2 = point; this.target = target; this.axis = axis; }
    rawError() { return this.p2[this.axis] - this.p1[this.axis] - this.target; }
  }

  class InstanceAngleIntervalConstraint extends Constraint {
    constructor(anchor, target) { super(`角度間隔 ${anchor.id}`, 1); this.point = anchor; this.target = target; }
    rawError() { return this.point.derivedInstance.placement.angleStep - this.target; }
  }

  class CoincidentConstraint extends Constraint {
    constructor(p1, p2) {
      super(`一致 ${p1.id}-${p2.id}`, 1);
      this.p1 = p1;
      this.p2 = p2;
    }

    rawError() {
      return [this.p1.x - this.p2.x, this.p1.y - this.p2.y];
    }
  }

  class ArcEndpointCoincidentConstraint extends Constraint {
    constructor(arc, endpoint, point) {
      super(`円弧端点一致 ${arc.id}.${endpoint}-${point.id}`, 1);
      this.arc = arc;
      this.endpoint = endpoint;
      this.point = point;
    }

    rawError() {
      const p = arcEndpointPoint(this.arc, this.endpoint);
      return [p.x - this.point.x, p.y - this.point.y];
    }
  }

  class ArcEndpointArcEndpointCoincidentConstraint extends Constraint {
    constructor(a, endpointA, b, endpointB) {
      super(`円弧端点一致 ${a.id}.${endpointA}-${b.id}.${endpointB}`, 1);
      this.a = a;
      this.endpointA = endpointA;
      this.b = b;
      this.endpointB = endpointB;
    }

    rawError() {
      const a = arcEndpointPoint(this.a, this.endpointA);
      const b = arcEndpointPoint(this.b, this.endpointB);
      return [a.x - b.x, a.y - b.y];
    }
  }

  class PointOnLineConstraint extends Constraint {
    constructor(point, line) {
      super(`点-線一致 ${point.id}-${line.id}`, 1);
      this.point = point;
      this.line = line;
    }

    rawError() {
      return signedPointLineDistance(this.point, this.line);
    }
  }

  class ParallelLinesCenterlineConstraint extends Constraint {
    constructor(line1, line2, centerline) {
      super(`平行2線中心線 ${line1.id}-${line2.id} / ${centerline.id}`, 1);
      this.line1 = line1;
      this.line2 = line2;
      this.centerline = centerline;
      this.degenerateAtCreation = [line1, line2, centerline].some((line) => line.length() < MIN_ORIENTATION_LENGTH);
    }

    rawError() {
      const length1 = this.line1.length();
      const length2 = this.line2.length();
      const centerLength = this.centerline.length();
      if (this.degenerateAtCreation || Math.min(length1, length2, centerLength) < MIN_ORIENTATION_LENGTH) return [0, 0, 0];
      const ux = this.line1.dx() / length1;
      const uy = this.line1.dy() / length1;
      const source2x = this.line2.dx() / length2;
      const source2y = this.line2.dy() / length2;
      const centerX = this.centerline.dx() / centerLength;
      const centerY = this.centerline.dy() / centerLength;
      const nx = -uy;
      const ny = ux;
      const offset1 = this.line1.p1.x * nx + this.line1.p1.y * ny;
      const offset2 = this.line2.p1.x * nx + this.line2.p1.y * ny;
      const centerOffset = this.centerline.p1.x * nx + this.centerline.p1.y * ny;
      return [
        ux * source2y - uy * source2x,
        ux * centerY - uy * centerX,
        centerOffset - (offset1 + offset2) / 2,
      ];
    }
  }

  class SketchProjectionConstraint extends Constraint {
    constructor(kind, source, target) {
      super(`スケッチ投影 ${source?.id || "?"} → ${target?.id || "?"}`, 1);
      this.kind = String(kind || "");
      this.source = source;
      this.target = target;
      this.sourcePointIds = this.kind === "spline" ? (source?.fitPoints || []).map((point) => String(point.id)) : [];
    }

    rawError() {
      const source = this.source;
      const target = this.target;
      if (!source || !target) return [1e6];
      if (this.kind === "point") return [target.x - source.x, target.y - source.y];
      if (this.kind === "line") {
        return [
          target.p1.x - source.p1.x,
          target.p1.y - source.p1.y,
          target.p2.x - source.p2.x,
          target.p2.y - source.p2.y,
        ];
      }
      if (this.kind === "circle") {
        return [
          target.center.x - source.center.x,
          target.center.y - source.center.y,
          target.radius() - source.radius(),
        ];
      }
      if (this.kind === "arc") {
        return [
          target.center.x - source.center.x,
          target.center.y - source.center.y,
          target.radius() - source.radius(),
          normalizeAngleSigned(target.startAngle - source.startAngle),
          normalizeAngleSigned(target.endAngle - source.endAngle),
        ];
      }
      if (this.kind === "spline") {
        if (Boolean(target.closed) !== Boolean(source.closed) || target.fitPoints.length !== source.fitPoints.length) return [1e6];
        return target.fitPoints.flatMap((point, index) => [
          point.x - source.fitPoints[index].x,
          point.y - source.fitPoints[index].y,
        ]);
      }
      return [1e6];
    }
  }

  class PointPairCenterlineConstraint extends Constraint {
    constructor(p1, p2, centerline) {
      super(`2点中心線 ${p1.id}-${p2.id} / ${centerline.id}`, 1);
      this.p1 = p1;
      this.p2 = p2;
      this.centerline = centerline;
      this.degenerateAtCreation = hypot2(p2.x - p1.x, p2.y - p1.y) < MIN_ORIENTATION_LENGTH || centerline.length() < MIN_ORIENTATION_LENGTH;
    }

    rawError() {
      const pairDx = this.p2.x - this.p1.x;
      const pairDy = this.p2.y - this.p1.y;
      const pairLength = hypot2(pairDx, pairDy);
      const centerLength = this.centerline.length();
      if (this.degenerateAtCreation || pairLength < MIN_ORIENTATION_LENGTH || centerLength < MIN_ORIENTATION_LENGTH) return [0, 0];
      const centerDx = this.centerline.dx() / centerLength;
      const centerDy = this.centerline.dy() / centerLength;
      const midpoint = { x: (this.p1.x + this.p2.x) / 2, y: (this.p1.y + this.p2.y) / 2 };
      return [
        (pairDx * centerDx + pairDy * centerDy) / pairLength,
        signedPointDirectedLineDistance(midpoint, this.centerline),
      ];
    }
  }

  class ArcEndpointOnLineConstraint extends Constraint {
    constructor(arc, endpoint, line) {
      super(`円弧端点-線一致 ${arc.id}.${endpoint}-${line.id}`, 1);
      this.arc = arc;
      this.endpoint = endpoint;
      this.line = line;
    }

    rawError() {
      return signedPointLineDistance(arcEndpointPoint(this.arc, this.endpoint), this.line);
    }
  }

  class ArcEndpointFixedConstraint extends Constraint {
    constructor(arc, endpoint, x, y) {
      super(`Arc endpoint fixed ${arc.id}.${endpoint}`, 1);
      this.arc = arc;
      this.endpoint = endpoint;
      this.x = x;
      this.y = y;
    }

    rawError() {
      const p = arcEndpointPoint(this.arc, this.endpoint);
      return [p.x - this.x, p.y - this.y];
    }
  }

  class GeometryFixedConstraint extends Constraint {
    constructor(geometry, values = null) {
      super(`図形固定 ${geometry.id}`, 1);
      this.geometry = geometry;
      this.kind = geometry instanceof Arc ? "arc" : geometry instanceof Circle ? "circle" : "point";
      const center = this.kind === "point" ? geometry : geometry.center;
      this.x = values ? values.x : center.x;
      this.y = values ? values.y : center.y;
      if (this.kind !== "point") this.radius = values ? values.radius : geometry.radius();
      if (this.kind === "arc") {
        this.startAngle = values ? values.startAngle : geometry.startAngle;
        this.endAngle = values ? values.endAngle : geometry.endAngle;
      }
    }

    rawError() {
      const center = this.kind === "point" ? this.geometry : this.geometry.center;
      const error = [center.x - this.x, center.y - this.y];
      if (this.kind !== "point") error.push(this.geometry.radius() - this.radius);
      if (this.kind === "arc") {
        error.push(normalizeAngleSigned(this.geometry.startAngle - this.startAngle) * this.radius);
        error.push(normalizeAngleSigned(this.geometry.endAngle - this.endAngle) * this.radius);
      }
      return error;
    }
  }

  class LineFixedConstraint extends Constraint {
    constructor(line, p1x = line.p1.x, p1y = line.p1.y, p2x = line.p2.x, p2y = line.p2.y) {
      super(`線固定 ${line.id}`, 1);
      this.line = line;
      this.p1x = p1x;
      this.p1y = p1y;
      this.p2x = p2x;
      this.p2y = p2y;
    }

    rawError() {
      return [this.line.p1.x - this.p1x, this.line.p1.y - this.p1y, this.line.p2.x - this.p2x, this.line.p2.y - this.p2y];
    }
  }

  class HorizontalConstraint extends Constraint {
    constructor(line) {
      super(`水平 ${line.id}`, 1);
      this.line = line;
      this.degenerateAtCreation = line.length() < MIN_ORIENTATION_LENGTH;
    }

    rawError() {
      if (this.degenerateAtCreation || this.line.length() < MIN_ORIENTATION_LENGTH) return 0;
      return this.line.p2.y - this.line.p1.y;
    }
  }

  class VerticalConstraint extends Constraint {
    constructor(line) {
      super(`垂直 ${line.id}`, 1);
      this.line = line;
      this.degenerateAtCreation = line.length() < MIN_ORIENTATION_LENGTH;
    }

    rawError() {
      if (this.degenerateAtCreation || this.line.length() < MIN_ORIENTATION_LENGTH) return 0;
      return this.line.p2.x - this.line.p1.x;
    }
  }

  class ParallelConstraint extends Constraint {
    constructor(l1, l2) {
      super(`平行 ${l1.id}-${l2.id}`, 10);
      this.line1 = l1;
      this.line2 = l2;
      this.degenerateAtCreation = l1.length() < MIN_ORIENTATION_LENGTH || l2.length() < MIN_ORIENTATION_LENGTH;
    }

    rawError() {
      const ax = this.line1.dx();
      const ay = this.line1.dy();
      const bx = this.line2.dx();
      const by = this.line2.dy();
      const la = hypot2(ax, ay);
      const lb = hypot2(bx, by);
      if (this.degenerateAtCreation || la < MIN_ORIENTATION_LENGTH || lb < MIN_ORIENTATION_LENGTH) return 0;
      return (ax * by - ay * bx) / (la * lb);
    }
  }

  class PerpendicularConstraint extends Constraint {
    constructor(l1, l2) {
      super(`垂直 ${l1.id}-${l2.id}`, 10);
      this.line1 = l1;
      this.line2 = l2;
      this.degenerateAtCreation = l1.length() < MIN_ORIENTATION_LENGTH || l2.length() < MIN_ORIENTATION_LENGTH;
    }

    rawError() {
      const ax = this.line1.dx();
      const ay = this.line1.dy();
      const bx = this.line2.dx();
      const by = this.line2.dy();
      const la = hypot2(ax, ay);
      const lb = hypot2(bx, by);
      if (this.degenerateAtCreation || la < MIN_ORIENTATION_LENGTH || lb < MIN_ORIENTATION_LENGTH) return 0;
      return (ax * bx + ay * by) / (la * lb);
    }
  }

  class CollinearConstraint extends Constraint {
    constructor(l1, l2) {
      super(`同一直線 ${l1.id}-${l2.id}`, 10);
      this.line1 = l1;
      this.line2 = l2;
      this.degenerateAtCreation = l1.length() < MIN_ORIENTATION_LENGTH || l2.length() < MIN_ORIENTATION_LENGTH;
    }

    rawError() {
      const ax = this.line1.dx();
      const ay = this.line1.dy();
      const bx = this.line2.dx();
      const by = this.line2.dy();
      const la = hypot2(ax, ay);
      const lb = hypot2(bx, by);
      if (this.degenerateAtCreation || la < MIN_ORIENTATION_LENGTH || lb < MIN_ORIENTATION_LENGTH) return [0, 0];
      return [(ax * by - ay * bx) / (la * lb), signedPointLineDistance(this.line2.p1, this.line1) / Math.max(la, 1)];
    }
  }

  class EqualLengthConstraint extends Constraint {
    constructor(line1, line2) {
      super(`等寸 ${line1.id}-${line2.id}`, 1);
      this.line1 = line1;
      this.line2 = line2;
    }

    rawError() {
      return this.line1.length() - this.line2.length();
    }
  }

  class RadiusConstraint extends Constraint {
    constructor(primitive, target) {
      super(`半径 ${primitive.id} = ${target}`, 1);
      this.primitive = primitive;
      this.target = target;
    }

    rawError() {
      return this.primitive.radius() - this.target;
    }
  }

  class DiameterConstraint extends Constraint {
    constructor(primitive, target) {
      super(`直径 ${primitive.id} = ${target}`, 1);
      this.primitive = primitive;
      this.target = target;
    }

    rawError() {
      return this.primitive.radius() * 2 - this.target;
    }
  }

  class ConcentricConstraint extends Constraint {
    constructor(a, b) {
      super(`同心 ${a.id}-${b.id}`, 1);
      this.a = a;
      this.b = b;
    }

    rawError() {
      const a = centerOf(this.a);
      const b = centerOf(this.b);
      return [a.x - b.x, a.y - b.y];
    }
  }

  class EqualRadiusConstraint extends Constraint {
    constructor(a, b) {
      super(`等寸 ${a.id}-${b.id}`, 1);
      this.a = a;
      this.b = b;
    }

    rawError() {
      return radiusOf(this.a) - radiusOf(this.b);
    }
  }

  class PointOnCircleConstraint extends Constraint {
    constructor(point, primitive) {
      super(`点-円周一致 ${point.id}-${primitive.id}`, 1);
      this.point = point;
      this.primitive = primitive;
    }

    rawError() {
      const c = this.primitive.center;
      return hypot2(this.point.x - c.x, this.point.y - c.y) - this.primitive.radius();
    }
  }

  class ArcEndpointOnCircleConstraint extends Constraint {
    constructor(arc, endpoint, primitive) {
      super(`円弧端点-円周一致 ${arc.id}.${endpoint}-${primitive.id}`, 1);
      this.arc = arc;
      this.endpoint = endpoint;
      this.primitive = primitive;
    }

    rawError() {
      const p = arcEndpointPoint(this.arc, this.endpoint);
      const c = this.primitive.center;
      return hypot2(p.x - c.x, p.y - c.y) - this.primitive.radius();
    }
  }

  class LineCircleTangentConstraint extends Constraint {
    constructor(line, primitive, sign = null) {
      super(`接線 ${line.id}-${primitive.id}`, 1);
      this.line = line;
      this.primitive = primitive;
      const current = signedPointLineDistance(primitive.center, line);
      this.sign = sign || (current < 0 ? -1 : 1);
    }

    rawError() {
      return signedPointLineDistance(this.primitive.center, this.line) * this.sign - this.primitive.radius();
    }
  }

  class CircleCircleTangentConstraint extends Constraint {
    constructor(a, b, mode = null) {
      const currentDistance = hypot2(b.center.x - a.center.x, b.center.y - a.center.y);
      const externalError = Math.abs(currentDistance - (a.radius() + b.radius()));
      const internalError = Math.abs(currentDistance - Math.abs(a.radius() - b.radius()));
      const selectedMode = mode || (internalError < externalError ? "internal" : "external");
      super(`接線 ${a.id}-${b.id}`, 1);
      this.a = a;
      this.b = b;
      this.mode = selectedMode;
    }

    rawError() {
      const distance = hypot2(this.b.center.x - this.a.center.x, this.b.center.y - this.a.center.y);
      const target = this.mode === "internal" ? Math.abs(this.a.radius() - this.b.radius()) : this.a.radius() + this.b.radius();
      return distance - target;
    }
  }

  class DragConstraint extends Constraint {
    constructor(point, x, y) {
      super(`ドラッグ ${point.id}`, 0.005);
      this.point = point;
      this.targetX = x;
      this.targetY = y;
    }

    rawError() {
      return [this.point.x - this.targetX, this.point.y - this.targetY];
    }
  }

  class ParameterDragConstraint extends Constraint {
    constructor(object, prop, target, min = null) {
      super(`ドラッグ ${prop}`, 0.005);
      this.object = object;
      this.prop = prop;
      this.target = target;
      this.min = min;
    }

    rawError() {
      const target = Number.isFinite(this.min) ? Math.max(this.min, this.target) : this.target;
      return this.object[this.prop] - target;
    }
  }

  class PointHorizontalConstraint extends Constraint {
    constructor(p1, p2) {
      super(`点水平 ${p1.id}-${p2.id}`, 1);
      this.p1 = p1;
      this.p2 = p2;
    }

    rawError() {
      return this.p2.y - this.p1.y;
    }
  }

  class PointVerticalConstraint extends Constraint {
    constructor(p1, p2) {
      super(`点垂直 ${p1.id}-${p2.id}`, 1);
      this.p1 = p1;
      this.p2 = p2;
    }

    rawError() {
      return this.p2.x - this.p1.x;
    }
  }

  class ArcEndpointHorizontalConstraint extends Constraint {
    constructor(a, endpointA, b, endpointB) {
      super(`円弧端点水平 ${a.id}.${endpointA}-${b.id}.${endpointB}`, 1);
      this.a = a;
      this.endpointA = endpointA === "end" ? "end" : "start";
      this.b = b;
      this.endpointB = endpointB === "end" ? "end" : "start";
    }

    rawError() {
      const a = arcEndpointPoint(this.a, this.endpointA);
      const b = arcEndpointPoint(this.b, this.endpointB);
      return b.y - a.y;
    }
  }

  class ArcEndpointVerticalConstraint extends Constraint {
    constructor(a, endpointA, b, endpointB) {
      super(`円弧端点垂直 ${a.id}.${endpointA}-${b.id}.${endpointB}`, 1);
      this.a = a;
      this.endpointA = endpointA === "end" ? "end" : "start";
      this.b = b;
      this.endpointB = endpointB === "end" ? "end" : "start";
    }

    rawError() {
      const a = arcEndpointPoint(this.a, this.endpointA);
      const b = arcEndpointPoint(this.b, this.endpointB);
      return b.x - a.x;
    }
  }

  class SymmetryConstraint extends Constraint {
    constructor(p1, p2, axis) {
      super(`対称 ${p1.id}-${p2.id} / ${axis.id}`, 1);
      this.p1 = p1;
      this.p2 = p2;
      this.axis = axis;
      this.degenerateAtCreation = axis.length() < MIN_ORIENTATION_LENGTH;
    }

    rawError() {
      let dx = this.axis.dx();
      let dy = this.axis.dy();
      if (this.axis.orientationHint === "horizontal") {
        dx = 1;
        dy = 0;
      } else if (this.axis.orientationHint === "vertical") {
        dx = 0;
        dy = 1;
      }
      const length = hypot2(dx, dy);
      if (this.degenerateAtCreation || length < MIN_ORIENTATION_LENGTH) return [0, 0];
      const ux = dx / length;
      const uy = dy / length;
      const midpoint = {
        x: (this.p1.x + this.p2.x) / 2,
        y: (this.p1.y + this.p2.y) / 2,
      };
      return [
        (this.p2.x - this.p1.x) * ux + (this.p2.y - this.p1.y) * uy,
        signedPointLineDistance(midpoint, this.axis) * 2,
      ];
    }
  }

  function pointPairSymmetryError(p1, p2, axis, degenerateAtCreation) {
    let dx = axis.dx();
    let dy = axis.dy();
    if (axis.orientationHint === "horizontal") {
      dx = 1;
      dy = 0;
    } else if (axis.orientationHint === "vertical") {
      dx = 0;
      dy = 1;
    }
    const length = hypot2(dx, dy);
    if (degenerateAtCreation || length < MIN_ORIENTATION_LENGTH) return [0, 0];
    const ux = dx / length;
    const uy = dy / length;
    const midpoint = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    return [
      (p2.x - p1.x) * ux + (p2.y - p1.y) * uy,
      signedPointLineDistance(midpoint, axis) * 2,
    ];
  }

  class LineSymmetryConstraint extends Constraint {
    constructor(line1, line2, axis, reversed = null) {
      super(`線対称 ${line1.id}-${line2.id} / ${axis.id}`, 1);
      this.line1 = line1;
      this.line2 = line2;
      this.axis = axis;
      this.degenerateAtCreation = axis.length() < MIN_ORIENTATION_LENGTH || line1.length() < MIN_ORIENTATION_LENGTH || line2.length() < MIN_ORIENTATION_LENGTH;
      if (typeof reversed === "boolean") {
        this.reversed = reversed;
      } else {
        const reflectedP1 = reflectedPointAcrossLine(line1.p1, axis);
        const reflectedP2 = reflectedPointAcrossLine(line1.p2, axis);
        const direct = (reflectedP1.x - line2.p1.x) ** 2 + (reflectedP1.y - line2.p1.y) ** 2
          + (reflectedP2.x - line2.p2.x) ** 2 + (reflectedP2.y - line2.p2.y) ** 2;
        const reverse = (reflectedP1.x - line2.p2.x) ** 2 + (reflectedP1.y - line2.p2.y) ** 2
          + (reflectedP2.x - line2.p1.x) ** 2 + (reflectedP2.y - line2.p1.y) ** 2;
        this.reversed = reverse < direct;
      }
    }

    rawError() {
      const length1 = this.line1.length();
      const length2 = this.line2.length();
      if (this.degenerateAtCreation || this.axis.length() < MIN_ORIENTATION_LENGTH || length1 < MIN_ORIENTATION_LENGTH || length2 < MIN_ORIENTATION_LENGTH) return [0, 0];
      // Reflect local displacement vectors. Subtracting reflected world
      // coordinates amplifies roundoff and invents rank in redundant symmetry.
      const axisLength = this.axis.length();
      const nx = -this.axis.dy() / axisLength, ny = this.axis.dx() / axisLength;
      const ux = this.line1.dx() / length1, uy = this.line1.dy() / length1;
      const normalDirection = ux * nx + uy * ny;
      const reflectedDirection = { x: ux - 2 * normalDirection * nx, y: uy - 2 * normalDirection * ny };
      const line2Direction = { x: this.line2.dx() / length2, y: this.line2.dy() / length2 };
      const normalPosition = (this.line1.p1.x - this.axis.p1.x) * nx + (this.line1.p1.y - this.axis.p1.y) * ny;
      const fromReflectedSupport = {
        x: this.line2.p1.x - this.line1.p1.x + 2 * normalPosition * nx,
        y: this.line2.p1.y - this.line1.p1.y + 2 * normalPosition * ny,
      };
      return [
        fromReflectedSupport.x * reflectedDirection.y - fromReflectedSupport.y * reflectedDirection.x,
        reflectedDirection.x * line2Direction.y - reflectedDirection.y * line2Direction.x,
      ];
    }
  }

  class Spline {
    constructor(id, fitPoints, closed = false, construction = false) {
      this.id = id;
      this.fitPoints = Array.isArray(fitPoints) ? fitPoints : [];
      this.closed = Boolean(closed);
      this.construction = Boolean(construction);
      this.degree = 3;
      this.definitionMode = "fit";
      this.endCondition = "natural";
      this._curveCacheKey = "";
      this._curveCache = null;
    }

    curve() {
      const cacheKey = `${this.closed ? 1 : 0}|${this.fitPoints.map((point) => `${point.x},${point.y}`).join("|")}`;
      if (this._curveCache && this._curveCacheKey === cacheKey) return this._curveCache;
      this._curveCacheKey = cacheKey;
      this._curveCache = window.SplineGeometry?.build(this.fitPoints, { closed: this.closed }) || { valid: false, spans: [] };
      return this._curveCache;
    }

    startPoint() {
      return this.fitPoints[0] || null;
    }

    endPoint() {
      return this.closed ? this.fitPoints[0] || null : this.fitPoints[this.fitPoints.length - 1] || null;
    }
  }

  function orientedGeometryEndpoint(item, reversed, endpoint) {
    const useStart = endpoint === "start";
    if (item instanceof Line) {
      if (useStart) return reversed ? item.p2 : item.p1;
      return reversed ? item.p1 : item.p2;
    }
    return arcEndpointPoint(item, reversed === useStart ? "end" : "start");
  }

  function orientedGeometryLeftNormal(item, reversed, endpoint = "start") {
    if (item instanceof Line) {
      const start = orientedGeometryEndpoint(item, reversed, "start");
      const end = orientedGeometryEndpoint(item, reversed, "end");
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = hypot2(dx, dy);
      if (length < MIN_ORIENTATION_LENGTH) return { x: 0, y: 1 };
      return { x: -dy / length, y: dx / length };
    }
    const point = orientedGeometryEndpoint(item, reversed, endpoint);
    const radius = Math.max(MIN_ORIENTATION_LENGTH, item.radius());
    const radial = { x: (point.x - item.center.x) / radius, y: (point.y - item.center.y) / radius };
    const sweep = (item.endAngle - item.startAngle) * (reversed ? -1 : 1);
    const sweepSign = sweep < 0 ? -1 : 1;
    return { x: -radial.x * sweepSign, y: -radial.y * sweepSign };
  }

  class OffsetChainConstraint extends Constraint {
    constructor(sources, offsets, target, side = 1, sourceReversed = [], closed = false, dimensionSegmentIndex = 0) {
      super(`チェーンオフセット寸法 ${sources?.map((item) => item?.id).filter(Boolean).join("-") || "?"} = ${target}`, 1);
      this.sources = Array.isArray(sources) ? sources : [];
      this.offsets = Array.isArray(offsets) ? offsets : [];
      this.target = target;
      this.side = Number(side) < 0 ? -1 : 1;
      this.sourceReversed = this.sources.map((_, index) => Boolean(sourceReversed[index]));
      this.closed = Boolean(closed);
      this.joinType = "miter";
      this.dimensionSegmentIndex = Math.max(0, Math.min(this.sources.length - 1, Number(dimensionSegmentIndex) || 0));
    }

    rawError() {
      const errors = [];
      if (this.sources.length === 0 || this.sources.length !== this.offsets.length) return [1e6];
      const orientationScale = Math.max(10, Math.abs(Number(this.target)) || 0);
      for (let index = 0; index < this.sources.length; index++) {
        const source = this.sources[index];
        const offset = this.offsets[index];
        const reversed = this.sourceReversed[index];
        if (source instanceof Line && offset instanceof Line) {
          const sourceStart = orientedGeometryEndpoint(source, reversed, "start");
          const sourceEnd = orientedGeometryEndpoint(source, reversed, "end");
          const sourceLength = hypot2(sourceEnd.x - sourceStart.x, sourceEnd.y - sourceStart.y);
          const offsetLength = offset.length();
          if (sourceLength < MIN_ORIENTATION_LENGTH || offsetLength < MIN_ORIENTATION_LENGTH) {
            errors.push(1e6);
            continue;
          }
          const stx = (sourceEnd.x - sourceStart.x) / sourceLength;
          const sty = (sourceEnd.y - sourceStart.y) / sourceLength;
          const otx = offset.dx() / offsetLength;
          const oty = offset.dy() / offsetLength;
          const normal = { x: -sty, y: stx };
          errors.push((otx - stx) * orientationScale, (oty - sty) * orientationScale);
          errors.push((offset.p1.x - sourceStart.x) * normal.x + (offset.p1.y - sourceStart.y) * normal.y - this.side * this.target);
        } else if (source instanceof Arc && offset instanceof Arc) {
          const sweep = (source.endAngle - source.startAngle) * (reversed ? -1 : 1);
          const sweepSign = sweep < 0 ? -1 : 1;
          const expectedRadiusDelta = -sweepSign * this.side * this.target;
          errors.push(
            offset.center.x - source.center.x,
            offset.center.y - source.center.y,
            offset.radius() - source.radius() - expectedRadiusDelta,
          );
        } else {
          errors.push(1e6);
        }
      }

      const joinCount = this.closed ? this.offsets.length : this.offsets.length - 1;
      for (let index = 0; index < joinCount; index++) {
        const next = (index + 1) % this.offsets.length;
        const end = orientedGeometryEndpoint(this.offsets[index], false, "end");
        const start = orientedGeometryEndpoint(this.offsets[next], false, "start");
        errors.push(end.x - start.x, end.y - start.y);
      }

      return errors;
    }
  }

  class ArcSymmetryConstraint extends Constraint {
    constructor(arc1, arc2, axis) {
      super(`円弧対称 ${arc1.id}-${arc2.id} / ${axis.id}`, 1);
      this.arc1 = arc1;
      this.arc2 = arc2;
      this.axis = axis;
      this.degenerateAtCreation = axis.length() < MIN_ORIENTATION_LENGTH;
    }

    rawError() {
      if (this.degenerateAtCreation) return [0, 0, 0];
      return [
        ...pointPairSymmetryError(this.arc1.center, this.arc2.center, this.axis, this.degenerateAtCreation),
        this.arc1.radius() - this.arc2.radius(),
      ];
    }
  }

  class ArcEndpointDragConstraint extends Constraint {
    constructor(arc, endpoint, x, y) {
      super(`ドラッグ ${arc.id}.${endpoint}`, 0.005);
      this.arc = arc;
      this.endpoint = endpoint;
      this.targetX = x;
      this.targetY = y;
    }

    rawError() {
      const p = arcEndpointPoint(this.arc, this.endpoint);
      return [p.x - this.targetX, p.y - this.targetY];
    }
  }

  // Express the fit points in the frame from the first point to its farthest
  // peer. One length and two signed coordinates per remaining point leave
  // exactly the two translations and rotation free, even for collinear points.
  class SplineShapeLockConstraint extends Constraint {
    static find(scope, spline) {
      return scope.constraints.find(c => c instanceof SplineShapeLockConstraint && c.spline === spline && c.enabled);
    }

    constructor(spline) {
      super(`スプライン形状ロック ${spline.id}`);
      this.spline = spline;
      const points = spline.fitPoints;
      const origin = points[0];
      this.length = 0;
      for (let i = 1; i < points.length; i++) {
        const length = Math.hypot(points[i].x - origin.x, points[i].y - origin.y);
        if (length > this.length) {
          this.length = length;
          this.axisIndex = i;
        }
      }
      if (points.length < 3 || !(this.length > 0)) throw new Error("Invalid spline shape lock");
      const dx = points[this.axisIndex].x - origin.x;
      const dy = points[this.axisIndex].y - origin.y;
      this.local = points.map(point => {
        const x = point.x - origin.x, y = point.y - origin.y;
        return { u: (dx * x + dy * y) / this.length ** 2, v: (dx * y - dy * x) / this.length ** 2 };
      });
    }

    rawError() {
      const points = this.spline.fitPoints;
      const origin = points[0];
      const dx = points[this.axisIndex].x - origin.x;
      const dy = points[this.axisIndex].y - origin.y;
      const errors = [Math.hypot(dx, dy) - this.length];
      for (let i = 1; i < points.length; i++) {
        if (i === this.axisIndex) continue;
        const { u, v } = this.local[i];
        errors.push(points[i].x - origin.x - (dx * u - dy * v),
          points[i].y - origin.y - (dy * u + dx * v));
      }
      return errors;
    }
  }

  class PointOnSplineConstraint extends Constraint {
    constructor(point, spline, parameter = 0) {
      super(`点-スプライン一致 ${point.id}-${spline.id}`, 1);
      this.point = point;
      this.spline = spline;
      this.parameter = Math.max(0, Math.min(1, Number(parameter) || 0));
    }

    rawError() {
      const target = window.SplineGeometry?.evaluate(this.spline.curve(), this.parameter);
      return target ? [this.point.x - target.x, this.point.y - target.y] : [1e6, 1e6];
    }
  }

  class SplineLineTangentConstraint extends Constraint {
    constructor(spline, endpoint, line) {
      super(`スプライン-線接線 ${spline.id}.${endpoint}-${line.id}`, 1);
      this.spline = spline;
      this.endpoint = endpoint === "end" ? "end" : "start";
      this.line = line;
    }

    rawError() {
      const curve = this.spline.curve();
      const tangent = window.SplineGeometry?.derivative(curve, this.endpoint === "end" ? 1 : 0);
      const lineLength = this.line.length();
      const tangentLength = tangent ? hypot2(tangent.x, tangent.y) : 0;
      if (lineLength < MIN_ORIENTATION_LENGTH || tangentLength < MIN_ORIENTATION_LENGTH) return [1e6];
      return [(tangent.x * this.line.dy() - tangent.y * this.line.dx()) / (tangentLength * lineLength)];
    }
  }

  class SplineSplineTangentConstraint extends Constraint {
    constructor(a, endpointA, b, endpointB) {
      super(`スプライン接線 ${a.id}.${endpointA}-${b.id}.${endpointB}`, 1);
      this.a = a;
      this.endpointA = endpointA === "end" ? "end" : "start";
      this.b = b;
      this.endpointB = endpointB === "end" ? "end" : "start";
    }

    rawError() {
      const first = window.SplineGeometry?.derivative(this.a.curve(), this.endpointA === "end" ? 1 : 0);
      const second = window.SplineGeometry?.derivative(this.b.curve(), this.endpointB === "end" ? 1 : 0);
      const firstLength = first ? hypot2(first.x, first.y) : 0;
      const secondLength = second ? hypot2(second.x, second.y) : 0;
      if (firstLength < MIN_ORIENTATION_LENGTH || secondLength < MIN_ORIENTATION_LENGTH) return [1e6];
      return [(first.x * second.y - first.y * second.x) / (firstLength * secondLength)];
    }
  }

  class LinearAlgebra {
    static getColumn(A, c) {
      return A.map((r) => r[c]);
    }

    static modifiedGramSchmidtQR(A) {
      const m = A.length;
      const n = A[0].length;
      const Q = Array.from({ length: m }, () => Array(n).fill(0));
      const R = Array.from({ length: n }, () => Array(n).fill(0));
      const V = Array.from({ length: n }, (_, j) => LinearAlgebra.getColumn(A, j));

      for (let i = 0; i < n; i++) {
        R[i][i] = vectorNorm(V[i]);
        if (R[i][i] > 1e-14) {
          for (let r = 0; r < m; r++) Q[r][i] = V[i][r] / R[i][i];
        }
        const qi = LinearAlgebra.getColumn(Q, i);
        for (let j = i + 1; j < n; j++) {
          R[i][j] = dot(qi, V[j]);
          for (let r = 0; r < m; r++) V[j][r] -= R[i][j] * qi[r];
        }
      }

      return { Q, R };
    }

    static multiplyTransposeVector(Q, b) {
      const m = Q.length;
      const n = Q[0].length;
      const y = Array(n).fill(0);
      for (let c = 0; c < n; c++) {
        for (let r = 0; r < m; r++) y[c] += Q[r][c] * b[r];
      }
      return y;
    }

    static backSubstitution(R, y) {
      const n = R.length;
      const x = Array(n).fill(0);
      for (let i = n - 1; i >= 0; i--) {
        let s = y[i];
        for (let j = i + 1; j < n; j++) s -= R[i][j] * x[j];
        x[i] = Math.abs(R[i][i]) < 1e-14 ? 0 : s / R[i][i];
      }
      return x;
    }

    static solveLeastSquaresQR(A, b) {
      const { Q, R } = LinearAlgebra.modifiedGramSchmidtQR(A);
      const y = LinearAlgebra.multiplyTransposeVector(Q, b);
      return LinearAlgebra.backSubstitution(R, y);
    }

    static solveDampedLeastSquares(J, errors, lambda) {
      const n = J[0].length;
      const matrix = Array.from({ length: n }, () => new Float64Array(n));
      const rhs = new Float64Array(n);
      for (let i = 0; i < n; i++) matrix[i][i] = lambda;
      for (let r = 0; r < J.length; r++) {
        const row = J[r];
        const columns = [];
        for (let i = 0; i < n; i++) if (row[i] !== 0) columns.push(i);
        for (let a = 0; a < columns.length; a++) {
          const i = columns[a];
          rhs[i] -= row[i] * errors[r];
          for (let b = 0; b <= a; b++) {
            const j = columns[b];
            matrix[i][j] += row[i] * row[j];
          }
        }
      }
      const diagonal = matrix.map((row, index) => row[index]);
      // Cholesky fill cannot precede a row's first nonzero input column.
      // Keep the remaining products in their original order; invalid input
      // retains the dense path so zero times nonfinite values is not skipped.
      const firstColumns = Array(n).fill(0);
      let finiteMatrix = true;
      for (let i = 0; i < n; i++) {
        let first = i;
        for (let j = 0; j <= i; j++) {
          const value = matrix[i][j];
          if (!Number.isFinite(value)) finiteMatrix = false;
          if (value !== 0 && first === i) first = j;
        }
        firstColumns[i] = first;
      }
      if (!finiteMatrix) firstColumns.fill(0);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j <= i; j++) {
          let value = matrix[i][j];
          for (let k = Math.max(firstColumns[i], firstColumns[j]); k < j; k++) value -= matrix[i][k] * matrix[j][k];
          if (i === j) {
            // Squaring an ill-conditioned Jacobian may lose positive
            // definiteness. In that case retain the QR path below.
            if (!(value > diagonal[i] * 1e-12)) return null;
            matrix[i][j] = Math.sqrt(value);
          } else matrix[i][j] = value / matrix[j][j];
        }
      }
      const solution = Array(n).fill(0);
      for (let i = 0; i < n; i++) {
        let value = rhs[i];
        for (let j = 0; j < i; j++) value -= matrix[i][j] * solution[j];
        solution[i] = value / matrix[i][i];
      }
      for (let i = n - 1; i >= 0; i--) {
        let value = solution[i];
        for (let j = i + 1; j < n; j++) value -= matrix[j][i] * solution[j];
        solution[i] = value / matrix[i][i];
      }
      return solution.every(Number.isFinite) ? solution : null;
    }

    static reducedRowEchelon(A, tolerance = 1e-9) {
      const rows = A.map((row) => {
        const scale = Math.max(1, Math.hypot(...row));
        return row.map((value) => value / scale);
      });
      const m = rows.length;
      const n = rows[0]?.length || 0;
      const order = Array.from({ length: n }, (_, index) => index);
      let rank = 0;
      for (let r = 0; r < m && r < n; r++) {
        let pivotRow = -1, pivotCol = -1, largest = tolerance;
        for (let i = r; i < m; i++) {
          const row = rows[i];
          for (let j = r; j < n; j++) {
            const magnitude = Math.abs(row[j]);
            if (magnitude > largest) {
              largest = magnitude; pivotRow = i; pivotCol = j;
            }
          }
        }
        if (pivotRow < 0) break;
        [rows[r], rows[pivotRow]] = [rows[pivotRow], rows[r]];
        [order[r], order[pivotCol]] = [order[pivotCol], order[r]];
        for (let i = 0; i < m; i++) [rows[i][r], rows[i][pivotCol]] = [rows[i][pivotCol], rows[i][r]];
        const pivot = rows[r];
        const value = pivot[r];
        for (let j = r; j < n; j++) pivot[j] /= value;
        for (let i = 0; i < m; i++) {
          if (i === r) continue;
          const row = rows[i];
          const factor = row[r];
          for (let j = r + 1; j < n; j++) row[j] -= factor * pivot[j];
          row[r] = 0;
        }
        rank++;
      }
      const restored = rows.map((row) => {
        const result = Array(n);
        for (let j = 0; j < n; j++) result[order[j]] = row[j];
        return result;
      });
      return { rows: restored, pivotCols: order.slice(0, rank), rank };
    }

    static nullspaceActivity(A, tolerance = 1e-9, activityTolerance = 1e-7) {
      const n = A[0]?.length || 0;
      if (n === 0) return { active: [], rank: 0, freeColumns: [], basis: [] };
      if (A.length === 0) {
        const basis = Array.from({ length: n }, (_, i) => {
          const vector = Array(n).fill(0);
          vector[i] = 1;
          return vector;
        });
        return { active: Array(n).fill(true), rank: 0, freeColumns: Array.from({ length: n }, (_, i) => i), basis };
      }
      const { rows, pivotCols, rank } = LinearAlgebra.reducedRowEchelon(A, tolerance);
      const pivotSet = new Set(pivotCols);
      const freeColumns = [];
      const active = Array(n).fill(false);
      const basis = [];
      for (let c = 0; c < n; c++) {
        if (!pivotSet.has(c)) {
          freeColumns.push(c);
          active[c] = true;
        }
      }
      for (const freeCol of freeColumns) {
        const vector = Array(n).fill(0);
        vector[freeCol] = 1;
        for (let r = 0; r < pivotCols.length; r++) {
          vector[pivotCols[r]] = -rows[r][freeCol];
          if (Math.abs(rows[r][freeCol]) > activityTolerance) active[pivotCols[r]] = true;
        }
        basis.push(vector);
      }
      const stableBasis = LinearAlgebra.orthonormalizeVectors(basis);
      const stableActive = Array.from({ length: n }, (_, index) =>
        vectorNorm(stableBasis.map((basisVector) => basisVector[index])) > activityTolerance,
      );
      return { active: stableActive, rank, freeColumns, basis: stableBasis };
    }

    static nullspaceBasis(A, tolerance = 1e-9) {
      const n = A[0]?.length || 0;
      if (n === 0) return [];
      if (A.length === 0) {
        return Array.from({ length: n }, (_, i) => {
          const v = Array(n).fill(0);
          v[i] = 1;
          return v;
        });
      }
      const { rows, pivotCols } = LinearAlgebra.reducedRowEchelon(A, tolerance);
      const pivotSet = new Set(pivotCols);
      const basis = [];
      for (let c = 0; c < n; c++) {
        if (pivotSet.has(c)) continue;
        const v = Array(n).fill(0);
        v[c] = 1;
        for (let r = 0; r < pivotCols.length; r++) v[pivotCols[r]] = -rows[r][c];
        basis.push(v);
      }
      return basis;
    }

    static orthonormalizeVectors(vectors, tolerance = 1e-10) {
      const result = [];
      for (const vector of vectors) {
        const candidate = [...vector];
        const originalNorm = vectorNorm(candidate);
        // Re-orthogonalize once; RREF-derived null-space vectors can have very
        // different scales and a single Gram-Schmidt pass loses accuracy.
        for (let pass = 0; pass < 2; pass++) {
          for (const basisVector of result) {
            const coefficient = dot(candidate, basisVector);
            for (let index = 0; index < candidate.length; index++) candidate[index] -= coefficient * basisVector[index];
          }
        }
        const norm = vectorNorm(candidate);
        if (norm <= tolerance * Math.max(1, originalNorm)) continue;
        result.push(candidate.map((value) => value / norm));
      }
      return result;
    }

    static projectOntoBasis(vector, basis, weights = null) {
      const projected = Array(vector.length).fill(0);
      if (basis.length === 0) return projected;
      const stableBasis = LinearAlgebra.orthonormalizeVectors(basis);
      if (stableBasis.length === 0) return projected;
      const weightAt = (index) => weights?.[index] ?? 1;
      const A = Array.from({ length: vector.length }, (_, r) => stableBasis.map((b) => b[r] * weightAt(r)));
      const weightedVector = vector.map((value, index) => value * weightAt(index));
      const coeffs = LinearAlgebra.solveLeastSquaresQR(A, weightedVector);
      for (let j = 0; j < stableBasis.length; j++) {
        for (let i = 0; i < projected.length; i++) projected[i] += stableBasis[j][i] * coeffs[j];
      }
      return projected;
    }
  }

  class ConstraintSolver {
    constructor(model) {
      this.model = model;
      this.diffStep = 1e-6;
      this.tolerance = 1e-7;
      this.maxIterations = 50;
      this.initialLambda = 1e-3;
      this.maxLambda = 1e10;
      this.maxStepNorm = 50;
      this.minLineLength = MIN_MODEL_LENGTH;
    }

    getVariables() {
      this.syncLineOrientationHints();
      const vs = [];
      for (const p of this.model.points) {
        if (!p.fixed) {
          vs.push({ object: p, prop: "x", label: `${p.id}.x` });
          vs.push({ object: p, prop: "y", label: `${p.id}.y` });
        }
      }
      for (const c of this.model.circles || []) {
        vs.push({ object: c, prop: "radiusValue", label: `${c.id}.r`, min: MIN_MODEL_LENGTH });
      }
      for (const a of this.model.arcs || []) {
        vs.push({ object: a, prop: "radiusValue", label: `${a.id}.r`, min: MIN_MODEL_LENGTH });
        vs.push({ object: a, prop: "startAngle", label: `${a.id}.startAngle` });
        vs.push({ object: a, prop: "endAngle", label: `${a.id}.endAngle` });
      }
      for (const instance of this.model.blockInstances || []) {
        if (instance.fixed) continue;
        vs.push({ object: instance, prop: "x", label: `${instance.id}.x` });
        vs.push({ object: instance, prop: "y", label: `${instance.id}.y` });
        if (!instance.rotationLocked) vs.push({ object: instance, prop: "rotation", label: `${instance.id}.rotation` });
      }
      for (const instance of this.model.geometryInstances || []) {
        if (!instance.placement) continue;
        vs.push(...window.PatternInstanceModel.variables(instance));
      }
      for (const constraint of this.model.constraints || []) {
        if (constraint instanceof PointOnSplineConstraint && constraint.enabled !== false) {
          vs.push({ object: constraint, prop: "parameter", label: `${constraint.point.id}-${constraint.spline.id}.t`, min: 0, max: 1 });
        }
      }
      return vs;
    }

    syncLineOrientationHints(extra = [], baseConstraints = this.model.constraints) {
      for (const line of this.model.lines || []) line.orientationHint = null;
      const hints = new Map();
      for (const c of [...baseConstraints, ...extra]) {
        if (!c.enabled) continue;
        if (c instanceof HorizontalConstraint) {
          const hint = hints.get(c.line);
          hints.set(c.line, hint && hint !== "horizontal" ? "conflict" : "horizontal");
        } else if (c instanceof VerticalConstraint) {
          const hint = hints.get(c.line);
          hints.set(c.line, hint && hint !== "vertical" ? "conflict" : "vertical");
        }
      }
      for (const [line, hint] of hints) line.orientationHint = hint === "conflict" ? null : hint;
    }

    getConstraints(extra = []) {
      this.syncLineOrientationHints(extra);
      return this.constraintsWithLineMinimums(this.model.constraints, extra, this.model.lines || []);
    }

    constraintsWithLineMinimums(constraints = [], extra = [], lines = []) {
      const lineMinimums = (lines || []).map((line) => new LineMinimumLengthConstraint(line, this.minLineLength));
      return this.regularizeContactTangencies([...constraints, ...lineMinimums, ...extra].filter((c) => c.enabled));
    }

    regularizeContactTangencies(constraints) {
      // At an explicitly shared contact, distance tangency is a squared-angle
      // equation. Its derivative vanishes at the solution and falsely locks
      // motion just off it. Use the equivalent contact direction instead.
      const parents = new Map();
      const endpoints = new Map();
      const root = (node) => {
        if (!parents.has(node)) parents.set(node, node);
        if (parents.get(node) !== node) parents.set(node, root(parents.get(node)));
        return parents.get(node);
      };
      const endpoint = (arc, end) => {
        if (!endpoints.has(arc)) endpoints.set(arc, { start: {}, end: {} });
        return endpoints.get(arc)[end];
      };
      const join = (a, b) => parents.set(root(a), root(b));
      for (const c of constraints) {
        if (c instanceof CoincidentConstraint) join(c.p1, c.p2);
        if (c instanceof ArcEndpointCoincidentConstraint) join(endpoint(c.arc, c.endpoint), c.point);
        if (c instanceof ArcEndpointArcEndpointCoincidentConstraint) join(endpoint(c.a, c.endpointA), endpoint(c.b, c.endpointB));
      }
      const onLines = new Map();
      const onLine = (line, point) => {
        if (!onLines.has(line)) onLines.set(line, new Set([root(line.p1), root(line.p2)]));
        onLines.get(line).add(root(point));
      };
      for (const c of constraints) {
        if (c instanceof PointOnLineConstraint) onLine(c.line, c.point);
        if (c instanceof ArcEndpointOnLineConstraint) onLine(c.line, endpoint(c.arc, c.endpoint));
      }
      return constraints.map((c) => {
        let error = null;
        let contactLine = null;
        if (c instanceof OffsetChainConstraint) {
          const joins = [];
          const count = c.closed ? c.sources.length : c.sources.length - 1;
          for (let i = 0; i < count; i++) {
            const next = (i + 1) % c.sources.length;
            const a = c.sources[i], b = c.sources[next];
            const endA = c.sourceReversed[i] ? "start" : "end";
            const endB = c.sourceReversed[next] ? "end" : "start";
            const contact = (item, end) => item instanceof Arc ? endpoint(item, end)
              : item instanceof Line ? item[end === "start" ? "p1" : "p2"] : null;
            const tangent = constraints.some((other) => other instanceof CircleCircleTangentConstraint
              ? ((other.a === a && other.b === b) || (other.a === b && other.b === a))
              : other instanceof LineCircleTangentConstraint
                && ((other.line === a && other.primitive === b) || (other.line === b && other.primitive === a)));
            if (!tangent || root(contact(a, endA)) !== root(contact(b, endB))) continue;
            if (a instanceof Arc && c.offsets[i] instanceof Arc) joins.push({ index: i, sourceEnd: endA, offsetEnd: "endAngle" });
            if (b instanceof Arc && c.offsets[next] instanceof Arc) joins.push({ index: next, sourceEnd: endB, offsetEnd: "startAngle" });
          }
          if (joins.length) error = () => {
            const errors = c.rawError();
            // Offset joins of explicitly tangent source geometry have a unique
            // contact. Position coincidence alone loses one derivative there.
            for (const { index, sourceEnd, offsetEnd } of joins) {
              errors.push(normalizeAngleSigned(c.offsets[index][offsetEnd]
                - c.sources[index][sourceEnd === "start" ? "startAngle" : "endAngle"]) * Math.max(1, c.offsets[index].radius()));
            }
            return errors;
          };
        } else if (c instanceof ArcEndpointOnCircleConstraint) {
          const tangent = constraints.find((other) => other instanceof CircleCircleTangentConstraint
            && ((other.a === c.arc && other.b === c.primitive) || (other.b === c.arc && other.a === c.primitive)));
          if (tangent && !(tangent.mode === "internal" && hypot2(c.primitive.center.x - c.arc.center.x, c.primitive.center.y - c.arc.center.y) < MIN_MODEL_LENGTH)) error = () => {
            const direction = Math.atan2(c.primitive.center.y - c.arc.center.y, c.primitive.center.x - c.arc.center.x);
            const flip = tangent.mode === "internal" && c.arc.radius() < c.primitive.radius() ? Math.PI : 0;
            return normalizeAngleSigned(c.arc[c.endpoint === "start" ? "startAngle" : "endAngle"] - direction - flip) * Math.max(1, c.arc.radius());
          };
        } else if (c instanceof PointOnCircleConstraint) {
          const tangent = constraints.find((other) => other instanceof LineCircleTangentConstraint && other.primitive === c.primitive
            && (onLines.get(other.line) || new Set([root(other.line.p1), root(other.line.p2)])).has(root(c.point)));
          if (tangent) contactLine = tangent.line;
          if (tangent) error = () => {
            const line = tangent.line;
            const angle = line.orientationHint === "horizontal" ? 0 : line.orientationHint === "vertical" ? Math.PI / 2 : Math.atan2(line.dy(), line.dx());
            return (c.point.x - c.primitive.center.x) * Math.cos(angle) + (c.point.y - c.primitive.center.y) * Math.sin(angle);
          };
        } else if (c instanceof LineCircleTangentConstraint && endpoints.has(c.primitive)) {
          const contacts = onLines.get(c.line) || new Set([root(c.line.p1), root(c.line.p2)]);
          const end = ["start", "end"].find((key) => contacts.has(root(endpoint(c.primitive, key))));
          if (end) error = () => {
            const direction = c.line.orientationHint === "horizontal" ? 0
              : c.line.orientationHint === "vertical" ? Math.PI / 2 : Math.atan2(c.line.dy(), c.line.dx());
            const angle = c.primitive[end === "start" ? "startAngle" : "endAngle"];
            return normalizeAngleSigned(angle - direction + c.sign * Math.PI / 2) * Math.max(1, c.primitive.radius());
          };
        } else if (c instanceof CircleCircleTangentConstraint && endpoints.has(c.a) && endpoints.has(c.b)) {
          for (const a of ["start", "end"]) for (const b of ["start", "end"]) {
            if (root(endpoint(c.a, a)) !== root(endpoint(c.b, b))) continue;
            error = () => normalizeAngleSigned(c.a[a === "start" ? "startAngle" : "endAngle"]
              - c.b[b === "start" ? "startAngle" : "endAngle"] - (c.mode === "external" ? Math.PI : 0))
              * Math.max(1, Math.min(c.a.radius(), c.b.radius()));
          }
        }
        if (!error) return c;
        const contact = new Constraint(c.name, c.weight);
        contact.rawError = error;
        contact.sourceConstraint = c;
        contact.contactLine = contactLine;
        return contact;
      });
    }

    computeErrorVector(extra = []) {
      return this.computeErrorVectorForConstraints(this.getConstraints(extra));
    }

    computeErrorVectorForConstraints(constraints) {
      const errors = [];
      for (const c of constraints) {
        const e = c.error();
        const vals = Array.isArray(e) ? e : [e];
        for (const v of vals) errors.push(v);
      }
      return errors;
    }

    computeJacobian(vars, baseErrors, extra = []) {
      return this.computeJacobianForConstraints(vars, baseErrors, this.getConstraints(extra));
    }

    computeJacobianForConstraints(vars, baseErrors, constraints) {
      const m = baseErrors.length;
      const n = vars.length;
      const J = Array.from({ length: m }, () => Array(n).fill(0));
      const knownTypes = new Set(Object.values(window.GeometrySolver));
      const ranges = [];
      let offset = 0;
      for (const constraint of constraints) {
        const value = constraint.error();
        const count = Array.isArray(value) ? value.length : 1;
        const source = constraint.sourceConstraint || constraint;
        const objects = new Set();
        let dynamic = !knownTypes.has(source.constructor) || source.constructor === Constraint;
        const visit = (object) => {
          if (!object || typeof object !== "object" || objects.has(object)) return;
          objects.add(object);
          // Block projections are rigid in the placement scope. Their live
          // getters depend on the outer instance, not on definition geometry
          // as solve variables. Do not traverse definition/appearance metadata.
          // Other dynamic views (including synchronized instances) retain the
          // conservative fallback below because their source can also move.
          if (object.blockProjection && object.blockInstance) {
            objects.add(object.blockInstance);
            return;
          }
          for (const descriptor of Object.values(Object.getOwnPropertyDescriptors(object))) {
            if (descriptor.get) dynamic = true;
            else visit(descriptor.value);
          }
        };
        visit(source);
        visit(constraint.contactLine);
        let featureLength = Infinity;
        for (const object of objects) {
          const length = object instanceof Line ? object.length()
            : object instanceof Circle || object instanceof Arc ? object.radius() : Infinity;
          if (length > MIN_ORIENTATION_LENGTH) featureLength = Math.min(featureLength, length);
        }
        ranges.push({ constraint, offset, count, objects, dynamic, featureLength });
        offset += count;
      }
      for (let j = 0; j < n; j++) {
        const v = vars[j];
        const affected = ranges.filter((range) => range.dynamic || range.objects.has(v.object));
        const affectedConstraints = affected.map((range) => range.constraint);
        const orig = v.object[v.prop];
        const angular = v.prop === "startAngle" || v.prop === "endAngle" || v.prop === "rotation";
        // The fourth-order angular difference uses a wider interval to avoid
        // cancellation in small tangent arcs without scaling with turn count.
        let h = angular ? Math.pow(this.diffStep, 2 / 3) : this.diffStep * Math.max(1, Math.abs(orig));
        if (!angular) {
          const featureLength = Math.min(...affected.map((range) => range.featureLength));
          // Coordinate magnitude is not a geometric scale: a tiny shoulder
          // far from the origin must not be crossed by a difference sample.
          h = Math.min(h, Math.max(Number.EPSILON * Math.max(1, Math.abs(orig)) * 16, featureLength * 1e-3));
        }
        v.object[v.prop] = Number.isFinite(v.min) ? Math.max(v.min, orig + h) : orig + h;
        if (Number.isFinite(v.max)) v.object[v.prop] = Math.min(v.max, v.object[v.prop]);
        const plusValue = v.object[v.prop];
        const plus = this.computeErrorVectorForConstraints(affectedConstraints);
        v.object[v.prop] = Number.isFinite(v.min) ? Math.max(v.min, orig - h) : orig - h;
        if (Number.isFinite(v.max)) v.object[v.prop] = Math.min(v.max, v.object[v.prop]);
        const minusValue = v.object[v.prop];
        const minus = this.computeErrorVectorForConstraints(affectedConstraints);
        let halfPlus = null, halfMinus = null, halfInterval = 0;
        if ((!Number.isFinite(v.min) || orig - h >= v.min) && (!Number.isFinite(v.max) || orig + h <= v.max)) {
          v.object[v.prop] = orig + h / 2;
          const halfPlusValue = v.object[v.prop];
          halfPlus = this.computeErrorVectorForConstraints(affectedConstraints);
          v.object[v.prop] = orig - h / 2;
          halfInterval = halfPlusValue - v.object[v.prop];
          halfMinus = this.computeErrorVectorForConstraints(affectedConstraints);
        }
        v.object[v.prop] = orig;
        const interval = plusValue - minusValue;
        let row = 0;
        for (const range of affected) for (let i = 0; i < range.count; i++, row++) {
          const derivative = interval === 0 ? 0 : (plus[row] - minus[row]) / interval;
          const ratio = interval / halfInterval;
          J[range.offset + i][j] = halfPlus && halfInterval > 0 && ratio > 1
            ? (ratio * ratio * (halfPlus[row] - halfMinus[row]) / halfInterval - derivative) / (ratio * ratio - 1)
            : derivative;
        }
      }
      return J;
    }

    buildAugmentedSystem(J, F, lambda) {
      const n = J[0].length;
      const A = [];
      const b = [];
      const s = Math.sqrt(lambda);

      for (let i = 0; i < J.length; i++) {
        A.push([...J[i]]);
        b.push(-F[i]);
      }
      for (let j = 0; j < n; j++) {
        const row = Array(n).fill(0);
        row[j] = s;
        A.push(row);
        b.push(0);
      }

      return { A, b };
    }

    clone(vars) {
      return vars.map((v) => ({ object: v.object, prop: v.prop, value: v.object[v.prop] }));
    }

    restore(states) {
      for (const s of states) s.object[s.prop] = s.value;
    }

    applyDelta(vars, dx) {
      for (let i = 0; i < vars.length; i++) {
        vars[i].object[vars[i].prop] += dx[i];
        if (Number.isFinite(vars[i].min)) vars[i].object[vars[i].prop] = Math.max(vars[i].min, vars[i].object[vars[i].prop]);
        if (Number.isFinite(vars[i].max)) vars[i].object[vars[i].prop] = Math.min(vars[i].max, vars[i].object[vars[i].prop]);
      }
    }

    limitStep(dx, maxNorm = this.maxStepNorm) {
      const n = vectorNorm(dx);
      if (n <= maxNorm) return dx;
      const scale = maxNorm / n;
      return dx.map((v) => v * scale);
    }

    variableMotionScale(variable) {
      if (
        (variable?.prop === "startAngle" || variable?.prop === "endAngle")
        && Number.isFinite(variable?.object?.radiusValue)
      ) {
        return Math.max(MIN_MODEL_LENGTH, Math.abs(variable.object.radiusValue));
      }
      return 1;
    }

    constraintActivity(variables, jacobian, rankTolerance = 1e-8, activityTolerance = 1e-7) {
      const scales = variables.map((variable) => this.variableMotionScale(variable));
      const activity = LinearAlgebra.nullspaceActivity(
        jacobian.map((row) => row.map((value, index) => value / scales[index])), rankTolerance, activityTolerance);
      return { ...activity, basis: activity.basis.map((vector) => vector.map((value, index) => value / scales[index])) };
    }

    solveCore(vars, constraints, tolerance = this.tolerance, maxStepNorm = this.maxStepNorm, initialLambda = this.initialLambda, maxIterations = this.maxIterations) {
      // The stored unsigned angle has two mirrored solutions. Keep the side
      // selected by the starting geometry throughout this solve.
      constraints = constraints.map((constraint) => {
        if (!(constraint instanceof LineAngleConstraint)) return constraint;
        const signedAngle = () => {
          const a = constraint.line1, b = constraint.line2;
          const flip = constraint.startFlip === constraint.endFlip ? 1 : -1;
          return Math.atan2((a.dx() * b.dy() - a.dy() * b.dx()) * flip,
            (a.dx() * b.dx() + a.dy() * b.dy()) * flip);
        };
        const sign = signedAngle() < 0 ? -1 : 1;
        const directed = new Constraint(constraint.name, constraint.weight);
        directed.sourceConstraint = constraint;
        directed.rawError = () => normalizeAngleSigned(signedAngle() - sign * constraint.target);
        return directed;
      });
      let lambda = initialLambda;
      let F = this.computeErrorVectorForConstraints(constraints);
      let errorNorm = vectorNorm(F);
      if (F.length === 0) {
        return { success: true, errorNorm: 0, iterations: 0, reason: "拘束がありません" };
      }
      if (vars.length === 0) {
        return {
          success: errorNorm < tolerance,
          errorNorm,
          iterations: 0,
          reason: errorNorm < tolerance ? "可動変数がありません" : "可動変数がなく拘束を満たせません",
        };
      }

      for (let iter = 0; iter < maxIterations; iter++) {
        if (errorNorm < tolerance) return { success: true, errorNorm, iterations: iter, reason: "収束しました" };

        const state = this.clone(vars);
        const motionScales = vars.map((variable) => this.variableMotionScale(variable));
        const J = this.computeJacobianForConstraints(vars, F, constraints)
          .map((row) => row.map((value, index) => value / motionScales[index]));
        let dx = LinearAlgebra.solveDampedLeastSquares(J, F, lambda);
        if (!dx) {
          const { A, b } = this.buildAugmentedSystem(J, F, lambda);
          dx = LinearAlgebra.solveLeastSquaresQR(A, b);
        }
        dx = this.limitStep(dx, maxStepNorm).map((value, index) => value / motionScales[index]);
        // Arc endpoint equations are periodic. A large angular Newton step
        // can jump whole turns near a tangent and leave an invalid arc sweep
        // even when the endpoint residual converges. Keep each linearization
        // local in angle as well as in model distance.
        let angleScale = 1;
        for (let i = 0; i < vars.length; i++) {
          if (vars[i].prop === "startAngle" || vars[i].prop === "endAngle") {
            angleScale = Math.min(angleScale, (Math.PI / 2) / Math.max(Math.abs(dx[i]), 1e-12));
          }
        }
        if (angleScale < 1) dx = dx.map((value) => value * angleScale);
        this.applyDelta(vars, dx);

        let trialF = this.computeErrorVectorForConstraints(constraints);
        let trialNorm = vectorNorm(trialF);
        // Keep the coupled Newton direction when its full step leaves the
        // local constraint branch (for example, collapsing a short tangent
        // line). Increasing damping alone can steer subsequent steps into
        // that singularity instead of following the shrinking geometry.
        for (let backtrack = 0; !(trialNorm < errorNorm) && backtrack < 8; backtrack++) {
          this.restore(state);
          dx = dx.map((value) => value * 0.5);
          this.applyDelta(vars, dx);
          trialF = this.computeErrorVectorForConstraints(constraints);
          trialNorm = vectorNorm(trialF);
        }
        if (trialNorm < errorNorm) {
          F = trialF;
          errorNorm = trialNorm;
          lambda = clamp(lambda * 0.3, 1e-12, this.maxLambda);
        } else {
          this.restore(state);
          lambda = clamp(lambda * 10, 1e-12, this.maxLambda);
        }

        if (lambda >= this.maxLambda) return { success: false, errorNorm, iterations: iter + 1, reason: "lambda上限" };
      }

      return { success: false, errorNorm, iterations: maxIterations, reason: "最大反復" };
    }

    solve(extra = []) {
      const vars = this.getVariables();
      return this.solveCore(vars, this.getConstraints(extra));
    }

    solveSubset({ variables = [], constraints = [], extra = [], lines = [] } = {}) {
      this.syncLineOrientationHints(extra, constraints);
      const activeConstraints = this.constraintsWithLineMinimums(constraints, extra, lines);
      const result = this.solveCore(variables, activeConstraints);
      result.local = true;
      result.variableCount = variables.length;
      result.constraintCount = activeConstraints.length;
      return result;
    }

    constraintRankState({ variables = [], constraints = [], errorTolerance = 1e-4, rankTolerance = 1e-8 } = {}) {
      this.syncLineOrientationHints([], constraints);
      const originalConstraints = (constraints || []).filter((c) => c.enabled !== false);
      const activeConstraints = this.regularizeContactTangencies(originalConstraints);
      const F = this.computeErrorVectorForConstraints(activeConstraints);
      const errorNorm = vectorNorm(this.computeErrorVectorForConstraints(originalConstraints));
      if (!Number.isFinite(errorNorm) || errorNorm > errorTolerance) {
        return { stable: false, errorNorm, rank: 0, rowCount: F.length, variableCount: variables.length };
      }
      if (F.length === 0 || variables.length === 0) {
        return { stable: true, errorNorm, rank: 0, rowCount: F.length, variableCount: variables.length };
      }
      const J = this.computeJacobianForConstraints(variables, F, activeConstraints);
      const scales = variables.map((v) => this.variableMotionScale(v));
      const { rank } = LinearAlgebra.reducedRowEchelon(J.map((row) => row.map((value, i) => value / scales[i])), rankTolerance);
      return { stable: true, errorNorm, rank, rowCount: F.length, variableCount: variables.length };
    }

    constraintRedundancyState({ variables = [], constraints = [], errorTolerance = 1e-4, rankTolerance = 1e-8 } = {}) {
      this.syncLineOrientationHints([], constraints);
      const originalConstraints = (constraints || []).filter((constraint) => constraint.enabled !== false);
      const activeConstraints = this.regularizeContactTangencies(originalConstraints);
      const errors = [];
      const rowRanges = [];
      for (const constraint of activeConstraints) {
        const value = constraint.error();
        const values = Array.isArray(value) ? value : [value];
        const start = errors.length;
        errors.push(...values);
        rowRanges.push({ constraint: constraint.sourceConstraint || constraint, start, end: errors.length });
      }
      const errorNorm = vectorNorm(this.computeErrorVectorForConstraints(originalConstraints));
      if (!Number.isFinite(errorNorm) || errorNorm > errorTolerance) {
        return { stable: false, errorNorm, rank: 0, byConstraint: new Map() };
      }
      if (errors.length === 0) {
        return { stable: true, errorNorm, rank: 0, byConstraint: new Map() };
      }
      if (variables.length === 0) {
        const byConstraint = new Map(originalConstraints.map((constraint) => [constraint, {
          redundant: true,
          rankBefore: 0,
          rankAfter: 0,
        }]));
        return { stable: true, errorNorm, rank: 0, byConstraint };
      }

      // Compute the finite-difference Jacobian once, then incrementally extend
      // a row-echelon basis in constraint order. The previous implementation
      // rebuilt the entire Jacobian for every prefix of the constraint list.
      let jacobian;
      const state = this.clone(variables);
      try {
        // As in DOF analysis, remove accepted contact residuals before testing
        // row independence: their angular error can falsely lock a free length.
        const analysisTolerance = Math.min(this.tolerance, rankTolerance * 0.1);
        if (vectorNorm(errors) > analysisTolerance) {
          const corrected = this.solveCore(variables, activeConstraints, analysisTolerance, this.maxStepNorm, Math.min(this.initialLambda, rankTolerance), 8);
          if (!Number.isFinite(corrected.errorNorm) || corrected.errorNorm > errorTolerance) this.restore(state);
        }
        jacobian = this.computeJacobianForConstraints(variables, this.computeErrorVectorForConstraints(activeConstraints), activeConstraints);
      } finally {
        this.restore(state);
      }
      const basis = [];
      const scales = variables.map((v) => this.variableMotionScale(v));
      const addIndependentRow = (source) => {
        const row = source.map((value, index) => value / scales[index]);
        const norm = Math.max(1, vectorNorm(row));
        for (let column = 0; column < row.length; column++) row[column] /= norm;
        for (let pass = 0; pass < 2; pass++) for (const vector of basis) {
          let factor = 0;
          for (let index = 0; index < vector.length; index++) {
            const entry = vector[index];
            factor += row[entry[0]] * entry[1];
          }
          if (factor !== 0) for (let index = 0; index < vector.length; index++) {
            const entry = vector[index];
            row[entry[0]] -= factor * entry[1];
          }
        }
        const length = vectorNorm(row);
        if (length <= rankTolerance) return false;
        basis.push(row.flatMap((value, column) => value === 0 ? [] : [[column, value / length]]));
        return true;
      };

      const byConstraint = new Map();
      for (const range of rowRanges) {
        const rankBefore = basis.length;
        for (let row = range.start; row < range.end; row += 1) addIndependentRow(jacobian[row]);
        const rankAfter = basis.length;
        byConstraint.set(range.constraint, {
          redundant: rankAfter <= rankBefore,
          rankBefore,
          rankAfter,
        });
      }
      return { stable: true, errorNorm, rank: basis.length, byConstraint };
    }

    variableTargetDelta(variables, targets = []) {
      const delta = Array(variables.length).fill(0);
      for (let i = 0; i < variables.length; i++) {
        const v = variables[i];
        for (const target of targets) {
          if (target.point && target.point === v.object) {
            if (v.prop === "x") delta[i] = target.x - v.object.x;
            if (v.prop === "y") delta[i] = target.y - v.object.y;
          } else if (target.object && target.object === v.object && target.prop === v.prop) {
            const value = Number.isFinite(target.min) ? Math.max(target.min, target.value) : target.value;
            delta[i] = value - v.object[v.prop];
          }
        }
      }
      return delta;
    }

    variableTargetMask(variables, targets = []) {
      return variables.map((variable) => targets.some((target) =>
        (target.point && target.point === variable.object && (variable.prop === "x" || variable.prop === "y")) ||
        (target.object && target.object === variable.object && target.prop === variable.prop),
      ));
    }

    independentTargetMask(variables, targetMask, desired, activity, retainedTargets = []) {
      // Target coordinates form a local chart for the reachable drag motion. Keep
      // only independent, well-conditioned rows so one DOF is not pinned by both x and y.
      const selected = [];
      let selectedRank = 0;
      const retained = new Set(variables
        .map((variable, index) => retainedTargets.some((target) => target.object === variable.object && target.prop === variable.prop) ? index : -1)
        .filter((index) => index >= 0));
      const candidates = targetMask
        .map((targeted, index) => targeted && activity.active[index] ? index : -1)
        .filter((index) => index >= 0)
        .sort((a, b) => {
          const retainedDifference = Number(retained.has(b)) - Number(retained.has(a));
          if (retainedDifference !== 0) return retainedDifference;
          const normAt = (index) => vectorNorm(activity.basis.map((basis) => basis[index]));
          const normDifference = normAt(b) - normAt(a);
          if (normDifference !== 0) return normDifference;
          return Math.abs(desired[b]) - Math.abs(desired[a]);
        });

      for (const index of candidates) {
        const rows = [...selected, index].map((variableIndex) => activity.basis.map((basis) => basis[variableIndex]));
        const rank = LinearAlgebra.reducedRowEchelon(rows, 1e-8).rank;
        if (rank <= selectedRank) continue;
        selected.push(index);
        selectedRank = rank;
      }

      const selectedSet = new Set(selected);
      return targetMask.map((_, index) => selectedSet.has(index));
    }

    observablePointDragTargets({ variables = [], constraints = [], lines = [], point, x, y, errorTolerance = 1e-4 } = {}) {
      if (!point || variables.length === 0) return [];
      const analysis = this.analyzeConstraintState({ variables, constraints, lines, errorTolerance });
      if (!analysis.stable || analysis.nullspaceBasis.length === 0) return [];
      const target = new DragConstraint(point, x, y);
      target.weight = 1;
      const errors = this.computeErrorVectorForConstraints([target]);
      const jacobian = this.computeJacobianForConstraints(variables, errors, [target]);
      const scales = variables.map((v) => this.variableMotionScale(v));
      const basis = LinearAlgebra.orthonormalizeVectors(analysis.nullspaceBasis.map((v) => v.map((value, i) => value * scales[i])))
        .map((v) => v.map((value, i) => value / scales[i]));
      const matrix = jacobian.map((row) => basis.map((v) => row.reduce((sum, value, i) => sum + value * v[i], 0)));
      // Minimum physical motion resolves invisible motions (e.g. sliding a mirror
      // axis along itself) without inventing extra placement degrees of freedom.
      const regularization = 1e-6;
      for (let i = 0; i < basis.length; i++) matrix.push(basis.map((_, j) => i === j ? regularization : 0));
      const coefficients = LinearAlgebra.solveLeastSquaresQR(matrix, [...errors.map((v) => -v), ...basis.map(() => 0)]);
      return variables.flatMap((v, i) => {
        if (Math.hypot(...jacobian.map((row) => row[i])) < 1e-10) return [];
        const delta = basis.reduce((sum, vector, j) => sum + vector[i] * coefficients[j], 0);
        return Number.isFinite(delta) ? [{ object: v.object, prop: v.prop, value: v.object[v.prop] + delta, min: v.min }] : [];
      });
    }

    solveSubsetGuided({ variables = [], constraints = [], targets = [], lines = [], errorTolerance = 1e-4, activeTargetVariables = [], targetStepNorm = null, referenceState = [], preserveTranslation = true } = {}) {
      const previousState = this.clone(variables);
      const pointerStepNorm = targetStepNorm;
      const referenceRetryFraction = targets[0]?.guidedStepNorm > 0 && Number.isFinite(targetStepNorm)
        ? Math.min(1, targetStepNorm / targets[0].guidedStepNorm) : 1;
      const referenceChart = referenceState.length > 0 && targets.length > 0 && targets.every((target) => target.point);
      if (referenceChart) {
        this.restore(referenceState.filter((entry) => variables.some((v) => v.object === entry.object && v.prop === entry.prop)));
        targetStepNorm = vectorNorm(this.variableTargetDelta(variables, targets)) * referenceRetryFraction;
      }
      const requestedDisplacement = this.variableTargetDelta(variables, targets);
      this.syncLineOrientationHints([], constraints);
      const activeConstraints = this.constraintsWithLineMinimums(constraints, [], lines);
      let baseErrors = this.computeErrorVectorForConstraints(activeConstraints);
      if (vectorNorm(baseErrors) > Math.min(errorTolerance, this.tolerance)) {
        this.solveCore(variables, activeConstraints, Math.min(errorTolerance, this.tolerance));
        baseErrors = this.computeErrorVectorForConstraints(activeConstraints);
      }
      const startingErrorNorm = vectorNorm(baseErrors);
      const J = this.computeJacobianForConstraints(variables, baseErrors, activeConstraints);
      const desired = this.variableTargetDelta(variables, targets);
      const targetMask = this.variableTargetMask(variables, targets);
      if (referenceChart && preserveTranslation) {
        const movingAxes = new Set(variables.filter((v, i) => targetMask[i] && Math.abs(requestedDisplacement[i]) > 1e-10).map((v) => v.prop));
        for (let i = 0; i < targetMask.length; i++) targetMask[i] &&= movingAxes.has(variables[i].prop);
      }
      let activity = this.constraintActivity(variables, J, 1e-8, GUIDED_DRAG_ACTIVITY_TOLERANCE);
      let basis = activity.basis;
      const motionScales = variables.map((variable) => this.variableMotionScale(variable));
      let physicalBasis = basis.map((vector) => vector.map((value, index) => value * motionScales[index]));
      let radialObjective = false;
      let radialSensitivity = 1;
      const radialPointers = new Map();
      let endpointObjective = false;
      for (const target of targets) {
        if (!target.endpointPointer) continue;
        const index = variables.findIndex((v) => v.object === target.object && v.prop === target.prop);
        if (index < 0 || !activity.active[index]) continue;
        const direction = LinearAlgebra.projectOntoBasis(variables.map((_, i) => i === index ? motionScales[i] : 0),
          physicalBasis, variables.map((_, i) => i === index ? 1 : GUIDED_DRAG_BACKGROUND_WEIGHT))
          .map((value, i) => value / motionScales[i]);
        const component = (object, prop) => direction[variables.findIndex((v) => v.object === object && v.prop === prop)] || 0;
        const cx = component(target.object.center, "x"), cy = component(target.object.center, "y");
        const radius = component(target.object, "radiusValue");
        if (Math.hypot(cx, cy, radius) < 1e-7) continue;
        const angle = target.object[target.prop], r = target.object.radius();
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const vx = cx + radius * cos - r * sin * direction[index];
        const vy = cy + radius * sin + r * cos * direction[index];
        const dx = target.endpointPointer.x - target.object.center.x - r * cos;
        const dy = target.endpointPointer.y - target.object.center.y - r * sin;
        const delta = (dx * vx + dy * vy) * direction[index] / Math.max(1e-12, vx * vx + vy * vy);
        desired[index] = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, delta));
        endpointObjective = true;
      }
      for (const target of targets) {
        if (!target.radialPointer || target.prop !== "radiusValue") continue;
        const index = variables.findIndex((v) => v.object === target.object && v.prop === target.prop);
        if (index < 0 || !activity.active[index]) continue;
        const dx = target.radialPointer.x - target.object.center.x;
        const dy = target.radialPointer.y - target.object.center.y;
        const distance = Math.hypot(dx, dy);
        const fraction = target.guidedStepNorm > 0 && Number.isFinite(targetStepNorm)
          ? Math.min(1, targetStepNorm / target.guidedStepNorm) : 1;
        const requestedDistance = target.object.radius() + (distance - target.object.radius()) * fraction;
        radialPointers.set(target, { x: target.object.center.x + dx * requestedDistance / Math.max(distance, MIN_MODEL_LENGTH),
          y: target.object.center.y + dy * requestedDistance / Math.max(distance, MIN_MODEL_LENGTH) });
        const gradient = variables.map((v, i) => {
          if (v.object === target.object && v.prop === "radiusValue") return -1 / motionScales[i];
          if (v.object === target.object.center && v.prop === "x") return -dx / Math.max(distance, MIN_MODEL_LENGTH) / motionScales[i];
          if (v.object === target.object.center && v.prop === "y") return -dy / Math.max(distance, MIN_MODEL_LENGTH) / motionScales[i];
          return 0;
        });
        // Drive the visible circumference through every available center and
        // radius freedom. A radius-only chart can walk into a tangent boundary
        // even though another center motion reaches the pointer immediately.
        const direction = LinearAlgebra.projectOntoBasis(gradient, physicalBasis);
        const derivative = dot(gradient, direction);
        const factor = derivative > 1e-14 ? -(requestedDistance - target.object.radius()) / derivative : 0;
        const delta = direction.map((value, i) => value * factor / motionScales[i]);
        const radiusDelta = delta[index];
        const boundScale = radiusDelta < -target.object.radius() * 0.5 ? -target.object.radius() * 0.5 / radiusDelta
          : radiusDelta > target.object.radius() ? target.object.radius() / radiusDelta : 1;
        for (let i = 0; i < desired.length; i++) desired[i] = delta[i] * boundScale;
        radialSensitivity = Math.min(radialSensitivity, Math.sqrt(Math.max(0, derivative)));
        radialObjective = true;
      }
      const boundedColumns = new Set();
      const feasibleJacobian = [...J];
      for (let pass = 0; pass < variables.length; pass++) {
        const candidate = LinearAlgebra.projectOntoBasis(desired.map((value, i) => value * motionScales[i]),
          physicalBasis, targetMask.map((targeted) => targeted ? 1 : GUIDED_DRAG_BACKGROUND_WEIGHT));
        const candidates = variables.flatMap((v, i) => {
          if (boundedColumns.has(i)) return [];
          const value = v.object[v.prop];
          const atBoundary = (Number.isFinite(v.min) && value <= v.min + this.tolerance && candidate[i] < -this.tolerance)
            || (Number.isFinite(v.max) && value >= v.max - this.tolerance && candidate[i] > this.tolerance);
          const crossesBoundary = !targetMask[i] && ((Number.isFinite(v.min) && candidate[i] < (v.min - value) * motionScales[i] - this.tolerance)
            || (Number.isFinite(v.max) && candidate[i] > (v.max - value) * motionScales[i] + this.tolerance));
          return atBoundary || crossesBoundary ? [{index: i, atBoundary}] : [];
        });
        let added = false;
        for (const {index, atBoundary} of candidates) {
          const row = variables.map((_, i) => i === index ? 1 : 0);
          const nextActivity = this.constraintActivity(variables, [...feasibleJacobian, row], 1e-8, GUIDED_DRAG_ACTIVITY_TOLERANCE);
          // A nearly collapsed auxiliary arc may be held at its radius while
          // the dragged coordinates retain all their motion. Do not remove a
          // still-reachable target direction before the boundary is reached.
          const targetRank = (state) => this.independentTargetMask(variables, targetMask, desired, state).filter(Boolean).length;
          if (!atBoundary && targetRank(nextActivity) < targetRank(activity)) continue;
          boundedColumns.add(index);
          feasibleJacobian.push(row);
          activity = nextActivity;
          added = true;
        }
        if (!added) break;
        basis = activity.basis;
        physicalBasis = basis.map((vector) => vector.map((value, index) => value * motionScales[index]));
      }
      const activeTargetMask = this.independentTargetMask(variables, targetMask, desired, activity, activeTargetVariables);
      const projectionTargetMask = targetMask.map((targeted, index) => targeted && activity.active[index]);
      const targetActivity = targetMask.map((targeted, index) => targeted
        ? vectorNorm(basis.map((basisVector) => basisVector[index]))
        : 0);
      const targetVariableCount = activeTargetMask.filter(Boolean).length;
      if (targetVariableCount === 0) {
        return {
          success: true,
          errorNorm: startingErrorNorm,
          iterations: 0,
          reason: "可動方向なし",
          local: true,
          guided: true,
          variableCount: variables.length,
          constraintCount: activeConstraints.length,
          freeDof: basis.length,
          targetActivity: targetActivity.filter((_, index) => targetMask[index]),
          targetNorm: vectorNorm(desired),
          projectedNorm: 0,
          projectedErrorNorm: startingErrorNorm,
          targetErrorNorm: 0,
          acceptError: Math.max(this.tolerance, errorTolerance),
          targetConstraints: [],
          activeTargetVariables: [],
        };
      }
      const physicalDesired = desired.map((value, index) => value * motionScales[index]);
      const weights = projectionTargetMask.map((targeted) => targeted ? 1 : GUIDED_DRAG_BACKGROUND_WEIGHT);
      const physicalProjected = LinearAlgebra.projectOntoBasis(physicalDesired, physicalBasis, weights);
      const componentScale = Math.sqrt(Math.max(1, variables.length / Math.max(1, targetVariableCount)));
      // Parameter and circumference predictors can amplify near-singular
      // directions. Scale their cursor budget with the component size; direct
      // point coordinates use a separate visible-motion bound below.
      const requestedTargetNorm = vectorNorm(physicalDesired);
      const boundedTargetNorm = !radialObjective && Number.isFinite(targetStepNorm) && targetStepNorm > 0
        ? Math.min(requestedTargetNorm, targetStepNorm)
        : requestedTargetNorm;
      const motionFactor = targetVariableCount === 1
        ? GUIDED_DRAG_SINGLE_TARGET_MOTION_FACTOR
        : GUIDED_DRAG_MULTI_TARGET_MOTION_FACTOR;
      const cursorScaledMaxNorm = boundedTargetNorm * componentScale * motionFactor;
      const directPointChart = targets.every((target) => target.point) && (targetVariableCount === 1 || targets.length > 1);
      const retryFraction = referenceChart ? referenceRetryFraction : targets[0]?.guidedStepNorm > 0 && Number.isFinite(targetStepNorm)
        ? Math.min(1, targetStepNorm / targets[0].guidedStepNorm) : 1;
      // A point coordinate can require much larger motion elsewhere in the
      // component. Bound its visible step below, while allowing the connected
      // variables the normal solver step budget to preserve that coordinate.
      const guidedMaxNorm = radialObjective ? cursorScaledMaxNorm : directPointChart
        ? (referenceChart && preserveTranslation ? vectorNorm(physicalProjected) * retryFraction
          : Math.min(vectorNorm(physicalProjected) * retryFraction, this.maxStepNorm * componentScale))
        : Math.min(this.maxStepNorm * componentScale, cursorScaledMaxNorm);
      let limitedPhysical = this.limitStep(physicalProjected, guidedMaxNorm);
      if (targets.every((target) => target.point) && !(referenceChart && preserveTranslation)) {
        const visibleMotion = vectorNorm(limitedPhysical.filter((_, i) => targetMask[i]));
        if (visibleMotion > boundedTargetNorm && visibleMotion > 0) limitedPhysical = limitedPhysical.map((value) => value * boundedTargetNorm / visibleMotion);
      }
      let limited = limitedPhysical.map((value, index) => value / motionScales[index]);
      const relativeErrorLimit = Math.min(startingErrorNorm * 1.1 + 1e-9, errorTolerance * 2);
      const acceptProjectedError = Math.max(this.tolerance, errorTolerance, relativeErrorLimit);
      const projectionState = this.clone(variables);
      const directPointTargetVariables = variables.filter((_, index) => activeTargetMask[index]);
      const requestedPointTargets = targets.filter((target) => target.point).map((target) => target.point);
      const preserveDirectPointTarget = directPointTargetVariables.length > 0
        && directPointTargetVariables.every((variable) => variable.prop === "x" || variable.prop === "y")
        && targets.length === requestedPointTargets.length
        && requestedPointTargets.length > 0;
      const requestedParameterTargets = targets.filter((target) => target.object).map((target) => target.object);
      const preserveDirectBlockTarget = Boolean(requestedParameterTargets.length === targets.length
        && new Set(requestedParameterTargets).size === 1
        && requestedParameterTargets[0]?.definitionId);
      const preserveDirectTarget = preserveDirectPointTarget || preserveDirectBlockTarget;
      let projectionScale = 1;
      let projectedErrors = [];
      let projectedErrorNorm = Infinity;
      // The null-space is a tangent approximation. On strongly curved
      // manifolds, backtrack before invoking the nonlinear solver so one large
      // pointer event cannot spend dozens of iterations returning to the
      // constraint surface.
      while (true) {
        this.restore(projectionState);
        this.applyDelta(variables, limited);
        projectedErrors = this.computeErrorVectorForConstraints(activeConstraints);
        projectedErrorNorm = vectorNorm(projectedErrors);
        if (targetVariableCount === 1 || preserveDirectTarget || projectedErrorNorm <= acceptProjectedError * 2 || projectionScale <= 1 / 32) break;
        projectionScale *= 0.5;
        limitedPhysical = limitedPhysical.map((value) => value * 0.5);
        limited = limited.map((value) => value * 0.5);
      }
      const projectedTargetValues = variables.map((variable) => variable.object[variable.prop]);
      const holdSingleTargetDuringPreview = preserveDirectPointTarget || targetVariableCount === 1 && (
        radialObjective || endpointObjective || preserveDirectPointTarget
        || !Number.isFinite(targetStepNorm)
        || targetStepNorm < GUIDED_DRAG_FAST_TARGET_STEP
      );
      const previewTargetConstraints = radialObjective ? targets.filter((target) => target.radialPointer).map((target) => {
        const constraint = new Constraint("円周ドラッグ", 1);
        const pointer = radialPointers.get(target) || target.radialPointer;
        constraint.rawError = () => Math.hypot(pointer.x - target.object.center.x, pointer.y - target.object.center.y) - target.object.radius();
        return constraint;
      }) : holdSingleTargetDuringPreview
        ? variables
            .map((variable, index) => {
              if (!activeTargetMask[index]) return null;
              const targetValue = referenceChart && preserveTranslation && requestedPointTargets.length > 1 ? projectionState[index].value + desired[index] * retryFraction : projectedTargetValues[index];
              const constraint = new ParameterDragConstraint(variable.object, variable.prop, targetValue, variable.min);
              constraint.weight = GUIDED_DRAG_TARGET_CONSTRAINT_WEIGHT;
              return constraint;
            })
            .filter(Boolean)
        : [];
      const previewTargetErrors = this.computeErrorVectorForConstraints(previewTargetConstraints);
      const previewTargetErrorNorm = vectorNorm(previewTargetErrors);
      const previewErrorNorm = vectorNorm([...projectedErrors, ...previewTargetErrors]);
      const previewSolveTolerance = GUIDED_DRAG_SMALL_ERROR_TOLERANCE;
      const solveTolerance = Math.min(acceptProjectedError, previewSolveTolerance);
      let result =
        previewErrorNorm <= solveTolerance
          ? { success: true, errorNorm: previewErrorNorm, iterations: 0, reason: "投影移動" }
          : this.solveCore(variables, [...activeConstraints, ...previewTargetConstraints], solveTolerance,
            radialObjective || directPointChart ? Math.max(this.maxStepNorm, vectorNorm(limited)) : this.maxStepNorm,
            radialObjective ? this.initialLambda * Math.max(1e-8, radialSensitivity ** 2) : this.initialLambda,
            Math.min(preserveDirectPointTarget ? 32 : 16, this.maxIterations));
      if ((radialObjective || preserveDirectPointTarget) && (!result.success || result.errorNorm > errorTolerance)) {
        // A pointer can pass a turning point of the reachable circumference.
        // Correct a bounded predictor onto the model surface and accept it only
        // if it improves the visible distance; never trade a constraint for an
        // unreachable drag equality or jump to another branch via full solve.
        this.restore(previousState);
        const pointerError = () => radialObjective
          ? vectorNorm(targets.filter((t) => t.radialPointer).map((t) =>
            Math.hypot(t.radialPointer.x - t.object.center.x, t.radialPointer.y - t.object.center.y) - t.object.radius()))
          : vectorNorm(targets.filter((t) => t.point).flatMap((t) => [t.point.x - t.x, t.point.y - t.y]));
        const beforePointerError = pointerError();
        const predictor = limitedPhysical.map((value, i) => value + (projectionState[i].value - previousState[i].value) * motionScales[i]);
        const boundaryStep = this.limitStep(predictor, Math.max(Number(pointerStepNorm) || beforePointerError, this.tolerance));
        this.applyDelta(variables, boundaryStep.map((value, i) => value / motionScales[i]));
        const corrected = this.solveCore(variables, activeConstraints, this.tolerance, this.maxStepNorm, this.initialLambda, 12);
        if (corrected.errorNorm <= this.tolerance && pointerError() < beforePointerError) {
          result = { ...corrected, success: true, reason: "拘束を維持して追従" };
        } else {
          this.restore(previousState);
          result = { success: true, errorNorm: vectorNorm(this.computeErrorVectorForConstraints(activeConstraints)), iterations: 0, reason: "拘束を維持（前回位置）" };
        }
      }
      if (referenceChart && !preserveTranslation && Number.isFinite(pointerStepNorm) && pointerStepNorm > 0) {
        const previousValue = (point, prop) => previousState.find((entry) => entry.object === point && entry.prop === prop)?.value ?? point[prop];
        const movement = Math.max(...targets.map((target) => hypot2(target.point.x - previousValue(target.point, "x"), target.point.y - previousValue(target.point, "y"))));
        if (movement > pointerStepNorm * GUIDED_DRAG_MULTI_TARGET_MOTION_FACTOR) {
          // A rotating line can leave the useful neighborhood of its initial
          // tangent chart. Continue from the last valid shape before it jumps.
          this.restore(previousState);
          const continued = this.solveSubsetGuided({variables, constraints, targets, lines, errorTolerance, activeTargetVariables, targetStepNorm: pointerStepNorm});
          continued.iterations += result.iterations || 0;
          return continued;
        }
      }
      // The preview solve is deliberately free to make the smallest normal
      // correction back onto the constraint manifold. Pin the coordinates it
      // actually reached for mouse-up; pinning the pre-solve projection during
      // the preview can make otherwise valid underconstrained systems singular.
      const targetConstraints = variables
        .map((variable, index) => {
          if (!activeTargetMask[index]) return null;
          const constraint = new ParameterDragConstraint(variable.object, variable.prop, variable.object[variable.prop], variable.min);
          constraint.weight = GUIDED_DRAG_TARGET_CONSTRAINT_WEIGHT;
          return constraint;
        })
        .filter(Boolean);
      result.local = true;
      result.guided = true;
      result.radialObjective = radialObjective;
      result.variableCount = variables.length;
      result.constraintCount = activeConstraints.length;
      result.freeDof = basis.length;
      result.targetActivity = targetActivity.filter((_, index) => targetMask[index]);
      result.targetNorm = requestedTargetNorm;
      result.targetStepNorm = targetStepNorm;
      result.projectedNorm = vectorNorm(limitedPhysical);
      result.projectionScale = projectionScale;
      result.projectedErrorNorm = projectedErrorNorm;
      result.targetErrorNorm = previewTargetErrorNorm;
      result.acceptError = acceptProjectedError;
      result.targetConstraints = targetConstraints;
      result.activeTargetVariables = targetConstraints.map((constraint) => ({ object: constraint.object, prop: constraint.prop }));
      return result;
    }

    solveWithDrag(point, x, y) {
      return this.solve([new DragConstraint(point, x, y)]);
    }

    solveWithDragTargets(targets) {
      return this.solve(targets.map((target) => new DragConstraint(target.point, target.x, target.y)));
    }

    solveWithParameterDragTargets(targets) {
      return this.solve(targets.map((target) => new ParameterDragConstraint(target.object, target.prop, target.value, target.min)));
    }

    analyzeConstraintState(options = {}) {
      const errorTolerance = Number.isFinite(options.errorTolerance) ? options.errorTolerance : 1e-4;
      const rankTolerance = Number.isFinite(options.rankTolerance) ? options.rankTolerance : 1e-8;
      const activityTolerance = Number.isFinite(options.activityTolerance) ? options.activityTolerance : 1e-7;
      const hasSubset = Array.isArray(options.variables) || Array.isArray(options.constraints);
      const vars = Array.isArray(options.variables) ? options.variables : this.getVariables();
      if (hasSubset) this.syncLineOrientationHints(options.extra || [], options.constraints || []);
      const constraints = hasSubset
        ? this.constraintsWithLineMinimums(options.constraints || [], options.extra || [], options.lines || [])
        : this.getConstraints(options.extra || []);
      const F = this.computeErrorVectorForConstraints(constraints);
      const errorNorm = vectorNorm(this.computeErrorVectorForConstraints(hasSubset
        ? (options.constraints || []).filter((c) => c.enabled) : this.model.constraints.filter((c) => c.enabled)));
      const unstable = !Number.isFinite(errorNorm) || errorNorm > errorTolerance;
      let J = [];
      const lineNormals = new Map();
      if (!unstable && vars.length > 0) {
        // Accepted legacy contact residuals may hide a much larger angular
        // error. Analyze the nearby constraint surface without changing the
        // document, rather than treating that error as an extra degree of lock.
        const state = this.clone(vars);
        try {
          const analysisTolerance = Math.min(this.tolerance, rankTolerance * 0.1);
          if (vectorNorm(F) > analysisTolerance) {
            const corrected = this.solveCore(vars, constraints, analysisTolerance, this.maxStepNorm, Math.min(this.initialLambda, rankTolerance), 8);
            if (corrected.errorNorm > errorTolerance) this.restore(state);
          }
          const errors = this.computeErrorVectorForConstraints(constraints);
          J = this.computeJacobianForConstraints(vars, errors, constraints);
          for (const line of options.lines || this.model.lines || []) lineNormals.set(line, window.GeometryKernel.lineSupportNormal(line));
        } finally {
          this.restore(state);
        }
      }
      const activity = unstable
        ? { active: Array(vars.length).fill(false), rank: 0, freeColumns: [], basis: [] }
        : F.length === 0
          ? {
              active: Array(vars.length).fill(true),
              rank: 0,
              freeColumns: Array.from({ length: vars.length }, (_, i) => i),
              basis: Array.from({ length: vars.length }, (_, i) => {
                const vector = Array(vars.length).fill(0);
                vector[i] = 1;
                return vector;
              }),
            }
          : this.constraintActivity(vars, J, rankTolerance, activityTolerance);
      const variableFreedom = new Map();
      const variableIndex = new Map();
      for (let i = 0; i < vars.length; i++) {
        variableFreedom.set(vars[i].object, { ...(variableFreedom.get(vars[i].object) || {}), [vars[i].prop]: Boolean(activity.active[i]) });
        variableIndex.set(vars[i].object, { ...(variableIndex.get(vars[i].object) || {}), [vars[i].prop]: i });
      }
      return {
        stable: !unstable,
        errorNorm,
        rank: activity.rank,
        variableCount: vars.length,
        freeVariableCount: activity.freeColumns.length,
        variables: vars,
        variableFreedom,
        variableIndex,
        nullspaceBasis: activity.basis || [],
        lineNormals,
      };
    }
  }

  window.GeometrySolver = {
    hypot2,
    vectorNorm,
    variableDeltaInBasis,
    MIN_ORIENTATION_LENGTH,
    Point,
    Line,
    Circle,
    Arc,
    Spline,
    Constraint,
    SketchProjectionConstraint,
    DistanceConstraint,
    PointAxisDistanceConstraint,
    PointLineDistanceConstraint,
    LineLineDistanceConstraint,
    LineCircleDistanceConstraint,
    ConcentricRadiusDifferenceConstraint,
    OffsetConstraint,
    OffsetChainConstraint,
    LineAngleConstraint,
    signedPointLineDistance,
    signedPointDirectedLineDistance,
    CoincidentConstraint, LineMidpointCoincidentConstraint, InstanceAxisOffsetConstraint, InstanceAngleIntervalConstraint,
    ArcEndpointCoincidentConstraint,
    ArcEndpointArcEndpointCoincidentConstraint,
    PointOnLineConstraint,
    ParallelLinesCenterlineConstraint,
    PointPairCenterlineConstraint,
    ArcEndpointOnLineConstraint,
    ArcEndpointFixedConstraint,
    LineFixedConstraint,
    GeometryFixedConstraint,
    HorizontalConstraint,
    VerticalConstraint,
    PointHorizontalConstraint,
    PointVerticalConstraint,
    ArcEndpointHorizontalConstraint,
    ArcEndpointVerticalConstraint,
    SymmetryConstraint,
    LineSymmetryConstraint,
    ArcSymmetryConstraint,
    ParallelConstraint,
    PerpendicularConstraint,
    CollinearConstraint,
    EqualLengthConstraint,
    RadiusConstraint,
    DiameterConstraint,
    ConcentricConstraint,
    EqualRadiusConstraint,
    PointOnCircleConstraint,
    ArcEndpointOnCircleConstraint,
    LineCircleTangentConstraint,
    CircleCircleTangentConstraint,
    DragConstraint,
    ParameterDragConstraint,
    ArcEndpointDragConstraint,
    SplineShapeLockConstraint,
    PointOnSplineConstraint,
    SplineLineTangentConstraint,
    SplineSplineTangentConstraint,
    ConstraintSolver,
  };
})();
