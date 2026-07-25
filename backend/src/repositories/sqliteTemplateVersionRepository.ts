import type Database from "better-sqlite3";
import type { TemplateVersionRepository, TemplateVersion } from "./templateVersionRepository";
import { getDb } from "../db";

interface TemplateVersionRow {
  id: string;
  templateCode: string;
  uploadedAt: string;
  fileName: string;
  bookmarks: string;
  docx: Buffer;
}

function rowToRecord(row: TemplateVersionRow): TemplateVersion {
  return {
    id: row.id,
    templateCode: row.templateCode,
    uploadedAt: row.uploadedAt,
    fileName: row.fileName,
    bookmarks: JSON.parse(row.bookmarks),
    docx: row.docx,
  };
}

export class SqliteTemplateVersionRepository implements TemplateVersionRepository {
  constructor(private readonly db: Database.Database = getDb()) {}

  // rowid breaks ties on uploadedAt: two uploads within the same millisecond
  // would otherwise come back in an arbitrary order, and "latest" is what
  // every generation uses. rowid is monotonic per insert, so it is the true
  // insertion order.
  private static readonly NEWEST_FIRST = "ORDER BY uploadedAt DESC, rowid DESC";

  listByCode(templateCode: string): TemplateVersion[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM template_versions WHERE templateCode = ? ${SqliteTemplateVersionRepository.NEWEST_FIRST}`
      )
      .all(templateCode) as TemplateVersionRow[];
    return rows.map(rowToRecord);
  }

  getLatestByCode(templateCode: string): TemplateVersion | undefined {
    const row = this.db
      .prepare(
        `SELECT * FROM template_versions WHERE templateCode = ? ${SqliteTemplateVersionRepository.NEWEST_FIRST} LIMIT 1`
      )
      .get(templateCode) as TemplateVersionRow | undefined;
    return row ? rowToRecord(row) : undefined;
  }

  create(record: TemplateVersion): TemplateVersion {
    this.db
      .prepare(
        `INSERT INTO template_versions (id, templateCode, uploadedAt, fileName, bookmarks, docx)
         VALUES (@id, @templateCode, @uploadedAt, @fileName, @bookmarks, @docx)`
      )
      .run({
        id: record.id,
        templateCode: record.templateCode,
        uploadedAt: record.uploadedAt,
        fileName: record.fileName,
        bookmarks: JSON.stringify(record.bookmarks),
        docx: record.docx,
      });
    return record;
  }
}
