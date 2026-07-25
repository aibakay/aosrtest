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

  /**
   * Word splits a placeholder across runs constantly (spellcheck, rsid,
   * a format tweak mid-word). Every template shipped here has such bookmarks,
   * so the tail runs must be emptied, not left behind.
   */
  describe("placeholder split across several runs", () => {
    // "Должность_Г" as three runs — exactly how АОСР.docx stores it.
    const splitXml =
      `<w:p><w:bookmarkStart w:id="1" w:name="Должность_Г"/>` +
      `<w:r><w:rPr><w:b/></w:rPr><w:t>Должность</w:t></w:r>` +
      `<w:r><w:t>_</w:t></w:r>` +
      `<w:r><w:t>Г</w:t></w:r>` +
      `<w:bookmarkEnd w:id="1"/></w:p>`;

    function renderedText(xml: string): string {
      return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join("");
    }

    it("writes the value once and leaves no fragment of the placeholder", () => {
      const result = fillBookmarks(splitXml, { Должность_Г: "Главный инженер" });
      // The whole point: not "Главный инженер_Г".
      expect(renderedText(result.xml)).toBe("Главный инженер");
      expect(result.filled).toEqual(["Должность_Г"]);
      expect(result.skipped).toEqual([]);
    });

    it("keeps the run formatting of the run it writes into", () => {
      const result = fillBookmarks(splitXml, { Должность_Г: "Главный инженер" });
      expect(result.xml).toContain("<w:rPr><w:b/></w:rPr><w:t>Главный инженер</w:t>");
    });

    it("handles a multi-line value in a split bookmark without leaking the tail", () => {
      const result = fillBookmarks(splitXml, { Должность_Г: "первая\nвторая" });
      expect(renderedText(result.xml)).toBe("перваявторая");
      expect(result.xml).toContain("первая</w:t><w:br/>");
    });

    it("does not touch runs outside the bookmark range", () => {
      const xml = `<w:r><w:t>до</w:t></w:r>${splitXml}<w:r><w:t>после</w:t></w:r>`;
      const result = fillBookmarks(xml, { Должность_Г: "X" });
      expect(renderedText(result.xml)).toBe("доXпосле");
    });

    it("fills two bookmarks covering the same runs (АПрОб) without corrupting either", () => {
      // АПрОб.docx opens both bookmarks over one placeholder, then closes both.
      const coincident =
        `<w:p><w:bookmarkStart w:id="9" w:name="Наименование_работ"/>` +
        `<w:bookmarkStart w:id="10" w:name="Название_работ"/>` +
        `<w:r><w:t>Название</w:t></w:r><w:r><w:t>_работ</w:t></w:r>` +
        `<w:bookmarkEnd w:id="9"/><w:bookmarkEnd w:id="10"/></w:p>`;
      const result = fillBookmarks(coincident, {
        Наименование_работ: "Монтаж опор",
        Название_работ: "Монтаж опор",
      });
      expect(renderedText(result.xml)).toBe("Монтаж опор");
      expect(result.skipped).toEqual([]);
    });
  });

  it("coerces a non-string value instead of throwing", () => {
    // JSON bodies are only string-typed by convention; a number used to crash
    // the whole request with "value.split is not a function".
    const xml = xmlWithBookmark("Номер_акта");
    const result = fillBookmarks(xml, { Номер_акта: 42 as unknown as string });
    expect(result.xml).toContain("<w:t>42</w:t>");
    expect(result.filled).toEqual(["Номер_акта"]);
  });
});
