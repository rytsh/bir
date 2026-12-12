<script lang="ts">
  import type { Snippet } from "svelte";
  import "../../styles/workbench.css";

  let { children }: { children: Snippet } = $props();
</script>

<div class="workbench">
  {@render children()}
</div>
