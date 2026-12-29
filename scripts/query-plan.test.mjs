import assert from "node:assert/strict";
import test from "node:test";
import { flatten, parsePlan } from "../src/lib/query-plan.ts";

const TEXT = `                      QUERY PLAN
----------------------------------------------------
 Nested Loop  (cost=0.29..100.00 rows=10 width=8) (actual time=0.050..50.000 rows=1000 loops=1)
   ->  Seq Scan on orders o  (cost=0.00..80.00 rows=1000 width=4) (actual time=0.010..30.000 rows=1000 loops=1)
         Filter: (status = 'open'::text)
         Rows Removed by Filter: 99000
   ->  Index Scan using users_pkey on users u  (cost=0.29..0.30 rows=1 width=4) (actual time=0.010..0.010 rows=1 loops=1000)
         Index Cond: (id = o.user_id)
   ->  Seq Scan on extra  (cost=0.00..1.00 rows=1 width=4) (never executed)
 Planning Time: 0.200 ms
 Execution Time: 51.000 ms
(10 rows)`;

test("text plans", () => {
  const plan = parsePlan(TEXT);
  assert.equal(plan.executionTime, 51);
  const [root, scan, index, never] = flatten(plan.root);
  assert.deepEqual([root.children.length, scan.target, index.target], [3, "orders o", "users_pkey on users u"]);
  assert.equal(index.time, 10);
  assert.equal(root.selfTime, 10);
  assert.ok(never.neverExecuted);
  assert.match(root.warnings.join(), /too low/);
  assert.match(scan.warnings.join(), /60%.*whole table/);
});

test("parallel workers and CTEs do not count twice", () => {
  const plan = parsePlan(`Gather  (cost=0..1 rows=30 width=1) (actual time=1..100 rows=30 loops=1)
  Workers Planned: 2
  Workers Launched: 2
  ->  Parallel Seq Scan on t  (cost=0..1 rows=10 width=1) (actual time=1..90 rows=10 loops=3)`);
  assert.equal(plan.root.children[0].time, 90);
  assert.equal(plan.root.selfTime, 10);
  const cte = parsePlan(`Limit  (cost=0..1 rows=1 width=1) (actual time=1..100 rows=1 loops=1)
  CTE big
    ->  Seq Scan on t  (cost=0..1 rows=1 width=1) (actual time=1..80 rows=1 loops=1)
  ->  CTE Scan on big  (cost=0..1 rows=1 width=1) (actual time=1..95 rows=1 loops=1)`);
  assert.deepEqual(flatten(cte.root).map((node) => node.selfTime), [5, 80, 15]);
});

test("JSON plans, also with psql decoration", () => {
  const json = JSON.stringify([{ Plan: { "Node Type": "Aggregate", Strategy: "Hashed", "Total Cost": 5, "Plan Rows": 1, Plans: [{ "Node Type": "Seq Scan", "Relation Name": "t", Alias: "x", "Total Cost": 3, "Plan Rows": 1 }] } }], null, 2);
  for (const source of [json, ` QUERY PLAN\n------\n${json.split("\n").map((line) => ` ${line} +`).join("\n")}\n(1 row)`]) {
    const plan = parsePlan(source);
    assert.equal(plan.analyzed, false);
    assert.deepEqual(flatten(plan.root).map((node) => [node.type, node.target]), [["HashAggregate", ""], ["Seq Scan", "t x"]]);
  }
  assert.throws(() => parsePlan("SELECT 1"));
});
