import test from "node:test";
import assert from "node:assert/strict";
import { axisTicks } from "../app/chart";

test("escala contém zero, cobre todos os saldos e não cria frações de centavo", () => {
  for (const values of [[0], [-1, 1], [-120, -35], [50, 500], [-2975285, 450000], [1e12]]) {
    const ticks = axisTicks(values);
    assert.ok(ticks.includes(0));
    assert.ok(ticks[0] <= Math.min(...values));
    assert.ok(ticks[ticks.length - 1] >= Math.max(...values));
    assert.ok(ticks.length >= 2 && ticks.length <= 7);
    const step = ticks[1] - ticks[0];
    assert.ok(Number.isInteger(step) && step > 0);
    ticks.forEach((tick, i) => assert.equal(tick, ticks[0] + i * step));
  }
});
