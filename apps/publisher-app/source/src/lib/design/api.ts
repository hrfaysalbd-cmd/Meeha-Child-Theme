/**
 * r60 — সনদের নম্বর ও যাচাই লিংক (newsroom-os 1.39.0, /admin/certs/*).
 */
import { apiRequest } from '../api'

export interface IssuedCert {
  id: number
  serial: string
  token: string
  name: string
  role: string
  status: string
  scans: number
  url: string
}

export interface CertEvent {
  id: number
  title: string
  kind: string
  event_date: string
  venue: string
  template: string
  issued: number
  created_at: string
}

export const CertsApi = {
  issue: (body: { event: { title: string; kind: string; date: string; venue: string; template: string }; title: string; people: { name: string; role: string }[] }) =>
    apiRequest<{ event_id: number; items: IssuedCert[]; verify_base: string }>('/admin/certs/issue', { method: 'POST', body: body as unknown as Record<string, unknown>, timeoutMs: 60000 }),
  events: () => apiRequest<{ items: CertEvent[] }>('/admin/certs/events'),
  eventCerts: (id: number) => apiRequest<{ event: CertEvent; items: IssuedCert[] }>(`/admin/certs/events/${id}`),
  revoke: (id: number, undo = false, reason = '') => apiRequest<{ ok: boolean }>(`/admin/certs/${id}/revoke`, { method: 'POST', body: { undo, reason } }),
}
