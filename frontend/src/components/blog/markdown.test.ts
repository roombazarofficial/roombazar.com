import { describe, expect, it } from "vitest";
import { parseMarkdown, slugifyHeading } from "./markdown";

describe("parseMarkdown", () => {
  it("parses headings, paragraphs, lists and quotes", () => {
    const blocks = parseMarkdown(
      "# Title\n\nFirst line\nsame paragraph\n\n- one\n- two\n\n1. a\n2. b\n\n> tip\n\n---",
    );
    expect(blocks.map((b) => b.kind)).toEqual([
      "heading",
      "paragraph",
      "list",
      "list",
      "quote",
      "rule",
    ]);
    expect(blocks[0]).toEqual({ kind: "heading", level: 2, text: "Title" });
    expect(blocks[1]).toEqual({ kind: "paragraph", text: "First line same paragraph" });
    expect(blocks[2]).toMatchObject({ ordered: false, items: ["one", "two"] });
    expect(blocks[3]).toMatchObject({ ordered: true, items: ["a", "b"] });
  });

  it("keeps safe images and drops unsafe ones", () => {
    expect(parseMarkdown("![room](https://res.cloudinary.com/x/a.jpg)")).toEqual([
      { kind: "image", alt: "room", src: "https://res.cloudinary.com/x/a.jpg" },
    ]);
    expect(parseMarkdown("![x](javascript:alert)")).toEqual([]);
    expect(parseMarkdown("![x](javascript:alert(1))").some((b) => b.kind === "image")).toBe(false);
  });

  it("treats raw HTML as plain text", () => {
    expect(parseMarkdown("<script>alert(1)</script>")).toEqual([
      { kind: "paragraph", text: "<script>alert(1)</script>" },
    ]);
  });
});

describe("slugifyHeading", () => {
  it("makes URL-safe anchors", () => {
    expect(slugifyHeading("Rent & Deposit: **What** to pay?")).toBe("rent-deposit-what-to-pay");
  });
});
