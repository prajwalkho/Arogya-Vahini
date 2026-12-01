import {
  Patient,
  PatientDossier,
  HealthRecord,
  Referral,
  ReferralHistory,
  SearchParams,
  SearchResponse,
  SearchSuggestion,
  AnalyticsParams,
  AnalyticsResponse,
} from './types';

const API_BASE = '/api';

export const api = {
  async getPatients(filters?: { q?: string; gender?: string }): Promise<Patient[]> {
    const params = new URLSearchParams();
    if (filters?.q) params.set('q', filters.q);
    if (filters?.gender && filters?.gender !== 'all') params.set('gender', filters.gender);
    const qs = params.toString();
    const res = await fetch(`${API_BASE}/patients${qs ? `?${qs}` : ''}`);
    if (!res.ok) throw new Error('Failed to load patients');
    return res.json();
  },

  async getReferrals(filters?: { q?: string; status?: string; hospital?: string }): Promise<Referral[]> {
    const params = new URLSearchParams();
    if (filters?.q) params.set('q', filters.q);
    if (filters?.status && filters?.status !== 'all') params.set('status', filters.status);
    if (filters?.hospital && filters?.hospital !== 'all') params.set('hospital', filters.hospital);
    const qs = params.toString();
    const res = await fetch(`${API_BASE}/referrals${qs ? `?${qs}` : ''}`);
    if (!res.ok) throw new Error('Failed to load referrals');
    return res.json();
  },

  async search(searchParams: SearchParams): Promise<SearchResponse> {
    const params = new URLSearchParams();
    if (searchParams.q) params.set('q', searchParams.q);
    if (searchParams.type) params.set('type', searchParams.type);
    if (searchParams.status) params.set('status', searchParams.status);
    if (searchParams.gender) params.set('gender', searchParams.gender);
    if (searchParams.hospital) params.set('hospital', searchParams.hospital);
    if (searchParams.ageMin !== undefined) params.set('ageMin', String(searchParams.ageMin));
    if (searchParams.ageMax !== undefined) params.set('ageMax', String(searchParams.ageMax));
    if (searchParams.sort) params.set('sort', searchParams.sort);
    if (searchParams.limit !== undefined) params.set('limit', String(searchParams.limit));
    if (searchParams.offset !== undefined) params.set('offset', String(searchParams.offset));

    const res = await fetch(`${API_BASE}/search?${params.toString()}`);
    if (!res.ok) throw new Error('Search request failed');
    return res.json();
  },

  async suggest(q: string): Promise<SearchSuggestion[]> {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    const res = await fetch(`${API_BASE}/search/suggest?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to load suggestions');
    return res.json();
  },

  async getStats(): Promise<{
    totalPatients: number;
    activeReferrals: number;
    completedReferrals: number;
    totalRecords?: number;
    recentActivity: Array<{ type: 'patient' | 'referral'; created_at: string; patient_name: string; detail: string }>;
  }> {
    const res = await fetch(`${API_BASE}/stats`);
    return res.json();
  },

  async getAnalytics(filters?: AnalyticsParams): Promise<AnalyticsResponse> {
    const params = new URLSearchParams();
    if (filters?.days) params.set('days', filters.days);
    if (filters?.hospital) params.set('hospital', filters.hospital);
    if (filters?.gender && filters?.gender !== 'all') params.set('gender', filters.gender);
    const qs = params.toString();
    const res = await fetch(`${API_BASE}/analytics${qs ? `?${qs}` : ''}`);
    if (!res.ok) throw new Error('Failed to load analytics');
    return res.json();
  },

  async createPatient(patient: Omit<Patient, 'id' | 'created_at'>): Promise<Patient> {
    const res = await fetch(`${API_BASE}/patients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patient),
    });
    if (!res.ok) throw new Error('Failed to create patient');
    return res.json();
  },

  async getPatient(id: string): Promise<Patient> {
    const res = await fetch(`${API_BASE}/patients/${encodeURIComponent(id)}`);
    if (!res.ok) throw new Error('Patient not found');
    return res.json();
  },

  async getPatientDossier(id: string): Promise<PatientDossier> {
    const res = await fetch(`${API_BASE}/patients/${encodeURIComponent(id)}/dossier`);
    if (!res.ok) throw new Error('Patient dossier not found');
    return res.json();
  },

  async updatePatient(id: string, updates: Partial<Omit<Patient, 'id' | 'created_at'>>): Promise<Patient> {
    const res = await fetch(`${API_BASE}/patients/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error('Failed to update patient profile');
    return res.json();
  },

  async getPatientRecords(patientId: string): Promise<HealthRecord[]> {
    const res = await fetch(`${API_BASE}/patients/${encodeURIComponent(patientId)}/records`);
    if (!res.ok) throw new Error('Failed to load patient records');
    return res.json();
  },

  async createRecord(record: Omit<HealthRecord, 'id' | 'created_at'>): Promise<HealthRecord> {
    const res = await fetch(`${API_BASE}/records`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
    return res.json();
  },

  async createReferral(referral: Omit<Referral, 'id' | 'token' | 'status' | 'created_at'>): Promise<{ id: string; token: string }> {
    const res = await fetch(`${API_BASE}/referrals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(referral),
    });
    return res.json();
  },

  async getReferralByToken(token: string): Promise<{ referral: Referral; records: HealthRecord[]; history: ReferralHistory[] }> {
    const res = await fetch(`${API_BASE}/referrals/${encodeURIComponent(token)}`);
    if (!res.ok) throw new Error('Referral not found');
    return res.json();
  },

  async updateReferralStatus(token: string, status: 'pending' | 'completed'): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/referrals/${encodeURIComponent(token)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error('Failed to update referral status');
    return res.json();
  },
};
