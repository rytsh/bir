export interface SpeechChunk {
  text: string;
  /** Offset of the chunk in the original text, for word highlighting. */
  start: number;
}

/**
 * Splits text into sentence-sized chunks of at most `maxLength` characters.
 * Chrome stops long utterances after about 15 seconds, so speaking short
 * chunks one after another keeps long texts playing.
 */
export function splitForSpeech(text: string, maxLength = 220): SpeechChunk[] {
  const chunks: SpeechChunk[] = [];
  const sentences = text.matchAll(/[^.!?…。！？\n]*(?:[.!?…。！？]+["'”’)\]]*\s*|\n+|$)/g);
  let current = "";
  let currentStart = 0;
  const push = (): void => {
    if (current.trim()) chunks.push({ text: current, start: currentStart });
    current = "";
  };
  for (const match of sentences) {
    const sentence = match[0];
    const start = match.index!;
    if (!sentence) continue;
    if (sentence.length > maxLength) {
      push();
      // Break very long sentences at commas or spaces.
      let offset = 0;
      while (offset < sentence.length) {
        let end = Math.min(sentence.length, offset + maxLength);
        if (end < sentence.length) {
          const slice = sentence.slice(offset, end);
          const breakAt = Math.max(slice.lastIndexOf(", "), slice.lastIndexOf("; "), slice.lastIndexOf(" "));
          if (breakAt > maxLength / 3) end = offset + breakAt + 1;
        }
        const part = sentence.slice(offset, end);
        if (part.trim()) chunks.push({ text: part, start: start + offset });
        offset = end;
      }
      continue;
    }
    if (current && current.length + sentence.length > maxLength) push();
    if (!current) currentStart = start;
    current += sentence;
  }
  push();
  return chunks;
}
