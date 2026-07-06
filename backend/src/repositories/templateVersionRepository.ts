import { SqliteTemplateVersionRepository } from "./sqliteTemplateVersionRepository";

export interface TemplateVersion {
  id: string;
  templateCode: string;
  uploadedAt: string; // ISO
  fileName: string;
  bookmarks: string[];
  docx: Buffer;
}

export interface TemplateVersionRepository {
  /** Newest first. */
  listByCode(templateCode: string): TemplateVersion[];
  getLatestByCode(templateCode: string): TemplateVersion | undefined;
  create(record: TemplateVersion): TemplateVersion;
}

export const templateVersionRepository: TemplateVersionRepository =
  new SqliteTemplateVersionRepository();
