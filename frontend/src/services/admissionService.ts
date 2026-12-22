import { api } from '@/services/api'
import { useAuthStore } from '@/store/authStore'
import { withCampusScope } from '@/store/campusFilterStore'
import type { PaginatedResponse } from '@/types'
import type {
  Faculty, PortalDepartment, DocumentType, AdmissionRequirement,
  StudentApplication, ApplicationDocument, ApplicationStatusLog,
  ApplicationStatus, MeritCriteria, MeritListRow, AdmissionOffer,
  ApplicantProfile, AcademicRecord, ApplicationPendingNote,
} from '@/types/admission'
import type { AcademicYear } from '@/types/academic'

/* ───────────────────────────────────────────────────────────────
 * Public portal — no auth required (used by prospective students)
 * ─────────────────────────────────────────────────────────────── */
export const portalService = {
  getActiveYear: (signal?: AbortSignal) =>
    api.get<AcademicYear>('/portal/active-year', {}, signal),

  getIntakes: (signal?: AbortSignal) =>
    api.get<{ id: number; name: string }[]>('/portal/intakes', {}, signal),

  getFaculties: (signal?: AbortSignal) =>
    api.get<Faculty[]>('/portal/faculties', {}, signal),

  getFacultyDepartments: (facultyId: number, signal?: AbortSignal) =>
    api.get<PortalDepartment[]>(`/portal/faculties/${facultyId}/departments`, {}, signal),

  getPrograms: (params: { campus_id?: number } = {}, signal?: AbortSignal) =>
    api.get<Array<{
      id:               number
      name:             string
      department_id:    number
      department_name:  string | null
      department_code:  string | null
      faculty_id:       number | null
      faculty_name:     string | null
      faculty_code:     string | null
      is_active:        0 | 1 | null
      campuses: Array<{
        id:       number
        name:     string
        code:     string | null
        location: string | null
      }>
    }>>('/portal/programs', params, signal),

  getLevels: (signal?: AbortSignal) =>
    api.get<Array<{ id: number; name: string }>>('/portal/levels', {}, signal),

  getProgrammeTypes: (signal?: AbortSignal) =>
    api.get<Array<{ id: number; name: string; display_name: string }>>('/portal/programme-types', {}, signal),

  getFacultyRequirements: (facultyId: number, signal?: AbortSignal) =>
    api.get<{ academic_year: { id: number; label: string }; faculty_id: number; requirements: AdmissionRequirement[] }>(`/portal/faculties/${facultyId}/requirements`, {}, signal),

  getDocumentTypes: (signal?: AbortSignal) =>
    api.get<DocumentType[]>('/portal/document-types', {}, signal),

  /**
   * Pre-flight uniqueness check for the apply wizard's personal step —
   * phone / email / national ID must not already belong to a student.
   */
  checkIdentity: (
    data: { phone?: string; email?: string; national_id?: string },
    signal?: AbortSignal,
  ) =>
    api.post<{
      available: boolean
      fields: Partial<Record<'phone' | 'email' | 'national_id', { taken: boolean; message: string | null }>>
    }>('/portal/check-identity', data, signal),

  submitApplication: (data: Record<string, unknown>) =>
    api.post<{ id: number; application_number: string }>('/portal/applications', data),

  trackApplication: (appNumber: string, signal?: AbortSignal) =>
    api.get<StudentApplication & { documents: ApplicationDocument[]; status_log?: ApplicationStatusLog[] }>(
      `/portal/applications/${appNumber}`, {}, signal,
    ),

  /** Multipart upload — backend proxies to the file-server internally. */
  uploadDocument: (appNumber: string, data: { document_type_id: number; file: File }) => {
    const form = new FormData()
    form.append('document_type_id', String(data.document_type_id))
    form.append('document', data.file)
    return api.upload<{
      id: number
      document_type_id: number
      document_type_name: string
      verification_status: 'pending' | 'verified' | 'rejected'
      document_status: string
    }>(`/portal/applications/${appNumber}/documents`, form)
  },

  respondToOffer: (appNumber: string, data: { response: 'accept' | 'decline'; notes?: string }) =>
    api.post<null>(`/portal/applications/${appNumber}/respond`, data),
}

/* ───────────────────────────────────────────────────────────────
 * Admin — document types catalogue
 * permission: MANAGE_ADMISSION_REQUIREMENTS
 * ─────────────────────────────────────────────────────────────── */
export const documentTypeService = {
  list:   (signal?: AbortSignal) => api.get<DocumentType[]>('/admin/document-types', {}, signal),
  create: (d: Partial<DocumentType>) => api.post<{ id: number }>('/admin/document-types', d),
  // Backend registers this as POST /:id (not PUT) — match its verb.
  update: (id: number, d: Partial<DocumentType>) => api.post<null>(`/admin/document-types/${id}`, d),
  remove: (id: number) => api.delete<null>(`/admin/document-types/${id}`),
}

/* ───────────────────────────────────────────────────────────────
 * Admin — required documents per programme category
 * (undergraduate / postgraduate / masters). What the student Documents
 * tab checks uploads against. permission: MANAGE_ADMISSION_REQUIREMENTS
 * ─────────────────────────────────────────────────────────────── */
export type ProgrammeCategoryKey = 'undergraduate' | 'postgraduate' | 'masters'

export interface ProgrammeDocumentRequirement {
  id:                   number
  programme_category:   ProgrammeCategoryKey
  document_type_id:     number
  is_required:          0 | 1
  is_active:            0 | 1
  notes:                string | null
  sort_order:           number
  document_type_name:   string | null
  document_type_slug:   string | null
  document_description: string | null
  document_type_active: 0 | 1
  created_at?:          string
  updated_at?:          string
}

export const programmeDocumentRequirementService = {
  list: (signal?: AbortSignal) =>
    api.get<{
      categories:      { key: ProgrammeCategoryKey; label: string }[]
      requirements:    ProgrammeDocumentRequirement[]
      available_types: DocumentType[]
    }>('/admin/programme-document-requirements', {}, signal),

  create: (d: {
    programme_category: ProgrammeCategoryKey
    document_type_id:   number
    is_required?:       boolean | 0 | 1
    notes?:             string | null
  }) => api.post<{ id: number }>('/admin/programme-document-requirements', d),

  // Backend registers this as POST /:id (not PUT) — match its verb.
  update: (id: number, d: { is_required?: boolean | 0 | 1; is_active?: boolean | 0 | 1; notes?: string | null; sort_order?: number }) =>
    api.post<{ id: number }>(`/admin/programme-document-requirements/${id}`, d),

  reorder: (programme_category: ProgrammeCategoryKey, ids: number[]) =>
    api.post<{ ids: number[] }>('/admin/programme-document-requirements/reorder', { programme_category, ids }),

  remove: (id: number) => api.delete<null>(`/admin/programme-document-requirements/${id}`),
}

/* ───────────────────────────────────────────────────────────────
 * Admin — admission requirements (per-faculty document checklist)
 * ─────────────────────────────────────────────────────────────── */
export const admissionRequirementService = {
  list: (params: { faculty_id?: number } = {}, signal?: AbortSignal) =>
    api.get<AdmissionRequirement[]>('/admin/admission-requirements', params, signal),

  getForFaculty: (facultyId: number, signal?: AbortSignal) =>
    api.get<{
      faculty:         { id: number; name: string; code: string }
      requirements:    AdmissionRequirement[]
      available_types: DocumentType[]
    }>(`/admin/admission-requirements/faculty/${facultyId}`, {}, signal),

  create: (d: Partial<AdmissionRequirement>) =>
    api.post<{ id: number }>('/admin/admission-requirements', d),

  // Backend registers this as POST /:id (not PUT) — match its verb.
  update: (id: number, d: Partial<AdmissionRequirement>) =>
    api.post<null>(`/admin/admission-requirements/${id}`, d),

  toggleActive: (id: number) =>
    api.post<{ id: number; is_active: 0 | 1 }>(`/admin/admission-requirements/${id}/toggle-active`, {}),

  remove: (id: number) => api.delete<null>(`/admin/admission-requirements/${id}`),
}

/* ───────────────────────────────────────────────────────────────
 * Admin — application management
 * permission: MANAGE_STUDENT_APPLICATIONS
 * ─────────────────────────────────────────────────────────────── */
export const applicationAdminService = {
  list: (
    params: { page?: number; per_page?: number; status?: ApplicationStatus | 'pending' | 'in_review' | 'offers_queue' | 'action_needed' | 'enrolled_queue'; department_id?: number; intake?: string; campus_id?: number; mode_of_study?: string; search?: string; q?: string; level_id?: number; gender?: string; payment_status?: string; include_hidden?: '1'; only_hidden?: '1'; sort_paid_first?: '1'; sort_by?: 'applicant' | 'program' | 'status' | 'submitted' | 'notes'; sort_dir?: 'asc' | 'desc'; submitted_from?: string; submitted_to?: string } = {},
    signal?: AbortSignal,
  ) => {
    const { q, ...rest } = params;
    // Inject the global topbar campus scope (no-op when caller already
    // set campus_id, so the dashboard's per-tile drill-downs still win).
    const scoped = withCampusScope({ ...rest, search: q ?? rest.search });
    return api.get<PaginatedResponse<StudentApplication>>('/admin/applications', scoped, signal);
  },
  
  /** Dashboard aggregates. Takes the same submission window as list() so
   *  the stat tiles and the table under them describe the same rows. */
  getStats: (
    params: { submitted_from?: string; submitted_to?: string } = {},
    signal?: AbortSignal,
  ) =>
    api.get<{ 
      by_status: any[]; 
      by_intake: any[]; 
      by_dept: any[];
      by_gender: any[];
      trend: any[];
      recent: any[]; 
      total: number 
    }>('/admin/applications/stats', params, signal),

  show: (id: number, signal?: AbortSignal) =>
    api.get<{ 
      application: StudentApplication; 
      documents?: ApplicationDocument[]; 
      status_log?: ApplicationStatusLog[];
      merit_criteria?: MeritCriteria | null;
      merit_listing?: MeritListRow | null;
      /** Required / paid / outstanding on the application fee — a balance, not a flag. */
      application_fee?: ApplicationFeeSummary | null;
    }>(
      `/admin/applications/${id}`, {}, signal,
    ),

  updateStatus: (id: number, data: { status: ApplicationStatus; notes?: string }) =>
    api.patch<null>(`/admin/applications/${id}/status`, data),

  addNote: (id: number, data: { notes: string }) =>
    api.post<null>(`/admin/applications/${id}/notes`, data),

  listPendingNotes: (id: number, signal?: AbortSignal) =>
    api.get<{ notes: ApplicationPendingNote[]; count: number }>(
      `/admin/applications/${id}/pending-notes`,
      {},
      signal,
    ),

  addPendingNote: (id: number, data: { note: string }) =>
    api.post<{ notes: ApplicationPendingNote[]; count: number }>(
      `/admin/applications/${id}/pending-notes`,
      data,
    ),

  /**
   * Pre-enrollment check: does this applicant already have a student record?
   * Returns the prior records so the admin can confirm before creating a
   * postgraduate row alongside.
   */
  hide:    (id: number, data: { reason?: string } = {}) =>
    api.patch<{ is_hidden: 1 }>(`/admin/applications/${id}/hide`, data),
  restore: (id: number) =>
    api.patch<{ is_hidden: 0 }>(`/admin/applications/${id}/restore`),

  /** Task 1.11 — credit-transfer exemption-letter workflow. */
  setExemptionStatus: (id: number, data: {
    action: 'received_registry' | 'received_finance' | 'confirmed' | 'pending'
    entry_level_override?: string
  }) =>
    api.patch<{ exemption_letter_status: string }>(`/admin/applications/${id}/exemption-status`, data),

  returningCheck: (id: number, signal?: AbortSignal) =>
    api.get<{
      is_returning: boolean
      records: Array<{
        id:              number
        regnumber:       string | null
        fname:           string | null
        lname:           string | null
        email:           string | null
        programme_level: string | null
        acc_year:        string | null
        faculty:         string | null
        department:      string | null
        current_level:   string | null
        student_state:   string | null
      }>
    }>(`/admin/applications/${id}/returning-check`, {}, signal),

  acceptOfferByAppId: (id: number) =>
    api.post<{ offer_id: number }>(`/admin/applications/${id}/accept-offer`),

  update: (id: number, data: Partial<StudentApplication>) =>
    api.post<StudentApplication>(`/admin/applications/${id}`, data),

  paymentSlipUrl: (id: number) => {
    const token = useAuthStore.getState().token;
    const base = (import.meta.env.VITE_API_URL ?? "") + "/api";
    return `${base}/admin/applications/${id}/payment-slip?token=${token}`;
  },

  /** Inline-streamable URL for the applicant's profile photo. Pass the
   *  photo id from the row as a cache key so a re-upload busts the
   *  browser cache. */
  photoUrl: (id: number, photoCacheKey?: string | null) => {
    if (!photoCacheKey) return null;
    const token = useAuthStore.getState().token;
    const base  = (import.meta.env.VITE_API_URL ?? "") + "/api";
    const v     = `&v=${encodeURIComponent(String(photoCacheKey))}`;
    return `${base}/admin/applications/${id}/photo?token=${token}${v}`;
  },

  exportUrl: (queryString: string) => {
    const token = useAuthStore.getState().token;
    const base = (import.meta.env.VITE_API_URL ?? "") + "/api";
    // Apply the global topbar campus scope to exports too, unless the
    // queryString already pins a campus_id.
    const params = new URLSearchParams(queryString);
    const scoped = withCampusScope({ campus_id: params.get('campus_id') ? Number(params.get('campus_id')) : undefined });
    if (scoped.campus_id != null && !params.has('campus_id')) {
      params.set('campus_id', String(scoped.campus_id));
    }
    const finalQs = params.toString();
    const sep = finalQs ? "&" : "";
    return `${base}/admin/applications/export?${finalQs}${sep}token=${token}`;
  },

  /** Task 1.12 — bulk applicant upload. */
  bulkUploadTemplateUrl: () => {
    const token = useAuthStore.getState().token;
    const base  = (import.meta.env.VITE_API_URL ?? '') + '/api';
    return `${base}/admin/applications/bulk-upload-template?token=${token}`;
  },

  /** Task 1.14 — applicant statistics report. */
  statistics: (
    params: {
      faculty_id?: number; department_id?: number; option_id?: number;
      campus_id?: number; level_id?: number; mode?: string;
      date_from?: string; date_to?: string;
    } = {},
    signal?: AbortSignal,
  ) =>
    api.get<{
      rows: Array<{
        faculty: string | null
        department: string | null
        program: string | null
        total: number
        new_count: number
        accepted_count: number
        enrolled_count: number
        withdrawn_count: number
      }>
      totals: { total: number; new_count: number; accepted_count: number; enrolled_count: number; withdrawn_count: number }
    }>(`/admin/applications/statistics`, withCampusScope(params), signal),

  /** Dry-run preview — parses the CSV server-side and returns per-row
   *  validation (missing required fields, duplicates, invalid values)
   *  so the modal can surface a preview before committing. */
  bulkValidate: (file: File, regOptions?: Record<string, string>) => {
    const form = new FormData();
    form.append('file', file);
    Object.entries(regOptions ?? {}).forEach(([k, v]) => form.append(k, v));
    return api.upload<import('./studentService').BulkValidateResponse>(
      `/admin/applications/bulk-validate`,
      form,
    );
  },

  bulkUpload: (
    file: File,
    patchedRows?: import('./studentService').BulkPatchedRow[],
    regOptions?: Record<string, string>,
  ) => {
    const form = new FormData();
    form.append('file', file);
    if (patchedRows && patchedRows.length > 0) {
      form.append('patched_rows', JSON.stringify(patchedRows));
    }
    Object.entries(regOptions ?? {}).forEach(([k, v]) => form.append(k, v));
    return api.upload<{
      inserted: number;
      errors: Array<{ row: number; message: string }>;
    }>(`/admin/applications/bulk-upload`, form);
  },
}

/* ───────────────────────────────────────────────────────────────
 * Admin — document verification
 * permission: VERIFY_DOCUMENTS
 * ─────────────────────────────────────────────────────────────── */
export const verificationService = {
  getPendingApplications: (signal?: AbortSignal) =>
    api.get<PaginatedResponse<StudentApplication>>('/admin/verifications', {}, signal),

  getApplicationDocuments: (applicationId: number, signal?: AbortSignal) =>
    api.get<{ application: StudentApplication; documents: ApplicationDocument[] }>(`/admin/verifications/${applicationId}/documents`, {}, signal),

  verifyDocument: (applicationId: number, documentId: number, data: { verification_status: 'verified' | 'rejected'; comment?: string }) =>
    api.patch<null>(`/admin/verifications/${applicationId}/documents/${documentId}`, data),

  /** Request document changes (sends email for all rejected documents) */
  requestDocumentChanges: (
    applicationId: number,
    data: { message?: string; document_ids?: number[]; document_type_ids?: number[] } = {},
  ) =>
    api.post<null>(`/admin/verifications/${applicationId}/request-changes`, data),

  /** Returns the raw file server URL/redirect */
  downloadUrl: (applicationId: number, documentId: number) => {
    const token = useAuthStore.getState().token;
    const base = (import.meta.env.VITE_API_URL ?? "") + "/api";
    return `${base}/admin/verifications/${applicationId}/documents/${documentId}/download?token=${token}`;
  },
}

/* ───────────────────────────────────────────────────────────────
 * Admin — merit
 * permission: MANAGE_ADMISSIONS
 * ─────────────────────────────────────────────────────────────── */
export const meritService = {
  getCriteria: (params: { department_id: number; intake: string; academic_year_id: number }, signal?: AbortSignal) =>
    api.get<MeritCriteria | null>('/admin/merit/criteria', params, signal),

  saveCriteria: (d: MeritCriteria) =>
    api.post<{ id: number }>('/admin/merit/criteria', d),

  generate: (d: { department_id: number; intake: string; academic_year_id: number }) =>
    api.post<{ generated: number }>('/admin/merit/generate', d),

  getMeritList: (params: { department_id: number; intake: string; academic_year_id: number }, signal?: AbortSignal) =>
    api.get<PaginatedResponse<MeritListRow>>('/admin/merit/list', params, signal),

  publish: (d: { department_id: number; intake: string; academic_year_id: number }) =>
    api.patch<null>('/admin/merit/publish', d),
}

/* ───────────────────────────────────────────────────────────────
 * Admin — offers & enrollment
 * permission: MANAGE_ADMISSIONS
 * ─────────────────────────────────────────────────────────────── */
export const offerService = {
  list: (params: { status?: string; department_id?: number; intake?: string; enrolled_only?: '0' | '1'; per_page?: number; page?: number } = {}, signal?: AbortSignal) =>
    api.get<PaginatedResponse<AdmissionOffer>>('/admin/admissions/offers', params, signal),

  create: (d: { application_id: number; expires_at: string; notes?: string }) =>
    api.post<{ id: number; offer_letter_reference: string }>('/admin/admissions/offers', d),

  bulkCreate: (d: { department_id: number; intake: string; academic_year_id: number; expires_at: string }) =>
    api.post<{ created: number }>('/admin/admissions/offers/bulk', d),

  getDetails: (offerId: number, signal?: AbortSignal) =>
    api.get<AdmissionOffer>(`/admin/admissions/offers/${offerId}`, {}, signal),

  initiateEnrollment: (offerId: number) =>
    api.post<{ student_id: number }>(`/admin/admissions/offers/${offerId}/enroll`),

  initiateEnrollmentByAppId: (appId: number, data?: { level_id: number }) =>
    api.post<{ student_id: number }>(`/admin/applications/${appId}/enroll`, data || {}),

  sendLetter: (offerId: number) =>
    api.post<{ sent_to: string; letter_token: string; download_url: string }>(`/admin/admissions/offers/${offerId}/send-letter`),

  bulkSendLetters: (d: { department_id: number; intake: string; academic_year_id: number }) =>
    api.post<{ total: number; sent: number; errors: string[] }>('/admin/admissions/letters/bulk-send', d),

  /** Returns absolute URL for PDF download (admin, JWT-authenticated). */
  letterPdfUrl: (offerId: number, studentId?: number | null) => {
    const legacyUrl = (() => {
      if (studentId == null || Number.isNaN(Number(studentId))) return ''
      const url = new URL('https://cur.ac.rw/umis/documents/all_certificate/generate_document.php')
      url.searchParams.set('type', 'admission_letter')
      url.searchParams.set('student_id', String(studentId))
      url.searchParams.set('file_name', 'Admission_Letter_FORMAT.pdf')
      return url.toString()
    })()

    if (legacyUrl) return legacyUrl

    const token = useAuthStore.getState().token
    const base  = (import.meta.env.VITE_API_URL ?? '') + '/api'
    return `${base}/admin/admissions/offers/${offerId}/letter?token=${token}`
  },

  /** Returns absolute URL for applicant PDF download via token (no JWT). */
  letterPublicUrl: (letterToken: string) => {
    const base = (import.meta.env.VITE_API_URL ?? '') + '/api'
    return `${base}/portal/admission-letter?token=${letterToken}`
  },
}

/* ───────────────────────────────────────────────────────────────
 * Manual admission
 * permission: MANAGE_ADMISSIONS
 * ─────────────────────────────────────────────────────────────── */
export const manualAdmissionService = {
  admit: (d: { application_id: number; reason?: string; notes?: string; expires_at?: string }) =>
    api.post<{ offer_id: number; offer_letter_reference: string; expires_at: string }>('/admin/admissions/manual-admit', d),
}

/* ───────────────────────────────────────────────────────────────
 * Admission billing — the Registration / CURSU fees an admitted
 * applicant settles between the offer and the registration number.
 * Same shape on both ends: the applicant reads their own bills from
 * /applicant/*, a validator reads anyone's from /admin/*.
 * ─────────────────────────────────────────────────────────────── */

export interface AdmissionBill {
  id:             number
  fee_type:       string
  label:          string
  amount_due:     number
  amount_paid:    number
  balance:        number
  currency:       string
  status:         'unpaid' | 'partial' | 'paid' | 'cancelled'
  service_code:   string | null
  transaction_id: string | null
  paid_at:        string | null
  billed_at:      string | null
  /** Pre-filled Urubuto Pay deep link; null once the bill is settled. */
  checkout_url:   string | null
  merchant_code:  string
  payer_code:     string
}

/**
 * Where an applicant stands on the APPLICATION (processing) fee.
 *
 * `required` is the published price — a `fee_structures` row of fee_type
 * APPLICATION matched to the applicant's year / department / level / category,
 * not the admission-fee mapping setting. `paid` is the sum of the ledger, so a
 * gateway payment smaller than the fee shows as progress rather than as a
 * settled fee.
 */
export interface ApplicationFeeSummary {
  application_id: number
  currency:       string
  required:       number
  paid:           number
  balance:        number
  /** 0–100, capped. */
  percent:        number
  status:         'unpaid' | 'partial' | 'paid' | 'overpaid'
  fully_paid:     boolean
  quote: {
    amount:           number
    currency:         string
    fee_structure_id: number | null
    label:            string
    /** Which rule priced it — surfaced so a misconfiguration is visible, not silent. */
    source:
      | 'frozen_quote'
      | 'fee_structure_match'
      | 'fee_structure_institution_wide'
      | 'mapped_setting'
      | 'settings_amount'
      | 'default'
    frozen:           boolean
  }
  payments: ApplicationFeePayment[]
  first_paid_at:  string | null
  last_paid_at:   string | null
  transaction_id: string | null
}

export interface ApplicationFeePayment {
  id:               number
  amount:           number
  currency:         string
  payment_method:   string
  reference_number: string
  receipt_number:   string
  service_code:     string | null
  source:           'GATEWAY' | 'MANUAL' | 'SIMULATED'
  notes:            string | null
  paid_at:          string
}

export interface AdmissionBillPayment {
  id:               number
  amount:           number
  currency:         string
  payment_method:   string
  reference_number: string
  receipt_number:   string
  source:           'GATEWAY' | 'MANUAL'
  notes:            string | null
  paid_at:          string
  fee_type:         string
  label:            string
}

/** One line of what the applicant WOULD be billed. `amount: null` = no published price. */
export interface AdmissionBillable {
  fee_type:         string
  label:            string
  amount:           number | null
  currency:         string
  fee_structure_id: number | null
  service_code:     string | null
  reason:           string | null
}

/**
 * Money the gateway confirmed that is not yet on a bill. It is drawn down
 * automatically when the matching bill is raised. `unapplied` is the amount
 * still waiting; `allocated` is what has already reached a bill.
 */
export interface AdmissionCreditSummary {
  received:  number
  allocated: number
  unapplied: number
  entries: Array<{
    id:               number
    reference:        string
    source:           string
    service_code:     string | null
    amount_received:  number
    amount_allocated: number
    amount_remaining: number
    status:           string
    received_at:      string
  }>
}

export interface AdmissionBillingOverview {
  application_id:       number
  application_number:   string
  status:               string
  bills:                AdmissionBill[]
  payments:             AdmissionBillPayment[]
  credit?:              AdmissionCreditSummary
  summary: {
    total_due:  number
    total_paid: number
    balance:    number
    count:      number
    paid_count: number
    fully_paid: boolean
  }
  /** Validator-only pricing preview; absent on the applicant endpoint. */
  billable?:            AdmissionBillable[]
  is_billed:            boolean
  fully_paid:           boolean
  merchant_code:        string
  /** Kigali Campus merchant code from api_authorization; null when none is configured. */
  kigali_merchant_code: string | null
  payer_code:           string
  checkout_url:         string | null
  offer_status:         string | null
  enrollment_initiated: boolean
  registration_number:  string | null
  auto_enroll:          boolean
}

export interface AdmissionPaymentStatus {
  application_id:     number
  application_number: string
  applicant_name:     string
  status:             string
  billed:             boolean
  required:           number
  paid:               number
  balance:            number
  sufficient:         boolean
  message:            string
  bills: Array<{ id: number; fee_type: string; label: string; due: number; paid: number; balance: number; status: string }>
  payments: Array<{ kind: 'admission' | 'application_fee'; label: string; amount: number; reference: string; receipt_number: string | null; source: string; paid_at: string }>
  application_fee: {
    required: number; paid: number; balance: number; currency: string
    status: string; sufficient: boolean
    payments: Array<{ amount: number; reference: string; receipt_number: string | null; source: string; paid_at: string }>
  }
  recorded_on_application: { amount: number; transaction_id: string | null; paid_at: string | null; matches_ledger: boolean }
}

/** Validator side — permission: MANAGE_STUDENT_APPLICATIONS */
export const admissionBillingService = {
  list: (appId: number, signal?: AbortSignal) =>
    api.get<AdmissionBillingOverview>(`/admin/applications/${appId}/bills`, {}, signal),

  /** Raise the bills. Omit fee_types to bill everything configured. */
  bill: (appId: number, feeTypes?: string[]) =>
    api.post<{ billed: AdmissionBill[]; skipped: Array<{ fee_type: string; reason: string }>; summary: AdmissionBillingOverview['summary'] }>(
      `/admin/applications/${appId}/bills`,
      feeTypes?.length ? { fee_types: feeTypes } : {},
    ),

  /** Record a payment that arrived outside the gateway (bank transfer, cash). */
  confirmPayment: (appId: number, billId: number, data: { amount: number; reference: string; notes?: string }) =>
    api.post<{ payment_id: number; receipt_number: string; summary: AdmissionBillingOverview['summary'] }>(
      `/admin/applications/${appId}/bills/${billId}/confirm`,
      data,
    ),

  /** Paid against required, with every payment behind the total. Gates the next step. */
  paymentStatus: (appId: number, signal?: AbortSignal) =>
    api.get<AdmissionPaymentStatus>(`/admin/applications/${appId}/payment-status`, {}, signal),

  /** `checkout_url` is null when the applicant owes nothing — there is no link to open. */
  checkout: (appId: number, feeType?: string, signal?: AbortSignal) =>
    api.get<{ checkout_url: string | null; payer_code: string; service_code: string | null; amount: number | null; currency: string; application_number: string }>(
      `/admin/applications/${appId}/bills/checkout`,
      feeType ? { fee_type: feeType } : {},
      signal,
    ),
}

/* ───────────────────────────────────────────────────────────────
 * Applicant portal (auth; requires is_applicant=true)
 * ─────────────────────────────────────────────────────────────── */
export const applicantService = {
  getProfile: (signal?: AbortSignal) =>
    api.get<{
      profile: ApplicantProfile;
      user: { email: string; full_name: string; username: string };
      application?: StudentApplication;
    }>('/applicant/profile', {}, signal),

  updateProfile: (d: Partial<ApplicantProfile>) =>
    api.put<null>('/applicant/profile', d),

  uploadPhoto: (file: File) => {
    const form = new FormData()
    form.append('photo', file)
    return api.upload<{ profile_photo_id: string; url: string | null }>('/applicant/profile/photo', form)
  },

  /** Remove the applicant's profile photo. */
  deletePhoto: () =>
    api.delete<{ profile_photo_id: null }>('/applicant/profile/photo'),

  // Note: there is deliberately no "I already paid" call here. UrubutoPay is
  // the only accepted channel for the application fee, so the only thing that
  // marks it paid is the gateway's own callback — the endpoints that accepted a
  // self-declared transaction id were removed along with the UI tab for them.

  /** Urubuto Pay — get the hosted-checkout URL for the application fee. */
  getPaymentCheckout: (signal?: AbortSignal) =>
    api.get<{
      checkout_url:       string
      merchant_code:      string
      merchant_codes:     string[]
      payer_code:         string
      /** The full fee. */
      amount:             number
      /** What the checkout is pre-filled with — the remaining balance. */
      amount_due:         number
      /** Amount received so far — `fully_paid` is the flag. */
      paid:               number
      balance:            number
      fully_paid:         boolean
      currency:           string
      service_code:       string
      summary:            ApplicationFeeSummary
      transaction_id:     string | null
      application_number: string
      /** True only on a local dev backend — enables the simulate-payment shortcut. */
      dev_mode:           boolean
    }>('/applicant/application/payment/checkout', {}, signal),

  /**
   * Urubuto Pay — where the applicant stands on the application fee.
   *
   * `paid` means SETTLED, not "money arrived": the gateway lets the payer name
   * the amount, so a 5,000 RWF fee can be met in instalments. Read `balance`
   * and `payments` for the progress.
   */
  getPaymentStatus: (signal?: AbortSignal) =>
    api.get<ApplicationFeeSummary & {
      amount:             number
      paid_at:            string | null
      transaction_id:     string | null
      application_number: string | null
      application_status: string | null
      dev_mode:           boolean
    }>('/applicant/application/payment/status', {}, signal),

  /**
   * Dev only — settle the application fee without the gateway. Pass an `amount`
   * to simulate a PART payment (the balance-tracking path); omit it to clear
   * whatever is still owed. The backend answers 403 unless it runs locally
   * (APP_ENV=local + APP_DEBUG=true), so this is inert in production.
   */
  simulatePayment: (amount?: number) =>
    api.post<ApplicationFeeSummary & {
      amount:         number
      transaction_id: string | null
      simulated:      boolean
    }>('/applicant/application/payment/simulate', amount ? { amount } : {}),

  listApplications: (signal?: AbortSignal) =>
    api.get<StudentApplication[]>('/applicant/application', {}, signal),

  getApplicationDetails: (id: number, signal?: AbortSignal) =>
    api.get<StudentApplication & { document_checklist?: AdmissionRequirement[]; status_log?: ApplicationStatusLog[] }>(`/applicant/application/${id}`, {}, signal),

  /** Task 1.10 — lean timeline endpoint for the visual progress stepper. */
  getApplicationTimeline: (id: number, signal?: AbortSignal) =>
    api.get<{
      application_id: number
      current_status: string
      timeline: Array<{
        from_status: string | null
        to_status:   string
        actor_type:  'applicant' | 'admin' | 'system'
        notes:       string | null
        created_at:  string
        actor_name:  string | null
      }>
    }>(`/applicant/application/${id}/timeline`, {}, signal),

  updateApplication: (id: number, data: Partial<StudentApplication>) =>
    api.post<StudentApplication>(`/applicant/application/${id}`, data),

  draftApplication: (data: { faculty_id: number; department_id: number; intake: string; programme_category: string }) =>
    api.post<{ id: number; application_number: string }>('/applicant/application/draft', data),

  submitApplication: (data: Record<string, unknown>) =>
    api.post<{ status: string }>('/applicant/application/submit', data),

  verifyApplication: (data: { code: string }) =>
    api.post<null>('/applicant/application/verify', data),

  resendVerificationCode: () =>
    api.post<null>('/applicant/application/resend-code', {}),

  /* Academic records */
  listAcademicRecords: (signal?: AbortSignal) =>
    api.get<AcademicRecord[]>('/applicant/academic-records', {}, signal),

  addAcademicRecord: (d: Omit<AcademicRecord, 'id' | 'applicant_profile_id'> & { document_id?: number | null }) =>
    api.post<{ id: number }>('/applicant/academic-records', d),

  updateAcademicRecord: (id: number, d: Partial<AcademicRecord> & { document_id?: number | null }) =>
    api.put<null>(`/applicant/academic-records/${id}`, d),

  deleteAcademicRecord: (id: number) =>
    api.delete<null>(`/applicant/academic-records/${id}`),

  setPrimaryRecord: (id: number) =>
    api.post<null>(`/applicant/academic-records/${id}/set-primary`),

  /* Documents */
  listDocuments: (signal?: AbortSignal) =>
    api.get<{ documents: ApplicationDocument[] }>('/applicant/documents', {}, signal),

  /** Multipart upload — backend proxies to the file-server internally. */
  uploadDocument: (data: { document_type_id: number; file: File }) => {
    const form = new FormData()
    form.append('document_type_id', String(data.document_type_id))
    form.append('document', data.file)
    return api.upload<{
      id: number
      document_type_id: number
      document_type_name: string
      verification_status: 'pending' | 'verified' | 'rejected'
      document_status: string
    }>('/applicant/documents', form)
  },

  deleteDocument: (id: number) =>
    api.delete<null>(`/applicant/documents/${id}`),

  downloadUrl: (id: number) => {
    const token = useAuthStore.getState().token;
    const base = (import.meta.env.VITE_API_URL ?? "") + "/api";
    return `${base}/applicant/documents/${id}/download?token=${token}`;
  },

  paymentSlipUrl: (applicationId: number) => {
    const token = useAuthStore.getState().token;
    const base = (import.meta.env.VITE_API_URL ?? "") + "/api";
    return `${base}/applicant/application/${applicationId}/payment-slip?token=${token}`;
  },

  respondToOffer: (id: number, data: { response: 'accepted' | 'declined'; notes?: string }) =>
    api.post<{ status: string }>(`/applicant/application/${id}/respond`, data),

  /** Admission fees (Registration, CURSU …) raised after the offer. */
  getAdmissionBills: (signal?: AbortSignal) =>
    api.get<AdmissionBillingOverview>('/applicant/application/bills', {}, signal),

  /**
   * Fresh checkout link for one bill, or for the whole balance when omitted.
   * Null when nothing is outstanding — there is no link to open.
   */
  getAdmissionBillCheckout: (feeType?: string, signal?: AbortSignal) =>
    api.get<{
      checkout_url:       string | null
      payer_code:         string
      service_code:       string | null
      amount:             number | null
      currency:           string
      application_number: string
    }>('/applicant/application/bills/checkout', feeType ? { fee_type: feeType } : {}, signal),

  /** Resubmit application after documents have been re-uploaded following rejection */
  resubmitApplication: (id: number) =>
    api.post<{ status: string }>(`/applicant/application/${id}/resubmit`, {}),
}

/* ───────────────────────────────────────────────────────────────
 * Admin — Intakes
 * permission: MANAGE_ADMISSIONS
 * ─────────────────────────────────────────────────────────────── */
export const intakeService = {
  list:   (signal?: AbortSignal) => api.get<any[]>('/admin/intakes', {}, signal),
  create: (d: any) => api.post<any>('/admin/intakes', d),
  update: (id: number, d: any) => api.put<any>(`/admin/intakes/${id}`, d),
  remove: (id: number) => api.delete<null>(`/admin/intakes/${id}`),
  toggle: (id: number) => api.patch<any>(`/admin/intakes/${id}/toggle`),
}
