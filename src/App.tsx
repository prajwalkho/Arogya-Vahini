import React, { useState, useEffect, useCallback, useRef } from 'react';
import { BrowserRouter, Routes, Route, Link, NavLink, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { 
  Activity, 
  Users, 
  Plus, 
  Search, 
  QrCode, 
  Hospital, 
  ArrowRight, 
  History,
  CheckCircle2,
  Menu,
  X,
  User,
  Calendar,
  Phone,
  Stethoscope,
  ClipboardList,
  Clock,
  Copy,
  Check,
  Share2,
  ShieldCheck,
  ArrowUpRight,
  TrendingUp,
  Camera,
  BarChart3,
  FileDown,
  Edit3,
  AlertTriangle,
  HeartPulse,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  LogIn,
  CloudUpload,
  FileText,
  FileSpreadsheet,
  FileJson,
  Download
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Html5QrcodeScanner, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { format } from 'date-fns';
import { api } from './api';
import { Patient, PatientDossier, HealthRecord, Referral, ReferralHistory, SearchSuggestion } from './types';
import { SearchPage } from './pages/SearchPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CommandSearch } from './components/CommandSearch';
import { HighlightText } from './components/HighlightText';
import { Barcode1D } from './components/Barcode1D';
import { formatPatientBarcode, formatReferralBarcode, resolveScannedCode } from './utils/barcode';
import { downloadReferralPdf } from './utils/pdfExport';
import { exportPatientDossier, PatientExportFormat } from './utils/patientExport';
import { useFirebase } from './context/FirebaseContext';
import {
  syncDossierToFirestore,
  syncHealthRecordToFirestore,
  syncPatientToFirestore,
  syncReferralToFirestore,
} from './lib/firestoreVault';

// --- Components ---

const Navbar = ({ onOpenSearch }: { onOpenSearch: () => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const { user, isAuthReady, signingIn, signInWithGoogle, signOut } = useFirebase();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `px-1 py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
      isActive
        ? 'text-white border-emerald-400'
        : 'text-emerald-100/80 border-transparent hover:text-white hover:border-emerald-400/50'
    }`;

  return (
    <header className="bg-emerald-950 text-white sticky top-0 z-50 border-b border-emerald-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-8 h-16">
          {/* Zone 1: Brand Wordmark */}
          <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <Activity className="h-6 w-6 text-emerald-400" />
            <span className="font-bold text-lg tracking-tight">Arogya-Vahini</span>
          </Link>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6">
            <NavLink to="/" end className={navLinkClass}>
              Overview
            </NavLink>
            <NavLink to="/search" className={navLinkClass}>
              Search Vault
            </NavLink>
            <NavLink to="/patients" className={navLinkClass}>
              Patients
            </NavLink>
            <NavLink to="/referrals" className={navLinkClass}>
              Referrals
            </NavLink>
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-emerald-100 bg-emerald-900/80 hover:bg-emerald-800 border border-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Quick Search (Cmd/Ctrl + K)"
            >
              <Search className="h-3.5 w-3.5 text-emerald-300" />
              <span>Quick Find</span>
              <kbd className="text-[11px] font-mono text-emerald-300/90">⌘K</kbd>
            </button>
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="hidden md:flex items-center shrink-0">
            <Link
              to="/scan"
              className="bg-emerald-600 hover:bg-emerald-500 px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <QrCode className="h-4 w-4" />
              <span>Scan Token</span>
            </Link>
          </div>

          <div className="md:hidden flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Open Search"
              className="p-2 rounded-lg hover:bg-emerald-900 text-emerald-100"
            >
              <Search className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              aria-label="Toggle Menu"
              className="p-2 rounded-lg hover:bg-emerald-900"
            >
              {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>
      {isOpen && (
        <div className="md:hidden bg-emerald-950 border-t border-emerald-900 px-4 py-3 space-y-1">
          <Link to="/" onClick={() => setIsOpen(false)} className="block hover:bg-emerald-900 px-3 py-2 rounded-md text-sm font-medium">Overview</Link>
          <Link to="/search" onClick={() => setIsOpen(false)} className="block hover:bg-emerald-900 px-3 py-2 rounded-md text-sm font-medium">Search Vault</Link>
          <Link to="/patients" onClick={() => setIsOpen(false)} className="block hover:bg-emerald-900 px-3 py-2 rounded-md text-sm font-medium">Patients</Link>
          <Link to="/referrals" onClick={() => setIsOpen(false)} className="block hover:bg-emerald-900 px-3 py-2 rounded-md text-sm font-medium">Referrals</Link>
          <Link to="/scan" onClick={() => setIsOpen(false)} className="block bg-emerald-600 hover:bg-emerald-500 px-3 py-2 rounded-md text-sm font-semibold mt-2">Scan Token</Link>
          {isAuthReady && (
            user ? (
              <div className="pt-2 mt-2 border-t border-emerald-900 flex items-center justify-between px-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{user.displayName || 'Clinician'}</p>
                  <p className="text-xs text-emerald-200/80 truncate">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    setIsOpen(false);
                    await signOut();
                  }}
                  className="px-3 py-1.5 rounded-md bg-emerald-900 text-xs font-semibold text-white hover:bg-emerald-800 shrink-0"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  setIsOpen(false);
                  await signInWithGoogle();
                }}
                disabled={signingIn}
                className="w-full text-left flex items-center gap-2 bg-emerald-900 hover:bg-emerald-800 px-3 py-2 rounded-md text-sm font-semibold mt-2"
              >
                <LogIn className="h-4 w-4 text-emerald-300" />
                <span>{signingIn ? 'Signing In...' : 'Sign In with Google'}</span>
              </button>
            )
          )}
        </div>
      )}
    </header>
  );
};

// --- Pages ---

const Dashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<{
    totalPatients: number;
    activeReferrals: number;
    completedReferrals: number;
    totalRecords?: number;
    recentActivity: Array<{ type: 'patient' | 'referral'; created_at: string; patient_name: string; detail: string }>;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);

  useEffect(() => {
    api.getStats().then(setStats);
  }, []);

  useEffect(() => {
    if (!showSuggest) return;
    const timer = setTimeout(() => {
      if (searchQuery.trim().length > 0) {
        api.suggest(searchQuery).then(setSuggestions).catch(() => {});
      } else {
        setSuggestions([]);
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [searchQuery, showSuggest]);

  const handleDashboardSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggest(false);
    const trimmed = searchQuery.trim();
    navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Health Vault Overview</h1>
          <p className="text-slate-600 mt-1">Universal Rural Referral & Digital Health Registry</p>
        </div>

        {/* Embedded Search Engine Bar */}
        <div className="relative w-full lg:max-w-xl">
          <form onSubmit={handleDashboardSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setShowSuggest(true)}
                onBlur={() => setTimeout(() => setShowSuggest(false), 160)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSuggest(true);
                }}
                placeholder="Search patients, referral tokens, diagnoses, villages..."
                aria-label="Search health vault"
                className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Search
            </button>
          </form>

          {showSuggest && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg z-30 divide-y divide-slate-100 overflow-hidden">
              {suggestions.map((s) => (
                <button
                  key={`${s.entityType}-${s.id}`}
                  type="button"
                  onMouseDown={() => navigate(s.href)}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-emerald-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      <HighlightText text={s.label} query={searchQuery} />
                    </p>
                    <p className="text-xs text-slate-500 truncate tabular-nums">{s.sublabel}</p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate('/patients')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/patients');
            }
          }}
          className="bg-white p-6 rounded-2xl border border-slate-200 hover:border-emerald-600 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="bg-emerald-50 p-2.5 rounded-xl group-hover:bg-emerald-100 transition-colors">
              <Users className="h-5 w-5 text-emerald-700" />
            </div>
            <span className="text-xs font-medium text-slate-500 inline-flex items-center gap-1 group-hover:text-emerald-700 transition-colors">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-700" />
              Registry
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
            </span>
          </div>
          <p className="text-sm text-slate-500 font-medium">Total Patients</p>
          <h3 className="text-3xl font-bold text-slate-900 tabular-nums mt-1">{(stats?.totalPatients || 0).toLocaleString()}</h3>
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate('/referrals?status=pending')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/referrals?status=pending');
            }
          }}
          className="bg-white p-6 rounded-2xl border border-slate-200 hover:border-blue-600 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="bg-blue-50 p-2.5 rounded-xl group-hover:bg-blue-100 transition-colors">
              <Hospital className="h-5 w-5 text-blue-700" />
            </div>
            <span className="text-xs font-medium text-blue-700 inline-flex items-center gap-1">
              Active Queue
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
            </span>
          </div>
          <p className="text-sm text-slate-500 font-medium">Pending Referrals</p>
          <h3 className="text-3xl font-bold text-slate-900 tabular-nums mt-1">{(stats?.activeReferrals || 0).toLocaleString()}</h3>
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate('/referrals?status=completed')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/referrals?status=completed');
            }
          }}
          className="bg-white p-6 rounded-2xl border border-slate-200 hover:border-emerald-600 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="bg-emerald-50 p-2.5 rounded-xl group-hover:bg-emerald-100 transition-colors">
              <ShieldCheck className="h-5 w-5 text-emerald-700" />
            </div>
            <span className="text-xs font-medium text-slate-500 inline-flex items-center gap-1 group-hover:text-emerald-700 transition-colors">
              Archived Vault
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
            </span>
          </div>
          <p className="text-sm text-slate-500 font-medium">Completed Referrals</p>
          <h3 className="text-3xl font-bold text-slate-900 tabular-nums mt-1">{(stats?.completedReferrals || 0).toLocaleString()}</h3>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Activity className="h-5 w-5 text-emerald-700" />
            <span>Quick Actions</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Link to="/patients/new" className="bg-emerald-700 text-white p-6 rounded-2xl hover:bg-emerald-800 transition-colors group">
              <Plus className="h-7 w-7 mb-4 group-hover:scale-105 transition-transform" />
              <h4 className="font-bold text-lg">New Patient</h4>
              <p className="text-emerald-100 text-sm mt-0.5">Register a new health vault</p>
            </Link>
            <button
              type="button"
              onClick={() => document.getElementById('analytics-section')?.scrollIntoView({ behavior: 'smooth' })}
              className="bg-white text-slate-900 border border-slate-200 p-6 rounded-2xl hover:border-emerald-600 transition-colors group text-left cursor-pointer"
            >
              <BarChart3 className="h-7 w-7 mb-4 text-emerald-700 group-hover:scale-105 transition-transform" />
              <h4 className="font-bold text-lg">Analyze Data</h4>
              <p className="text-slate-600 text-sm mt-0.5">Hospital load, diagnoses & trends</p>
            </button>
          </div>
        </div>

        <div>
          <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <History className="h-5 w-5 text-emerald-700" />
            <span>Recent Activity</span>
          </h2>
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {stats?.recentActivity && stats.recentActivity.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {stats.recentActivity.map((activity, i) => (
                  <div key={i} className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors">
                    <div className="flex items-center gap-3.5">
                      <div className={`p-2 rounded-lg ${activity.type === 'patient' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>
                        {activity.type === 'patient' ? <User className="h-4 w-4" /> : <Hospital className="h-4 w-4" />}
                      </div>
                      <div>
                        <p className="font-semibold text-sm text-slate-900">{activity.patient_name}</p>
                        <p className="text-xs text-slate-500">{activity.detail}</p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-400 tabular-nums">{format(new Date(activity.created_at), 'MMM d, HH:mm')}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-12 text-center text-sm text-slate-500">
                No recent activity to display.
              </div>
            )}
          </div>
        </div>
      </div>

      <AnalyticsPage embedded />
    </div>
  );
};

const ReferralList = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get('status');
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>(
    initialStatus === 'pending' || initialStatus === 'completed' ? initialStatus : 'all'
  );
  const [hospitalFilter, setHospitalFilter] = useState('all');
  const [visibleCount, setVisibleCount] = useState(24);

  useEffect(() => {
    const paramStatus = searchParams.get('status');
    if (paramStatus === 'pending' || paramStatus === 'completed') {
      setStatusFilter(paramStatus);
    } else if (paramStatus === null) {
      setStatusFilter('all');
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .getReferrals({ q: searchTerm, status: statusFilter, hospital: hospitalFilter })
        .then((data) => {
          if (active) {
            setReferrals(data);
            setVisibleCount(24);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchTerm, statusFilter, hospitalFilter]);

  const hospitals = ['District General', 'City Specialist', 'Rural Health Center B', 'Apex Medical', 'LifeCare Hospital'];
  const visibleReferrals = referrals.slice(0, visibleCount);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Referral Management</h1>
          <p className="text-slate-600 text-sm mt-1">
            Track and filter patient transfers between PHCs and specialist hospitals
          </p>
        </div>
        <div className="text-xs font-medium text-slate-500 tabular-nums">
          {referrals.length.toLocaleString()} {referrals.length === 1 ? 'referral' : 'referrals'}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-6 flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter by patient name, hospital, reason, or token..."
            className="w-full pl-10 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Clear referral filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          {(['all', 'pending', 'completed'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => {
                setStatusFilter(status);
                if (status === 'all') {
                  setSearchParams({});
                } else {
                  setSearchParams({ status });
                }
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer ${
                statusFilter === status
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <select
          value={hospitalFilter}
          onChange={(e) => setHospitalFilter(e.target.value)}
          aria-label="Filter by hospital"
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 outline-none focus:ring-2 focus:ring-emerald-600"
        >
          <option value="all">All Hospitals</option>
          {hospitals.map((h) => (
            <option key={h} value={h}>{h}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-700"></div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleReferrals.map(referral => (
              <Link 
                key={referral.id} 
                to={`/referrals/${referral.token}`}
                className="bg-white p-5 rounded-xl border border-slate-200 hover:border-emerald-600 transition-colors group"
              >
                <div className="flex justify-between items-center mb-3 text-xs tabular-nums">
                  <span className={`font-semibold capitalize ${
                    referral.status === 'completed' ? 'text-emerald-700' : 'text-blue-700'
                  }`}>
                    {referral.status}
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-emerald-700 transition-colors" />
                </div>
                <h3 className="text-base font-bold text-slate-900 mb-1 truncate">
                  <HighlightText text={referral.patient_name || 'Unknown Patient'} query={searchTerm} />
                </h3>
                <p className="text-sm text-slate-600 mb-3 flex items-center gap-1.5 truncate">
                  <Hospital className="h-4 w-4 text-slate-400 shrink-0" />
                  <HighlightText text={referral.to_hospital} query={searchTerm} />
                </p>
                <div className="pt-3 border-t border-slate-100 flex justify-between items-center text-xs text-slate-500 tabular-nums">
                  <span>{format(new Date(referral.created_at), 'MMM d, yyyy')}</span>
                  <span className="font-mono text-slate-400">#{referral.token.slice(0, 8)}</span>
                </div>
              </Link>
            ))}
            {referrals.length === 0 && (
              <div className="col-span-full py-12 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200">
                No referrals match your current search or filters.
              </div>
            )}
          </div>
          {visibleCount < referrals.length && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 24)}
                className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-900 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Show More ({referrals.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

const PatientList = () => {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'Male' | 'Female' | 'Other'>('all');
  const [visibleCount, setVisibleCount] = useState(24);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .getPatients({ q: searchTerm, gender: genderFilter })
        .then((data) => {
          if (active) {
            setPatients(data);
            setVisibleCount(24);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchTerm, genderFilter]);

  const visiblePatients = patients.slice(0, visibleCount);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Patient Registry</h1>
          <p className="text-sm text-slate-600 mt-1 tabular-nums">
            {patients.length.toLocaleString()} {patients.length === 1 ? 'patient' : 'patients'} indexed
          </p>
        </div>
        <Link to="/patients/new" className="bg-emerald-700 text-white px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-emerald-800 inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors">
          <Plus className="h-4 w-4" />
          <span>New Patient</span>
        </Link>
      </div>

      {/* Live Search & Gender Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-6 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search patients by name, phone number, village address, or ID..."
            className="w-full pl-10 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Clear patient filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          {(['all', 'Male', 'Female', 'Other'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGenderFilter(g)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                genderFilter === g
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {g === 'all' ? 'All' : g}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-700"></div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visiblePatients.map(patient => (
              <Link key={patient.id} to={`/patients/${patient.id}`} className="bg-white p-5 rounded-xl border border-slate-200 hover:border-emerald-600 transition-colors group">
                <div className="flex items-start justify-between mb-3">
                  <div className="bg-emerald-50 p-2.5 rounded-lg group-hover:bg-emerald-100 transition-colors">
                    <User className="h-5 w-5 text-emerald-700" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-emerald-700 transition-colors" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-1 truncate">
                  <HighlightText text={patient.name} query={searchTerm} />
                </h3>
                <div className="space-y-1.5 text-sm text-slate-600 tabular-nums">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
                    <span>{patient.age} years · {patient.gender}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-slate-400 shrink-0" />
                    <HighlightText text={patient.contact} query={searchTerm} />
                  </div>
                  <p className="text-xs text-slate-500 truncate pt-1">
                    <HighlightText text={patient.address} query={searchTerm} />
                  </p>
                </div>
              </Link>
            ))}
            {patients.length === 0 && (
              <div className="col-span-full py-12 text-center bg-white rounded-xl border border-slate-200 text-sm text-slate-500">
                No patients match your search criteria.
              </div>
            )}
          </div>
          {visibleCount < patients.length && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 24)}
                className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-900 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Show More ({patients.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

const NewPatient = () => {
  const navigate = useNavigate();
  const { user } = useFirebase();
  const [showClinical, setShowClinical] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    age: '',
    gender: 'Male',
    contact: '',
    address: '',
    blood_group: '',
    abha_id: '',
    emergency_contact: '',
    allergies: '',
    chronic_conditions: '',
    vitals: '',
    notes: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await api.createPatient({
        ...formData,
        age: parseInt(formData.age, 10) || 0,
      });
      if (user?.emailVerified) {
        await syncPatientToFirestore(user.uid, created);
      }
      navigate(`/patients/${created.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="bg-white p-8 rounded-2xl shadow-sm border border-emerald-100">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Register New Patient</h1>
        <p className="text-sm text-gray-500 mb-6">Create a digital patient Health Vault record with optional clinical profile & vitals.</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
            <input 
              required
              type="text" 
              className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-emerald-500 outline-none"
              value={formData.name}
              onChange={e => setFormData({...formData, name: e.target.value})}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Age</label>
              <input 
                required
                type="number" 
                min={0}
                max={130}
                className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-emerald-500 outline-none"
                value={formData.age}
                onChange={e => setFormData({...formData, age: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Gender</label>
              <select 
                className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-emerald-500 outline-none"
                value={formData.gender}
                onChange={e => setFormData({...formData, gender: e.target.value})}
              >
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Contact Number</label>
            <input 
              required
              type="tel" 
              className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-emerald-500 outline-none"
              value={formData.contact}
              onChange={e => setFormData({...formData, contact: e.target.value})}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
            <textarea 
              required
              rows={2}
              className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-emerald-500 outline-none"
              value={formData.address}
              onChange={e => setFormData({...formData, address: e.target.value})}
            />
          </div>

          <div className="pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={() => setShowClinical((prev) => !prev)}
              className="w-full flex items-center justify-between py-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <span>Detailed Clinical Profile & Vitals (Optional)</span>
              {showClinical ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showClinical && (
              <div className="mt-3 space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Blood Group</label>
                    <select
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                      value={formData.blood_group}
                      onChange={e => setFormData({ ...formData, blood_group: e.target.value })}
                    >
                      <option value="">Select blood group</option>
                      <option value="O+">O+</option>
                      <option value="O-">O-</option>
                      <option value="A+">A+</option>
                      <option value="A-">A-</option>
                      <option value="B+">B+</option>
                      <option value="B-">B-</option>
                      <option value="AB+">AB+</option>
                      <option value="AB-">AB-</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">ABHA / Health Card ID</label>
                    <input
                      type="text"
                      placeholder="e.g. 91-1234-5678-9012"
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                      value={formData.abha_id}
                      onChange={e => setFormData({ ...formData, abha_id: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Emergency Contact</label>
                  <input
                    type="text"
                    placeholder="Guardian name & phone number"
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                    value={formData.emergency_contact}
                    onChange={e => setFormData({ ...formData, emergency_contact: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Known Allergies</label>
                  <input
                    type="text"
                    placeholder="e.g. Penicillin, Sulfa drugs, or None reported"
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                    value={formData.allergies}
                    onChange={e => setFormData({ ...formData, allergies: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Chronic Conditions</label>
                  <input
                    type="text"
                    placeholder="e.g. Hypertension, Type 2 Diabetes"
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                    value={formData.chronic_conditions}
                    onChange={e => setFormData({ ...formData, chronic_conditions: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Baseline Vitals</label>
                  <input
                    type="text"
                    placeholder="e.g. BP 120/80 mmHg · Pulse 74 bpm · SpO2 98% · Weight 62 kg"
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                    value={formData.vitals}
                    onChange={e => setFormData({ ...formData, vitals: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Clinical Care Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Care instructions or triage notes"
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                    value={formData.notes}
                    onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 transition-colors disabled:opacity-60"
          >
            {submitting ? 'Registering Patient...' : 'Register Patient'}
          </button>
        </form>
      </div>
    </div>
  );
};

const PatientDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, signInWithGoogle } = useFirebase();
  const [dossier, setDossier] = useState<PatientDossier | null>(null);
  const [loading, setLoading] = useState(true);
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [showReferralForm, setShowReferralForm] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [cloudSaved, setCloudSaved] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [downloadedFormat, setDownloadedFormat] = useState<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    age: '',
    gender: 'Male',
    contact: '',
    address: '',
    blood_group: '',
    abha_id: '',
    emergency_contact: '',
    allergies: '',
    chronic_conditions: '',
    vitals: '',
    notes: '',
  });

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [exportMenuOpen]);

  const loadDossier = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await api.getPatientDossier(id);
      setDossier(data);
    } catch {
      setDossier(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDossier();
  }, [loadDossier]);

  const openEditModal = () => {
    if (!dossier) return;
    const p = dossier.patient;
    setEditForm({
      name: p.name || '',
      age: String(p.age ?? ''),
      gender: p.gender || 'Other',
      contact: p.contact || '',
      address: p.address || '',
      blood_group: p.blood_group || '',
      abha_id: p.abha_id || '',
      emergency_contact: p.emergency_contact || '',
      allergies: p.allergies || '',
      chronic_conditions: p.chronic_conditions || '',
      vitals: p.vitals || '',
      notes: p.notes || '',
    });
    setShowEditProfile(true);
  };

  const handleExportDossier = (fmt: PatientExportFormat) => {
    if (!dossier) return;
    exportPatientDossier(dossier, fmt);
    setExportMenuOpen(false);
    setDownloadedFormat(fmt.toUpperCase());
    setTimeout(() => setDownloadedFormat(null), 3000);
  };

  const handleSyncToCloud = async () => {
    if (!dossier) return;
    setSyncingCloud(true);
    try {
      let activeUser = user;
      if (!activeUser) {
        activeUser = await signInWithGoogle();
      }
      if (activeUser?.emailVerified) {
        await syncDossierToFirestore(activeUser.uid, dossier);
        setCloudSaved(true);
        setTimeout(() => setCloudSaved(false), 3500);
      }
    } finally {
      setSyncingCloud(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
      </div>
    );
  }
  if (!dossier) return <div className="text-center py-12 text-slate-600">Patient not found.</div>;

  const { patient, records, referrals, summary } = dossier;
  const patientPassUrl = `${window.location.origin}/patients/${patient.id}`;
  const hasAlertAllergy =
    Boolean(patient.allergies) &&
    !/^(none|no\b|nil)/i.test(patient.allergies!.trim());

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Dossier Header & Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/patients"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Patients Directory</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">{patient.name}</h1>
            <span className="px-2.5 py-0.5 rounded-md text-xs font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200">
              {formatPatientBarcode(patient.id)}
            </span>
            {patient.blood_group && (
              <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                Blood: {patient.blood_group}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Patient UUID: <span className="font-mono">{patient.id}</span> · Registered {format(new Date(patient.created_at), 'PPP')}
          </p>
        </div>

        <div ref={exportMenuRef} className="relative flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openEditModal}
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Edit3 className="h-4 w-4 text-slate-500" />
            <span>Edit Clinical Profile</span>
          </button>
          <button
            type="button"
            onClick={handleSyncToCloud}
            disabled={syncingCloud}
            className="px-4 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {cloudSaved ? <Check className="h-4 w-4 text-emerald-700" /> : <CloudUpload className="h-4 w-4 text-emerald-700" />}
            <span>{syncingCloud ? 'Syncing...' : cloudSaved ? 'Saved to Cloud' : 'Save to Cloud Vault'}</span>
          </button>
          <button
            type="button"
            onClick={() => setExportMenuOpen((open) => !open)}
            aria-expanded={exportMenuOpen}
            aria-haspopup="menu"
            className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold flex items-center gap-2 transition-colors shadow-xs cursor-pointer"
          >
            {downloadedFormat ? (
              <>
                <Check className="h-4 w-4" />
                <span>Downloaded {downloadedFormat}</span>
              </>
            ) : (
              <>
                <FileDown className="h-4 w-4" />
                <span>Download Report</span>
                <ChevronDown className={`h-4 w-4 transition-transform ${exportMenuOpen ? 'rotate-180' : ''}`} />
              </>
            )}
          </button>

          {exportMenuOpen && (
            <div
              role="menu"
              aria-label="Download patient dossier in different formats"
              className="absolute right-0 top-full mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-40"
            >
              <div className="px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                Choose Export Format
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => handleExportDossier('pdf')}
                className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50/70 flex items-start gap-3 transition-colors cursor-pointer"
              >
                <FileText className="h-4 w-4 text-emerald-700 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900">PDF Dossier (.pdf)</p>
                  <p className="text-[11px] text-slate-500">Full clinical dossier, barcode & medical history</p>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => handleExportDossier('excel')}
                className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-3 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="h-4 w-4 text-blue-700 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900">Excel Workbook (.xls)</p>
                  <p className="text-[11px] text-slate-500">Multi-sheet profile, records & referrals</p>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => handleExportDossier('csv')}
                className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-3 transition-colors cursor-pointer"
              >
                <Download className="h-4 w-4 text-slate-700 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900">CSV Spreadsheet (.csv)</p>
                  <p className="text-[11px] text-slate-500">Universal comma-separated table</p>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => handleExportDossier('json')}
                className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-3 transition-colors cursor-pointer"
              >
                <FileJson className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900">Clinical JSON (.json)</p>
                  <p className="text-[11px] text-slate-500">Structured Health Vault data export</p>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => handleExportDossier('txt')}
                className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-3 transition-colors cursor-pointer"
              >
                <ClipboardList className="h-4 w-4 text-purple-700 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900">Text Summary (.txt)</p>
                  <p className="text-[11px] text-slate-500">Lightweight printable clinical summary</p>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Sidebar: Detailed Identity, Clinical Alerts & Scannable Pass */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200">
            <div className="flex items-center space-x-3.5 mb-5">
              <div className="bg-emerald-50 p-3.5 rounded-xl border border-emerald-100">
                <User className="h-7 w-7 text-emerald-700" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Demographics & Identity</h2>
                <p className="text-xs text-slate-500">Complete verified registration details</p>
              </div>
            </div>

            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <dt className="text-slate-500">Age / Gender</dt>
                <dd className="font-semibold text-slate-900">{patient.age} yrs · {patient.gender}</dd>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <dt className="text-slate-500">Blood Group</dt>
                <dd className="font-semibold text-slate-900">{patient.blood_group || 'Not recorded'}</dd>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <dt className="text-slate-500">Primary Contact</dt>
                <dd className="font-semibold text-slate-900 font-mono text-xs">{patient.contact || 'N/A'}</dd>
              </div>
              <div className="py-2 border-b border-slate-100">
                <dt className="text-slate-500 text-xs mb-0.5">Emergency Contact</dt>
                <dd className="font-medium text-slate-800">{patient.emergency_contact || 'Not recorded'}</dd>
              </div>
              <div className="py-2 border-b border-slate-100">
                <dt className="text-slate-500 text-xs mb-0.5">ABHA / Health Card ID</dt>
                <dd className="font-mono text-xs font-semibold text-slate-800">{patient.abha_id || 'Not linked'}</dd>
              </div>
              <div className="py-1">
                <dt className="text-slate-500 text-xs mb-0.5">Residential Address</dt>
                <dd className="font-medium text-slate-800">{patient.address || 'Not recorded'}</dd>
              </div>
            </dl>

            <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col items-center gap-3 text-center">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Scannable Health Pass
              </span>
              <div className="bg-white p-2 rounded-xl border border-slate-200">
                <QRCodeSVG value={patientPassUrl} size={104} includeMargin />
              </div>
              <Barcode1D value={formatPatientBarcode(patient.id)} height={40} barWidth={1.5} />
            </div>

            <div className="mt-6 space-y-2.5">
              <button 
                onClick={() => setShowRecordForm(true)}
                className="w-full bg-emerald-600 text-white py-2.5 rounded-xl font-semibold hover:bg-emerald-700 flex items-center justify-center space-x-2 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add Health Record</span>
              </button>
              <button 
                onClick={() => setShowReferralForm(true)}
                className="w-full bg-blue-600 text-white py-2.5 rounded-xl font-semibold hover:bg-blue-700 flex items-center justify-center space-x-2 cursor-pointer"
              >
                <Hospital className="h-4 w-4" />
                <span>Refer Patient</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Main Content: Summary, Clinical Profile, Records & Referral History */}
        <div className="lg:col-span-2 space-y-6">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Health Records</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{summary.totalRecords}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Referrals</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{summary.totalReferrals}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Completed</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{summary.completedReferrals}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Last Activity</p>
              <p className="text-sm font-bold text-slate-900 mt-2">
                {summary.lastVisitAt ? format(new Date(summary.lastVisitAt), 'MMM d, yyyy') : 'N/A'}
              </p>
            </div>
          </div>

          {/* Clinical Alerts, Vitals & Care Notes */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <HeartPulse className="h-5 w-5 text-emerald-600" />
                <span>Clinical Profile, Vitals & Alerts</span>
              </h3>
              <button
                type="button"
                onClick={openEditModal}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                Update Details
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className={`p-4 rounded-xl border ${hasAlertAllergy ? 'bg-rose-50/70 border-rose-200' : 'bg-slate-50 border-slate-200'}`}>
                <p className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${hasAlertAllergy ? 'text-rose-700' : 'text-slate-500'}`}>
                  {hasAlertAllergy && <AlertTriangle className="h-3.5 w-3.5" />}
                  <span>Known Allergies</span>
                </p>
                <p className={`text-sm font-semibold mt-1 ${hasAlertAllergy ? 'text-rose-900' : 'text-slate-800'}`}>
                  {patient.allergies || 'None reported'}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Chronic Conditions</p>
                <p className="text-sm font-semibold text-slate-800 mt-1">
                  {patient.chronic_conditions || 'No chronic conditions recorded'}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-100">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Latest Recorded Vitals</p>
              <p className="text-sm font-medium text-slate-800 mt-1">
                {patient.vitals || 'No vitals recorded yet. Click "Update Details" to log BP, Pulse, Temp, SpO2, and Weight.'}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Clinical Care Notes</p>
              <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">
                {patient.notes || 'No clinical care notes added yet.'}
              </p>
            </div>
          </div>

          {/* Medical History Vault */}
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
              <ClipboardList className="h-5 w-5 text-emerald-600" />
              <span>Medical History Vault ({records.length})</span>
            </h3>
            
            <div className="space-y-4">
              {records.map(record => (
                <div key={record.id} className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200">
                  <div className="flex flex-wrap justify-between items-start gap-2 mb-3">
                    <div className="flex items-center space-x-3">
                      <div className="bg-emerald-50 p-2 rounded-lg border border-emerald-100">
                        <Stethoscope className="h-5 w-5 text-emerald-700" />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900">{record.diagnosis}</h4>
                        <p className="text-xs text-slate-500">{format(new Date(record.created_at), 'PPP p')}</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-md text-xs font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                      Attending: {record.doctor_id || 'DOC-001'}
                    </span>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Prescription & Plan</p>
                    <p className="text-sm text-slate-700 whitespace-pre-wrap">{record.prescription}</p>
                    {record.reports && (
                      <div className="mt-3 pt-3 border-t border-slate-200">
                        <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider mb-1">Diagnostic Reports</p>
                        <p className="text-xs text-slate-600">{record.reports}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {records.length === 0 && (
                <div className="text-center py-10 bg-white rounded-2xl border border-dashed border-slate-200 text-slate-500 text-sm">
                  No medical records found for this patient.
                </div>
              )}
            </div>
          </div>

          {/* Referral & Hospital Transfer History */}
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
              <Hospital className="h-5 w-5 text-blue-600" />
              <span>Hospital Referral History ({referrals.length})</span>
            </h3>

            <div className="space-y-4">
              {referrals.map((ref) => {
                const isDone = ref.status === 'completed';
                return (
                  <div key={ref.id} className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{ref.from_hospital}</span>
                          <ArrowRight className="h-4 w-4 text-slate-400" />
                          <span className="font-bold text-blue-700">{ref.to_hospital}</span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          Issued {format(new Date(ref.created_at), 'PPP p')} · Barcode:{' '}
                          <span className="font-mono font-semibold text-slate-700">{formatReferralBarcode(ref.token)}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider border ${
                            isDone
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {ref.status}
                        </span>
                        <Link
                          to={`/referrals/${ref.token}`}
                          className="px-3 py-1 rounded-md text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors"
                        >
                          Open Pass
                        </Link>
                      </div>
                    </div>

                    <p className="text-sm text-slate-700 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-100">
                      <span className="font-semibold text-slate-900">Reason: </span>
                      {ref.reason}
                    </p>

                    {ref.history && ref.history.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pt-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {ref.history.map((h, idx) => (
                          <span key={h.id} className="inline-flex items-center gap-1">
                            <span className="font-semibold capitalize text-slate-700">{h.status}</span>
                            <span>({format(new Date(h.created_at), 'MMM d, HH:mm')})</span>
                            {idx < ref.history.length - 1 && <span className="text-slate-300">·</span>}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {referrals.length === 0 && (
                <div className="text-center py-10 bg-white rounded-2xl border border-dashed border-slate-200 text-slate-500 text-sm">
                  No hospital referrals have been issued for this patient.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add Health Record Modal */}
      {showRecordForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl p-8 shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold">New Medical Record</h3>
              <button onClick={() => setShowRecordForm(false)}><X className="h-6 w-6" /></button>
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              const target = e.target as any;
              const payload = {
                patient_id: patient.id,
                doctor_id: target.doctor_id.value || 'DOC-001',
                diagnosis: target.diagnosis.value,
                prescription: target.prescription.value,
                reports: target.reports.value
              };
              const createdRecord = await api.createRecord(payload);
              if (user?.emailVerified) {
                await syncPatientToFirestore(user.uid, patient);
                await syncHealthRecordToFirestore(user.uid, patient.id, {
                  id: createdRecord.id,
                  patient_id: patient.id,
                  doctor_id: payload.doctor_id,
                  diagnosis: payload.diagnosis,
                  prescription: payload.prescription,
                  reports: payload.reports,
                  created_at: createdRecord.created_at || new Date().toISOString(),
                });
              }
              await loadDossier();
              setShowRecordForm(false);
            }} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Attending Doctor ID</label>
                <input name="doctor_id" defaultValue="DOC-001" className="w-full px-4 py-2 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Diagnosis</label>
                <input name="diagnosis" required className="w-full px-4 py-2 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Prescription / Notes</label>
                <textarea name="prescription" required rows={4} className="w-full px-4 py-2 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Diagnostic Reports (Links/Notes)</label>
                <input name="reports" placeholder="e.g. Blood Test Link, X-Ray ID" className="w-full px-4 py-2 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <button type="submit" className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold">Save Record</button>
            </form>
          </div>
        </div>
      )}

      {/* Create Referral Modal */}
      {showReferralForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl p-8 shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold">Create Referral</h3>
              <button onClick={() => setShowReferralForm(false)}><X className="h-6 w-6" /></button>
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              const target = e.target as any;
              const toHospital = target.to_hospital.value;
              const reason = target.reason.value;
              const { id: referralId, token } = await api.createReferral({
                patient_id: patient.id,
                from_hospital: 'Rural PHC Center',
                to_hospital: toHospital,
                reason
              });
              if (user?.emailVerified) {
                await syncPatientToFirestore(user.uid, patient);
                await syncReferralToFirestore(user.uid, {
                  id: referralId,
                  patient_id: patient.id,
                  patient_name: patient.name,
                  from_hospital: 'Rural PHC Center',
                  to_hospital: toHospital,
                  reason,
                  status: 'pending',
                  token,
                  created_at: new Date().toISOString(),
                }, patient.name);
              }
              navigate(`/referrals/${token}`);
            }} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Refer to Hospital</label>
                <input name="to_hospital" required placeholder="District Hospital / Specialist Center" className="w-full px-4 py-2 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Reason for Referral</label>
                <textarea name="reason" required rows={3} className="w-full px-4 py-2 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <button type="submit" className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold">Generate Referral Token</button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Clinical Profile Modal */}
      {showEditProfile && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-2xl rounded-2xl p-6 sm:p-8 shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-5">
              <div>
                <h3 className="text-xl font-bold text-slate-900">Edit Detailed Patient Profile</h3>
                <p className="text-xs text-slate-500">Updates are saved immediately to the Health Vault and included in PDF exports.</p>
              </div>
              <button type="button" onClick={() => setShowEditProfile(false)}>
                <X className="h-6 w-6 text-slate-500" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingProfile(true);
                try {
                  const updatedPatient = await api.updatePatient(patient.id, {
                    ...editForm,
                    age: parseInt(editForm.age, 10) || 0,
                  });
                  if (user?.emailVerified) {
                    await syncPatientToFirestore(user.uid, updatedPatient);
                  }
                  await loadDossier();
                  setShowEditProfile(false);
                } finally {
                  setSavingProfile(false);
                }
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Blood Group</label>
                  <select
                    value={editForm.blood_group}
                    onChange={(e) => setEditForm({ ...editForm, blood_group: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                  >
                    <option value="">Not recorded</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Age</label>
                  <input
                    type="number"
                    min={0}
                    max={130}
                    required
                    value={editForm.age}
                    onChange={(e) => setEditForm({ ...editForm, age: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                  <select
                    value={editForm.gender}
                    onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                  >
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Contact</label>
                  <input
                    value={editForm.contact}
                    onChange={(e) => setEditForm({ ...editForm, contact: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ABHA / Health Card ID</label>
                  <input
                    value={editForm.abha_id}
                    onChange={(e) => setEditForm({ ...editForm, abha_id: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Emergency Contact</label>
                  <input
                    value={editForm.emergency_contact}
                    onChange={(e) => setEditForm({ ...editForm, emergency_contact: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Residential Address</label>
                <input
                  value={editForm.address}
                  onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Known Allergies</label>
                  <input
                    value={editForm.allergies}
                    onChange={(e) => setEditForm({ ...editForm, allergies: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Chronic Conditions</label>
                  <input
                    value={editForm.chronic_conditions}
                    onChange={(e) => setEditForm({ ...editForm, chronic_conditions: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Latest Recorded Vitals</label>
                <input
                  value={editForm.vitals}
                  onChange={(e) => setEditForm({ ...editForm, vitals: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Clinical Care Notes</label>
                <textarea
                  rows={3}
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditProfile(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save Clinical Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const ReferralView = () => {
  const { token } = useParams();
  const { user } = useFirebase();
  const [data, setData] = useState<{ referral: Referral; records: HealthRecord[]; history: ReferralHistory[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);

  const fetchReferral = async () => {
    if (token) {
      setLoading(true);
      api
        .getReferralByToken(token)
        .then(setData)
        .catch(() => setData(null))
        .finally(() => setLoading(false));
    }
  };

  useEffect(() => {
    fetchReferral();
  }, [token]);

  const handleComplete = async () => {
    const resolvedToken = data?.referral.token || token;
    if (!resolvedToken) return;
    setUpdating(true);
    try {
      await api.updateReferralStatus(resolvedToken, 'completed');
      if (user?.emailVerified && data?.referral) {
        await syncReferralToFirestore(user.uid, {
          ...data.referral,
          status: 'completed',
        });
      }
      await fetchReferral();
    } catch (error) {
      console.error(error);
    } finally {
      setUpdating(false);
    }
  };

  const referralUrl = data?.referral.token
    ? `${window.location.origin}/referrals/${data.referral.token}`
    : window.location.href;

  const copyToClipboard = () => {
    if (data?.referral.token) {
      navigator.clipboard.writeText(referralUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    if (!data) return;
    const shareData = {
      title: 'Patient Referral - Arogya-Vahini',
      text: `Referral for ${data.referral.patient_name} to ${data.referral.to_hospital}. Token: ${data.referral.token}`,
      url: referralUrl,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err) {
        console.error('Error sharing:', err);
      }
    } else {
      const mailtoLink = `mailto:?subject=${encodeURIComponent(shareData.title)}&body=${encodeURIComponent(shareData.text + '\n\nLink: ' + shareData.url)}`;
      window.location.href = mailtoLink;
    }
  };

  if (loading) return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div></div>;
  if (!data) return <div className="text-center py-12 text-gray-600">Referral not found.</div>;

  const isCompleted = data.referral.status === 'completed';
  const referralBarcode = formatReferralBarcode(data.referral.token);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className={`bg-white rounded-3xl shadow-xl border ${isCompleted ? 'border-emerald-200' : 'border-emerald-100'} overflow-hidden transition-colors duration-500`}>
        <div className={`${isCompleted ? 'bg-emerald-50 text-emerald-900 border-b border-emerald-100' : 'bg-emerald-600 text-white'} p-8 text-center transition-all duration-500`}>
          <div className="relative inline-flex flex-col items-center gap-3 mb-4">
            <div className={`bg-white p-4 rounded-2xl shadow-sm flex flex-col items-center gap-3 ${isCompleted ? 'border border-emerald-100' : ''}`}>
              <QRCodeSVG value={referralUrl} size={150} includeMargin />
              <Barcode1D value={referralBarcode} height={46} barWidth={1.7} />
            </div>
            <button
              onClick={copyToClipboard}
              className={`absolute -right-4 -bottom-2 p-3 rounded-xl shadow-lg transition-all duration-300 flex items-center justify-center ${
                copied 
                  ? 'bg-emerald-500 text-white scale-110' 
                  : 'bg-white text-emerald-600 hover:bg-emerald-50 scale-100'
              }`}
              title="Copy Referral Link"
            >
              {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
            </button>
          </div>
          <h1 className={`text-2xl font-bold ${isCompleted ? 'text-emerald-800' : 'text-white'}`}>
            {isCompleted ? '✓ Referral Successfully Completed' : 'Universal Referral QR & Barcode'}
          </h1>
          <p className={`${isCompleted ? 'text-emerald-600' : 'opacity-85'} font-medium mt-1`}>
            {isCompleted
              ? 'Patient records have been archived in the Health Vault.'
              : 'Scan with any phone camera, QR app, or 1D barcode scanner to open this record'}
          </p>
        </div>
        
        <div className={`p-8 ${isCompleted ? 'bg-emerald-50/30' : ''} transition-colors duration-500`}>
          <div className="space-y-6 mb-8">
            {/* Top Status & Action Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200/80">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider border ${
                    isCompleted
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                  }`}
                >
                  {isCompleted ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                  <span>{data.referral.status}</span>
                </span>
                <span className="px-3 py-1 rounded-lg text-xs font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                  {referralBarcode}
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  Issued {format(new Date(data.referral.created_at), 'MMM d, yyyy · HH:mm')}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => downloadReferralPdf(data)}
                  className="bg-white text-slate-700 border border-slate-200 px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-slate-50 transition-colors inline-flex items-center gap-2 cursor-pointer"
                >
                  <FileDown className="h-4 w-4 text-emerald-700" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="bg-white text-emerald-700 border border-emerald-200 px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-emerald-50 transition-colors inline-flex items-center gap-2 cursor-pointer"
                >
                  <Share2 className="h-4 w-4" />
                  <span>Share</span>
                </button>
                {!isCompleted && (
                  <button
                    type="button"
                    onClick={handleComplete}
                    disabled={updating}
                    className="bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-emerald-800 transition-colors inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {updating ? (
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span>Mark Completed</span>
                  </button>
                )}
              </div>
            </div>

            {/* Structured Patient & Referral Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5" />
                      <span>Patient Information</span>
                    </h3>
                    <Link
                      to={`/patients/${data.referral.patient_id}`}
                      className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
                    >
                      <span>View Dossier</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  <p className="text-xl font-bold text-slate-900">{data.referral.patient_name}</p>
                  <p className="text-sm text-slate-600 mt-1 tabular-nums">
                    {data.referral.age} years · {data.referral.gender}
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-200/70 text-xs text-slate-500 font-mono truncate">
                  Patient ID: {data.referral.patient_id}
                </div>
              </div>

              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-5 space-y-3">
                <h3 className="text-[11px] font-bold text-blue-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Hospital className="h-3.5 w-3.5" />
                  <span>Transfer Route & Clinical Reason</span>
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold text-slate-700">
                    {data.referral.from_hospital || 'Rural PHC Center'}
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="font-bold text-blue-700">{data.referral.to_hospital}</span>
                </div>
                <div className="bg-white border border-slate-200/80 rounded-xl px-3.5 py-2.5 text-sm text-slate-700">
                  <span className="font-semibold text-slate-900">Reason: </span>
                  {data.referral.reason}
                </div>
              </div>
            </div>
          </div>

          <div className="mb-8 p-6 bg-gray-50 rounded-2xl border border-gray-100">
            <h3 className={`text-sm font-bold ${isCompleted ? 'text-emerald-700' : 'text-emerald-600'} uppercase tracking-wider mb-4 flex items-center space-x-2`}>
              <Clock className="h-4 w-4" />
              <span>Referral Status History</span>
            </h3>
            <div className="space-y-4">
              {data.history.map((entry, idx) => (
                <div 
                  key={entry.id} 
                  className="flex items-start space-x-3 cursor-pointer relative group"
                  onClick={() => setActiveTooltip(activeTooltip === entry.id ? null : entry.id)}
                >
                  <div className="flex flex-col items-center">
                    <div className={`h-2.5 w-2.5 rounded-full ${idx === 0 ? 'bg-emerald-500 ring-4 ring-emerald-100' : 'bg-gray-300'}`}></div>
                    {idx !== data.history.length - 1 && <div className="w-0.5 h-8 bg-gray-200 my-1"></div>}
                  </div>
                  <div className="flex-1 -mt-1">
                    <div className="flex justify-between">
                      <span className={`text-sm font-bold capitalize ${idx === 0 ? 'text-emerald-700' : 'text-gray-600'}`}>
                        {entry.status}
                      </span>
                      <span className="text-xs text-gray-400">
                        {format(new Date(entry.created_at), 'MMM d, yyyy • HH:mm')}
                      </span>
                    </div>
                  </div>
                  {activeTooltip === entry.id && (
                    <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] px-3 py-1.5 rounded-lg shadow-xl z-50 whitespace-nowrap animate-in fade-in zoom-in duration-200">
                      Full Timestamp: {format(new Date(entry.created_at), 'PPPP p')}
                      <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-900 rotate-45"></div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <h3 className="text-sm font-bold text-emerald-600 uppercase tracking-wider mb-4">Recent Medical Summary</h3>
          <div className="space-y-4">
            {data.records.map(record => (
              <div key={record.id} className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                <div className="flex justify-between mb-2">
                  <span className="font-bold text-gray-900">{record.diagnosis}</span>
                  <span className="text-xs text-gray-400">{format(new Date(record.created_at), 'MMM d, yyyy')}</span>
                </div>
                <p className="text-sm text-gray-600">{record.prescription}</p>
                {record.reports && (
                  <div className="mt-2 pt-2 border-t border-gray-100">
                    <p className="text-[10px] font-bold text-emerald-600 uppercase">Reports: <span className="font-normal text-gray-500 lowercase">{record.reports}</span></p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const SUPPORTED_BARCODE_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
  Html5QrcodeSupportedFormats.PDF_417,
  Html5QrcodeSupportedFormats.AZTEC,
];

const ScanToken = () => {
  const navigate = useNavigate();
  const [token, setToken] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isScanning) {
      inputRef.current?.focus();
    }
  }, [isScanning]);

  const handleDecodedPayload = useCallback(
    (rawText: string) => {
      const resolved = resolveScannedCode(rawText);
      if (!resolved) {
        setScanError('Unrecognized code format. Scan a valid Arogya-Vahini QR code, barcode (AV- / PAT-), or referral link.');
        return false;
      }
      setScanError(null);
      navigate(resolved.path);
      return true;
    },
    [navigate]
  );

  useEffect(() => {
    let scanner: Html5QrcodeScanner | null = null;
    if (isScanning) {
      scanner = new Html5QrcodeScanner(
        "reader",
        {
          fps: 10,
          qrbox: { width: 260, height: 180 },
          formatsToSupport: SUPPORTED_BARCODE_FORMATS,
        },
        /* verbose= */ false
      );
      scanner.render(
        (decodedText) => {
          setToken(decodedText);
          if (handleDecodedPayload(decodedText)) {
            setIsScanning(false);
            if (scanner) {
              scanner.clear().catch(() => {});
            }
          }
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
    }

    return () => {
      if (scanner) {
        scanner.clear().catch(error => console.error("Failed to clear scanner", error));
      }
    };
  }, [isScanning, handleDecodedPayload]);

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    handleDecodedPayload(token);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white p-8 rounded-3xl shadow-xl border border-emerald-100 text-center">
        <div className="bg-purple-100 p-6 rounded-full inline-block mb-6">
          <QrCode className="h-12 w-12 text-purple-600" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Universal Barcode & QR Scanner</h1>
        <p className="text-gray-500 mb-8">
          Scan any 1D barcode, QR code, or referral URL using your camera or a USB/Bluetooth barcode scanner.
        </p>

        {scanError && (
          <div className="mb-5 px-4 py-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 text-left">
            {scanError}
          </div>
        )}
        
        {isScanning ? (
          <div className="space-y-4">
            <div id="reader" className="overflow-hidden rounded-2xl border-2 border-purple-100"></div>
            <button 
              onClick={() => setIsScanning(false)}
              className="w-full bg-gray-100 text-gray-600 py-3 rounded-2xl font-bold hover:bg-gray-200 transition-colors"
            >
              Cancel Camera Scan
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <form onSubmit={handleScan} className="space-y-4">
              <input 
                ref={inputRef}
                type="text" 
                autoFocus
                placeholder="Scan barcode or paste token / URL"
                className="w-full px-5 py-4 rounded-2xl border border-gray-200 outline-none focus:ring-2 focus:ring-purple-500 text-center font-mono text-sm"
                value={token}
                onChange={e => {
                  setToken(e.target.value);
                  if (scanError) setScanError(null);
                }}
              />
              <button type="submit" className="w-full bg-purple-600 text-white py-4 rounded-2xl font-bold hover:bg-purple-700 transition-colors">
                Access Health Vault
              </button>
            </form>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-100"></div>
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-gray-400 font-bold tracking-widest">OR</span>
              </div>
            </div>

            <button 
              onClick={() => {
                setScanError(null);
                setIsScanning(true);
              }}
              className="w-full bg-white text-purple-600 border-2 border-purple-100 py-4 rounded-2xl font-bold hover:bg-purple-50 transition-all flex items-center justify-center space-x-2"
            >
              <Camera className="h-5 w-5" />
              <span>Use Camera Scanner (QR & 1D Barcode)</span>
            </button>
          </div>
        )}
        
        <div className="mt-8 pt-8 border-t border-gray-100">
          <div className="bg-gray-50 p-4 rounded-2xl flex items-center space-x-3 text-left">
            <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
            <p className="text-xs text-gray-500">
              Supports phone cameras, Google Lens, Code-128 / UPC / EAN barcodes, and USB hardware scanners.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  const [commandSearchOpen, setCommandSearchOpen] = useState(false);

  const handleGlobalKeyDown = useCallback((e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      setCommandSearchOpen((open) => !open);
      return;
    }

    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag !== 'input' && tag !== 'textarea' && tag !== 'select' && !target?.isContentEditable) {
        e.preventDefault();
        setCommandSearchOpen(true);
      }
    }
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [handleGlobalKeyDown]);

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
        <Navbar onOpenSearch={() => setCommandSearchOpen(true)} />
        <CommandSearch isOpen={commandSearchOpen} onClose={() => setCommandSearchOpen(false)} />
        <main>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/analytics" element={<Navigate to="/" replace />} />
            <Route path="/patients" element={<PatientList />} />
            <Route path="/patients/new" element={<NewPatient />} />
            <Route path="/patients/:id" element={<PatientDetails />} />
            <Route path="/referrals" element={<ReferralList />} />
            <Route path="/referrals/:token" element={<ReferralView />} />
            <Route path="/scan" element={<ScanToken />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
