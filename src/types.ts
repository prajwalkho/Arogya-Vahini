export interface Patient {
  id: string;
  name: string;
  age: number;
  gender: string;
  contact: string;
  address: string;
  blood_group?: string;
  allergies?: string;
  chronic_conditions?: string;
  emergency_contact?: string;
  vitals?: string;
  abha_id?: string;
  notes?: string;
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

export interface PatientReferralWithHistory extends Referral {
  history: ReferralHistory[];
}

export interface PatientDossier {
  patient: Patient;
  records: HealthRecord[];
  referrals: PatientReferralWithHistory[];
  summary: {
    totalRecords: number;
    totalReferrals: number;
    pendingReferrals: number;
    completedReferrals: number;
    lastVisitAt: string | null;
    hospitalsVisited: string[];
  };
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

export interface AnalyticsParams {
  days?: '7' | '30' | '90' | 'all';
  hospital?: string;
  gender?: 'all' | 'Male' | 'Female' | 'Other';
}

export interface AnalyticsResponse {
  filters: {
    days: string;
    hospital: string;
    gender: string;
    availableHospitals: string[];
  };
  kpis: {
    totalPatients: number;
    totalReferrals: number;
    pendingReferrals: number;
    completedReferrals: number;
    completionRate: number;
    totalRecords: number;
    avgTurnaroundHours: number | null;
    uniqueHospitals: number;
    uniqueVillages: number;
  };
  byHospital: Array<{
    hospital: string;
    total: number;
    pending: number;
    completed: number;
    completionRate: number;
  }>;
  topDiagnoses: Array<{
    diagnosis: string;
    count: number;
    sharePercent: number;
  }>;
  topReasons: Array<{
    reason: string;
    count: number;
  }>;
  ageDistribution: Array<{
    bucket: string;
    total: number;
    male: number;
    female: number;
    other: number;
  }>;
  genderDistribution: Array<{
    gender: string;
    count: number;
    percent: number;
  }>;
  dailyTrend: Array<{
    date: string;
    patients: number;
    referrals: number;
    completed: number;
  }>;
  topVillages: Array<{
    village: string;
    patientCount: number;
    referralCount: number;
  }>;
  queryTimeMs: number;
}
