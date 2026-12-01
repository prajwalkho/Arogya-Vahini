import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  Search,
  X,
  User,
  Hospital,
  FileText,
  SlidersHorizontal,
  ArrowUpRight,
  Clock,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';
import { format } from 'date-fns';
import { api } from '../api';
import {
  SearchEntityType,
  SearchResponse,
  SearchResultItem,
  SearchSortOption,
  SearchSuggestion,
} from '../types';
import { HighlightText } from '../components/HighlightText';

const RECENT_SEARCHES_KEY = 'arogya_recent_searches';
const SAMPLE_QUERIES = [
  'Diabetes',
  'District General',
  'Anemia',
  'Village 5',
  'Bronchitis',
  'Sukanya',
];

const PAGE_SIZE = 25;

export const SearchPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const urlQ = searchParams.get('q') || '';
  const urlType = (searchParams.get('type') as SearchEntityType) || 'all';
  const urlStatus = (searchParams.get('status') as 'all' | 'pending' | 'completed') || 'all';
  const urlGender = (searchParams.get('gender') as 'all' | 'Male' | 'Female' | 'Other') || 'all';
  const urlHospital = searchParams.get('hospital') || '';
  const urlAgeMin = searchParams.get('ageMin') || '';
  const urlAgeMax = searchParams.get('ageMax') || '';
  const urlSort = (searchParams.get('sort') as SearchSortOption) || 'relevance';

  const [inputValue, setInputValue] = useState(urlQ);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_SEARCHES_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInputValue(urlQ);
  }, [urlQ]);

  const saveRecentSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const updateUrlParams = useCallback(
    (updates: Record<string, string | undefined>) => {
      const next = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(updates)) {
        if (!value || value === 'all' || (key === 'sort' && value === 'relevance')) {
          next.delete(key);
        } else {
          next.set(key, value);
        }
      }
      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  // Execute search when URL params change
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    api
      .search({
        q: urlQ,
        type: urlType,
        status: urlStatus,
        gender: urlGender,
        hospital: urlHospital,
        ageMin: urlAgeMin ? Number(urlAgeMin) : undefined,
        ageMax: urlAgeMax ? Number(urlAgeMax) : undefined,
        sort: urlSort,
        limit: PAGE_SIZE,
        offset: 0,
      })
      .then((data) => {
        if (!active) return;
        setResponse(data);
        setResults(data.results);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to execute search.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [urlQ, urlType, urlStatus, urlGender, urlHospital, urlAgeMin, urlAgeMax, urlSort]);

  // Live typeahead suggestions when typing in input
  useEffect(() => {
    if (!showSuggestions) return;
    const timer = setTimeout(async () => {
      try {
        const items = await api.suggest(inputValue);
        setSuggestions(items);
      } catch {
        // ignore suggestion failures
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [inputValue, showSuggestions]);

  // Close suggestions dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    if (inputValue.trim()) saveRecentSearch(inputValue.trim());
    updateUrlParams({ q: inputValue.trim() || undefined });
  };

  const handleLoadMore = async () => {
    if (!response || results.length >= response.total || loadingMore) return;
    setLoadingMore(true);
    try {
      const nextPage = await api.search({
        q: urlQ,
        type: urlType,
        status: urlStatus,
        gender: urlGender,
        hospital: urlHospital,
        ageMin: urlAgeMin ? Number(urlAgeMin) : undefined,
        ageMax: urlAgeMax ? Number(urlAgeMax) : undefined,
        sort: urlSort,
        limit: PAGE_SIZE,
        offset: results.length,
      });
      setResults((prev) => [...prev, ...nextPage.results]);
    } catch {
      // keep existing results
    } finally {
      setLoadingMore(false);
    }
  };

  const resetAllFilters = () => {
    setInputValue('');
    setSearchParams(new URLSearchParams());
  };

  const hasActiveFilters = Boolean(
    urlQ || urlType !== 'all' || urlStatus !== 'all' || urlGender !== 'all' || urlHospital || urlAgeMin || urlAgeMax
  );

  const getResultLink = (item: SearchResultItem) => {
    if (item.entityType === 'referral' && item.meta.token) {
      return `/referrals/${item.meta.token}`;
    }
    return `/patients/${item.patient_id}`;
  };

  const renderEntityIcon = (type: SearchResultItem['entityType']) => {
    if (type === 'patient') return <User className="h-4 w-4 text-emerald-700" />;
    if (type === 'referral') return <Hospital className="h-4 w-4 text-blue-700" />;
    return <FileText className="h-4 w-4 text-amber-700" />;
  };

  const renderEntityLabel = (type: SearchResultItem['entityType']) => {
    if (type === 'patient') return 'Patient';
    if (type === 'referral') return 'Referral';
    return 'Clinical Record';
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Search Header & Main Input */}
      <div className="mb-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Health Vault Search Engine
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Search across patient registries, specialist referrals, QR tokens, diagnoses, and prescriptions.
            </p>
          </div>
          {response && (
            <div className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
              {response.total.toLocaleString()} {response.total === 1 ? 'result' : 'results'} in {response.queryTimeMs} ms
            </div>
          )}
        </div>

        <div ref={searchContainerRef} className="relative">
          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-5 w-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={inputValue}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Search by patient name, phone, village, referral token, hospital, or diagnosis..."
                aria-label="Search health vault"
                className="w-full pl-11 pr-10 py-3.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
              {inputValue && (
                <button
                  type="button"
                  onClick={() => {
                    setInputValue('');
                    updateUrlParams({ q: undefined });
                  }}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-md"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="px-6 py-3.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Search Vault
            </button>
          </form>

          {/* Instant Typeahead Suggestions */}
          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-2 bg-white border border-slate-200 rounded-xl shadow-lg z-40 overflow-hidden divide-y divide-slate-100">
              <div className="px-4 py-2 text-xs font-medium text-slate-500 bg-slate-50">
                {inputValue.trim() ? 'Instant Suggestions' : 'Popular Referral Destinations'}
              </div>
              {suggestions.map((s) => (
                <button
                  key={`${s.entityType}-${s.id}`}
                  type="button"
                  onClick={() => {
                    setShowSuggestions(false);
                    navigate(s.href);
                  }}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-4 text-left hover:bg-emerald-50/60 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      <HighlightText text={s.label} query={inputValue} />
                    </p>
                    <p className="text-xs text-slate-500 truncate tabular-nums">{s.sublabel}</p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quick Query Examples & Recent Searches */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
          <span className="font-medium text-slate-600">Try:</span>
          {SAMPLE_QUERIES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setInputValue(sample);
                saveRecentSearch(sample);
                updateUrlParams({ q: sample });
              }}
              className="text-emerald-700 hover:text-emerald-900 hover:underline cursor-pointer"
            >
              {sample}
            </button>
          ))}
          {recentSearches.length > 0 && (
            <>
              <span className="text-slate-300" aria-hidden="true">|</span>
              <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                <Clock className="h-3.5 w-3.5" />
                Recent:
              </span>
              {recentSearches.slice(0, 4).map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setInputValue(term);
                    updateUrlParams({ q: term });
                  }}
                  className="text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                >
                  {term}
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Scope Segmented Tabs & Sort Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 mb-6 border-b border-slate-200">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              { key: 'all', label: 'All Records', count: response?.counts.all },
              { key: 'patients', label: 'Patients', count: response?.counts.patients },
              { key: 'referrals', label: 'Referrals', count: response?.counts.referrals },
              { key: 'records', label: 'Clinical Vault', count: response?.counts.records },
            ] as const
          ).map((tab) => {
            const active = urlType === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => updateUrlParams({ type: tab.key })}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
                {tab.count !== undefined ? ` (${tab.count.toLocaleString()})` : ''}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowMobileFilters((v) => !v)}
            className="lg:hidden inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filters</span>
          </button>

          <label className="flex items-center gap-2 text-xs text-slate-600">
            <span className="whitespace-nowrap">Sort by</span>
            <select
              value={urlSort}
              onChange={(e) => updateUrlParams({ sort: e.target.value })}
              className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-900 outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="relevance">Best Match</option>
              <option value="newest">Most Recent</option>
              <option value="name">Alphabetical (A–Z)</option>
            </select>
          </label>
        </div>
      </div>

      {/* Main Content Grid: Faceted Filters + Ranked Results */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
        {/* Faceted Filters Sidebar */}
        <aside
          className={`lg:col-span-1 bg-white border border-slate-200 rounded-xl p-5 space-y-5 ${
            showMobileFilters ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-slate-500" />
              <span>Filter Results</span>
            </h2>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs font-medium text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>

          {/* Referral Status Filter */}
          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">Referral Status</p>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'pending', 'completed'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => updateUrlParams({ status })}
                  className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                    urlStatus === status
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {/* Target Hospital Filter */}
          <div>
            <label htmlFor="hospital-filter" className="block text-xs font-semibold text-slate-700 mb-2">
              Referral Hospital
            </label>
            <select
              id="hospital-filter"
              value={urlHospital}
              onChange={(e) => updateUrlParams({ hospital: e.target.value || undefined })}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="">All Hospitals</option>
              {response?.facets.hospitals.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>

          {/* Patient Gender Filter */}
          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">Patient Gender</p>
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'Male', 'Female', 'Other'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => updateUrlParams({ gender: g })}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    urlGender === g
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {g === 'all' ? 'All' : g}
                </button>
              ))}
            </div>
          </div>

          {/* Age Range Filter */}
          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">Patient Age Range</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                max={120}
                placeholder="Min yrs"
                value={urlAgeMin}
                onChange={(e) => updateUrlParams({ ageMin: e.target.value || undefined })}
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 tabular-nums outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <input
                type="number"
                min={0}
                max={120}
                placeholder="Max yrs"
                value={urlAgeMax}
                onChange={(e) => updateUrlParams({ ageMax: e.target.value || undefined })}
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 tabular-nums outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        </aside>

        {/* Results Feed */}
        <section className="lg:col-span-3 space-y-3">
          {error ? (
            <div className="bg-white border border-red-200 rounded-xl p-8 text-center">
              <AlertCircle className="h-8 w-8 text-red-600 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-900 mb-1">Search failed</p>
              <p className="text-xs text-slate-600 mb-4">{error}</p>
              <button
                type="button"
                onClick={() => updateUrlParams({})}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg"
              >
                Retry Search
              </button>
            </div>
          ) : loading ? (
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
                  <div className="h-3.5 w-28 bg-slate-200 rounded mb-3" />
                  <div className="h-5 w-64 bg-slate-200 rounded mb-2" />
                  <div className="h-3.5 w-full max-w-md bg-slate-100 rounded" />
                </div>
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <Search className="h-8 w-8 text-slate-400 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-slate-900 mb-1">No matching vault records</h3>
              <p className="text-sm text-slate-600 max-w-md mx-auto mb-5">
                {urlQ
                  ? `No patients, referrals, or clinical records matched "${urlQ}" with your current filters.`
                  : 'Adjust your active filters or enter a search term to explore the health vault.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Clear All Filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {results.map((item) => (
                  <Link
                    key={`${item.entityType}-${item.id}`}
                    to={getResultLink(item)}
                    className="block p-5 hover:bg-slate-50/80 transition-colors group"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        {/* Quiet unboxed metadata line */}
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5 tabular-nums">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                            {renderEntityIcon(item.entityType)}
                            {renderEntityLabel(item.entityType)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{format(new Date(item.created_at), 'MMM d, yyyy')}</span>
                          {item.meta.status && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-semibold capitalize ${
                                  item.meta.status === 'completed' ? 'text-emerald-700' : 'text-blue-700'
                                }`}
                              >
                                {item.meta.status}
                              </span>
                            </>
                          )}
                          {item.matchedFields.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-500">
                                Matched in {item.matchedFields.join(', ')}
                              </span>
                            </>
                          )}
                        </div>

                        <h3 className="text-base font-semibold text-slate-900 group-hover:text-emerald-800 transition-colors truncate">
                          <HighlightText text={item.title} query={urlQ} />
                        </h3>

                        <p className="text-sm text-slate-600 mt-0.5 tabular-nums">
                          <HighlightText text={item.subtitle} query={urlQ} />
                        </p>

                        {item.snippet && (
                          <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">
                            <HighlightText text={item.snippet} query={urlQ} />
                          </p>
                        )}
                      </div>

                      <ArrowUpRight className="h-5 w-5 text-slate-300 group-hover:text-emerald-700 shrink-0 mt-1 transition-colors" />
                    </div>
                  </Link>
                ))}
              </div>

              {response && results.length < response.total && (
                <div className="pt-4 flex items-center justify-between">
                  <span className="text-xs text-slate-500 tabular-nums">
                    Showing {results.length.toLocaleString()} of {response.total.toLocaleString()} matches
                  </span>
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-900 text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {loadingMore ? 'Loading...' : `Load More (${Math.min(PAGE_SIZE, response.total - results.length)})`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
