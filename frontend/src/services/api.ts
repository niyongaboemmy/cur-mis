import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import toast from 'react-hot-toast'
import { useAuthStore } from '@/store/authStore'
import { useSystemStore, selectSelectedYearId } from '@/store/systemStore'
import { API_TIMEOUT } from '@/constants'
import { ApiResponse } from '@/types'

const BASE_URL = import.meta.env.VITE_API_URL ?? ''

export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'Accept':       'application/json',
  },
  timeout: API_TIMEOUT,
})

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // The web entry point sits at /umis/api/ (VITE_API_URL) and the backend
    // router matches the FULL path, including the route files' own /api
    // prefix — so the effective base is /umis/api/api. Normalise every
    // relative request path to exactly one leading /api segment, so callers
    // may pass either '/portal/intakes' or '/api/portal/intakes'.
    if (config.url && config.url.startsWith('/') && !config.url.startsWith('/api/') && config.url !== '/api') {
      config.url = '/api' + config.url
    }

    const token = useAuthStore.getState().token
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
      // Some hosts strip Authorization before PHP sees it; the backend also
      // reads this header (see Request::bearerToken), so auth survives that.
      config.headers['X-Auth-Token'] = `Bearer ${token}`
    }

    // Mirror the globally-selected academic context (topnav year/term
    // switcher) onto every request. The backend's AcademicContext helper
    // reads these and falls back to the DB active year/term when absent, so
    // omitting them = "use the real active context".
    try {
      const st = useSystemStore.getState()
      const yearId = selectSelectedYearId(st)
      if (yearId != null) config.headers['X-Academic-Year-Id'] = String(yearId)
      if (st.selectedTermId != null) config.headers['X-Academic-Term-Id'] = String(st.selectedTermId)
    } catch { /* store not ready — fall back to server-side active context */ }

    return config
  },
  (error) => Promise.reject(error),
)

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const isAuthPath = error.config?.url?.includes('/auth/login') ||
                       error.config?.url?.includes('/auth/verify-otp') ||
                       error.config?.url?.includes('/auth/verify-reset-otp') ||
                       error.config?.url?.includes('/auth/me'); // Don't reload on first /me failure

    // Background pollers must never be able to end a session. They fire on
    // their own schedule, including during the render right after login, so a
    // single unlucky 401 from one of them would sign the user out of a session
    // that is otherwise perfectly valid — which is exactly what the header
    // notification poll did. A real 401 on anything the user actually asked
    // for still logs out normally.
    const isBackgroundPoll = error.config?.url?.includes('/notifications') ||
                             error.config?.url?.includes('/messages/unread-count');

    if (error.response?.status === 401 && !isAuthPath && !isBackgroundPoll) {
      useAuthStore.getState().logout()
      const base      = (import.meta.env.VITE_BASE_PATH ?? '').replace(/\/$/, '')
      const loginPath = `${base}/login`
      if (!window.location.pathname.startsWith(loginPath)) {
        toast.error('Your session has expired. Please log in again.')
        setTimeout(() => { window.location.href = loginPath }, 1500)
      }
    }
    return Promise.reject(error)
  },
)



export const api = {
  get: <T>(url: string, params?: Record<string, unknown>, signal?: AbortSignal) =>
    apiClient.get<ApiResponse<T>>(url, { params, signal }).then((r) => r.data),

  post: <T>(url: string, body?: unknown, signal?: AbortSignal) =>
    apiClient.post<ApiResponse<T>>(url, body, { signal }).then((r) => r.data),

  // Server does not support PUT/PATCH — these are sent as POST.
  put: <T>(url: string, body?: unknown, signal?: AbortSignal) =>
    apiClient.post<ApiResponse<T>>(url, body, { signal }).then((r) => r.data),

  patch: <T>(url: string, body?: unknown, signal?: AbortSignal) =>
    apiClient.post<ApiResponse<T>>(url, body, { signal }).then((r) => r.data),

  // The production WAF blocks the raw HTTP DELETE method before it reaches the
  // app, so tunnel deletes through POST with a method-override header. The
  // backend's Core\Request::method() maps X-HTTP-Method-Override back to DELETE,
  // so existing $router->delete() routes still match. (Same reason PUT/PATCH
  // above are sent as POST.)
  delete: <T>(url: string, signal?: AbortSignal) =>
    apiClient
      .post<ApiResponse<T>>(
        url,
        { _method: 'DELETE' }, // body fallback in case the WAF also strips the header
        {
          signal,
          headers: { 'X-HTTP-Method-Override': 'DELETE' },
        },
      )
      .then((r) => r.data),

  /** Multipart POST — pass a FormData body. Axios sets the correct
   *  `multipart/form-data; boundary=...` automatically when Content-Type is omitted. */
  upload: <T>(url: string, form: FormData, signal?: AbortSignal) =>
    apiClient
      .post<ApiResponse<T>>(url, form, {
        signal,
        headers: { 'Content-Type': undefined },
      })
      .then((r) => r.data),
};
