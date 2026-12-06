import { marked } from "marked";
import sanitizeHtml from "sanitize-html";

/** Render admin-authored markdown to safe HTML. */
export function renderMarkdown(md: string) {
  const html = marked.parse(md ?? "", { async: false, gfm: true, breaks: true }) as string;
  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img", "h1", "h2", "iframe"]),
    allowedAttributes: {
      ...sanitizeHtml.defaults.allowedAttributes,
      img: ["src", "alt", "title", "width", "height"],
      iframe: ["src", "width", "height", "allow", "allowfullscreen", "frameborder"],
    },
    allowedIframeHostnames: ["www.youtube.com", "player.vimeo.com", "www.loom.com"],
  });
}
