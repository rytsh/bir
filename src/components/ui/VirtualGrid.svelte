<script lang="ts" generics="T">
  import type { Snippet } from "svelte";

  interface Section {
    title?: string;
    items: T[];
  }

  interface Props {
    sections: Section[];
    /** Smallest cell width in pixels; columns stretch to fill the row. */
    cellWidth: number;
    cellHeight: number;
    key: (item: T) => string | number;
    cell: Snippet<[T]>;
    class?: string;
  }

  interface Row {
    id: string;
    top: number;
    height: number;
    title?: string;
    count: number;
    items: T[];
  }

  const HEADER_HEIGHT = 40;
  const OVERSCAN = 240;

  let { sections, cellWidth, cellHeight, key, cell, class: className = "" }: Props = $props();
  let viewport = $state<HTMLDivElement>();
  // The server has no layout, so it renders a typical desktop size.
  let width = $state<number>(1100);
  let height = $state<number>(600);
  let scrollTop = $state<number>(0);

  const columns = $derived(Math.max(1, Math.floor(width / cellWidth)));
  const layout = $derived.by(() => {
    const rows: Row[] = [];
    let top = 0;
    sections.forEach((section, sectionIndex) => {
      if (section.title) {
        rows.push({ id: `h${sectionIndex}`, top, height: HEADER_HEIGHT, title: section.title, count: section.items.length, items: [] });
        top += HEADER_HEIGHT;
      }
      for (let index = 0; index < section.items.length; index += columns) {
        rows.push({ id: `${sectionIndex}-${index}`, top, height: cellHeight, count: 0, items: section.items.slice(index, index + columns) });
        top += cellHeight;
      }
    });
    return { rows, total: top };
  });
  const visible = $derived(layout.rows.filter((row) => row.top + row.height > scrollTop - OVERSCAN && row.top < scrollTop + height + OVERSCAN));

  $effect(() => {
    void sections;
    if (viewport) viewport.scrollTop = 0;
    scrollTop = 0;
  });
</script>

<div bind:this={viewport} class="overflow-y-auto {className}" onscroll={(event) => (scrollTop = event.currentTarget.scrollTop)} bind:clientHeight={height}>
  <div class="relative" style:height="{layout.total}px" bind:clientWidth={width}>
    {#each visible as row (row.id)}
      <div class="absolute inset-x-0" style:top="{row.top}px" style:height="{row.height}px">
        {#if row.title}
          <h2 class="flex h-full items-center gap-1 text-sm font-medium uppercase tracking-wider text-(--color-text-light)">
            {row.title} <span class="font-normal text-(--color-text-muted)">({row.count})</span>
          </h2>
        {:else}
          <div class="grid h-full" style:grid-template-columns="repeat({columns}, minmax(0, 1fr))">
            {#each row.items as item (key(item))}{@render cell(item)}{/each}
          </div>
        {/if}
      </div>
    {/each}
  </div>
</div>
