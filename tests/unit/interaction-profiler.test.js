const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, "../../src/diagnostics/interaction_profiler.js"), "utf8"), sandbox);
const { create } = sandbox.window.InteractionProfiler;
const plain = (value) => JSON.parse(JSON.stringify(value));

test("disabled profiling passes through results and exceptions without reading the clock", () => {
  const profiler = create(() => { throw Error("clock must not be read"); });
  const result = {};
  assert.equal(profiler.phase("preview", () => profiler.work("draw", () => result)), result);
  const error = Error("callback failed");
  assert.throws(() => profiler.phase("commit", () => { throw error; }), (caught) => caught === error);
  assert.equal(profiler.active, false);
  assert.equal(profiler.stop(), null);
});

test("nested work counts exclusive time and aggregates repeated phases", () => {
  let time = 0;
  const profiler = create(() => time);
  profiler.start();
  assert.equal(profiler.work("outside", () => 42), 42);
  profiler.phase("preview", () => {
    assert.equal(profiler.active, true);
    time += 2;
    profiler.work("ui", () => {
      time += 3;
      profiler.work("ui", () => { time += 4; });
      profiler.work("draw", () => { time += 5; });
      time += 1;
    });
    time += 2;
  });
  profiler.phase("preview", () => { time += 6; });
  assert.equal(profiler.active, false);
  assert.deepEqual(plain(profiler.stop()), {
    preview: { samples: 2, totalMs: 23, maxMs: 17, otherMs: 10,
      work: { ui: { calls: 2, selfMs: 8 }, draw: { calls: 1, selfMs: 5 } } },
  });
});

test("profiling restores the parent after an exception and keeps later samples usable", () => {
  let time = 0;
  const profiler = create(() => time);
  const error = Error("work failed");
  profiler.start();
  assert.throws(() => profiler.phase("commit", () => profiler.work("solve", () => {
    time += 5;
    throw error;
  })), (caught) => caught === error);
  assert.equal(profiler.active, false);
  profiler.phase("commit", () => { time += 3; });
  assert.deepEqual(plain(profiler.stop()), {
    commit: { samples: 2, totalMs: 8, maxMs: 5, otherMs: 3, work: { solve: { calls: 1, selfMs: 5 } } },
  });
  profiler.start();
  assert.deepEqual(plain(profiler.stop()), {});
});

test("separate profiler instances do not share activation or accumulated samples", () => {
  let time = 0;
  const first = create(() => time);
  const second = create(() => { throw Error("inactive clock"); });
  first.start();
  first.phase("preview", () => {
    assert.equal(second.active, false);
    second.phase("preview", () => { time += 2; });
  });
  assert.equal(first.stop().preview.totalMs, 2);
  assert.equal(second.stop(), null);
});


test("category callbacks match the legacy active guard across nested reads, phases and original exceptions", () => {
  function run(bound) {
    let time = 0, clocks = 0;
    const profiler = create(() => { clocks++; return time; }), marker = new Error("read failed"), result = {};
    const work = profiler.work;
    const read = bound ? profiler.forCategory("geometryReads") : callback => profiler.active ? work("geometryReads", callback) : callback();
    const events = [];
    const callback = function() { "use strict"; assert.equal(this, undefined); assert.equal(arguments.length, 0); events.push("read"); return result; };
    assert.equal(read.call({ ignored: true }, callback, "ignored"), result);
    assert.throws(() => read(() => { throw marker; }), caught => caught === marker); assert.equal(clocks, 0);
    profiler.start(); assert.equal(read(callback), result); assert.equal(clocks, 0);
    profiler.phase("preview", () => {
      time += 1;
      read(() => {
        time += 2;
        read(() => { time += 3; profiler.work("ui", () => { time += 4; }); time += 5; });
        assert.throws(() => read(() => { time += 6; throw marker; }), caught => caught === marker);
        assert.equal(profiler.active, true);
        profiler.phase("nested", () => read(() => { time += 7; }));
      });
      assert.equal(read(callback), result); time += 8;
    });
    assert.equal(profiler.active, false);
    assert.throws(() => profiler.phase("commit", () => read(() => { time += 9; throw marker; })), caught => caught === marker);
    assert.equal(profiler.active, false); assert.equal(read(callback), result);
    const profile = plain(profiler.stop());
    assert.equal(profile.preview.work.geometryReads.calls, 4); assert.equal(profile.preview.work.ui.calls, 1);
    assert.equal(profile.nested.work.geometryReads.calls, 1); assert.equal(profile.commit.work.geometryReads.calls, 1);
    profiler.start(); profiler.phase("later", () => read(() => { time += 10; }));
    return { profile, later: plain(profiler.stop()), clocks, events };
  }
  assert.deepEqual(run(true), run(false));
});

test("category binding stays cold, retains its own profiler and category, and observes activation only on invocation", () => {
  let time = 0;
  const first = create(() => time), second = create(() => { throw Error("other clock"); });
  const reads = first.forCategory("geometryReads"), ui = first.forCategory("ui"), other = second.forCategory("geometryReads");
  assert.equal(first.active, false); assert.equal(second.active, false);
  const result = {}; assert.equal(reads(() => result), result); assert.equal(other(() => result), result);
  first.start();
  first.phase("preview", () => {
    reads(() => { time += 2; }); other(() => { time += 3; }); ui(() => { time += 4; });
  });
  assert.deepEqual(plain(first.stop()), { preview: { samples: 1, totalMs: 9, maxMs: 9, otherMs: 3,
    work: { geometryReads: { calls: 1, selfMs: 2 }, ui: { calls: 1, selfMs: 4 } } } });
  assert.equal(second.stop(), null);
  assert.equal(reads(() => result), result);
  first.start(); first.phase("preview", () => reads(() => { time += 5; }));
  assert.equal(first.stop().preview.work.geometryReads.selfMs, 5);
  const marker = Error("invalid callback"); assert.throws(() => reads(() => { throw marker; }), caught => caught === marker);
});
