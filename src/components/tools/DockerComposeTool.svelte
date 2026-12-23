<script lang="ts">
  import { ArrowLeftRight, Download } from "@lucide/svelte";
  import CopyButton from "../ui/CopyButton.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { composeToRun, runToCompose, type ConversionResult } from "../../lib/docker-compose.ts";
  import { downloadBlob, errorMessage } from "../../lib/workbench.ts";

  type Direction = "compose" | "run";

  const SAMPLE_RUN = `docker run -d --name web \\
  -p 8080:80 \\
  -v web-data:/usr/share/nginx/html \\
  -v "$(pwd)/nginx.conf":/etc/nginx/nginx.conf:ro \\
  -e TZ=Europe/Amsterdam \\
  --network backend \\
  --restart unless-stopped \\
  nginx:1.27-alpine`;
  const SAMPLE_COMPOSE = `services:
  api:
    image: ghcr.io/example/api:latest
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgres://app:secret@db:5432/app
    depends_on:
      - db
  db:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: secret
    volumes:
      - pgdata:/var/lib/postgresql/data
volumes:
  pgdata:
`;

  let direction = $state<Direction>("compose");
  let runInput = $state<string>(SAMPLE_RUN);
  let composeInput = $state<string>(SAMPLE_COMPOSE);
  let external = $state<boolean>(false);

  const input = $derived(direction === "compose" ? runInput : composeInput);
  const result = $derived.by((): ConversionResult & { error: string } => {
    if (!input.trim()) return { output: "", warnings: [], error: "" };
    try {
      return { ...(direction === "compose" ? runToCompose(input, external) : composeToRun(input)), error: "" };
    } catch (issue) {
      return { output: "", warnings: [], error: errorMessage(issue) };
    }
  });

  function swap(): void {
    const { output } = result;
    if (direction === "compose") {
      if (output) composeInput = output;
      direction = "run";
    } else {
      if (output) runInput = output;
      direction = "compose";
    }
  }
</script>

<ToolWorkbench>
  <div class="wb-tabs">
    <button class="wb-plain" aria-pressed={direction === "compose"} onclick={() => (direction = "compose")}>docker run → Compose</button>
    <button class="wb-plain" aria-pressed={direction === "run"} onclick={() => (direction = "run")}>Compose → docker run</button>
  </div>
  <div class="wb-toolbar">
    <button onclick={swap} title="Use the result as the new input"><ArrowLeftRight size={14} /> Swap</button>
    {#if direction === "compose"}
      <label class="wb-check"><input type="checkbox" bind:checked={external} /> Use existing volumes and networks</label>
    {/if}
  </div>

  <div class="columns">
    <section class="wb-panel">
      <div class="wb-panel-heading">
        <label for="docker-input">{direction === "compose" ? "docker run command" : "compose.yaml"}</label>
        <span class="wb-spacer"></span>
        <button onclick={() => (direction === "compose" ? (runInput = "") : (composeInput = ""))} disabled={!input}>Clear</button>
      </div>
      {#if direction === "compose"}
        <textarea id="docker-input" class="wb-code editor" bind:value={runInput} spellcheck="false" placeholder="docker run -p 8080:80 nginx"></textarea>
      {:else}
        <textarea id="docker-input" class="wb-code editor" bind:value={composeInput} spellcheck="false" placeholder="services:"></textarea>
      {/if}
    </section>
    <section class="wb-panel">
      <div class="wb-panel-heading">
        <span>{direction === "compose" ? "compose.yaml" : "docker run commands"}</span>
        <span class="wb-spacer"></span>
        <CopyButton text={result.output} />
        <button disabled={!result.output} onclick={() => downloadBlob(result.output, direction === "compose" ? "compose.yaml" : "docker-run.sh", "text/plain")}><Download size={14} /> Download</button>
      </div>
      {#if result.error}
        <p class="wb-error message" role="alert">{result.error}</p>
      {:else}
        <pre class="wb-padded output">{result.output || "The result appears here."}</pre>
      {/if}
    </section>
  </div>

  {#if result.warnings.length}
    <div class="wb-note"><strong>Check these points</strong><ul>{#each result.warnings as warning (warning)}<li>{warning}</li>{/each}</ul></div>
  {/if}
</ToolWorkbench>

<style>
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: 1rem; }
  :global(.workbench) .editor { display: block; border: 0; min-height: 26rem; }
  .output { margin: 0; max-height: 40rem; overflow: auto; white-space: pre; overflow-wrap: normal; }
  .message { margin: 1rem; }
  ul { list-style: disc; padding-left: 1.2rem; }
</style>
