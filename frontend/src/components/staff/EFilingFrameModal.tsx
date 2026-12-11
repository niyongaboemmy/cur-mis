import { useEffect, useState } from "react";
import { ExternalLink, Loader2, X } from "lucide-react";

interface Props {
  title: string;
  src: string;
  onClose: () => void;
}

/**
 * Centred dialog that shows an E-Filing form inside an iframe.
 * Closes on Escape, the close button, or a click on the backdrop.
 */
export default function EFilingFrameModal({ title, src, onClose }: Props) {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink-900/60 p-3 sm:p-6 backdrop-blur-[2px] animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex h-[90vh] w-[90vw] max-w-none flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-ink-800"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-ink-200 px-5 py-3 dark:border-ink-700">
          <h2 className="truncate text-base font-semibold text-ink-900 dark:text-white">{title}</h2>
          <div className="flex items-center gap-1">
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-ink-600 hover:bg-ink-100 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-ink-700 dark:hover:text-white"
              title="Open in a new tab"
            >
              <ExternalLink className="h-4 w-4" />
              Open in new tab
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900 dark:hover:bg-ink-700 dark:hover:text-white"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="relative min-h-0 flex-1 bg-white">
          {!loaded && (
            <div className="absolute inset-0 flex items-center justify-center bg-white dark:bg-ink-800">
              <Loader2 className="h-6 w-6 animate-spin text-brand" />
            </div>
          )}
          <iframe
            src={src}
            title={title}
            onLoad={() => setLoaded(true)}
            className="block h-full w-full border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );
}
