import { useState } from "react";
import { ChevronDown, ExternalLink, FileText, FolderOpen } from "lucide-react";

/**
 * E-Filing forms available to every staff member from their profile.
 * Edit `href` here to point each form at its document location.
 */
export const E_FILING_FORMS: { label: string; sub: string; href: string }[] = [
  {
    label: "Internal Memo",
    sub: "Memo for internal communication within the university",
    href: "https://cur.ac.rw/umis/documents/",
  },
  {
    label: "Mission Order",
    sub: "Official authorisation for travel or a mission",
    href: "https://cur.ac.rw/umis/documents/",
  },
  {
    label: "Purchase Requisitions",
    sub: "Request to procure goods or services",
    href: "https://cur.ac.rw/umis/documents/",
  },
  {
    label: "Purchase Order Form",
    sub: "Order form issued to a supplier",
    href: "https://cur.ac.rw/umis/documents/",
  },
];

export default function EFilingCard() {
  const [open, setOpen] = useState(false);

  return (
    <div className="card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-brand" />
          <div>
            <h3 className="text-base font-semibold text-ink-900 dark:text-white">E-Filing</h3>
            <p className="text-[12.5px] text-ink-500">Open the office forms you need.</p>
          </div>
        </div>
        <button
          type="button"
          className="btn-secondary inline-flex items-center gap-2"
          aria-expanded={open}
          aria-controls="e-filing-forms"
          onClick={() => setOpen((v) => !v)}
        >
          Call E-Filing
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>

      {open && (
        <ul id="e-filing-forms" className="grid gap-3 md:grid-cols-2">
          {E_FILING_FORMS.map((form) => (
            <li key={form.label}>
              <a
                href={form.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 rounded-xl border border-ink-200 p-4 hover:border-brand hover:bg-ink-50 dark:hover:bg-white/5"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <FileText className="w-4 h-4 shrink-0 text-brand" />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-ink-900 dark:text-white">{form.label}</span>
                    <span className="block text-[12px] text-ink-500">{form.sub}</span>
                  </span>
                </span>
                <ExternalLink className="w-4 h-4 shrink-0 text-ink-400" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
