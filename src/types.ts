export interface Patient {
  id: string;
  name: string;
  age: number;
  gender: string;
  contact: string;
  address: string;
  created_at: string;
}

export interface HealthRecord {
  id: string;
  patient_id: string;
  doctor_id: string;
  diagnosis: string;
  prescription: string;
  reports: string;
  created_at: string;
}

export interface Referral {
  id: string;
  patient_id: string;
  from_hospital: string;
  to_hospital: string;
  reason: string;
  status: 'pending' | 'completed';
  token: string;
  created_at: string;
  patient_name?: string;
  age?: number;
  gender?: string;
}

export interface ReferralHistory {
  id: string;
  referral_id: string;
  status: string;
  created_at: string;
}

export type SearchEntityType = 'all' | 'patients' | 'referrals' | 'records';
export type SearchSortOption = 'relevance' | 'newest' | 'name';

export interface SearchParams {
  q?: string;
  type?: SearchEntityType;
  status?: 'all' | 'pending' | 'completed';
  gender?: 'all' | 'Male' | 'Female' | 'Other';
  hospital?: string;
  ageMin?: number;
  ageMax?: number;
  sort?: SearchSortOption;
  limit?: number;
  offset?: number;
}

export interface SearchResultItem {
  entityType: 'patient' | 'referral' | 'record';
  id: string;
  patient_id: string;
  title: string;
  subtitle: string;
  snippet: string;
  created_at: string;
  score: number;
  matchedFields: string[];
  meta: {
    age?: number;
    gender?: string;
    contact?: string;
    address?: string;
    from_hospital?: string;
    to_hospital?: string;
    status?: 'pending' | 'completed';
    token?: string;
    reason?: string;
    doctor_id?: string;
    diagnosis?: string;
    prescription?: string;
    reports?: string;
    patient_name?: string;
  };
}

export interface SearchResponse {
  results: SearchResultItem[];
  total: number;
  queryTimeMs: number;
  ftsEnabled: boolean;
  counts: {
    all: number;
    patients: number;
    referrals: number;
    records: number;
  };
  facets: {
    hospitals: string[];
    statuses: { pending: number; completed: number };
    genders: Record<string, number>;
  };
}

export interface SearchSuggestion {
  entityType: 'patient' | 'referral' | 'record' | 'hospital';
  id: string;
  label: string;
  sublabel: string;
  href: string;
}
