<script lang="ts">
  import { Check, Copy } from "@lucide/svelte";

  interface Props {
    text: string;
    label?: string;
  }

  let { text, label = "Copy" }: Props = $props();
  let status = $state<"" | "copied" | "failed">("");

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      status = "copied";
    } catch {
      status = "failed";
    }
    setTimeout(() => (status = ""), 1600);
  }
</script>

<button onclick={copy} disabled={!text}>
  {#if status === "copied"}<Check size={14} /> Copied{:else if status === "failed"}Copy failed{:else}<Copy size={14} /> {label}{/if}
</button>
