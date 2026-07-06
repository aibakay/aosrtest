import { useEffect, useRef, useState } from "react";
import type { TemplateDef, TemplateVersionSummary, BookmarkDiff } from "../types";
import { fetchTemplates } from "../api/client";
import { fetchTemplateVersions, uploadTemplateVersion } from "../api/templates";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { Spinner } from "../components/ui/Spinner";
import { useToast } from "../components/ui/Toast";
import { formatDate } from "../utils/formatters";

const UploadIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M9.293 2.293a1 1 0 011.414 0l4 4a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L6.707 7.707a1 1 0 01-1.414-1.414l4-4zM4 15a1 1 0 011 1v1h10v-1a1 1 0 112 0v1a2 2 0 01-2 2H5a2 2 0 01-2-2v-1a1 1 0 011-1z" clipRule="evenodd" />
  </svg>
);
const ChevronIcon = ({ open }: { open: boolean }) => (
  <svg
    className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
    viewBox="0 0 20 20"
    fill="currentColor"
  >
    <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
  </svg>
);

function DiffSummary({ diff }: { diff: BookmarkDiff }) {
  if (diff.added.length === 0 && diff.removed.length === 0) {
    return <p className="text-sm text-ink-500">Набор закладок не изменился.</p>;
  }
  return (
    <div className="space-y-1 text-sm">
      {diff.added.length > 0 && (
        <p>
          <span className="font-medium text-success-700">+{diff.added.length} новых:</span>{" "}
          <span className="text-ink-600">{diff.added.join(", ")}</span>
        </p>
      )}
      {diff.removed.length > 0 && (
        <p>
          <span className="font-medium text-danger-700">−{diff.removed.length} удалено:</span>{" "}
          <span className="text-ink-600">{diff.removed.join(", ")}</span>
        </p>
      )}
    </div>
  );
}

function TemplateRow({ template }: { template: TemplateDef }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<TemplateVersionSummary[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [lastDiff, setLastDiff] = useState<BookmarkDiff | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = () => {
    setLoading(true);
    fetchTemplateVersions(template.code)
      .then(setVersions)
      .catch((e) => toast.show(String(e), "error"))
      .finally(() => setLoading(false));
  };

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next && versions === null) load();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    setLastDiff(null);
    try {
      const result = await uploadTemplateVersion(template.code, file);
      setLastDiff(result.diff);
      toast.show(`Новая версия «${template.title}» загружена`, "success");
      load();
    } catch (err) {
      toast.show(String(err), "error");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card className="space-y-0 p-0">
      <button
        type="button"
        onClick={handleToggle}
        className="flex w-full items-center justify-between gap-3 p-4 text-left"
      >
        <div className="flex min-w-0 items-center gap-2">
          <ChevronIcon open={open} />
          <div className="min-w-0">
            <div className="font-semibold text-ink-900">{template.title}</div>
            <div className="truncate text-xs text-ink-400">{template.code}</div>
          </div>
        </div>
        {versions && versions.length > 0 && (
          <Badge tone="brand">{versions.length} {versions.length === 1 ? "версия" : "версий"}</Badge>
        )}
      </button>

      {open && (
        <div className="space-y-4 border-t border-ink-200 p-4">
          <div className="flex items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".docx"
              className="hidden"
              onChange={handleFileChange}
            />
            <Button
              type="button"
              variant="secondary"
              icon={UploadIcon}
              loading={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              Загрузить новую версию
            </Button>
            <span className="text-xs text-ink-400">
              Заменяет форму и генерацию для «{template.title}»; оригинальный файл шаблона не удаляется.
            </span>
          </div>

          {lastDiff && (
            <div className="rounded-lg border border-brand-200 bg-brand-50 p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-brand-700">
                Изменения закладок в новой версии
              </p>
              <DiffSummary diff={lastDiff} />
            </div>
          )}

          {loading ? (
            <div className="flex items-center gap-2 text-sm text-ink-400">
              <Spinner /> Загрузка истории...
            </div>
          ) : versions && versions.length > 0 ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-ink-400">
                  <th className="pb-2">Загружен</th>
                  <th className="pb-2">Файл</th>
                  <th className="pb-2">Закладок</th>
                </tr>
              </thead>
              <tbody>
                {versions.map((v, idx) => (
                  <tr key={v.id} className="border-t border-ink-100">
                    <td className="py-2 text-ink-700">
                      {formatDate(v.uploadedAt)}
                      {idx === 0 && (
                        <Badge tone="success"> текущая</Badge>
                      )}
                    </td>
                    <td className="py-2 text-ink-600">{v.fileName}</td>
                    <td className="py-2 text-ink-600">{v.bookmarkCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-ink-400">
              Версий не загружалось — используется оригинальный файл шаблона.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<TemplateDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchTemplates()
      .then(setTemplates)
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-ink-400">
        <Spinner /> Загрузка...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-danger-500/30 bg-danger-50 p-4 text-sm text-danger-700">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-ink-900">Шаблоны документов</h2>
        <p className="mt-1 text-sm text-ink-500">
          Загрузка новых версий .docx-шаблонов и история изменений закладок.
        </p>
      </div>
      <div className="space-y-3">
        {templates.map((t) => (
          <TemplateRow key={t.code} template={t} />
        ))}
      </div>
    </div>
  );
}
