import { Link, useParams } from "react-router-dom";
import { X } from "lucide-react";

import { E_FILING_FORMS } from "@/data/eFilingForms";

/**
 * Shows one E-Filing form. The university site refuses to load its forms in an
 * iframe (X-Frame-Options: SAMEORIGIN), so the form opens in a new tab instead.
 */
export default function EFilingFramePage() {
  const { formId } = useParams<{ formId: string }>();
  const form = E_FILING_FORMS.find((f) => f.slug === formId);

  if (!form) {
    return (
      <div className="card p-6 text-center">
        <p className="text-[13px] text-ink-600">This E-Filing form could not be found.</p>
        <Link to="/" className="btn-secondary mt-4 inline-flex">Back to home</Link>
      </div>
    );
  }

  return (
    <div className="h-full -mx-5 sm:-mx-6 lg:-mx-8 -mb-6 flex flex-col bg-white dark:bg-ink-800">
      <div className="flex items-center justify-between px-5 sm:px-6 py-3 border-b border-ink-200 dark:border-ink-700 shrink-0">
        <h2 className="text-lg font-semibold text-ink-900 dark:text-white">{form.label}</h2>
        <Link
          to="/"
          className="p-1 rounded-lg hover:bg-ink-100 dark:hover:bg-ink-700 text-ink-500 hover:text-ink-900 dark:hover:text-white transition-colors"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </Link>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-[13px] text-ink-600">
          This form opens in a new tab on the university site. Sign in there with your university account.
        </p>
        <a
          href={form.href}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary inline-flex"
        >
          Open {form.label}
        </a>
      </div>
    </div>
  );
}
