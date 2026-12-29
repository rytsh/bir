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
  const MIN_THUMB_HEIGHT = 32;
  const SCROLLBAR_HIDE_DELAY = 800;

  let { sections, cellWidth, cellHeight, key, cell, class: className = "" }: Props = $props();
  let viewport = $state<HTMLDivElement>();
  // The server has no layout, so it renders a typical desktop size.
  let width = $state<number>(1100);
  let height = $state<number>(600);
  let scrollTop = $state<number>(0);
  let scrollbarVisible = $state<boolean>(false);
  let drag = $state<{ pointerY: number; scrollTop: number } | null>(null);
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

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

  $effect(() => () => clearTimeout(hideTimer));

  const maxScroll = $derived(Math.max(0, layout.total - height));
  const thumbHeight = $derived(maxScroll ? Math.min(height, Math.max(MIN_THUMB_HEIGHT, (height * height) / layout.total)) : 0);
  const thumbTop = $derived(maxScroll ? Math.min(1, Math.max(0, scrollTop / maxScroll)) * (height - thumbHeight) : 0);

  function showScrollbar(): void {
    scrollbarVisible = true;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => (scrollbarVisible = false), SCROLLBAR_HIDE_DELAY);
  }

  function handleScroll(event: UIEvent & { currentTarget: HTMLDivElement }): void {
    scrollTop = event.currentTarget.scrollTop;
    showScrollbar();
  }

  function startDrag(event: PointerEvent & { currentTarget: HTMLDivElement }): void {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag = { pointerY: event.clientY, scrollTop };
  }

  function moveDrag(event: PointerEvent): void {
    showScrollbar();
    if (!drag || !viewport || height <= thumbHeight) return;
    viewport.scrollTop = drag.scrollTop + ((event.clientY - drag.pointerY) * maxScroll) / (height - thumbHeight);
  }

  function endDrag(): void {
    drag = null;
    showScrollbar();
  }
</script>

<div class="relative flex flex-col {className}">
  <div bind:this={viewport} class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" onscroll={handleScroll} bind:clientHeight={height}>
    <div class="relative" style:height="{layout.total}px" bind:clientWidth={width}>
      {#each visible as row (row.id)}
        <div class="absolute inset-x-0" style:top="{row.top}px" style:height="{row.height}px">
          {#if row.title}
            <h2 class="flex h-full items-center gap-1 text-sm font-medium uppercase tracking-wider text-(--color-text-light)">
              {row.title} <span class="font-normal text-(--color-text-muted)">({row.count})</span>
            </h2>
          {:else}
            <div class="mr-px grid h-full" style:grid-template-columns="repeat({columns}, minmax(0, 1fr))">
              {#each row.items as item (key(item))}{@render cell(item)}{/each}
            </div>
          {/if}
        </div>
      {/each}
    </div>
  </div>
  {#if maxScroll > 0}
    <div
      aria-hidden="true"
      class="absolute top-0 right-0 w-2 touch-none bg-(--color-text-muted) transition-opacity duration-200 {scrollbarVisible || drag ? 'opacity-60' : 'pointer-events-none opacity-0'}"
      style:height="{thumbHeight}px"
      style:transform="translateY({thumbTop}px)"
      onpointerdown={startDrag}
      onpointermove={moveDrag}
      onpointerup={endDrag}
      onpointercancel={endDrag}
    ></div>
  {/if}
</div>
