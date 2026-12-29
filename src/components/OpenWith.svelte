<script lang="ts">
  import { onMount } from "svelte";
  import { navigate } from "astro:transitions/client";
  import FileDropZone from "./ui/FileDropZone.svelte";
  import ToolWorkbench from "./ui/ToolWorkbench.svelte";
  import { getAllTools } from "../data/tools.ts";
  import { normalizePagePath } from "../lib/paths.ts";
  import { findTargets, setPendingItem, type OpenItem } from "../lib/open-with.ts";
  import { formatBytes } from "../lib/workbench.ts";

  interface LaunchQueue {
    setConsumer(consumer: (params: { files?: readonly FileSystemFileHandle[] }) => void): void;
  }

  const tools = new Map(getAllTools().map((tool) => [tool.id, tool]));

  let item = $state.raw<OpenItem>({ files: [], text: "" });
  let error = $state("");

  const matches = $derived(findTargets(item).flatMap((target) => tools.get(target.toolId) ?? []));

  onMount(() => {
    const shared = new URLSearchParams(location.search).get("shared");
    if (shared) {
      history.replaceState(history.state, "", location.pathname);
      if (shared === "failed") error = "The shared item could not be read. Open the file here instead.";
      else void readShared();
    }
    (window as Window & { launchQueue?: LaunchQueue }).launchQueue?.setConsumer(async ({ files }) => {
      if (!files?.length) return;
      try {
        item = { files: await Promise.all(files.map((handle) => handle.getFile())), text: "" };
      } catch {
        error = "The file could not be read. Open it here instead.";
      }
    });
  });

  async function readShared(): Promise<void> {
    const cache = await caches.open("shared-items");
    const files: File[] = [];
    for (let index = 0; ; index++) {
      const response = await cache.match(`/open/shared/${index}`);
      if (!response) break;
      files.push(new File([await response.blob()], decodeURIComponent(response.headers.get("X-File-Name") ?? "file"), { type: response.headers.get("Content-Type") ?? "" }));
    }
    const text = (await (await cache.match("/open/shared/text"))?.text()) ?? "";
    await caches.delete("shared-items");
    item = { files, text };
    if (!files.length && !text) error = "Nothing was shared.";
  }

  function open(toolId: string, path: string): void {
    setPendingItem(toolId, { files: [...item.files], text: item.text });
    void navigate(normalizePagePath(path));
  }
</script>

<ToolWorkbench>
  <FileDropZone multiple compact={item.files.length > 0} title="Open files" hint="Choose a file to see which tools can open it. Files stay on your device." onfiles={(files) => { error = ""; item = { files, text: "" }; }} />
  {#if !item.files.length}
    <label class="wb-field">Or paste text or a link<textarea class="wb-code text" value={item.text} oninput={(event) => { error = ""; item = { files: [], text: event.currentTarget.value }; }} spellcheck="false"></textarea></label>
  {/if}
  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}

  {#if item.files.length}
    <ul class="files">{#each item.files as file, index (index)}<li class="wb-mono">{file.name} <span class="wb-muted">{formatBytes(file.size)}</span></li>{/each}</ul>
  {/if}
  {#if matches.length}
    <section class="wb-panel" aria-live="polite">
      <div class="wb-panel-heading">Open with</div>
      <div class="tools">
        {#each matches as tool (tool.id)}
          <button class="wb-plain" onclick={() => open(tool.id, tool.path)}><span aria-hidden="true">{tool.icon}</span><span><strong>{tool.name}</strong><span class="wb-small wb-muted description">{tool.description}</span></span></button>
        {/each}
      </div>
    </section>
  {/if}
</ToolWorkbench>

<style>
  :global(.workbench) .text { min-height: 7rem; }
  .files { margin: 0; padding: 0; list-style: none; line-height: 1.7; }
  .tools { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr)); }
  .tools button { display: flex; gap: .75rem; padding: .8rem 1rem; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  .tools button:hover { background: var(--color-bg); }
  .tools strong { display: block; font-weight: 500; }
  .description { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
</style>
