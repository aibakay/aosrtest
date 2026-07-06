import { useEffect, useState } from "react";
import type { Contact } from "../types";
import { OBJECT_FIELD_DEFS } from "../config/objectFields";
import { fetchContacts } from "../api/contacts";
import { Input, Textarea, Select } from "./ui/Input";

interface Props {
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
}

/** Editor for the reusable per-object requisites (Объект/Стороны bookmarks). */
export function ObjectFieldsForm({ value, onChange }: Props) {
  const [contacts, setContacts] = useState<Contact[]>([]);

  // Fetched lazily and best-effort: the directory is a convenience picker,
  // not required to fill this form manually, so a failed fetch here just
  // means the picker stays empty rather than blocking the form.
  useEffect(() => {
    fetchContacts()
      .then((all) => setContacts(all.filter((c) => c.kind === "organization")))
      .catch(() => {});
  }, []);

  const set = (name: string, v: string) => onChange({ ...value, [name]: v });

  const contactsForRole = (role: string) =>
    [...contacts].sort((a, b) => (a.role === role ? -1 : b.role === role ? 1 : 0));

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {OBJECT_FIELD_DEFS.map((f) => (
        <div key={f.name} className={f.type === "textarea" ? "sm:col-span-2" : ""}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="block text-xs font-medium text-ink-600">{f.label}</label>
            {f.contactRole && contacts.length > 0 && (
              <Select
                className="!w-auto !py-1 text-xs"
                value=""
                onChange={(e) => {
                  const contact = contacts.find((c) => c.id === e.target.value);
                  if (contact) set(f.name, contact.requisites);
                }}
              >
                <option value="">Из справочника…</option>
                {contactsForRole(f.contactRole).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            )}
          </div>
          {f.type === "textarea" ? (
            <Textarea
              rows={2}
              value={value[f.name] ?? ""}
              onChange={(e) => set(f.name, e.target.value)}
            />
          ) : (
            <Input value={value[f.name] ?? ""} onChange={(e) => set(f.name, e.target.value)} />
          )}
        </div>
      ))}
    </div>
  );
}
