// The one link form Cody's answers use: [site name](https://example.com).

/** A link's label and URL. The URL may hold one level of brackets. */
const LINK = /\[([^[\]]+)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)/g;

export interface TextLink {
  label: string;
  url: string;
}

/** The text in order, with each link pulled out of the plain words around it. */
export function splitLinks(text: string): Array<string | TextLink> {
  const parts: Array<string | TextLink> = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push({ label: match[1] as string, url: match[2] as string });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
