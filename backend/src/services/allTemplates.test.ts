import { describe, it, expect } from "vitest";
import PizZip from "pizzip";
import { loadTemplates } from "./templateService";
import { generateDocument } from "./generatorService";
import { ATTACHMENT_BOOKMARKS } from "./qualityRegistryService";

/**
 * Sweep over every bundled template: fill each field with a unique marker and
 * assert the bookmark renders exactly that marker, with nothing appended.
 *
 * This is the guard against placeholder text left behind when Word stores a
 * bookmark split across several runs — the state 12 of the 15 templates are
 * in, and the reason a generated АОСР used to read "Главный инженер_Г".
 * Per-template toContain() assertions cannot catch a trailing fragment.
 */

/**
 * АПрОб.docx opens two bookmarks over one physical placeholder and closes
 * both after it, so the two form fields share a single slot and the last
 * value written wins. A template quirk, not a filler bug — asserted
 * separately below so the sweep stays strict everywhere else.
 */
const COINCIDENT_BOOKMARKS: Record<string, string[][]> = {
  "АПрОб": [["Наименование_работ", "Название_работ"]],
};

function renderedBookmarks(xml: string): Map<string, string> {
  const out = new Map<string, string>();
  const re = /<w:bookmarkStart[^>]*w:name="([^"]+)"[^/]*\/>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const id = /w:id="(\d+)"/.exec(m[0])?.[1];
    if (!id) continue;
    const endIdx = xml.indexOf(`<w:bookmarkEnd w:id="${id}"/>`, m.index);
    if (endIdx === -1) continue;
    const segment = xml.slice(m.index, endIdx);
    out.set(
      m[1],
      [...segment.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((x) => x[1]).join("")
    );
  }
  return out;
}

function markerData(fields: { name: string; type: string }[]): Record<string, string> {
  const data: Record<string, string> = {};
  for (const field of fields) {
    // Date pickers are not bookmarks themselves — they expand into
    // день/месяц/год triplets, so they need a parseable date.
    data[field.name] = field.type === "date" ? "2026-06-28" : `ЗНАЧЕНИЕ-${field.name}`;
  }
  return data;
}

describe("all bundled templates", () => {
  for (const template of loadTemplates()) {
    const shared = new Set((COINCIDENT_BOOKMARKS[template.code] ?? []).flat());

    it(`${template.code}: every filled bookmark renders exactly its value`, async () => {
      const data = markerData(template.fields);
      const { buffer, skippedFields } = await generateDocument({
        templateCode: template.code,
        data,
      });
      const rendered = renderedBookmarks(
        new PizZip(buffer).file("word/document.xml")!.asText()
      );

      for (const field of template.fields) {
        if (field.type === "date") continue;
        if (shared.has(field.name)) continue;
        const actual = rendered.get(field.name);
        if (actual === undefined) continue; // form field with no bookmark of its own

        // A single attachment line gets auto-numbered by generatorService.
        const expected = (ATTACHMENT_BOOKMARKS as readonly string[]).includes(field.name)
          ? `1. ${data[field.name]}`
          : data[field.name];

        expect(actual, `${template.code} / ${field.name}`).toBe(expected);
      }

      expect(skippedFields, `${template.code} skipped bookmarks`).toBeUndefined();
    });

    for (const group of COINCIDENT_BOOKMARKS[template.code] ?? []) {
      it(`${template.code}: coincident bookmarks ${group.join("/")} share one clean slot`, async () => {
        const data = markerData(template.fields);
        const { buffer } = await generateDocument({ templateCode: template.code, data });
        const rendered = renderedBookmarks(
          new PizZip(buffer).file("word/document.xml")!.asText()
        );
        // Whichever of the two won, the slot must hold that value alone —
        // no leftover placeholder text mixed in.
        const candidates = group.map((name) => data[name]);
        for (const name of group) {
          expect(candidates, `${template.code} / ${name}`).toContain(rendered.get(name));
        }
      });
    }
  }
});
