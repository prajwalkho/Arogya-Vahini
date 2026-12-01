import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Download,
  RotateCcw,
  ArrowUpRight,
  AlertCircle,
  Clock,
  Hospital,
  Users,
  FileText,
  MapPin,
  ChevronDown,
  FileSpreadsheet,
  FileJson,
  Image,
  Check,
} from 'lucide-react';
import { api } from '../api';
import { AnalyticsResponse } from '../types';
import {
  downloadAnalyticsChartsSvg,
  downloadAnalyticsCsv,
  downloadAnalyticsExcel,
  downloadAnalyticsJson,
  downloadAnalyticsPdf,
} from '../utils/analyticsExport';

interface AnalyticsPageProps {
  embedded?: boolean;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({ embedded = false }) => {
  const navigate = useNavigate();

  const [days, setDays] = useState<'7' | '30' | '90' | 'all'>('30');
  const [hospital, setHospital] = useState('');
  const [gender, setGender] = useState<'all' | 'Male' | 'Female' | 'Other'>('all');

  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [lastExportFormat, setLastExportFormat] = useState<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [exportOpen]);

  const loadAnalytics = () => {
    setLoading(true);
    setError(null);
    api
      .getAnalytics({ days, hospital: hospital || undefined, gender })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to analyze health vault data.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getAnalytics({ days, hospital: hospital || undefined, gender })
      .then((res) => {
        if (active) {
          setData(res);
          setHoveredDayIndex(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to analyze health vault data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [days, hospital, gender]);

  const hasFilters = days !== '30' || Boolean(hospital) || gender !== 'all';

  const resetFilters = () => {
    setDays('30');
    setHospital('');
    setGender('all');
  };

  const handleExportFormat = (fmt: 'pdf' | 'csv' | 'excel' | 'json' | 'svg') => {
    if (!data) return;
    if (fmt === 'pdf') downloadAnalyticsPdf(data, insights);
    else if (fmt === 'csv') downloadAnalyticsCsv(data);
    else if (fmt === 'excel') downloadAnalyticsExcel(data);
    else if (fmt === 'json') downloadAnalyticsJson(data);
    else if (fmt === 'svg') downloadAnalyticsChartsSvg(data);

    setExportOpen(false);
    setLastExportFormat(fmt.toUpperCase());
    setTimeout(() => setLastExportFormat(null), 2500);
  };

  const insights = useMemo(() => {
    if (!data) return [];
    const list: Array<{ label: string; value: string; detail: string }> = [];

    if (data.byHospital.length > 0) {
      const topHosp = [...data.byHospital].sort((a, b) => b.pending - a.pending)[0];
      list.push({
        label: 'Highest Pending Load',
        value: topHosp.hospital,
        detail: `${topHosp.pending.toLocaleString()} pending out of ${topHosp.total.toLocaleString()} referrals (${topHosp.completionRate}% completed)`,
      });
    }

    if (data.topDiagnoses.length > 0) {
      const topDiag = data.topDiagnoses[0];
      list.push({
        label: 'Leading Clinical Diagnosis',
        value: topDiag.diagnosis,
        detail: `${topDiag.count.toLocaleString()} records (${topDiag.sharePercent}% of filtered clinical vault)`,
      });
    }

    list.push({
      label: 'Referral Turnaround Time',
      value: data.kpis.avgTurnaroundHours !== null ? `${data.kpis.avgTurnaroundHours} hrs` : 'No completed pairs',
      detail: 'Mean duration from PHC referral issuance to specialist completion',
    });

    if (data.topVillages.length > 0) {
      const topVillage = data.topVillages[0];
      list.push({
        label: 'Highest-Referral Locality',
        value: topVillage.village,
        detail: `${topVillage.referralCount.toLocaleString()} referrals across ${topVillage.patientCount.toLocaleString()} registered patients`,
      });
    }

    return list;
  }, [data]);

  const trendMax = useMemo(() => {
    if (!data || data.dailyTrend.length === 0) return 10;
    const maxVal = Math.max(
      ...data.dailyTrend.map((d) => Math.max(d.patients, d.referrals, d.completed))
    );
    return Math.max(1, maxVal);
  }, [data]);

  const maxDiagnosisCount = useMemo(() => {
    if (!data || data.topDiagnoses.length === 0) return 1;
    return Math.max(1, ...data.topDiagnoses.map((d) => d.count));
  }, [data]);

  const maxAgeCount = useMemo(() => {
    if (!data || data.ageDistribution.length === 0) return 1;
    return Math.max(1, ...data.ageDistribution.map((a) => a.total));
  }, [data]);

  return (
    <div
      id="analytics-section"
      className={
        embedded
          ? 'mt-12 pt-10 border-t border-slate-200'
          : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8'
      }
    >
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
        <div>
          {embedded ? (
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Health Data Analytics</h2>
          ) : (
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Health Data Analytics</h1>
          )}
          <p className="text-sm text-slate-600 mt-1">
            Analyze referral bottlenecks, clinical diagnoses, patient demographics, and locality outreach.
          </p>
        </div>

        <div ref={exportMenuRef} className="relative flex flex-wrap items-center gap-3">
          {data && (
            <span className="text-xs text-slate-500 tabular-nums">
              Computed in {data.queryTimeMs} ms
            </span>
          )}
          <button
            type="button"
            onClick={() => setExportOpen((open) => !open)}
            disabled={!data || loading}
            aria-expanded={exportOpen}
            aria-haspopup="menu"
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lastExportFormat ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Downloaded {lastExportFormat}</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>Download Report</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${exportOpen ? 'rotate-180' : ''}`} />
              </>
            )}
          </button>

          {exportOpen && data && (
            <div
              role="menu"
              aria-label="Download analytics in different formats"
              className="absolute right-0 top-full mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-40"
            >
              <div className="px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                Choose Export Format
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => handleExportFormat('pdf')}
                className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50/70 flex items-start gap-3 transition-colors cursor-pointer"
              >
                <FileText className="h-4 w-4 text-emerald-700 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900">PDF Report (.pdf)</p>
                  <p className="text-[11px] text-slate-500">All analytics + graphical charts & tables</p>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => handleExportFormat('excel')}
                className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-3 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="h-4 w-4 text-blue-700 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900">Excel Workbook (.xls)</p>
                  <p className="text-[11px] text-slate-500">Multi-sheet spreadsheet for Excel</p>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => handleExportFormat('csv')}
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
                onClick={() => handleExportFormat('svg')}
                className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-3 transition-colors cursor-pointer"
              >
                <Image className="h-4 w-4 text-purple-700 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900">Visual Charts (.svg)</p>
                  <p className="text-[11px] text-slate-500">Scalable vector graphic of all 4 charts</p>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => handleExportFormat('json')}
                className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-3 transition-colors cursor-pointer border-t border-slate-100"
              >
                <FileJson className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900">JSON Dataset (.json)</p>
                  <p className="text-[11px] text-slate-500">Structured API payload for BI tools</p>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { value: '7', label: '7 Days' },
                { value: '30', label: '30 Days' },
                { value: '90', label: '90 Days' },
                { value: 'all', label: 'All Time' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDays(opt.value)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  days === opt.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={hospital}
            onChange={(e) => setHospital(e.target.value)}
            aria-label="Filter analytics by hospital"
            className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">All Destination Hospitals</option>
            {data?.filters.availableHospitals.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'Male', 'Female', 'Other'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGender(g)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  gender === g
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g === 'all' ? 'All Genders' : g}
              </button>
            ))}
          </div>
        </div>

        {hasFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Filters</span>
          </button>
        )}
      </div>

      {error ? (
        <div className="bg-white border border-red-200 rounded-xl p-10 text-center">
          <AlertCircle className="h-8 w-8 text-red-600 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-slate-900 mb-1">Failed to load analytics</h2>
          <p className="text-sm text-slate-600 mb-4">{error}</p>
          <button
            type="button"
            onClick={loadAnalytics}
            className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : loading || !data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
                <div className="h-3.5 w-24 bg-slate-200 rounded mb-3" />
                <div className="h-8 w-20 bg-slate-200 rounded mb-2" />
                <div className="h-3 w-32 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
          <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      ) : (
        <div className="space-y-8">
          {/* 4-Column KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
                <span>Patients in Cohort</span>
                <Users className="h-4 w-4 text-emerald-700" />
              </div>
              <p className="text-3xl font-bold text-slate-900 tabular-nums">
                {data.kpis.totalPatients.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                Across {data.kpis.uniqueVillages.toLocaleString()} localities
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
                <span>Referral Completion</span>
                <Hospital className="h-4 w-4 text-blue-700" />
              </div>
              <p className="text-3xl font-bold text-slate-900 tabular-nums">
                {data.kpis.completionRate}%
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {data.kpis.completedReferrals.toLocaleString()} completed · {data.kpis.pendingReferrals.toLocaleString()} pending
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
                <span>Mean Turnaround</span>
                <Clock className="h-4 w-4 text-amber-700" />
              </div>
              <p className="text-3xl font-bold text-slate-900 tabular-nums">
                {data.kpis.avgTurnaroundHours !== null ? `${data.kpis.avgTurnaroundHours}h` : '—'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                From PHC issue to specialist completion
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
                <span>Clinical Vault Records</span>
                <FileText className="h-4 w-4 text-emerald-700" />
              </div>
              <p className="text-3xl font-bold text-slate-900 tabular-nums">
                {data.kpis.totalRecords.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {data.topDiagnoses.length} tracked diagnoses
              </p>
            </div>
          </div>

          {/* Key Quantitative Insights Strip */}
          {insights.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              {insights.map((item) => (
                <div key={item.label} className="p-5">
                  <p className="text-xs font-semibold text-slate-500">{item.label}</p>
                  <p className="text-base font-bold text-slate-900 mt-1 truncate">{item.value}</p>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          )}

          {/* Daily Trend Visualization */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-emerald-700" />
                  <span>Daily Registration & Referral Trend</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing up to the most recent 30 active days in the selected filter window
                </p>
              </div>
              <div className="flex items-center gap-5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                  Patients Registered
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
                  Referrals Created
                </span>
              </div>
            </div>

            {data.dailyTrend.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No time-series activity recorded for the selected filters.
              </div>
            ) : (
              <div>
                <div className="h-56 flex items-end gap-1.5 pt-4 pb-2 border-b border-slate-200 overflow-x-auto">
                  {data.dailyTrend.map((day, idx) => {
                    const pHeight = Math.max(4, Math.round((day.patients / trendMax) * 180));
                    const rHeight = Math.max(4, Math.round((day.referrals / trendMax) * 180));
                    const isHovered = hoveredDayIndex === idx;
                    return (
                      <div
                        key={day.date}
                        onMouseEnter={() => setHoveredDayIndex(idx)}
                        onMouseLeave={() => setHoveredDayIndex(null)}
                        className={`flex-1 min-w-[18px] flex flex-col items-center justify-end h-full px-0.5 rounded-t transition-colors cursor-default ${
                          isHovered ? 'bg-slate-100/80' : ''
                        }`}
                      >
                        <div className="w-full flex items-end justify-center gap-0.5">
                          <div
                            style={{ height: `${pHeight}px` }}
                            className="w-2.5 bg-emerald-600 rounded-t-xs transition-all"
                            title={`${day.date}: ${day.patients} patients`}
                          />
                          <div
                            style={{ height: `${rHeight}px` }}
                            className="w-2.5 bg-blue-600 rounded-t-xs transition-all"
                            title={`${day.date}: ${day.referrals} referrals`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                  <span>
                    {data.dailyTrend[0]?.date} to {data.dailyTrend[data.dailyTrend.length - 1]?.date}
                  </span>
                  {hoveredDayIndex !== null && data.dailyTrend[hoveredDayIndex] ? (
                    <span className="font-semibold text-slate-800">
                      {data.dailyTrend[hoveredDayIndex].date} ·{' '}
                      {data.dailyTrend[hoveredDayIndex].patients} patients ·{' '}
                      {data.dailyTrend[hoveredDayIndex].referrals} referrals (
                      {data.dailyTrend[hoveredDayIndex].completed} completed)
                    </span>
                  ) : (
                    <span>Hover any day bar to inspect daily volume</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 2-Column Middle Grid: Hospital Funnel & Top Diagnoses */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Hospital Breakdown */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Referrals by Destination Hospital</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Click any hospital to inspect its referral queue</p>
                </div>
              </div>

              {data.byHospital.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">No hospital referrals found.</div>
              ) : (
                <div className="space-y-4">
                  {data.byHospital.map((h) => {
                    const completedPct = h.total > 0 ? (h.completed / h.total) * 100 : 0;
                    const pendingPct = h.total > 0 ? (h.pending / h.total) * 100 : 0;
                    return (
                      <button
                        key={h.hospital}
                        type="button"
                        onClick={() => navigate(`/search?hospital=${encodeURIComponent(h.hospital)}&type=referrals`)}
                        className="w-full text-left group cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-sm mb-1.5">
                          <span className="font-semibold text-slate-900 group-hover:text-emerald-700 inline-flex items-center gap-1.5 transition-colors">
                            {h.hospital}
                            <ArrowUpRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-emerald-700" />
                          </span>
                          <span className="text-xs text-slate-600 tabular-nums">
                            {h.completed} done · {h.pending} pending · {h.completionRate}%
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                          <div
                            style={{ width: `${completedPct}%` }}
                            className="bg-emerald-600 h-full"
                          />
                          <div
                            style={{ width: `${pendingPct}%` }}
                            className="bg-blue-500 h-full"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Top Diagnoses */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Clinical Diagnosis Burden</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Click a diagnosis to open matching clinical records</p>
                </div>
              </div>

              {data.topDiagnoses.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">No clinical records match current filters.</div>
              ) : (
                <div className="space-y-3.5">
                  {data.topDiagnoses.map((d) => {
                    const widthPct = Math.max(4, Math.round((d.count / maxDiagnosisCount) * 100));
                    return (
                      <button
                        key={d.diagnosis}
                        type="button"
                        onClick={() => navigate(`/search?q=${encodeURIComponent(d.diagnosis)}&type=records`)}
                        className="w-full text-left group cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="font-medium text-slate-900 group-hover:text-emerald-700 truncate pr-3 transition-colors">
                            {d.diagnosis}
                          </span>
                          <span className="text-xs text-slate-600 tabular-nums shrink-0">
                            {d.count.toLocaleString()} ({d.sharePercent}%)
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${widthPct}%` }}
                            className="bg-emerald-600 h-full rounded-full"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Bottom 2-Column Grid: Age/Gender Demographics + Village Clusters */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Age & Gender Cohort Analysis */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-1">Age & Gender Demographics</h2>
              <p className="text-xs text-slate-500 mb-5">Cohort distribution across registered patients</p>

              <div className="space-y-4 mb-6">
                {data.ageDistribution.map((age) => {
                  const pct = Math.round((age.total / maxAgeCount) * 100);
                  return (
                    <div key={age.bucket} className="grid grid-cols-12 items-center gap-3 text-xs tabular-nums">
                      <span className="col-span-2 font-semibold text-slate-700">{age.bucket} yrs</span>
                      <div className="col-span-6 h-3 bg-slate-100 rounded-full overflow-hidden">
                        <div style={{ width: `${pct}%` }} className="bg-slate-800 h-full rounded-full" />
                      </div>
                      <span className="col-span-4 text-right text-slate-600">
                        {age.total} ({age.male}M / {age.female}F)
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-slate-200 grid grid-cols-3 gap-4 text-center">
                {data.genderDistribution.map((g) => (
                  <div key={g.gender}>
                    <p className="text-xs text-slate-500">{g.gender}</p>
                    <p className="text-lg font-bold text-slate-900 tabular-nums">{g.count.toLocaleString()}</p>
                    <p className="text-xs text-slate-500 tabular-nums">{g.percent}%</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Village Outreach Table */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-emerald-700" />
                    <span>Top Locality & Village Clusters</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">Ranked by referral demand and registered patients</p>
                </div>
              </div>

              {data.topVillages.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">No locality data available.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">Locality</th>
                        <th className="py-2.5 px-3 text-right">Patients</th>
                        <th className="py-2.5 pl-3 text-right">Referrals</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {data.topVillages.map((v) => (
                        <tr
                          key={v.village}
                          onClick={() => navigate(`/search?q=${encodeURIComponent(v.village)}`)}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 pr-3 font-medium text-slate-900">{v.village}</td>
                          <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                            {v.patientCount.toLocaleString()}
                          </td>
                          <td className="py-2.5 pl-3 text-right font-semibold text-emerald-700 tabular-nums">
                            {v.referralCount.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
