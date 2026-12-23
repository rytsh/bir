import assert from "node:assert/strict";
import test from "node:test";
import { bezierAt, BEZIER_PRESETS, bezierToCss, parseBezier, SPRING_PRESETS, springAt, springDuration, springToCss } from "../src/lib/easing.ts";

test("Bezier values", () => {
  assert.ok(Math.abs(bezierAt([0, 0, 1, 1], 0.3) - 0.3) < 1e-6);
  assert.ok(Math.abs(bezierAt([0.42, 0, 0.58, 1], 0.5) - 0.5) < 1e-6);
  assert.ok(Math.abs(bezierAt([0.25, 0.1, 0.25, 1], 0.5) - 0.8024) < 1e-3);
  for (const { value } of BEZIER_PRESETS) assert.deepEqual(parseBezier(bezierToCss(value)), value);
  assert.deepEqual(parseBezier("transition: all 1s cubic-bezier(.1,-.2,1,2);"), [0.1, -0.2, 1, 2]);
  assert.equal(parseBezier("2, 0, 0, 1"), null);
  assert.equal(parseBezier("x"), null);
});

test("springs follow the physics equation", () => {
  for (const spring of [...SPRING_PRESETS.map(({ value }) => value), { mass: 2, stiffness: 100, damping: 80, velocity: 5 }, { mass: 1, stiffness: 100, damping: 20, velocity: -3 }]) {
    let position = 0;
    let velocity = spring.velocity;
    const step = 1e-5;
    for (let time = 0; time < 0.5; time += step) {
      velocity += ((spring.stiffness * (1 - position) - spring.damping * velocity) / spring.mass) * step;
      position += velocity * step;
    }
    assert.ok(Math.abs(springAt(spring, 0.5) - position) < 2e-3, JSON.stringify(spring));
  }
});

test("linear() stays close to the spring", () => {
  for (const { value } of SPRING_PRESETS) {
    const duration = springDuration(value);
    const css = springToCss(value, duration);
    const points = css.slice(7, -1).split(", ").map((part, index, all) => {
      const [y, x] = part.split(" ");
      return [x ? Number.parseFloat(x) / 100 : index / (all.length - 1), Number(y)];
    });
    assert.ok(points.length < 80, String(points.length));
    for (let x = 0; x <= 1; x += 0.01) {
      const next = Math.max(1, points.findIndex((point) => point[0] >= x));
      const [a, b] = [points[next - 1], points[next]];
      assert.ok(Math.abs(a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]) - springAt(value, x * duration)) < 0.012);
    }
  }
});
