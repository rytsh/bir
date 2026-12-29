export interface MorseStep {
  /** Position of the symbol in the Morse text. */
  index: number;
  /** Which letter, space, or line break the symbol belongs to, counted from 0. */
  token: number;
  signal: boolean;
  /** Length in dots. */
  units: number;
}

/** Playback plan with the standard timing: 1 dot inside a letter, 3 between letters, 7 between words. */
export function morseSteps(morse: string): MorseStep[] {
  const steps: MorseStep[] = [];
  let previousEnd = -1;
  let word = false;
  [...morse.matchAll(/[.-]+|[/|\n]/g)].forEach((match, token) => {
    if (!/[.-]/.test(match[0])) {
      word = true;
      return;
    }
    if (previousEnd >= 0) steps.push({ index: previousEnd, token, signal: false, units: word ? 7 : 3 });
    word = false;
    [...match[0]].forEach((symbol, offset) => {
      if (offset) steps.push({ index: match.index + offset - 1, token, signal: false, units: 1 });
      steps.push({ index: match.index + offset, token, signal: true, units: symbol === "-" ? 3 : 1 });
    });
    previousEnd = match.index + match[0].length - 1;
  });
  return steps;
}
