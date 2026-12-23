<script lang="ts">
  import { Download } from "@lucide/svelte";
  import CopyButton from "../ui/CopyButton.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { buildGitignore, checkIgnore, parseIgnore, TEMPLATES } from "../../lib/gitignore.ts";
  import { downloadBlob } from "../../lib/workbench.ts";

  const groups = [...new Set(TEMPLATES.map((item) => item.group))];
  const TITLES: Record<string, string> = { Language: "Languages", Framework: "Frameworks", Tool: "Tools", Editor: "Editors", System: "Systems" };

  let selected = $state<string[]>(["node", "env", "macos"]);
  let custom = $state<string>("");
  let query = $state<string>("");
  let ownFile = $state<boolean>(false);
  let own = $state<string>("");
  let paths = $state<string>("node_modules/react/index.js\n.env\n.env.example\nsrc/app.ts\ndist/");

  const output = $derived(buildGitignore(selected, custom));
  const rules = $derived(parseIgnore(ownFile ? own : output));
  const results = $derived(paths.split("\n").map((path) => path.trim()).filter(Boolean).map((path) => ({ path, ...checkIgnore(rules, path) })));

  const matches = (label: string): boolean => label.toLowerCase().includes(query.trim().toLowerCase());
  const toggle = (id: string): void => void (selected = selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]);
</script>

<ToolWorkbench>
  <div class="columns">
    <section class="wb-panel wb-padded stack">
      <div class="wb-toolbar">
        <input class="grow" type="search" bind:value={query} placeholder="Find a language or tool" aria-label="Find a template" />
        <button onclick={() => (selected = [])} disabled={!selected.length}>Clear</button>
      </div>
      {#each groups as group (group)}
        {@const items = TEMPLATES.filter((item) => item.group === group && matches(item.label))}
        {#if items.length}
          <div>
            <h2 class="wb-small wb-muted">{TITLES[group]}</h2>
            <div class="chips">{#each items as item (item.id)}<button aria-pressed={selected.includes(item.id)} onclick={() => toggle(item.id)}>{item.label}</button>{/each}</div>
          </div>
        {/if}
      {/each}
      <label class="wb-field">Your own rules<textarea class="wb-mono" rows="3" bind:value={custom} spellcheck="false" placeholder="/data/"></textarea></label>
    </section>
    <section class="wb-panel">
      <div class="wb-panel-heading"><span>.gitignore</span><span class="wb-spacer"></span><CopyButton text={output} /><button disabled={!output} onclick={() => downloadBlob(output, ".gitignore", "text/plain")}><Download size={14} /> Download</button></div>
      <pre class="wb-padded output">{output || "Choose at least one template."}</pre>
    </section>
  </div>

  <section class="wb-panel">
    <div class="wb-panel-heading"><span>Test paths</span><span class="wb-spacer"></span><label class="wb-check"><input type="checkbox" bind:checked={ownFile} /> Use another .gitignore</label></div>
    <div class="wb-padded stack">
      {#if ownFile}<label class="wb-field">Your .gitignore<textarea class="wb-mono" rows="7" bind:value={own} spellcheck="false" placeholder="*.log"></textarea></label>{/if}
      <label class="wb-field">Paths, one per line. End a folder with /<textarea class="wb-mono" rows="5" bind:value={paths} spellcheck="false"></textarea></label>
    </div>
    {#if results.length}
      <div class="wb-scroll"><table>
        <thead><tr><th>Path</th><th>Result</th><th>Rule</th></tr></thead>
        <tbody>{#each results as result, index (index)}
          <tr>
            <td class="wb-mono">{result.path}</td>
            <td class:ignored={result.ignored}>{result.ignored ? "Ignored" : "Tracked"}</td>
            <td>{#if result.rule}<code class="wb-mono">{result.rule.text}</code> <span class="wb-small wb-muted">line {result.rule.line}{result.parent ? `, matches the folder ${result.parent}` : ""}</span>{:else}<span class="wb-muted">No rule matches</span>{/if}</td>
          </tr>
        {/each}</tbody>
      </table></div>
    {/if}
  </section>
  <p class="wb-small wb-muted">Rules do not affect files that Git already tracks. To stop tracking one, run <code class="wb-mono">git rm --cached &lt;file&gt;</code>.</p>
</ToolWorkbench>

<style>
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; align-items: start; }
  .stack { display: flex; flex-direction: column; gap: 1rem; }
  .grow { flex: 1; }
  .chips { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .4rem; }
  :global(.workbench) .chips button { min-height: 2rem; padding: .25rem .65rem; font-size: .8rem; }
  .output { margin: 0; max-height: 42rem; overflow: auto; }
  .ignored { color: #dc2626; }
</style>
