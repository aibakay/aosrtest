import { useEffect, useState } from "react";
import type { Contact, ContactInput } from "../types";
import { CONTACT_ROLES } from "../types";
import { fetchContacts, createContact, updateContact, deleteContact } from "../api/contacts";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input, Textarea, Select } from "../components/ui/Input";
import { Badge } from "../components/ui/Badge";
import { Spinner } from "../components/ui/Spinner";
import { ListItemCard } from "../components/ui/ListItemCard";
import { EmptyState } from "../components/ui/EmptyState";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { useToast } from "../components/ui/Toast";

const emptyForm: ContactInput = { kind: "organization", name: "", role: "", requisites: "", comment: "" };

const AddIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
  </svg>
);
const ContactsEmptyIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 100-8 4 4 0 000 8zm6 0a4 4 0 10-4-4" />
  </svg>
);

export default function ContactsPage() {
  const toast = useToast();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ContactInput>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<Contact | null>(null);
  const [search, setSearch] = useState("");

  const formOpen = creating || editingId !== null;

  const closeForm = () => {
    setCreating(false);
    setEditingId(null);
    setForm(emptyForm);
    setFormError(null);
  };

  const startEdit = (c: Contact) => {
    setCreating(false);
    setEditingId(c.id);
    setForm({ kind: c.kind, name: c.name, role: c.role, requisites: c.requisites, comment: c.comment });
    setFormError(null);
  };

  const load = () => {
    setLoading(true);
    fetchContacts()
      .then(setContacts)
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const filtered = contacts.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [c.name, c.role, c.requisites].join(" ").toLowerCase().includes(q);
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setFormError("Название/ФИО обязательно"); return; }
    if (!form.requisites.trim()) { setFormError("Реквизиты обязательны"); return; }
    setFormError(null);
    setSaving(true);
    try {
      if (editingId) {
        const c = await updateContact(editingId, form);
        setContacts((prev) => prev.map((x) => (x.id === c.id ? c : x)));
        toast.show("Запись обновлена", "success");
      } else {
        const c = await createContact(form);
        setContacts((prev) => [c, ...prev]);
        toast.show("Запись добавлена в справочник", "success");
      }
      closeForm();
    } catch (e) {
      setFormError(String(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmTarget) return;
    const id = confirmTarget.id;
    setDeletingId(id);
    try {
      await deleteContact(id);
      setContacts((prev) => prev.filter((c) => c.id !== id));
      toast.show("Запись удалена", "success");
    } catch (e) {
      toast.show(String(e), "error");
    } finally {
      setDeletingId(null);
      setConfirmTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-ink-900">Организации и лица</h2>
          <p className="mt-0.5 text-sm text-ink-500">
            Справочник реквизитов — переиспользуются в реестрах вместо повторного набора текста
          </p>
        </div>
        <Button icon={AddIcon} onClick={() => { setCreating(true); setEditingId(null); setForm(emptyForm); setFormError(null); }}>
          Добавить
        </Button>
      </div>

      {formOpen && (
        <Card highlight className="space-y-3">
          <h3 className="text-sm font-semibold text-ink-700">
            {editingId ? "Редактирование записи" : "Новая запись"}
          </h3>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-600">Тип</label>
                <Select value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as ContactInput["kind"] }))}>
                  <option value="organization">Организация</option>
                  <option value="person">Физическое лицо</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-600">Роль (для подсказки в реестре)</label>
                <Input
                  list="contact-roles"
                  placeholder="заказчик / генподрядчик / подрядчик / проектировщик"
                  value={form.role}
                  onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                />
                <datalist id="contact-roles">
                  {CONTACT_ROLES.map((r) => <option key={r} value={r} />)}
                </datalist>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-600">
                Название / ФИО <span className="text-danger-500">*</span>
              </label>
              <Input
                placeholder={form.kind === "person" ? "Иванов Иван Иванович" : "ООО «Ромашка»"}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-600">
                Реквизиты (подставляются в реестр целиком) <span className="text-danger-500">*</span>
              </label>
              <Textarea
                rows={3}
                placeholder='Например: ООО «Ромашка», ИНН 7700000000, г. Москва, ул. Строителей, д. 1'
                value={form.requisites}
                onChange={(e) => setForm((f) => ({ ...f, requisites: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-600">Комментарий</label>
              <Input value={form.comment} onChange={(e) => setForm((f) => ({ ...f, comment: e.target.value }))} />
            </div>

            {formError && <p className="text-sm text-danger-700">{formError}</p>}
            <div className="flex gap-3 pt-1">
              <Button type="submit" loading={saving}>
                {saving ? "Сохранение..." : editingId ? "Сохранить" : "Добавить"}
              </Button>
              <Button type="button" variant="ghost" onClick={closeForm}>
                Отмена
              </Button>
            </div>
          </form>
        </Card>
      )}

      {loading && (
        <div className="flex items-center gap-2 py-8 text-sm text-ink-400">
          <Spinner /> Загрузка...
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-danger-500/30 bg-danger-50 p-4 text-sm text-danger-700">{error}</div>
      )}

      {!loading && !error && contacts.length === 0 && !creating && (
        <EmptyState icon={ContactsEmptyIcon} message="Справочник пуст — добавьте первую организацию или лицо" />
      )}

      {!loading && !error && contacts.length > 0 && (
        <Input
          placeholder="Поиск по названию, роли, реквизитам…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      )}

      {!loading && !error && contacts.length > 0 && filtered.length === 0 && (
        <p className="py-4 text-center text-sm text-ink-400">Ничего не найдено по запросу «{search}»</p>
      )}

      <div className="space-y-3">
        {filtered.map((c) => (
          <ListItemCard
            key={c.id}
            title={c.name}
            subtitle={c.requisites}
            meta={
              <span className="flex items-center gap-2">
                <Badge tone={c.kind === "organization" ? "brand" : "neutral"}>
                  {c.kind === "organization" ? "организация" : "лицо"}
                </Badge>
                {c.role && <Badge tone="neutral">{c.role}</Badge>}
              </span>
            }
            actions={
              <>
                <Button variant="ghost" size="sm" onClick={() => startEdit(c)}>
                  Изменить
                </Button>
                <Button
                  variant="danger-ghost"
                  size="sm"
                  loading={deletingId === c.id}
                  onClick={() => setConfirmTarget(c)}
                >
                  Удалить
                </Button>
              </>
            }
          />
        ))}
      </div>

      <ConfirmDialog
        open={confirmTarget !== null}
        title="Удалить запись?"
        message={`«${confirmTarget?.name}» будет удалена из справочника без возможности восстановления. Уже заполненные реестры не изменятся.`}
        confirmLabel="Удалить"
        danger
        loading={deletingId !== null}
        onConfirm={handleDelete}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
