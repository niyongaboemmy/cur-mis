/**
 * E-Filing office forms. Used by the sidebar, the staff profile card and the
 * in-app form page (route /e-filing/:slug). Edit `href` to change where a form
 * is loaded from.
 */
export interface EFilingForm {
  slug: string;
  label: string;
  sub: string;
  href: string;
}

export const E_FILING_FORMS: EFilingForm[] = [
  {
    slug: "internal-memo",
    label: "Internal Memo",
    sub: "Memo for internal communication within the university",
    href: "https://cur.ac.rw/umis/documents/memo/index.php",
  },
  {
    slug: "mission-order",
    label: "Mission Order",
    sub: "Official authorisation for travel or a mission",
    href: "https://cur.ac.rw/umis/documents/mission_form/index.php",
  },
  {
    slug: "purchase-requisitions",
    label: "Purchase Requisitions",
    sub: "Request to procure goods or services",
    href: "https://cur.ac.rw/umis/documents/purchase_requisition/index.php",
  },
  {
    slug: "purchase-order-form",
    label: "Purchase Order Form",
    sub: "Order form issued to a supplier",
    href: "https://cur.ac.rw/umis/documents/purchase_order/index.php",
  },
];
