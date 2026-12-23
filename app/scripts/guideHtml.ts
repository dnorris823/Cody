// Turns app/guide/guide.md into one self-contained HTML page, docs/guide.html,
// that the family can open on a phone before Cody is reachable.
//
// The guide uses a small part of Markdown: headings, paragraphs, lists,
// tables, bold, inline code, links and screenshots on their own line. This
// reads exactly that part, so the page needs no Markdown library. Screenshots
// are inlined as data URLs, so the page is one file that works offline.

export type LoadImage = (path: string) => { mime: string; base64: string };

interface Heading {
  level: number;
  text: string;
  id: string;
}

/** A heading's anchor, the way GitHub makes one: "Cody's questions" becomes "codys-questions". */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s/g, "-");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Bold, inline code and links. Code spans are set aside first, so nothing inside them changes. */
export function inline(text: string): string {
  const code: string[] = [];
  let out = text.replace(/`([^`]+)`/g, (_, body: string) => {
    code.push(`<code>${escapeHtml(body)}</code>`);
    return `\uE000${code.length - 1}\uE000`;
  });
  out = escapeHtml(out);
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, href: string) => {
    const external = /^https?:/.test(href);
    return `<a href="${href}"${external ? ' rel="noopener"' : ""}>${label}</a>`;
  });
  return out.replace(/\uE000(\d+)\uE000/g, (_, i: string) => code[Number(i)] ?? "");
}

const IMAGE = /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/;
const BULLET = /^- (.*)$/;
const NUMBERED = /^\d+\. (.*)$/;

function cells(row: string): string[] {
  return row
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());
}

/** Lines of one list item: its first line, then any lines indented under it. */
function listItems(lines: string[], start: number, marker: RegExp): [string[], number] {
  const items: string[] = [];
  let i = start;
  while (i < lines.length) {
    const match = (lines[i] ?? "").match(marker);
    if (!match) break;
    let item = match[1] ?? "";
    i++;
    while (i < lines.length && /^ {2,}\S/.test(lines[i] ?? "")) {
      item += ` ${(lines[i] ?? "").trim()}`;
      i++;
    }
    items.push(item);
  }
  return [items, i];
}

/** The guide's body as HTML, plus its headings for the contents list. */
export function renderBody(
  markdown: string,
  loadImage: LoadImage,
): { title: string; intro: string; body: string; headings: Heading[] } {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const headings: Heading[] = [];
  const out: string[] = [];
  let title = "";
  let intro = "";
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (line.trim() === "") {
      i++;
      continue;
    }

    const heading = line.match(/^(#{1,3}) (.*)$/);
    if (heading) {
      const level = heading[1]?.length ?? 1;
      const text = heading[2] ?? "";
      if (level === 1) {
        title = text;
      } else {
        const id = slug(text);
        headings.push({ level, text, id });
        if (level === 2 && headings.filter((h) => h.level === 2).length > 1) {
          out.push('<p class="to-top"><a href="#contents">Back to contents</a></p>');
        }
        out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
      }
      i++;
      continue;
    }

    const image = line.match(IMAGE);
    if (image) {
      const alt = image[1] ?? "";
      const { mime, base64 } = loadImage(image[2] ?? "");
      out.push(
        `<figure><img src="data:${mime};base64,${base64}" alt="${escapeHtml(alt)}" loading="lazy"><figcaption>${inline(alt)}</figcaption></figure>`,
      );
      i++;
      continue;
    }

    if (line.startsWith("|")) {
      const rows: string[] = [];
      while (i < lines.length && (lines[i] ?? "").startsWith("|")) rows.push(lines[i++] ?? "");
      const [head, , ...body] = rows;
      const th = cells(head ?? "")
        .map((c) => `<th scope="col">${inline(c)}</th>`)
        .join("");
      const trs = body
        .map(
          (r) =>
            `<tr>${cells(r)
              .map((c) => `<td>${inline(c)}</td>`)
              .join("")}</tr>`,
        )
        .join("\n");
      out.push(
        `<div class="table"><table><thead><tr>${th}</tr></thead><tbody>\n${trs}\n</tbody></table></div>`,
      );
      continue;
    }

    if (BULLET.test(line) || NUMBERED.test(line)) {
      const numbered = NUMBERED.test(line);
      const [items, next] = listItems(lines, i, numbered ? NUMBERED : BULLET);
      const tag = numbered ? "ol" : "ul";
      out.push(`<${tag}>\n${items.map((it) => `<li>${inline(it)}</li>`).join("\n")}\n</${tag}>`);
      i = next;
      continue;
    }

    const para: string[] = [];
    while (i < lines.length) {
      const l = lines[i] ?? "";
      if (l.trim() === "" || /^(#|\||!\[|- |\d+\. )/.test(l)) break;
      para.push(l.trim());
      i++;
    }
    // Nothing above reads this line, such as a "####" heading. Say so, or the loop
    // never ends.
    if (para.length === 0) throw new Error(`The guide builder can't read this line: ${line}`);
    // Paragraphs under the title, before the first section, open the page.
    // The first one is the lead.
    if (headings.length === 0) {
      intro += `<p${intro === "" ? ' class="lead"' : ""}>${inline(para.join(" "))}</p>\n`;
    } else {
      out.push(`<p>${inline(para.join(" "))}</p>`);
    }
  }

  return { title, intro, body: out.join("\n"), headings };
}

const STYLE = `
:root {
  color-scheme: light dark;
  --bg: #f6f1e8;
  --surface: #fffdf8;
  --text: #2b2620;
  --muted: #6b6258;
  --line: #e2d8c8;
  --accent: #2a3f9a;
  --accent-soft: #e4e8f7;
  --code: #efe7da;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: #1b1916;
    --surface: #24211d;
    --text: #ece5da;
    --muted: #a89f93;
    --line: #3a352e;
    --accent: #9fb0f2;
    --accent-soft: #2b3152;
    --code: #2f2b25;
  }
}
:root[data-theme="dark"] {
  --bg: #1b1916;
  --surface: #24211d;
  --text: #ece5da;
  --muted: #a89f93;
  --line: #3a352e;
  --accent: #9fb0f2;
  --accent-soft: #2b3152;
  --code: #2f2b25;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; scroll-behavior: smooth; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font: 17px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
main { max-width: 680px; margin: 0 auto; padding: 32px 16px 64px; }
header { margin-bottom: 28px; }
h1 { font-size: 2.1rem; line-height: 1.15; margin: 0 0 12px; letter-spacing: -0.01em; }
.lead { font-size: 1.15rem; }
header p { color: var(--muted); }
header .lead { color: var(--text); }
h2 {
  font-size: 1.5rem;
  line-height: 1.25;
  margin: 48px 0 12px;
  padding-top: 24px;
  border-top: 1px solid var(--line);
}
h3 { font-size: 1.15rem; margin: 28px 0 8px; }
h2, h3 { scroll-margin-top: 16px; }
p, ul, ol { margin: 0 0 14px; }
ul, ol { padding-left: 1.3em; }
li { margin: 4px 0; }
a { color: var(--accent); text-underline-offset: 2px; }
code {
  background: var(--code);
  border-radius: 6px;
  padding: 1px 6px;
  font-size: 0.88em;
  overflow-wrap: anywhere;
}
strong { font-weight: 650; }
nav.contents {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 16px 20px;
}
nav.contents h2 { margin: 0 0 8px; padding: 0; border: 0; font-size: 1.1rem; }
nav.contents ol { margin: 0; padding-left: 1.4em; columns: 2 220px; column-gap: 24px; }
nav.contents li { break-inside: avoid; }
nav.contents a { text-decoration: none; }
.to-top { margin: 32px 0 0; font-size: 0.9rem; }
figure { margin: 20px auto 24px; max-width: 300px; text-align: center; }
figure img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 20px;
  border: 1px solid var(--line);
  background: var(--surface);
}
figcaption { color: var(--muted); font-size: 0.9rem; margin-top: 8px; }
.table { overflow-x: auto; margin: 0 0 18px; -webkit-overflow-scrolling: touch; }
table {
  border-collapse: collapse;
  width: 100%;
  font-size: 0.95rem;
  background: var(--surface);
  border-radius: 12px;
  overflow: hidden;
}
th, td { text-align: left; vertical-align: top; padding: 8px 12px; border-bottom: 1px solid var(--line); }
thead th { background: var(--accent-soft); font-weight: 650; }
tbody tr:last-child td { border-bottom: 0; }
footer { margin-top: 48px; color: var(--muted); font-size: 0.9rem; }
`;

/** The whole page. */
export function renderGuide(markdown: string, loadImage: LoadImage): string {
  const { title, intro, body, headings } = renderBody(markdown, loadImage);
  const contents = headings
    .filter((h) => h.level === 2)
    .map((h) => `<li><a href="#${h.id}">${inline(h.text)}</a></li>`)
    .join("\n");
  return `<!doctype html>
<!-- Built from app/guide/guide.md by "npm run guide". Edit the Markdown, not this file. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<header>
<h1>${inline(title)}</h1>
${intro}</header>
<nav class="contents" id="contents" aria-label="Contents">
<h2>Contents</h2>
<ol>
${contents}
</ol>
</nav>
${body}
<p class="to-top"><a href="#contents">Back to contents</a></p>
<footer>The people and chores in the pictures are made up.</footer>
</main>
</body>
</html>
`;
}
