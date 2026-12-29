import DOMPurify from "dompurify";

/** Removes scripts, event handlers, and page-wide styles from HTML that comes from a file or the clipboard. */
export function sanitizeHtml(html: string): string {
  // KaTeX puts the formula source in <semantics> and <annotation>.
  return DOMPurify.sanitize(html, { ADD_TAGS: ["semantics", "annotation"], FORBID_TAGS: ["style", "form"] });
}

/** Keeps only the text formatting that subtitle files use. */
export function sanitizeSubtitle(text: string): string {
  return DOMPurify.sanitize(text.replace(/\r?\n/g, "<br>"), { ALLOWED_TAGS: ["b", "i", "u", "em", "strong", "font", "br"], ALLOWED_ATTR: ["color"] });
}

/** Removes links that run code, such as javascript: links in a document. */
export function removeUnsafeLinks(root: ParentNode): void {
  for (const link of root.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    if (!["http:", "https:", "mailto:", "tel:"].includes(link.protocol)) link.removeAttribute("href");
    else link.rel = "noopener noreferrer";
  }
}

/** Address for showing an SVG as an image, where browsers never run its scripts. */
export function svgImageUrl(svg: string): string {
  // Images need the namespace, which pasted inline SVG often lacks.
  const source = /<svg\b[^>]*\sxmlns\s*=/i.test(svg) ? svg : svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml,${encodeURIComponent(source)}`;
}
