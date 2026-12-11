/**
 * E-Filing office forms, shared by the sidebar and the staff profile card.
 * Edit `href` here to point each form at its document location.
 */
export interface EFilingForm {
  label: string;
  sub: string;
  href: string;
  /** Open inside an in-app iframe instead of a new browser tab. */
  embed?: boolean;
}

export const E_FILING_FORMS: EFilingForm[] = [
  {
    label: "Internal Memo",
    sub: "Memo for internal communication within the university",
    href: "https://cur.ac.rw/umis/documents/memo/index.php",
    embed: true,
  },
  {
    label: "Mission Order",
    sub: "Official authorisation for travel or a mission",
    href: "https://cur.ac.rw/umis/documents/mission_form/index.php",
    embed: true,
  },
  {
    label: "Purchase Requisitions",
    sub: "Request to procure goods or services",
    href: "https://cur.ac.rw/umis/documents/purchase_requisition/index.php",
    embed: true,
  },
  {
    label: "Purchase Order Form",
    sub: "Order form issued to a supplier",
    href: "https://cur.ac.rw/umis/documents/purchase_order/index.php",
    embed: true,
  },
];
