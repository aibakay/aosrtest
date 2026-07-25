import { useEffect, useRef, useState } from "react";
import type { Registry, ActEntry, TemplateDef, SelectedOrderDirective } from "../types";
import {
  fetchRegistry,
  addAct,
  updateAct,
  deleteAct,
  generateRegistry,
  exportRegistryExcel,
  fetchNextActNumber,
  duplicateAct,
  importActsFromExcel,
  type NextActNumber,
  type ImportExcelResult,
} from "../api/registries";
import { fetchTemplates, generateDocument, downloadBlob } from "../api/client";
import { fetchImportTemplate } from "../api/templates";
import { DocumentForm } from "../components/DocumentForm";
import { navigate } from "../router";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Select, Input } from "../components/ui/Input";
import { Spinner } from "../components/ui/Spinner";
import { ListItemCard } from "../components/ui/ListItemCard";
import { EmptyState } from "../components/ui/EmptyState";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { Badge } from "../components/ui/Badge";
import { useToast } from "../components/ui/Toast";
import { actWord, formatDate, actLabel, actCompleteness } from "../utils/formatters";

interface Props {
  registryId: string;
}

type Mode =
  | { kind: "list" }
  | { kind: "add" }
  | { kind: "edit"; act: ActEntry }
  | { kind: "import" };

const BackIcon = (
  <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
  </svg>
);
const GenerateAllIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
  </svg>
);
const AddIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
  </svg>
);
const CloseIcon = (
  <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
  </svg>
);
const DocxIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
  </svg>
);
const ExcelIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M4 4a2 2 0 012-2h6.586A2 2 0 0114 2.586L16.414 5A2 2 0 0117 6.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm4.5 4a.5.5 0 00-.5.5v.379l1.293 1.293L8 11.5v.5a.5.5 0 001 0v-.379l1.293 1.293.707-.707L9.707 11l1.293-1.293-.707-.707L9 10.293V10a.5.5 0 00-.5-.5H8.5z" clipRule="evenodd" />
  </svg>
);
const ImportIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm6.293-12.707a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 7.414V15a1 1 0 11-2 0V7.414L7.707 8.707a1 1 0 01-1.414-1.414l3-3z" clipRule="evenodd" />
  </svg>
);
const ActsEmptyIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
  </svg>
);

export default function RegistryPage({ registryId }: Props) {
  const toast = useToast();
  const [registry, setRegistry] = useState<Registry | null>(null);
  const [templates, setTemplates] = useState<TemplateDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const [selectedTemplateCode, setSelectedTemplateCode] = useState<string>("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ActEntry | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [generatingAll, setGeneratingAll] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [search, setSearch] = useState("");
  const [suggestedNumber, setSuggestedNumber] = useState<NextActNumber | null>(null);
  const [numberLoading, setNumberLoading] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [importTemplateCode, setImportTemplateCode] = useState<string>("");
  const [importing, setImporting] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [importResult, setImportResult] = useState<ImportExcelResult | null>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);

  const load = () => {
    setLoading(true);
    Promise.all([fetchRegistry(registryId), fetchTemplates()])
      .then(([reg, tmpl]) => {
        setRegistry(reg);
        setTemplates(tmpl);
        if (tmpl.length > 0) {
          setSelectedTemplateCode(tmpl[0].code);
          setImportTemplateCode(tmpl[0].code);
        }
      })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [registryId]);

  const selectedTemplate = templates.find((t) => t.code === selectedTemplateCode) ?? null;

  // Pre-fetch a suggested next act number (e.g. "Номер_акта": "4") whenever the
  // "add act" form's template selection changes, so the field arrives already
  // filled in instead of the user having to check the previous act manually.
  useEffect(() => {
    if (mode.kind !== "add" || !selectedTemplate) {
      setSuggestedNumber(null);
      return;
    }
    let cancelled = false;
    setNumberLoading(true);
    fetchNextActNumber(registryId, selectedTemplate.code)
      .then((r) => { if (!cancelled) setSuggestedNumber(r); })
      .catch(() => { if (!cancelled) setSuggestedNumber(null); })
      .finally(() => { if (!cancelled) setNumberLoading(false); });
    return () => { cancelled = true; };
  }, [mode.kind, selectedTemplate?.code, registryId]);

  const handleSaveNew = async (data: Record<string, string>, orderDirectives: SelectedOrderDirective[]) => {
    if (!selectedTemplate) return;
    const updated = await addAct(registryId, {
      templateCode: selectedTemplate.code,
      data,
      orderDirectives,
    });
    setRegistry(updated);
    setMode({ kind: "list" });
    toast.show("Акт добавлен в реестр", "success");
  };

  const handleSaveEdit = (act: ActEntry) => async (data: Record<string, string>, orderDirectives: SelectedOrderDirective[]) => {
    const updated = await updateAct(registryId, act.id, {
      templateCode: act.templateCode,
      data,
      orderDirectives,
    });
    setRegistry(updated);
    setMode({ kind: "list" });
    toast.show("Акт обновлён", "success");
  };

  const handleDelete = async () => {
    if (!confirmTarget) return;
    const actId = confirmTarget.id;
    setDeletingId(actId);
    try {
      const updated = await deleteAct(registryId, actId);
      setRegistry(updated);
      toast.show("Акт удалён", "success");
    } catch (e) {
      toast.show(String(e), "error");
    } finally {
      setDeletingId(null);
      setConfirmTarget(null);
    }
  };

  const handleGenerateAll = async () => {
    if (!registry) return;
    setGeneratingAll(true);
    try {
      const { blob, fileName, skippedByAct } = await generateRegistry(registryId);
      // The server already sanitises and dates the archive name and sends it in
      // Content-Disposition — rebuilding it here just risks the two drifting.
      downloadBlob(blob, fileName);
      if (skippedByAct) {
        const affected = skippedByAct.details
          ? Object.keys(skippedByAct.details)
              .map(
                (actId) =>
                  templates.find(
                    (t) => t.code === registry.items.find((a) => a.id === actId)?.templateCode
                  )?.title ?? actId
              )
              .join(", ")
          : `${skippedByAct.count} шт.`;
        toast.show(
          `В некоторых актах (${affected}) не удалось заполнить часть полей — проверьте документы вручную.`,
          "error"
        );
      }
    } catch (e) {
      toast.show(String(e), "error");
    } finally {
      setGeneratingAll(false);
    }
  };

  const handleExportExcel = async () => {
    if (!registry) return;
    setExportingExcel(true);
    try {
      const { blob, fileName } = await exportRegistryExcel(registryId);
      downloadBlob(blob, fileName);
    } catch (e) {
      toast.show(String(e), "error");
    } finally {
      setExportingExcel(false);
    }
  };

  const handleDownloadImportTemplate = async () => {
    if (!importTemplateCode) return;
    setDownloadingTemplate(true);
    try {
      const blob = await fetchImportTemplate(importTemplateCode);
      downloadBlob(blob, `Импорт_${importTemplateCode}.xlsx`);
    } catch (e) {
      toast.show(String(e), "error");
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !importTemplateCode) return;

    setImporting(true);
    setImportResult(null);
    try {
      const result = await importActsFromExcel(registryId, importTemplateCode, file);
      setRegistry(result.registry);
      setImportResult(result);
      if (result.added > 0) {
        toast.show(`Добавлено актов: ${result.added}`, "success");
      }
      if (result.skipped.length > 0) {
        toast.show(`Пропущено строк с ошибками: ${result.skipped.length} — см. подробности ниже`, "error");
      }
    } catch (e) {
      toast.show(String(e), "error");
    } finally {
      setImporting(false);
    }
  };

  const handleDuplicate = async (act: ActEntry) => {
    setDuplicatingId(act.id);
    try {
      const { registry: updated, newActId } = await duplicateAct(registryId, act.id);
      setRegistry(updated);
      const newAct = updated.items.find((a) => a.id === newActId);
      if (newAct) {
        setMode({ kind: "edit", act: newAct });
        toast.show("Акт продублирован — проверьте данные перед сохранением", "success");
      }
    } catch (e) {
      toast.show(String(e), "error");
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleGenerate = async (act: ActEntry) => {
    const tmpl = templates.find((t) => t.code === act.templateCode);
    if (!tmpl) return;
    setGeneratingId(act.id);
    try {
      const result = await generateDocument(act.templateCode, act.data, act.orderDirectives ?? []);
      downloadBlob(result.blob, result.fileName);
      if (result.skippedFields) {
        const labels = result.skippedFields.details
          ? result.skippedFields.details
              .map((name) => tmpl.fields.find((f) => f.name === name)?.label ?? name)
              .join(", ")
          : `${result.skippedFields.count} шт.`;
        toast.show(`Не удалось заполнить поля: ${labels} — проверьте документ вручную.`, "error");
      }
    } catch (e) {
      toast.show(String(e), "error");
    } finally {
      setGeneratingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-ink-400">
        <Spinner /> Загрузка...
      </div>
    );
  }

  if (error || !registry) {
    return (
      <div className="rounded-lg border border-danger-500/30 bg-danger-50 p-4 text-sm text-danger-700">
        {error ?? "Реестр не найден"}
      </div>
    );
  }

  const filteredItems = registry.items
    .map((act, idx) => ({ act, idx }))
    .filter(({ act }) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      const tmpl = templates.find((t) => t.code === act.templateCode);
      const haystack = [tmpl?.title, tmpl?.code, actLabel(act)].filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(q);
    });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start gap-4">
        <button
          onClick={() => navigate("/registries")}
          className="mt-1 text-ink-400 transition-colors hover:text-ink-600"
          title="Назад к реестрам"
        >
          {BackIcon}
        </button>
        <div className="flex-1">
          <h2 className="text-xl font-semibold text-ink-900">{registry.name}</h2>
          {registry.objectName && <p className="mt-0.5 text-sm text-ink-500">{registry.objectName}</p>}
          <p className="mt-1 text-xs text-ink-400">
            {registry.items.length} {actWord(registry.items.length)} · ID: {registry.id}
          </p>
        </div>

        {mode.kind === "list" && (
          <div className="flex shrink-0 items-center gap-2">
            {registry.items.length > 0 && (
              <>
                <Button
                  variant="secondary"
                  icon={ExcelIcon}
                  loading={exportingExcel}
                  onClick={handleExportExcel}
                  title="Экспортировать реестр в Excel (.xlsx)"
                >
                  Excel
                </Button>
                <Button
                  variant="secondary"
                  icon={GenerateAllIcon}
                  loading={generatingAll}
                  onClick={handleGenerateAll}
                  title="Сгенерировать все акты и реестр в один ZIP"
                >
                  Сформировать реестр
                </Button>
              </>
            )}
            <Button
              variant="secondary"
              icon={ImportIcon}
              onClick={() => { setImportResult(null); setMode({ kind: "import" }); }}
              title="Загрузить несколько актов одного типа из Excel"
            >
              Импорт из Excel
            </Button>
            <Button icon={AddIcon} onClick={() => setMode({ kind: "add" })}>
              Добавить акт
            </Button>
          </div>
        )}
      </div>

      {/* Import mode */}
      {mode.kind === "import" && (
        <Card highlight className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-ink-800">Импорт актов из Excel</h3>
            <button onClick={() => setMode({ kind: "list" })} className="text-ink-400 hover:text-ink-600">
              {CloseIcon}
            </button>
          </div>
          <p className="text-sm text-ink-500">
            Один файл — один тип акта. Заголовки столбцов — названия полей акта
            (можно скачать готовый шаблон ниже), каждая строка — отдельный акт.
          </p>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-600">Тип акта</label>
            <Select value={importTemplateCode} onChange={(e) => setImportTemplateCode(e.target.value)}>
              {templates.map((t) => (
                <option key={t.code} value={t.code}>{t.title}</option>
              ))}
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              loading={downloadingTemplate}
              onClick={handleDownloadImportTemplate}
            >
              Скачать шаблон для заполнения
            </Button>
            <input
              ref={importFileInputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={handleImportFile}
            />
            <Button
              type="button"
              icon={ImportIcon}
              loading={importing}
              onClick={() => importFileInputRef.current?.click()}
            >
              Выбрать файл и импортировать
            </Button>
          </div>

          {importResult && (
            <div className="space-y-2 rounded-lg border border-ink-200 bg-ink-50 p-3 text-sm">
              <p className="font-medium text-ink-800">
                Добавлено актов: {importResult.added}
                {importResult.skipped.length > 0 && `, пропущено с ошибками: ${importResult.skipped.length}`}
              </p>
              {importResult.unmatchedHeaders.length > 0 && (
                <p className="text-xs text-ink-500">
                  Не распознаны как поля (проигнорированы): {importResult.unmatchedHeaders.join(", ")}
                </p>
              )}
              {importResult.skipped.length > 0 && (
                <ul className="space-y-1 text-xs text-danger-700">
                  {importResult.skipped.map(({ row, errors }) => (
                    <li key={row}>
                      Строка {row}: {errors.map((e) => e.message).join("; ")}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Card>
      )}

      {/* Add mode */}
      {mode.kind === "add" && (
        <Card highlight className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-ink-800">Новый акт</h3>
            <button onClick={() => setMode({ kind: "list" })} className="text-ink-400 hover:text-ink-600">
              {CloseIcon}
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-600">Тип акта</label>
            <Select value={selectedTemplateCode} onChange={(e) => setSelectedTemplateCode(e.target.value)}>
              {templates.map((t) => (
                <option key={t.code} value={t.code}>{t.title}</option>
              ))}
            </Select>
          </div>

          {selectedTemplate && numberLoading && (
            <div className="flex items-center gap-2 py-4 text-sm text-ink-400">
              <Spinner /> Подбираем номер акта...
            </div>
          )}
          {selectedTemplate && !numberLoading && (
            <DocumentForm
              key={`add-${selectedTemplate.code}`}
              template={selectedTemplate}
              onSave={handleSaveNew}
              initialValues={(() => {
                const base: Record<string, string> =
                  registry.objectFields && Object.values(registry.objectFields).some((v) => v?.trim())
                    ? { ...registry.objectFields }
                    : {};
                if (suggestedNumber?.field) base[suggestedNumber.field] = suggestedNumber.value;
                return Object.keys(base).length > 0 ? base : undefined;
              })()}
            />
          )}
        </Card>
      )}

      {/* Edit mode */}
      {mode.kind === "edit" && (() => {
        const act = mode.act;
        const tmpl = templates.find((t) => t.code === act.templateCode);
        return tmpl ? (
          <Card highlight className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-ink-800">Редактирование акта</h3>
              <button onClick={() => setMode({ kind: "list" })} className="text-ink-400 hover:text-ink-600">
                {CloseIcon}
              </button>
            </div>
            <p className="text-sm text-ink-500">{tmpl.title}</p>
            <DocumentForm
              key={`edit-${act.id}`}
              template={tmpl}
              initialValues={act.data}
              initialOrderDirectives={act.orderDirectives}
              onSave={handleSaveEdit(act)}
            />
          </Card>
        ) : null;
      })()}

      {/* Acts list */}
      {mode.kind === "list" && (
        <>
          {registry.items.length === 0 ? (
            <EmptyState icon={ActsEmptyIcon} message="В реестре нет актов — добавьте первый" />
          ) : (
            <>
              <Input
                placeholder="Поиск по типу акта, номеру, наименованию…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {filteredItems.length === 0 ? (
                <p className="py-4 text-center text-sm text-ink-400">Ничего не найдено по запросу «{search}»</p>
              ) : (
              <div className="space-y-3">
              {filteredItems.map(({ act, idx }) => {
                const tmpl = templates.find((t) => t.code === act.templateCode);
                const label = actLabel(act);
                const completeness = tmpl ? actCompleteness(act, tmpl.fields) : null;
                return (
                  <ListItemCard
                    key={act.id}
                    index={idx + 1}
                    title={tmpl?.title ?? act.templateCode}
                    subtitle={label || undefined}
                    meta={
                      <span className="flex items-center gap-2">
                        {formatDate(act.createdAt)}
                        {completeness && (
                          <Badge tone={completeness.filled === completeness.total ? "success" : "danger"}>
                            {completeness.filled}/{completeness.total} обязательных полей
                          </Badge>
                        )}
                      </span>
                    }
                    actions={
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={DocxIcon}
                          loading={generatingId === act.id}
                          onClick={() => handleGenerate(act)}
                          title="Сформировать .docx"
                          className="text-success-700 hover:bg-success-50"
                        >
                          .docx
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setMode({ kind: "edit", act })}>
                          Изменить
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={duplicatingId === act.id}
                          onClick={() => handleDuplicate(act)}
                          title="Создать новый акт на основе этого"
                        >
                          Дублировать
                        </Button>
                        <Button
                          variant="danger-ghost"
                          size="sm"
                          loading={deletingId === act.id}
                          onClick={() => setConfirmTarget(act)}
                        >
                          Удалить
                        </Button>
                      </>
                    }
                  />
                );
              })}
              </div>
              )}
            </>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmTarget !== null}
        title="Удалить акт?"
        message="Акт будет удалён из реестра без возможности восстановления."
        confirmLabel="Удалить"
        danger
        loading={deletingId !== null}
        onConfirm={handleDelete}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
