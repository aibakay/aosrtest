import { useModalA11y } from "../../hooks/useModalA11y";

interface Props {
  open: boolean;
  url: string | null;
  onClose: () => void;
}

const CloseIcon = (
  <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
    <path
      fillRule="evenodd"
      d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
      clipRule="evenodd"
    />
  </svg>
);

export function PreviewModal({ open, url, onClose }: Props) {
  const containerRef = useModalA11y<HTMLDivElement>(open, onClose);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4">
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Предпросмотр документа"
        tabIndex={-1}
        className="flex h-[90vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-lg outline-none"
      >
        <div className="flex items-center justify-between border-b border-ink-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-ink-900">Предпросмотр документа</h3>
          <button onClick={onClose} className="text-ink-400 hover:text-ink-600" aria-label="Закрыть">
            {CloseIcon}
          </button>
        </div>
        <div className="flex-1 overflow-hidden rounded-b-xl bg-ink-100">
          {url ? (
            <iframe title="Предпросмотр документа" src={url} className="h-full w-full" />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-ink-400">
              Не удалось загрузить предпросмотр
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
