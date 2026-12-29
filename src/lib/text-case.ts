export type CaseStyle = "camel" | "pascal" | "snake" | "kebab" | "constant";

/** Splits a name at spaces, dashes, underscores, and capital letters. */
export function splitName(text: string): string[] {
  return text
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2")
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
    .split(/[\s\-_]+/)
    .filter(Boolean);
}

const capitalize = (word: string): string => {
  const [first = "", ...rest] = word;
  return first.toUpperCase() + rest.join("").toLowerCase();
};

const JOIN: Record<CaseStyle, (words: string[]) => string> = {
  camel: (words) => words.map((word, index) => (index ? capitalize(word) : word.toLowerCase())).join(""),
  pascal: (words) => words.map(capitalize).join(""),
  snake: (words) => words.join("_").toLowerCase(),
  kebab: (words) => words.join("-").toLowerCase(),
  constant: (words) => words.join("_").toUpperCase(),
};

/** Converts each line on its own and keeps the indentation. */
export function convertCase(text: string, style: CaseStyle): string {
  return text
    .split("\n")
    .map((line) => {
      const [, start, name, end] = /^(\s*)(.*?)(\s*)$/.exec(line)!;
      return start + JOIN[style](splitName(name)) + end;
    })
    .join("\n");
}

export const titleCase = (text: string): string => text.replace(/[\p{L}\p{N}]\S*/gu, capitalize);
