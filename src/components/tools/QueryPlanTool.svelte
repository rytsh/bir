<script lang="ts">
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { flatten, parsePlan, type PlanNode, type QueryPlan } from "../../lib/query-plan.ts";
  import { errorMessage } from "../../lib/workbench.ts";

  const SAMPLE = `Sort  (cost=9845.12..9857.62 rows=5000 width=72) (actual time=182.410..184.022 rows=48210 loops=1)
  Sort Key: o.created_at DESC
  Sort Method: external merge  Disk: 3920kB
  ->  Hash Join  (cost=280.00..9537.93 rows=5000 width=72) (actual time=3.912..141.337 rows=48210 loops=1)
        Hash Cond: (o.customer_id = c.id)
        ->  Seq Scan on orders o  (cost=0.00..8934.00 rows=5000 width=40) (actual time=0.021..118.604 rows=48210 loops=1)
              Filter: (status = 'open'::text)
              Rows Removed by Filter: 951790
        ->  Hash  (cost=155.00..155.00 rows=10000 width=40) (actual time=3.804..3.805 rows=10000 loops=1)
              Buckets: 16384  Batches: 1  Memory Usage: 832kB
              ->  Seq Scan on customers c  (cost=0.00..155.00 rows=10000 width=40) (actual time=0.008..1.420 rows=10000 loops=1)
Planning Time: 0.412 ms
Execution Time: 187.905 ms`;

  let input = $state<string>("");
  let selectedId = $state<number>(0);

  const result = $derived.by((): { plan: QueryPlan | null; error: string } => {
    if (!input.trim()) return { plan: null, error: "" };
    try {
      return { plan: parsePlan(input), error: "" };
    } catch (issue) {
      return { plan: null, error: errorMessage(issue) };
    }
  });
  const plan = $derived(result.plan);
  const nodes = $derived(plan ? flatten(plan.root) : []);
  const selected = $derived(nodes.find((node) => node.id === selectedId) ?? nodes[0]);
  const problems = $derived(nodes.filter((node) => node.warnings.length));
  const childCost = (node: PlanNode): number => node.children.reduce((sum, child) => sum + (child.totalCost ?? 0), 0);
  const total = $derived(plan ? (plan.analyzed ? plan.root.time : plan.root.totalCost) || 1 : 1);
  const weight = (node: PlanNode): number => {
    const own = plan?.analyzed ? node.selfTime ?? 0 : Math.max(0, (node.totalCost ?? 0) - childCost(node));
    return Math.min(1, own / total);
  };
  const ms = (value: number | null): string => (value === null ? "—" : `${value.toLocaleString(undefined, { maximumFractionDigits: value < 10 ? 3 : 1 })} ms`);
  const count = (value: number | null): string => (value === null ? "—" : value.toLocaleString());
</script>

{#snippet tree(node: PlanNode)}
  <li>
    <button class="wb-plain node" class:active={node.id === selected?.id} aria-pressed={node.id === selected?.id} onclick={() => (selectedId = node.id)}>
      <span class="bar" style={`width: ${weight(node) * 100}%`}></span>
      <span class="name">{#if node.label}<em>{node.label}</em> {/if}<strong>{node.type}</strong> <span class="wb-mono wb-small">{node.target}</span></span>
      <span class="wb-small numbers">
        {#if node.warnings.length}<span class="warn" title={node.warnings.join("\n")}>⚠ {node.warnings.length}</span>{/if}
        {#if node.neverExecuted}not run{:else if plan?.analyzed}{ms(node.selfTime)} · {count(node.actualRows)} rows{:else}cost {count(node.totalCost)}{/if}
      </span>
    </button>
    {#if node.children.length}<ul>{#each node.children as child (child.id)}{@render tree(child)}{/each}</ul>{/if}
  </li>
{/snippet}

<ToolWorkbench>
  <section class="wb-panel">
    <div class="wb-panel-heading"><label for="plan-input">PostgreSQL plan</label><span class="wb-spacer"></span><button onclick={() => (input = SAMPLE)}>Sample</button><button onclick={() => (input = "")} disabled={!input}>Clear</button></div>
    <textarea id="plan-input" class="wb-code editor" bind:value={input} spellcheck="false" placeholder="Paste the output of EXPLAIN (ANALYZE, BUFFERS), as text or JSON"></textarea>
  </section>
  {#if result.error}<p class="wb-error" role="alert">{result.error}</p>{/if}

  {#if plan && selected}
    {#if !plan.analyzed}<p class="wb-note">This plan has only estimates. EXPLAIN ANALYZE also measures time and rows, but it runs the query.</p>{/if}
    {#if problems.length}
      <section class="wb-panel">
        <div class="wb-panel-heading">Points to check</div>
        <table><tbody>{#each problems as node (node.id)}{#each node.warnings as warning (warning)}<tr class="wb-clickable" onclick={() => (selectedId = node.id)}><td><button class="wb-plain link">{node.type} {node.target}</button></td><td>{warning}</td></tr>{/each}{/each}</tbody></table>
      </section>
    {/if}
    <div class="columns">
      <section class="wb-panel">
        <div class="wb-panel-heading">Steps<span class="wb-small wb-muted">{plan.executionTime !== null ? `${ms(plan.executionTime)} execution` : ""}{plan.planningTime !== null ? ` · ${ms(plan.planningTime)} planning` : ""}</span></div>
        <div class="wb-scroll"><ul class="root">{@render tree(plan.root)}</ul></div>
        <p class="wb-padded wb-small wb-muted">Bars show the share of {plan.analyzed ? "time" : "cost"} spent in the step itself.</p>
      </section>
      <section class="wb-panel">
        <div class="wb-panel-heading">{selected.type}</div>
        <dl class="wb-detail-grid wb-padded">
          {#if selected.target}<dt>On</dt><dd class="wb-mono">{selected.target}</dd>{/if}
          {#if selected.time !== null}<dt>Own time</dt><dd>{ms(selected.selfTime)}</dd><dt>With child steps</dt><dd>{ms(selected.time)}</dd>{/if}
          {#if selected.actualRows !== null}<dt>Rows</dt><dd>{count(selected.actualRows)}{(selected.loops ?? 1) > 1 ? ` in each of ${count(selected.loops)} loops` : ""}</dd>{/if}
          <dt>Estimated rows</dt><dd>{count(selected.planRows)}</dd>
          <dt>Cost</dt><dd>{count(selected.startupCost)} to {count(selected.totalCost)}</dd>
          {#each selected.details as [name, value], index (index)}<dt>{name}</dt><dd class="wb-mono">{value}</dd>{/each}
        </dl>
      </section>
    </div>
  {/if}
</ToolWorkbench>

<style>
  :global(.workbench) .editor { display: block; border: 0; min-height: 12rem; white-space: pre; }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: 1rem; align-items: start; }
  ul { list-style: none; margin: 0; padding: 0 0 0 1rem; border-left: 1px solid var(--color-border); }
  .root { padding: .5rem; border: 0; min-width: 24rem; }
  :global(.workbench) .node { position: relative; display: flex; justify-content: space-between; gap: 1rem; width: 100%; padding: .35rem .5rem; text-align: left; }
  :global(.workbench) .node.active { outline: 1px solid var(--color-accent); outline-offset: -1px; }
  .bar { position: absolute; inset: 0 auto 0 0; background: color-mix(in srgb, #f97316 28%, transparent); pointer-events: none; }
  .name, .numbers { position: relative; }
  .numbers { white-space: nowrap; color: var(--color-text-muted); }
  .warn { color: #ca8a04; }
  .link { text-align: left; text-decoration: underline; }
  dd { overflow-wrap: anywhere; }
</style>
