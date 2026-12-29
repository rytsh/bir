const BLOCK = "address|article|aside|base|blockquote|body|br|col|colgroup|dd|details|dialog|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|head|header|hr|html|legend|li|link|main|meta|nav|ol|option|p|section|summary|table|tbody|td|tfoot|th|thead|title|tr|ul|script|style|template|!doctype";
const BLOCK_SPACE = new RegExp(`\\s*(</?(?:${BLOCK})\\b[^>]*>)\\s*`, "gi");

/** Removes comments and extra spaces. Text, attributes, and preformatted elements stay the same. */
export function minifyHtml(html: string): string {
  return html
    .split(/(<(pre|textarea|script|style)\b[\s\S]*?<\/\2\s*>)/gi)
    .map((part, index) => {
      // split() also returns the captured tag name.
      if (index % 3 === 2) return "";
      if (index % 3 === 1) return part;
      return part
        .replace(/<!--(?!\[if)[\s\S]*?-->/gi, "")
        .replace(/(<(?:"[^"]*"|'[^']*'|[^'">])*>)|\s+/g, (_, tag?: string) => tag ?? " ")
        .replace(BLOCK_SPACE, "$1");
    })
    .join("")
    .trim();
}
