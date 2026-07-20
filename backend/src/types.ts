/**
 * Types shared between frontend and backend. Kept in sync by hand with
 * ../../shared/types.ts (the frontend's copy) — NOT imported from there.
 *
 * Railway builds each service from an isolated build context scoped to that
 * service's configured root directory (`backend/` here), so a relative
 * import reaching outside it (`../shared/...`) doesn't exist at build time
 * and fails with "specified path does not exist". Frontend's Vercel build
 * doesn't have this restriction (full repo checkout regardless of root
 * directory), so it can still import the raw shared/types.ts directly.
 */

export type FieldType = "text" | "textarea" | "date" | "number" | "attachments";

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  required: boolean;
  group: string;
}

export interface TemplateDef {
  code: string;
  title: string;
  description: string;
  fields: FieldDef[];
}

export interface GenerateRequest {
  templateCode: string;
  data: Record<string, string>;
  orderDirectives?: SelectedOrderDirective[];
}

export interface ValidationError {
  field: string;
  message: string;
}

// ── Orders & directives (приказы и распоряжения) ─────────────────────────
export type OrderDirectiveType = "order" | "directive";

// Canonical role names used by the UI dropdown and the Word mapping layer.
export const ORDER_ROLES = [
  "заказчик",
  "строительный контроль",
  "подрядчик",
  "генподрядчик",
  "проектировщик",
  "лицо, выполнившее работы",
  "ответственное лицо за производство работ",
] as const;

// Kept as `string` (not this closed union) on the interfaces below so new
// roles can be added without breaking storage — this type is for reference
// and for anything that specifically wants to restrict to the known set.
export type OrderRole = (typeof ORDER_ROLES)[number];

export interface OrderDirective {
  id: string;
  type: OrderDirectiveType;
  number: string;
  date: string;                 // ISO YYYY-MM-DD — дата приказа/распоряжения
  title: string;
  responsiblePersonName: string;
  responsiblePersonPosition: string;
  role: string;
  validFrom: string;            // ISO YYYY-MM-DD
  validTo: string | null;       // ISO YYYY-MM-DD or null (бессрочно)
  organization: string;
  basisText: string;            // текст, попадающий в ИД
  comment: string;
  isActive: boolean;
}

// Payload accepted on create/update (id is generated server-side)
export type OrderDirectiveInput = Omit<OrderDirective, "id">;

// A directive chosen for a given role when generating a document
export interface SelectedOrderDirective {
  role: string;
  directive: OrderDirective;
}

// One role group returned by the "active on date" endpoint
export interface ActiveRoleGroup {
  role: string;
  candidates: OrderDirective[];
  selected: OrderDirective | null; // most recent by validFrom
  hasMultiple: boolean;
}

export interface ActiveDirectivesResult {
  date: string;
  groups: ActiveRoleGroup[];
  warnings: string[];
}

// ── Registry (реестр актов) ───────────────────────────────────────────────

export interface ActEntry {
  id: string;
  templateCode: string;
  data: Record<string, string>;
  orderDirectives?: SelectedOrderDirective[];
  createdAt: string; // ISO
}

export interface Registry {
  id: string;
  name: string;
  objectName: string;
  /**
   * Reusable "Объект"/"Стороны" bookmark values (Наименование_объекта,
   * реквизиты_заказчика, etc.) entered once per registry and auto-filled
   * into every act added to it.
   */
  objectFields?: Record<string, string>;
  createdAt: string; // ISO
  items: ActEntry[];
}

export type RegistryInput = Omit<Registry, "id" | "createdAt" | "items">;
export type ActEntryInput = Omit<ActEntry, "id" | "createdAt">;

// ── Contacts (справочник организаций/лиц) ─────────────────────────────────
// Reusable requisites/signatory text, entered once and picked from a
// dropdown wherever a registry's "Объект"/"Стороны" fields need it, instead
// of retyping the same organization's requisites in every new registry.

export type ContactKind = "organization" | "person";

// Suggested roles for organizations — matches the reusable "реквизиты_*"
// object fields (see frontend/src/config/objectFields.ts). Free text is
// still accepted; this is only used to sort/suggest in the picker.
export const CONTACT_ROLES = ["заказчик", "генподрядчик", "подрядчик", "проектировщик"] as const;
export type ContactRole = (typeof CONTACT_ROLES)[number];

export interface Contact {
  id: string;
  kind: ContactKind;
  name: string; // short display name, e.g. "ООО «Ромашка»" or "Иванов И.И."
  role: string; // usually one of CONTACT_ROLES, but kept free-form like OrderDirective.role
  requisites: string; // full text substituted into the "реквизиты_*"/signatory bookmark
  comment: string;
  createdAt: string; // ISO
}

export type ContactInput = Omit<Contact, "id" | "createdAt">;

// ── Template versioning ────────────────────────────────────────────────────

export interface TemplateVersionSummary {
  id: string;
  templateCode: string;
  uploadedAt: string;
  fileName: string;
  bookmarkCount: number;
}

export interface BookmarkDiff {
  added: string[];
  removed: string[];
}

export interface TemplateVersionUploadResult {
  version: TemplateVersionSummary;
  diff: BookmarkDiff;
}

/** Result of parsing an uploaded PDF/Excel file into act form fields (POST /api/documents/parse-file). */
export interface ParseFileResult {
  data: Record<string, string>;
  matchedFields: string[];
  unmatchedFields: string[];
}
