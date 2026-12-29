<script lang="ts">
  import CopyButton from "../ui/CopyButton.svelte";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { baseName, findMap, formatResolved, loadSourceMap, parseStack, resolveFrame, type LoadedMap } from "../../lib/stack-trace.ts";
  import { errorMessage } from "../../lib/workbench.ts";

  const SAMPLE_STACK = `TypeError: Cannot read properties of undefined (reading 'name')
    at t (https://example.com/assets/app.min.js:1:27)
    at https://example.com/assets/app.min.js:1:52`;
  const SAMPLE_MAP = JSON.stringify({
    version: 3,
    file: "app.min.js",
    sources: ["src/greet.ts"],
    sourcesContent: ["export function greet(user: User): string {\n  return user.name;\n}\n\nconsole.log(greet(users[0]));\n"],
    names: ["greet", "user", "name"],
    mappings: "AAAA,SAAgBA,EAAMC,GACpB,OAAOA,EAAKC,IACd,CAEA,QAAQ,IAAIF,EAAM,MAAM",
  });

  let stack = $state<string>("");
  let maps = $state.raw<LoadedMap[]>([]);
  let error = $state<string>("");

  const lines = $derived(parseStack(stack));
  const frames = $derived(lines.map((line) => {
    const map = line.frame && findMap(line.frame, maps);
    return { ...line, map, resolved: line.frame && map ? resolveFrame(line.frame, map) : null };
  }));
  const missing = $derived([...new Set(frames.flatMap(({ frame, map }) => (frame && !map ? [baseName(frame.file)] : [])))].filter(Boolean));
  const output = $derived(formatResolved(lines, maps));

  async function addFiles(files: File[]): Promise<void> {
    error = "";
    const loaded: LoadedMap[] = [];
    const errors: string[] = [];
    for (const file of files) {
      try {
        loaded.push(loadSourceMap(file.name, await file.text()));
      } catch (issue) {
        errors.push(errorMessage(issue));
      }
    }
    maps = [...maps.filter((map) => !loaded.some((item) => item.file === map.file)), ...loaded];
    error = errors.join(". ");
  }

  function sample(): void {
    stack = SAMPLE_STACK;
    maps = [loadSourceMap("app.min.js.map", SAMPLE_MAP)];
    error = "";
  }
</script>

<ToolWorkbench>
  <section class="wb-panel">
    <div class="wb-panel-heading"><label for="stack-input">Stack trace</label><span class="wb-spacer"></span><button onclick={sample}>Sample</button><button onclick={() => { stack = ""; maps = []; error = ""; }}>Clear</button></div>
    <textarea id="stack-input" class="wb-code editor" bind:value={stack} spellcheck="false" placeholder="Paste an error from Chrome, Firefox, Safari, or Node.js"></textarea>
  </section>
  <FileDropZone multiple compact title="Add source maps" hint="Drop .map files, or .js files with an inline source map. Files stay on your device." accept=".map,.json,.js,.mjs,.cjs" onfiles={addFiles} />
  {#if maps.length}
    <div class="wb-toolbar">{#each maps as map (map.file)}<span class="wb-chip">{map.name} <button class="wb-plain" aria-label={`Remove ${map.name}`} onclick={() => (maps = maps.filter((item) => item !== map))}>×</button></span>{/each}</div>
  {/if}
  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}
  {#if missing.length}<p class="wb-note">Source map needed for: {missing.join(", ")}</p>{/if}

  {#if frames.some((item) => item.resolved)}
    <section class="wb-panel">
      <div class="wb-panel-heading">Original positions<span class="wb-spacer"></span><CopyButton text={output} label="Copy stack trace" /></div>
      <ol>
        {#each frames as { raw, frame, map, resolved }, index (index)}
          <li>
            {#if resolved}
              <details open={frames.findIndex((item) => item.resolved) === index}>
                <summary><strong class="wb-mono">{resolved.source}:{resolved.line}:{resolved.column}</strong>{#if resolved.name} <span class="wb-mono wb-muted">{resolved.name}</span>{/if}</summary>
                {#if resolved.snippet.length}
                  <pre>{#each resolved.snippet as line (line.number)}<span class:current={line.current}><i>{line.number}</i>{line.text}{"\n"}</span>{/each}</pre>
                {:else}<p class="wb-small wb-muted">The source map does not include the source code.</p>{/if}
              </details>
            {:else}
              <span class="wb-mono wb-muted">{raw.trim()}</span>{#if frame && map} <span class="wb-small wb-muted">(not in the source map)</span>{/if}
            {/if}
          </li>
        {/each}
      </ol>
    </section>
  {/if}
</ToolWorkbench>

<style>
  :global(.workbench) .editor { display: block; border: 0; min-height: 10rem; }
  ol { margin: 0; padding: 0; list-style: none; }
  li { padding: .5rem .75rem; border-top: 1px solid var(--color-border); overflow-wrap: anywhere; }
  summary { cursor: pointer; }
  pre { margin: .5rem 0 0; overflow-x: auto; background: var(--color-bg); font-size: .8rem; }
  pre span { display: block; padding: 0 .5rem; }
  pre i { display: inline-block; width: 3rem; color: var(--color-text-muted); font-style: normal; user-select: none; }
  .current { background: color-mix(in srgb, #eab308 25%, transparent); }
</style>
