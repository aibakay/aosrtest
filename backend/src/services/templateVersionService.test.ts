import { describe, it, expect } from "vitest";
import PizZip from "pizzip";
import { diffBookmarks, assertValidDocx } from "./templateVersionService";

function fakeDocx(): Buffer {
  const zip = new PizZip();
  zip.file("word/document.xml", "<w:document/>");
  return zip.generate({ type: "nodebuffer" });
}

describe("diffBookmarks", () => {
  it("reports bookmarks present only in the new version as added", () => {
    const diff = diffBookmarks(["a", "b"], ["a", "b", "c"]);
    expect(diff.added).toEqual(["c"]);
    expect(diff.removed).toEqual([]);
  });

  it("reports bookmarks present only in the old version as removed", () => {
    const diff = diffBookmarks(["a", "b", "c"], ["a", "b"]);
    expect(diff.added).toEqual([]);
    expect(diff.removed).toEqual(["c"]);
  });

  it("reports both added and removed when bookmarks differ on both sides", () => {
    const diff = diffBookmarks(["a", "b"], ["b", "c"]);
    expect(diff.added).toEqual(["c"]);
    expect(diff.removed).toEqual(["a"]);
  });

  it("reports no diff for identical bookmark sets", () => {
    const diff = diffBookmarks(["a", "b"], ["a", "b"]);
    expect(diff.added).toEqual([]);
    expect(diff.removed).toEqual([]);
  });
});

describe("assertValidDocx", () => {
  it("accepts a zip containing word/document.xml", () => {
    expect(() => assertValidDocx(fakeDocx())).not.toThrow();
  });

  it("rejects a file that isn't a zip at all", () => {
    expect(() => assertValidDocx(Buffer.from("not a zip"))).toThrow();
  });

  it("rejects a zip missing word/document.xml", () => {
    const zip = new PizZip();
    zip.file("readme.txt", "hello");
    const buffer = zip.generate({ type: "nodebuffer" });
    expect(() => assertValidDocx(buffer)).toThrow(/word\/document\.xml/);
  });
});
