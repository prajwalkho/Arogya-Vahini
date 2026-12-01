import React, { useState, useEffect, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Link, NavLink, useNavigate, useParams } from 'react-router-dom';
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
  Camera
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { format } from 'date-fns';
import { api } from './api';
import { Patient, HealthRecord, Referral, ReferralHistory, SearchSuggestion } from './types';
import { SearchPage } from './pages/SearchPage';
import { CommandSearch } from './components/CommandSearch';
import { HighlightText } from './components/HighlightText';

// --- Components ---

const Navbar = ({ onOpenSearch }: { onOpenSearch: () => void }) => {
  const [isOpen, setIsOpen] = useState(false);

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
        <div className="bg-white p-6 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <div className="bg-emerald-50 p-2.5 rounded-xl">
              <Users className="h-5 w-5 text-emerald-700" />
            </div>
            <span className="text-xs font-medium text-slate-500 inline-flex items-center gap-1">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-700" />
              Registry
            </span>
          </div>
          <p className="text-sm text-slate-500 font-medium">Total Patients</p>
          <h3 className="text-3xl font-bold text-slate-900 tabular-nums mt-1">{(stats?.totalPatients || 0).toLocaleString()}</h3>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <div className="bg-blue-50 p-2.5 rounded-xl">
              <Hospital className="h-5 w-5 text-blue-700" />
            </div>
            <span className="text-xs font-medium text-blue-700">Active Queue</span>
          </div>
          <p className="text-sm text-slate-500 font-medium">Pending Referrals</p>
          <h3 className="text-3xl font-bold text-slate-900 tabular-nums mt-1">{(stats?.activeReferrals || 0).toLocaleString()}</h3>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <div className="bg-emerald-50 p-2.5 rounded-xl">
              <ShieldCheck className="h-5 w-5 text-emerald-700" />
            </div>
            <span className="text-xs font-medium text-slate-500">Archived Vault</span>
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
            <Link to="/search" className="bg-white text-slate-900 border border-slate-200 p-6 rounded-2xl hover:border-emerald-600 transition-colors group">
              <Search className="h-7 w-7 mb-4 text-emerald-700 group-hover:scale-105 transition-transform" />
              <h4 className="font-bold text-lg">Search Engine</h4>
              <p className="text-slate-600 text-sm mt-0.5">Filter vaults, tokens & diagnoses</p>
            </Link>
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
    </div>
  );
};

const ReferralList = () => {
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [hospitalFilter, setHospitalFilter] = useState('all');
  const [visibleCount, setVisibleCount] = useState(24);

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
              onClick={() => setStatusFilter(status)}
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
  const [formData, setFormData] = useState({
    name: '',
    age: '',
    gender: 'Male',
    contact: '',
    address: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createPatient({
      ...formData,
      age: parseInt(formData.age)
    });
    navigate('/patients');
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="bg-white p-8 rounded-2xl shadow-sm border border-emerald-100">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Register New Patient</h1>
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
              rows={3}
              className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-emerald-500 outline-none"
              value={formData.address}
              onChange={e => setFormData({...formData, address: e.target.value})}
            />
          </div>
          <button type="submit" className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 transition-colors">
            Register Patient
          </button>
        </form>
      </div>
    </div>
  );
};

const PatientDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [showReferralForm, setShowReferralForm] = useState(false);

  useEffect(() => {
    if (id) {
      Promise.all([
        api.getPatients().then(list => list.find(p => p.id === id)),
        api.getPatientRecords(id)
      ]).then(([p, r]) => {
        if (p) setPatient(p);
        setRecords(r);
      }).finally(() => setLoading(false));
    }
  }, [id]);

  if (loading) return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div></div>;
  if (!patient) return <div className="text-center py-12">Patient not found.</div>;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Patient Info Card */}
        <div className="lg:col-span-1">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-100 sticky top-24">
            <div className="flex items-center space-x-4 mb-6">
              <div className="bg-emerald-100 p-4 rounded-2xl">
                <User className="h-8 w-8 text-emerald-600" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-900">{patient.name}</h2>
                <p className="text-emerald-600 font-medium">ID: {patient.id.slice(0, 8)}</p>
              </div>
            </div>
            <div className="space-y-4 text-sm">
              <div className="flex items-center justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500">Age / Gender</span>
                <span className="font-medium">{patient.age} / {patient.gender}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500">Contact</span>
                <span className="font-medium">{patient.contact}</span>
              </div>
              <div className="py-2">
                <span className="text-gray-500 block mb-1">Address</span>
                <span className="font-medium">{patient.address}</span>
              </div>
            </div>
            <div className="mt-8 space-y-3">
              <button 
                onClick={() => setShowRecordForm(true)}
                className="w-full bg-emerald-600 text-white py-2 rounded-xl font-medium hover:bg-emerald-700 flex items-center justify-center space-x-2"
              >
                <Plus className="h-4 w-4" />
                <span>Add Health Record</span>
              </button>
              <button 
                onClick={() => setShowReferralForm(true)}
                className="w-full bg-blue-600 text-white py-2 rounded-xl font-medium hover:bg-blue-700 flex items-center justify-center space-x-2"
              >
                <Hospital className="h-4 w-4" />
                <span>Refer Patient</span>
              </button>
            </div>
          </div>
        </div>

        {/* Records Timeline */}
        <div className="lg:col-span-2">
          <h3 className="text-xl font-bold text-gray-900 mb-6 flex items-center space-x-2">
            <ClipboardList className="h-6 w-6 text-emerald-600" />
            <span>Medical History Vault</span>
          </h3>
          
          <div className="space-y-6">
            {records.map(record => (
              <div key={record.id} className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-100">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center space-x-3">
                    <div className="bg-emerald-50 p-2 rounded-lg">
                      <Stethoscope className="h-5 w-5 text-emerald-600" />
                    </div>
                    <div>
                      <h4 className="font-bold text-gray-900">{record.diagnosis}</h4>
                      <p className="text-xs text-gray-400">{format(new Date(record.created_at), 'PPP p')}</p>
                    </div>
                  </div>
                </div>
                <div className="bg-gray-50 p-4 rounded-xl">
                  <p className="text-sm text-gray-600 whitespace-pre-wrap">{record.prescription}</p>
                  {record.reports && (
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider mb-1">Diagnostic Reports</p>
                      <p className="text-xs text-gray-500">{record.reports}</p>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {records.length === 0 && (
              <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-emerald-200 text-gray-500">
                No medical records found for this patient.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modals */}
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
              await api.createRecord({
                patient_id: patient.id,
                doctor_id: 'DOC-001',
                diagnosis: target.diagnosis.value,
                prescription: target.prescription.value,
                reports: target.reports.value
              });
              const updatedRecords = await api.getPatientRecords(patient.id);
              setRecords(updatedRecords);
              setShowRecordForm(false);
            }} className="space-y-4">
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
              const { token } = await api.createReferral({
                patient_id: patient.id,
                from_hospital: 'Rural PHC Center',
                to_hospital: target.to_hospital.value,
                reason: target.reason.value
              });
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
    </div>
  );
};

const ReferralView = () => {
  const { token } = useParams();
  const [data, setData] = useState<{ referral: Referral; records: HealthRecord[]; history: ReferralHistory[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);

  const fetchReferral = async () => {
    if (token) {
      api.getReferralByToken(token).then(setData).finally(() => setLoading(false));
    }
  };

  useEffect(() => {
    fetchReferral();
  }, [token]);

  const handleComplete = async () => {
    if (!token) return;
    setUpdating(true);
    try {
      await api.updateReferralStatus(token, 'completed');
      await fetchReferral();
    } catch (error) {
      console.error(error);
    } finally {
      setUpdating(false);
    }
  };

  const copyToClipboard = () => {
    if (data?.referral.token) {
      navigator.clipboard.writeText(data.referral.token);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    if (!data) return;
    const shareData = {
      title: 'Patient Referral - Arogya-Vahini',
      text: `Referral for ${data.referral.patient_name} to ${data.referral.to_hospital}. Token: ${data.referral.token}`,
      url: window.location.href,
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
  if (!data) return <div className="text-center py-12">Referral not found.</div>;

  const isCompleted = data.referral.status === 'completed';

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className={`bg-white rounded-3xl shadow-xl border ${isCompleted ? 'border-emerald-200' : 'border-emerald-100'} overflow-hidden transition-colors duration-500`}>
        <div className={`${isCompleted ? 'bg-emerald-50 text-emerald-900 border-b border-emerald-100' : 'bg-emerald-600 text-white'} p-8 text-center transition-all duration-500`}>
          <div className="relative inline-block mb-4">
            <div className={`bg-white p-4 rounded-2xl shadow-sm ${isCompleted ? 'border border-emerald-100' : ''}`}>
              <QRCodeSVG value={data.referral.token} size={150} />
            </div>
            <button
              onClick={copyToClipboard}
              className={`absolute -right-4 -bottom-2 p-3 rounded-xl shadow-lg transition-all duration-300 flex items-center justify-center ${
                copied 
                  ? 'bg-emerald-500 text-white scale-110' 
                  : 'bg-white text-emerald-600 hover:bg-emerald-50 scale-100'
              }`}
              title="Copy Token"
            >
              {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
            </button>
          </div>
          <h1 className={`text-2xl font-bold ${isCompleted ? 'text-emerald-800' : 'text-white'}`}>
            {isCompleted ? '✓ Referral Successfully Completed' : 'Secure Referral Token'}
          </h1>
          <p className={`${isCompleted ? 'text-emerald-600' : 'opacity-80'} font-medium mt-1`}>
            {isCompleted ? 'Patient records have been archived in the Health Vault.' : 'Scan this code at the referral hospital'}
          </p>
        </div>
        
        <div className={`p-8 ${isCompleted ? 'bg-emerald-50/30' : ''} transition-colors duration-500`}>
          <div className="flex justify-between items-start mb-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 flex-1">
              <div>
                <h3 className={`text-sm font-bold ${isCompleted ? 'text-emerald-700' : 'text-emerald-600'} uppercase tracking-wider mb-4`}>Patient Information</h3>
                <div className="space-y-2">
                  <p className="text-xl font-bold">{data.referral.patient_name}</p>
                  <p className="text-gray-500">{data.referral.age} years • {data.referral.gender}</p>
                </div>
              </div>
              <div>
                <h3 className={`text-sm font-bold ${isCompleted ? 'text-emerald-700' : 'text-emerald-600'} uppercase tracking-wider mb-4`}>Referral Details</h3>
                <div className="space-y-2">
                  <p className="font-bold">To: {data.referral.to_hospital}</p>
                  <p className="text-gray-500">Reason: {data.referral.reason}</p>
                  <div className="flex items-center space-x-2 mt-2">
                    <span className={`px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest border ${isCompleted ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-blue-100 text-blue-700 border-blue-200'}`}>
                      {data.referral.status}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <button 
                onClick={handleShare}
                className="bg-white text-emerald-600 border border-emerald-200 px-6 py-3 rounded-2xl font-bold hover:bg-emerald-50 transition-colors flex items-center justify-center space-x-2"
              >
                <Share2 className="h-5 w-5" />
                <span>Share Referral</span>
              </button>
              {!isCompleted && (
                <button 
                  onClick={handleComplete}
                  disabled={updating}
                  className="bg-emerald-600 text-white px-6 py-3 rounded-2xl font-bold hover:bg-emerald-700 transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
                >
                  {updating ? (
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                  ) : (
                    <CheckCircle2 className="h-5 w-5" />
                  )}
                  <span>Mark as Completed</span>
                </button>
              )}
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

const ScanToken = () => {
  const navigate = useNavigate();
  const [token, setToken] = useState('');
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    let scanner: Html5QrcodeScanner | null = null;
    if (isScanning) {
      scanner = new Html5QrcodeScanner(
        "reader",
        { fps: 10, qrbox: { width: 250, height: 250 } },
        /* verbose= */ false
      );
      scanner.render(
        (decodedText) => {
          setToken(decodedText);
          setIsScanning(false);
          if (scanner) scanner.clear();
          navigate(`/referrals/${decodedText}`);
        },
        (error) => {
          // console.warn(error);
        }
      );
    }

    return () => {
      if (scanner) {
        scanner.clear().catch(error => console.error("Failed to clear scanner", error));
      }
    };
  }, [isScanning, navigate]);

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (token) navigate(`/referrals/${token}`);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white p-8 rounded-3xl shadow-xl border border-emerald-100 text-center">
        <div className="bg-purple-100 p-6 rounded-full inline-block mb-6">
          <QrCode className="h-12 w-12 text-purple-600" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Scan Referral Token</h1>
        <p className="text-gray-500 mb-8">Enter the unique token ID or use a camera to scan the patient's referral QR code.</p>
        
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
                type="text" 
                placeholder="Enter Token ID"
                className="w-full px-6 py-4 rounded-2xl border border-gray-200 outline-none focus:ring-2 focus:ring-purple-500 text-center font-mono"
                value={token}
                onChange={e => setToken(e.target.value)}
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
              onClick={() => setIsScanning(true)}
              className="w-full bg-white text-purple-600 border-2 border-purple-100 py-4 rounded-2xl font-bold hover:bg-purple-50 transition-all flex items-center justify-center space-x-2"
            >
              <Camera className="h-5 w-5" />
              <span>Use Camera Scanner</span>
            </button>
          </div>
        )}
        
        <div className="mt-8 pt-8 border-t border-gray-100">
          <div className="bg-gray-50 p-4 rounded-2xl flex items-center space-x-3 text-left">
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            <p className="text-xs text-gray-500">Secure access granted only to authorized medical professionals.</p>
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
