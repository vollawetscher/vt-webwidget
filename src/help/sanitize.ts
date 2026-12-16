const ALLOWED_TAGS = new Set([
  "a",
  "blockquote",
  "br",
  "code",
  "div",
  "em",
  "figcaption",
  "figure",
  "h2",
  "h3",
  "h4",
  "h5",
  "hr",
  "iframe",
  "img",
  "li",
  "ol",
  "p",
  "pre",
  "span",
  "strong",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tr",
  "ul",
]);

const VIDEO_HOSTS = new Set(["media.video.taxi", "service.video.taxi"]);

function httpsUrl(value: string) {
  try {
    const url = new URL(value, "https://support.video.taxi");
    if (url.protocol !== "https:") return null;
    return url;
  } catch {
    return null;
  }
}

function localHref(value: string) {
  const article = value.match(/\/hc\/[^/]+\/articles\/(\d+)/);
  if (article && articleIdsHas(Number(article[1]))) return `/artikel/${article[1]}`;
  const category = value.match(/\/hc\/[^/]+\/categories\/(\d+)/);
  if (category && categoryIdsHas(Number(category[1]))) return `/kategorie/${category[1]}`;
  return null;
}

let articleIdsHas = (_id: number) => false;
let categoryIdsHas = (_id: number) => false;

function cleanHref(value: string) {
  const trimmed = value.trim();
  if (trimmed.startsWith("mailto:")) {
    return /^mailto:[^\s]+$/i.test(trimmed) ? trimmed : null;
  }
  const local = localHref(trimmed);
  if (local) return local;
  const url = httpsUrl(trimmed.startsWith("http://") ? trimmed.replace(/^http:/, "https:") : trimmed);
  if (!url) return null;
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const fromPath = localHref(`${url.pathname}${url.search}`);
  if (fromPath && (url.hostname === "support.video.taxi" || url.hostname.endsWith(".zendesk.com"))) {
    return fromPath;
  }
  if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  return null;
}

function numericAttr(value: string | null) {
  if (!value) return null;
  return /^\d{1,4}$/.test(value) ? value : null;
}

function rewriteElement(element: HTMLElement) {
  const tag = element.tagName.toLowerCase();
  if (tag === "script" || tag === "style" || (tag === "iframe" && !keepIframe(element))) {
    element.remove();
    return;
  }
  if (!ALLOWED_TAGS.has(tag)) {
    unwrap(element);
    return;
  }

  if (tag === "a") {
    const href = cleanHref(element.getAttribute("href") ?? "");
    stripAttributes(element);
    if (!href) {
      unwrap(element);
      return;
    }
    element.setAttribute("href", href);
    if (/^https?:/i.test(href)) {
      element.setAttribute("target", "_blank");
      element.setAttribute("rel", "noopener noreferrer");
    }
  } else if (tag === "img") {
    const src = httpsUrl(element.getAttribute("src") ?? "");
    const alt = element.getAttribute("alt") ?? "";
    const width = numericAttr(element.getAttribute("width"));
    const height = numericAttr(element.getAttribute("height"));
    stripAttributes(element);
    if (!src) {
      element.remove();
      return;
    }
    element.setAttribute("src", src.href);
    element.setAttribute("alt", alt);
    element.setAttribute("loading", "lazy");
    if (width) element.setAttribute("width", width);
    if (height) element.setAttribute("height", height);
  } else if (tag === "iframe") {
    const src = httpsUrl(element.getAttribute("src") ?? "");
    const title = element.getAttribute("title") ?? "Video";
    const width = numericAttr(element.getAttribute("width"));
    const height = numericAttr(element.getAttribute("height"));
    const allow = element.getAttribute("allow");
    const fullscreen = element.hasAttribute("allowfullscreen");
    stripAttributes(element);
    if (!src || !VIDEO_HOSTS.has(src.hostname)) {
      element.remove();
      return;
    }
    element.setAttribute("src", src.href);
    element.setAttribute("title", title.slice(0, 180));
    element.setAttribute("loading", "lazy");
    element.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    if (width) element.setAttribute("width", width);
    if (height) element.setAttribute("height", height);
    if (allow && /^[a-z0-9\-; ]+$/i.test(allow)) element.setAttribute("allow", allow);
    if (fullscreen) element.setAttribute("allowfullscreen", "allowfullscreen");
  } else if (tag === "td" || tag === "th") {
    const colspan = numericAttr(element.getAttribute("colspan"));
    const rowspan = numericAttr(element.getAttribute("rowspan"));
    stripAttributes(element);
    if (colspan) element.setAttribute("colspan", colspan);
    if (rowspan) element.setAttribute("rowspan", rowspan);
  } else {
    stripAttributes(element);
  }

  const children = [...element.childNodes];
  for (const child of children) visit(child);
}

function keepIframe(element: HTMLElement) {
  const src = httpsUrl(element.getAttribute("src") ?? "");
  return Boolean(src && VIDEO_HOSTS.has(src.hostname));
}

function stripAttributes(element: HTMLElement) {
  for (const attr of [...element.attributes]) element.removeAttribute(attr.name);
}

function unwrap(element: HTMLElement) {
  const parent = element.parentNode;
  const moved = [...element.childNodes];
  if (parent) {
    for (const child of moved) parent.insertBefore(child, element);
  }
  element.remove();
  for (const child of moved) visit(child);
}

function visit(node: Node) {
  if (node.nodeType === Node.COMMENT_NODE) {
    node.parentNode?.removeChild(node);
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  rewriteElement(node as HTMLElement);
}

export function sanitizeArticleHtml(
  html: string,
  known: { articles: Set<number>; categories: Set<number> },
) {
  articleIdsHas = (id) => known.articles.has(id);
  categoryIdsHas = (id) => known.categories.has(id);
  const doc = new DOMParser().parseFromString(html, "text/html");
  const children = [...doc.body.childNodes];
  for (const child of children) visit(child);
  return doc.body.innerHTML;
}

export function articlePlainText(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
}
