import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, User, Hospital, FileText, ArrowRight, CornerDownLeft } from 'lucide-react';
import { api } from '../api';
import { SearchSuggestion } from '../types';
import { HighlightText } from './HighlightText';

interface CommandSearchProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CommandSearch: React.FC<CommandSearchProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 20);
      setActiveIndex(0);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await api.suggest(query);
        if (!controller.signal.aborted) {
          setSuggestions(data);
          setActiveIndex(0);
        }
      } catch {
        // ignore transient errors
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 140);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  if (!isOpen) return null;

  const goToFullSearch = () => {
    const target = query.trim() ? `/search?q=${encodeURIComponent(query.trim())}` : '/search';
    onClose();
    navigate(target);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, suggestions.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex < suggestions.length && suggestions[activeIndex]) {
        onClose();
        navigate(suggestions[activeIndex].href);
      } else {
        goToFullSearch();
      }
    }
  };

  const renderIcon = (type: SearchSuggestion['entityType']) => {
    switch (type) {
      case 'patient':
        return <User className="h-4 w-4 text-emerald-700" />;
      case 'referral':
        return <Hospital className="h-4 w-4 text-blue-700" />;
      case 'record':
        return <FileText className="h-4 w-4 text-amber-700" />;
      default:
        return <Hospital className="h-4 w-4 text-slate-600" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick Health Vault Search"
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200">
          <Search className="h-5 w-5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search patients, referral tokens, diagnoses, hospitals, or phone..."
            className="flex-1 bg-transparent text-slate-900 placeholder:text-slate-400 text-sm outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              aria-label="Clear query"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 border border-slate-200 rounded-md"
          >
            Esc
          </button>
        </div>

        <div className="max-h-[56vh] overflow-y-auto divide-y divide-slate-100">
          {loading && suggestions.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 text-center">Searching health vault...</div>
          ) : suggestions.length > 0 ? (
            <>
              <div className="px-4 py-2 text-xs font-medium text-slate-500 bg-slate-50/70">
                {query.trim() ? 'Matching Records' : 'Top Referral Hospitals'}
              </div>
              {suggestions.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={`${item.entityType}-${item.id}`}
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate(item.href);
                    }}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`w-full px-4 py-3 flex items-center justify-between gap-4 text-left transition-colors ${
                      isActive ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-slate-100 shrink-0">
                        {renderIcon(item.entityType)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          <HighlightText text={item.label} query={query} />
                        </p>
                        <p className="text-xs text-slate-500 truncate tabular-nums">
                          {item.sublabel}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className={`h-4 w-4 shrink-0 ${isActive ? 'text-emerald-700' : 'text-slate-300'}`} />
                  </button>
                );
              })}
            </>
          ) : (
            <div className="p-6 text-sm text-slate-500 text-center">
              No quick matches for "{query}". Press Enter to run a full search.
            </div>
          )}

          <button
            type="button"
            onClick={goToFullSearch}
            onMouseEnter={() => setActiveIndex(suggestions.length)}
            className={`w-full px-4 py-3 flex items-center justify-between text-sm font-medium transition-colors ${
              activeIndex === suggestions.length
                ? 'bg-emerald-50 text-emerald-900'
                : 'text-emerald-700 hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center gap-2">
              <Search className="h-4 w-4" />
              <span>
                {query.trim()
                  ? `Search all vaults for "${query.trim()}"`
                  : 'Open full Health Vault Search Engine'}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <CornerDownLeft className="h-3.5 w-3.5" />
              Enter
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
