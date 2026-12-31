import axios, { type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { useUIStore } from './store';

/** From frontend/.env.development or .env.production (checked in next.config.js). */
export const API_URL = process.env.NEXT_PUBLIC_API_URL!;

const apiClient = axios.create({
 baseURL: API_URL,
 // Fail instead of waiting forever, so a page shows its error state rather than a never-ending loader.
 timeout: 60000,
 headers: {
 'Content-Type': 'application/json',
 },
});

// ---------------------------------------------------------------------------
// GET response cache: repeat visits / Back navigation show data instantly.
//  - Identical GETs inside CACHE_TTL_MS are served from memory.
//  - Identical GETs already in flight share one network request.
//  - Any write (POST/PUT/PATCH/DELETE) clears the cache, so saved changes
//    are never hidden behind stale data.
//  - Opt out per request with the header  'Cache-Control': 'no-cache'.
//  - Auth and notification endpoints and non-JSON responses are never cached.
// ---------------------------------------------------------------------------
const CACHE_TTL_MS = 30_000;
const CACHE_MAX_ENTRIES = 200;
const NEVER_CACHE = /\/(auth|notifications?)(\/|\?|$)/;

const responseCache = new Map<string, { time: number; response: AxiosResponse }>();
const inflightRequests = new Map<string, Promise<AxiosResponse>>();
const networkAdapter = axios.getAdapter(axios.defaults.adapter);
let cacheVersion = 0;

export const clearApiCache = () => {
  cacheVersion++;
  responseCache.clear();
  inflightRequests.clear();
};

// Callers get their own copy so mutating response.data cannot corrupt the cache.
const copyResponse = (response: AxiosResponse, config: InternalAxiosRequestConfig): AxiosResponse => ({
  ...response,
  data: response.data === undefined ? response.data : structuredClone(response.data),
  config,
});

apiClient.defaults.adapter = async (config) => {
  const method = (config.method || 'get').toLowerCase();

  if (method !== 'get') {
    clearApiCache();
    return networkAdapter(config);
  }

  const url = config.url || '';
  const cacheable =
    (!config.responseType || config.responseType === 'json') &&
    !NEVER_CACHE.test(url) &&
    config.headers.get('Cache-Control') !== 'no-cache';
  if (!cacheable) return networkAdapter(config);

  const key = `${config.headers.get('Authorization') ?? ''}|${apiClient.getUri(config)}`;

  const hit = responseCache.get(key);
  if (hit && Date.now() - hit.time < CACHE_TTL_MS) return copyResponse(hit.response, config);

  const pending = inflightRequests.get(key);
  if (pending) return copyResponse(await pending, config);

  const versionAtStart = cacheVersion;
  const request = networkAdapter(config)
    .then((response) => {
      // Skip caching if a write happened while this request was in flight.
      if (versionAtStart === cacheVersion) {
        responseCache.set(key, { time: Date.now(), response });
        if (responseCache.size > CACHE_MAX_ENTRIES) {
          const oldest = responseCache.keys().next().value;
          if (oldest !== undefined) responseCache.delete(oldest);
        }
      }
      return response;
    })
    .finally(() => {
      if (inflightRequests.get(key) === request) inflightRequests.delete(key);
    });
  inflightRequests.set(key, request);
  return copyResponse(await request, config);
};

apiClient.interceptors.request.use((config) => {
 const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
 if (token) {
 config.headers.Authorization = `Bearer ${token}`;
 }
 return config;
});

/** Many pages only log a failed load and would then look as if there were no records: DataServerGate shows it with a Retry button. */
apiClient.interceptors.request.use((config) => Object.assign(config, { page: typeof window === 'undefined' ? '' : window.location.pathname }));
apiClient.interceptors.response.use(undefined, (error) => {
 const { method, url, page } = (error.config ?? {}) as { method?: string; url?: string; page?: string };
 const status = error.response?.status; // none: no connection, or no answer in time. A 4xx is an answer the page shows itself.
 if (method === 'get' && page && page === window.location.pathname && !NEVER_CACHE.test(url ?? '') && !axios.isCancel(error) && (!status || status >= 500)) {
 useUIStore.setState({ loadError: { path: page, message: error.response?.data?.error || (status ? 'The server could not send the data.' : 'The server cannot be reached.') } });
 }
 return Promise.reject(error);
});

export default apiClient;

export const authAPI = {
 register: (data: any) => apiClient.post('/auth/register', data),
 login: (email: string, password: string) => apiClient.post('/auth/login', { email, password }),
 getProfile: () => apiClient.get('/auth/profile'),
 updateProfile: (data: any) => apiClient.put('/auth/profile', data),
 changePassword: (data: any) => apiClient.post('/auth/change-password', data),
 getDummyLogins: () => apiClient.get('/auth/dummy-logins'),
};

export const doctorAPI = {
 list: (page = 1, limit = 10, search = '') => apiClient.get('/doctors', { params: { page, limit, search } }),
 getAll: (page = 1, limit = 10, search = '') => apiClient.get('/doctors', { params: { page, limit, search } }),
 get: (id: string) => apiClient.get(`/doctors/${id}`),
 search: (name: string) => apiClient.get('/doctors/search', { params: { search: name, limit: 20 } }),
 create: (data: any) => apiClient.post('/doctors', data),
 update: (id: string, data: any) => apiClient.put(`/doctors/${id}`, data),
 delete: (id: string) => apiClient.delete(`/doctors/${id}`),
};

export const patientAPI = {
  getAll: (page: number = 1, limit: number = 10) => apiClient.get(`/patients?page=${page}&limit=${limit}`),
  // Same naming as every other API client (list / get); `search` is supported by GET /patients.
  list: (page: number = 1, limit: number = 10, search: string = '') =>
    apiClient.get('/patients', { params: { page, limit, search } }),
  get: (id: string) => apiClient.get(`/patients/${id}`),
  search: (name: string) => apiClient.get(`/patients/search?name=${name}`),
  getById: (id: string) => apiClient.get(`/patients/${id}`),
  create: (data: any) => apiClient.post('/patients', data),
  update: (id: string, data: any) => apiClient.put(`/patients/${id}`, data),
  registrationMeta: () => apiClient.get('/patients/registration-meta'),
  dashboard: (patientId?: string) => apiClient.get('/patients/dashboard', { params: { patientId } }),
};

export const appointmentAPI = {
 list: (page = 1, limit = 10, filters = {}) => apiClient.get('/appointments', { params: { page, limit, ...filters } }),
 get: (id: string) => apiClient.get(`/appointments/${id}`),
 create: (data: any) => apiClient.post('/appointments', data),
 update: (id: string, data: any) => apiClient.put(`/appointments/${id}`, data),
 delete: (id: string) => apiClient.delete(`/appointments/${id}`),
 complete: (id: string, data: any) => apiClient.post(`/appointments/${id}/complete`, data),
 sendLabRequest: (id: string) => apiClient.post(`/appointments/${id}/send-lab-request`, {}),
 sendAdmissionRequest: (id: string) => apiClient.post(`/appointments/${id}/send-admission-request`, {}),
};

export const roomAllotmentAPI = {
  available: () => apiClient.get('/room-allotment/available'),
  list: (page = 1, limit = 10, filters = {}) => apiClient.get('/room-allotment/allotments', { params: { page, limit, ...filters } }),
  getById: (id: string) => apiClient.get(`/room-allotment/allotments/${id}`),
  create: (data: any) => apiClient.post('/room-allotment/allotments', data),
  update: (id: string, data: any) => apiClient.put(`/room-allotment/allotments/${id}`, data),
  getAllRooms: () => apiClient.get('/room-allotment/rooms'),
};

export const invoiceAPI = {
 list: (page = 1, limit = 10, filters = {}) => apiClient.get('/invoices', { params: { page, limit, ...filters } }),
 create: (data: any) => apiClient.post('/invoices', data),
 update: (id: string, data: any) => apiClient.put(`/invoices/${id}`, data),
 delete: (id: string) => apiClient.delete(`/invoices/${id}`),
 downloadPdf: (id: string) => apiClient.get(`/invoices/${id}/pdf`, { responseType: 'blob' }),
};

export const dashboardAPI = {
 stats: () => apiClient.get('/dashboard/stats'),
 recentAppointments: () => apiClient.get('/dashboard/recent-appointments'),
 revenueChart: () => apiClient.get('/dashboard/revenue-chart'),
};

export const insuranceClaimsAPI = {
 list: (page = 1, limit = 10, filters = {}) => apiClient.get('/insurance-claims', { params: { page, limit, ...filters } }),
 create: (data: any) => apiClient.post('/insurance-claims', data),
 update: (id: string, data: any) => apiClient.put(`/insurance-claims/${id}`, data),
 delete: (id: string) => apiClient.delete(`/insurance-claims/${id}`),
 getStatistics: () => apiClient.get('/insurance-claims/statistics/summary'),
};

export const specializationAPI = {
 list: (page = 1, limit = 10, search = '') => apiClient.get('/specializations', { params: { page, limit, search } }),
 create: (data: any) => apiClient.post('/specializations', data),
 update: (id: string, data: any) => apiClient.put(`/specializations/${id}`, data),
 delete: (id: string) => apiClient.delete(`/specializations/${id}`),
};

export const prescriptionAPI = {
 list: (page = 1, limit = 10, search = '') => apiClient.get('/prescriptions', { params: { page, limit, search } }),
};

export const ambulanceAPI = {
 list: (page = 1, limit = 10, search = '') => apiClient.get('/ambulances', { params: { page, limit, search } }),
 get: (id: string) => apiClient.get(`/ambulances/${id}`),
 create: (data: any) => apiClient.post('/ambulances', data),
 update: (id: string, data: any) => apiClient.put(`/ambulances/${id}`, data),
 delete: (id: string) => apiClient.delete(`/ambulances/${id}`),
};

export const emergencyCallsAPI = {
 list: (page = 1, limit = 10, search = '') => apiClient.get('/emergency-calls', { params: { page, limit, search } }),
 create: (data: any) => apiClient.post('/emergency-calls', data),
 updateStatus: (id: string, status: string) => apiClient.patch(`/emergency-calls/${id}/status`, { status }),
};

export const departmentAPI = {
 list: (page = 1, limit = 10, filters = {}) => apiClient.get('/departments', { params: { page, limit, ...filters } }),
 delete: (id: string) => apiClient.delete(`/departments/${id}`),
 getStatistics: () => apiClient.get('/departments/statistics/summary'),
};

export const medicineAPI = {
 list: (page = 1, limit = 10, filters = {}) => apiClient.get('/medicines', { params: { page, limit, ...filters } }),
};

export const inventoryAPI = {
 list: (page = 1, limit = 10, filters = {}) => apiClient.get('/inventory', { params: { page, limit, ...filters } }),
 create: (data: any) => apiClient.post('/inventory', data),
};

export const recordsAPI = {
 list: (page = 1, limit = 10, type = '', search = '', filters = {}) => apiClient.get('/records', { params: { page, limit, type, search, ...filters } }),
 get: (id: string) => apiClient.get(`/records/${id}`),
 create: (data: any) => apiClient.post('/records', data),
 update: (id: string, data: any) => apiClient.put(`/records/${id}`, data),
 delete: (id: string) => apiClient.delete(`/records/${id}`),
 updateStatus: (id: string, status: string) => apiClient.patch(`/records/${id}/status`, { status }),
};

export const refillAPI = {
 list: () => apiClient.get('/pharmacy/refills'),
 update: (id: string, data: { status: string; notes?: string }) => 
 apiClient.put(`/pharmacy/refills/${id}`, data),
};

export const bloodBankAPI = {
 getStock: () => apiClient.get('/blood-bank/blood-stock'),
 createStock: (data: any) => apiClient.post('/blood-bank/blood-stock', data),
 updateStock: (id: string, data: any) => apiClient.put(`/blood-bank/blood-stock/${id}`, data),
 deleteStock: (id: string) => apiClient.delete(`/blood-bank/blood-stock/${id}`),
 
 getDonors: () => apiClient.get('/blood-bank/blood-donors'),
 createDonor: (data: any) => apiClient.post('/blood-bank/blood-donors', data),
 updateDonor: (id: string, data: any) => apiClient.put(`/blood-bank/blood-donors/${id}`, data),
 deleteDonor: (id: string) => apiClient.delete(`/blood-bank/blood-donors/${id}`),
 
 getIssues: () => apiClient.get('/blood-bank/blood-issues'),
 createIssue: (data: any) => apiClient.post('/blood-bank/blood-issues', data),
 updateIssue: (id: string, data: any) => apiClient.put(`/blood-bank/blood-issues/${id}`, data),
 fulfillIssue: (id: string) => apiClient.post(`/blood-bank/blood-issues/${id}/fulfill`, {}),
 
};

export const notificationAPI = {
 list: () => apiClient.get('/notifications'),
 create: (data: any) => apiClient.post('/notifications', data),
 markAsRead: (id: string) => apiClient.patch(`/notifications/${id}/read`),
 markAllAsRead: () => apiClient.post('/notifications/mark-all-read'),
 delete: (id: string) => apiClient.delete(`/notifications/${id}`),
};

export const consentAPI = {
  list: (page = 1, limit = 25, search = '', patientId?: string) => apiClient.get('/consents', { params: { page, limit, search, patientId } }),
};

/** Hospital structure: profile, branches, buildings, floors, wards, rooms, beds (all real DB data). */
export type HospitalEntity = 'branches' | 'buildings' | 'floors' | 'wards' | 'rooms' | 'beds';
export const patientDocumentAPI = {
  list: (page = 1, limit = 25, search = '', type = '', status = '', patientId?: string) => apiClient.get('/patient-documents', { params: { page, limit, search, type, status, patientId } }),
};

