import { describe, it, expect } from "vitest";
import { fillBookmarks } from "./bookmarkFiller";

function xmlWithBookmark(name: string, id = "1", text = "placeholder"): string {
  return (
    `<w:p><w:bookmarkStart w:id="${id}" w:name="${name}"/>` +
    `<w:r><w:t>${text}</w:t></w:r>` +
    `<w:bookmarkEnd w:id="${id}"/></w:p>`
  );
}

describe("fillBookmarks", () => {
  it("replaces the text inside a matching bookmark and reports it as filled", () => {
    const xml = xmlWithBookmark("Номер_акта");
    const result = fillBookmarks(xml, { Номер_акта: "42" });
    expect(result.xml).toContain("<w:t>42</w:t>");
    expect(result.xml).not.toContain("placeholder");
    expect(result.filled).toEqual(["Номер_акта"]);
    expect(result.skipped).toEqual([]);
  });

  it("leaves unrelated bookmarks untouched", () => {
    const xml = xmlWithBookmark("Номер_акта") + xmlWithBookmark("Другое_поле", "2", "keep-me");
    const result = fillBookmarks(xml, { Номер_акта: "42" });
    expect(result.xml).toContain("keep-me");
  });

  it("escapes XML special characters", () => {
    const xml = xmlWithBookmark("Поле");
    const result = fillBookmarks(xml, { Поле: `<script>&"'</script>` });
    expect(result.xml).toContain("&lt;script&gt;&amp;&quot;&apos;&lt;/script&gt;");
    expect(result.xml).not.toContain("<script>");
  });

  it("splits multi-line values into separate runs with <w:br/>", () => {
    const xml = xmlWithBookmark("Приложения");
    const result = fillBookmarks(xml, { Приложения: "первое\nвторое" });
    expect(result.xml).toContain("первое</w:t><w:br/>");
    expect(result.xml).toContain("второе</w:t>");
  });

  it("silently ignores a data key with no matching bookmark (not reported as skipped)", () => {
    const xml = xmlWithBookmark("Существующее");
    const result = fillBookmarks(xml, { Несуществующее: "значение" });
    expect(result.xml).toBe(xml);
    expect(result.filled).toEqual([]);
    expect(result.skipped).toEqual([]);
  });

  it("preserves xml:space when value has leading/trailing whitespace", () => {
    const xml = xmlWithBookmark("Поле");
    const result = fillBookmarks(xml, { Поле: " с пробелом " });
    expect(result.xml).toContain('xml:space="preserve"');
  });

  it("reports a bookmark as skipped when its range has no <w:t> run to write into", () => {
    // Collapsed bookmark: start/end with no run at all in between.
    const xml = `<w:p><w:bookmarkStart w:id="1" w:name="Пустая"/><w:bookmarkEnd w:id="1"/></w:p>`;
    const result = fillBookmarks(xml, { Пустая: "значение" });
    expect(result.skipped).toEqual(["Пустая"]);
    expect(result.filled).toEqual([]);
    expect(result.xml).toBe(xml);
  });

  it("reports a bookmark as skipped when bookmarkEnd is missing", () => {
    const xml = `<w:p><w:bookmarkStart w:id="1" w:name="Сломанная"/><w:r><w:t>x</w:t></w:r></w:p>`;
    const result = fillBookmarks(xml, { Сломанная: "значение" });
    expect(result.skipped).toEqual(["Сломанная"]);
  });
});
