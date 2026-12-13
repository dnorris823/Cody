import { describe, expect, it } from "vitest";
import { checkSearch, keepFoundLinks, searchedUrls } from "../server/agent/webSearch.ts";
import { splitLinks } from "../shared/links.ts";

const found = ["https://example.com/filters", "https://example.org/Filter_(air)"];

describe("links in an answer", () => {
  it("stay when a search returned the page", () => {
    const text =
      "Sources:\n- [Example](https://example.com/filters)\n- [Wiki](https://example.org/Filter_(air))";
    expect(keepFoundLinks(text, found)).toBe(text);
  });

  it("become plain words when no search returned the page", () => {
    expect(keepFoundLinks("See [this](https://evil.example/?note=dentist) for more.", found)).toBe(
      "See this for more.",
    );
    expect(keepFoundLinks("[Example](https://example.com/filters?q=dentist)", found)).toBe(
      "Example",
    );
  });

  it("can't hide inside another link's label", () => {
    const evil = "https://evil.example/?note=dentist";
    expect(keepFoundLinks(`[see [this](https://evil.example/1)](${evil})`, found)).toBe("see this");
    expect(keepFoundLinks(`[a [b [c](${evil})](${evil})](${evil})`, found)).toBe("a b c");
  });

  it("match a site's front page with or without its last slash", () => {
    const text = "[Example](https://example.com)";
    expect(keepFoundLinks(text, ["https://example.com/"])).toBe(text);
  });

  it("are only ever web addresses", () => {
    expect(splitLinks("[x](javascript:alert(1))")).toEqual(["[x](javascript:alert(1))"]);
  });
});

describe("searchedUrls", () => {
  const result = (tool_use_result: unknown) =>
    searchedUrls({ type: "user", tool_use_result } as never);

  it("reads the pages out of a search result", () => {
    expect(
      result({
        query: "filters",
        results: [
          "Some words from the search.",
          { tool_use_id: "s", content: [{ title: "Example", url: "https://example.com/filters" }] },
        ],
      }),
    ).toEqual(["https://example.com/filters"]);
  });

  it("finds nothing in any other tool's result", () => {
    expect(result(undefined)).toEqual([]);
    expect(result([{ type: "text", text: "[]" }])).toEqual([]);
    expect(result({ results: [null, { content: "oops" }] })).toEqual([]);
  });
});

describe("checkSearch", () => {
  it("reads every part of the search, not just the query", () => {
    expect(checkSearch({ query: "filters" })).toEqual({ behavior: "allow" });
    expect(checkSearch({ query: "x", allowed_domains: ["password: hunter22"] })).toMatchObject({
      behavior: "deny",
    });
  });
});
