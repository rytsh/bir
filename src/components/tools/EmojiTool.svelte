<script lang="ts">
  import VirtualGrid from "../ui/VirtualGrid.svelte";
  import { emojiCategories, filterEmojiCategories } from "../../lib/emoji.ts";

  let searchQuery = $state<string>("");
  let copiedEmoji = $state<string | null>(null);
  let selectedCategory = $state<string | null>(null);
  let copyTimer: ReturnType<typeof setTimeout> | undefined;

  const filteredCategories = $derived(filterEmojiCategories(searchQuery, selectedCategory));
  const sections = $derived(filteredCategories.map((category) => ({ title: category.name, items: category.emojis })));

  function copyEmoji(emoji: string): void {
    void navigator.clipboard.writeText(emoji);
    copiedEmoji = emoji;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => (copiedEmoji = null), 700);
  }
</script>

<div class="flex min-h-0 flex-col max-lg:h-[calc(100dvh-6rem)] lg:h-full">
  <div class="mb-4 flex flex-col gap-3 sm:flex-row">
    <input
      type="text"
      bind:value={searchQuery}
      aria-label="Search emojis"
      placeholder="Search emojis (cigarette, sigara, knot, düğüm)..."
      class="w-full flex-1 px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent)"
    />
    <select
      bind:value={selectedCategory}
      aria-label="Emoji category"
      class="w-full sm:w-auto px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) cursor-pointer"
    >
      <option value={null}>All Categories</option>
      {#each emojiCategories as category (category.name)}
        <option value={category.name}>{category.name}</option>
      {/each}
    </select>
  </div>

  {#if sections.length}
    <VirtualGrid {sections} cellWidth={92} cellHeight={74} key={(item) => item.emoji} class="min-h-0 flex-1">
      {#snippet cell(item)}
        <button
          onclick={() => copyEmoji(item.emoji)}
          class="flex min-w-0 flex-col items-center justify-center overflow-hidden border border-(--color-border) p-1 -mr-px -mb-px hover:bg-(--color-bg-alt) {copiedEmoji === item.emoji ? 'bg-(--color-diff-added-bg)' : ''}"
          title={item.desc}
        >
          <span class="text-2xl leading-8">{item.emoji}</span>
          <span class="mt-1 w-full truncate text-center text-[10px] leading-tight text-(--color-text-muted)">{copiedEmoji === item.emoji ? "Copied!" : item.desc}</span>
        </button>
      {/snippet}
    </VirtualGrid>
  {:else}
    <div class="py-12 text-center text-(--color-text-muted)">No emojis found matching "{searchQuery}"</div>
  {/if}
</div>
