"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Download, Search, X } from "lucide-react";
import { cn } from "@/lib/format";
import { Button } from "@/components/ui/button";

export interface FilterChipOption {
  value: string;
  label: string;
}

export interface FilterGroup {
  key: string;
  label: string;
  value: string;
  options: FilterChipOption[];
  onChange: (value: string) => void;
}

interface FilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  filters?: FilterGroup[];
  dateRange?: {
    from: string;
    to: string;
    onChange: (from: string, to: string) => void;
  };
  onExport?: () => void | Promise<void>;
  exportLabel?: string;
  exporting?: boolean;
  actions?: ReactNode;
  className?: string;
}

export function FilterBar({
  search,
  onSearchChange,
  searchPlaceholder = "Search…",
  filters = [],
  dateRange,
  onExport,
  exportLabel = "Export CSV",
  exporting = false,
  actions,
  className,
}: FilterBarProps) {
  const [localSearch, setLocalSearch] = useState(search);

  useEffect(() => {
    setLocalSearch(search);
  }, [search]);

  useEffect(() => {
    if (localSearch === search) return;
    const timer = window.setTimeout(() => onSearchChange(localSearch), 300);
    return () => window.clearTimeout(timer);
  }, [localSearch, search, onSearchChange]);

  return (
    <div
      className={cn(
        "rounded-[18px] bg-surface p-3 shadow-card dark:border dark:border-white/[0.06] sm:p-3.5",
        className,
      )}
    >
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-[16px] -translate-y-1/2 text-faint"
            aria-hidden
          />
          <input
            type="search"
            value={localSearch}
            onChange={(event) => setLocalSearch(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="input-base h-9 rounded-[11px] py-0 pl-9 pr-8 text-[13.5px]"
          />
          {localSearch ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setLocalSearch("");
                onSearchChange("");
              }}
              className="press absolute right-2.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-faint hover:bg-fill hover:text-primary"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dateRange ? (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                aria-label="From date"
                value={dateRange.from}
                onChange={(event) => dateRange.onChange(event.target.value, dateRange.to)}
                className="h-8 rounded-[10px] border border-separator bg-secondary px-2 text-[12.5px] text-primary"
              />
              <span className="text-[12px] text-faint">–</span>
              <input
                type="date"
                aria-label="To date"
                value={dateRange.to}
                onChange={(event) => dateRange.onChange(dateRange.from, event.target.value)}
                className="h-8 rounded-[10px] border border-separator bg-secondary px-2 text-[12.5px] text-primary"
              />
            </div>
          ) : null}
          {actions}
          {onExport ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void onExport()}
              loading={exporting}
              leftIcon={!exporting ? <Download className="size-3.5" /> : undefined}
            >
              {exportLabel}
            </Button>
          ) : null}
        </div>
      </div>

      {filters.length > 0 ? (
        <div className="mt-2.5 flex flex-col gap-2 border-t border-separator pt-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5">
          {filters.map((group) => (
            <div key={group.key} className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint">
                {group.label}
              </span>
              <div className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto">
                {group.options.map((option) => {
                  const active = option.value === group.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => group.onChange(option.value)}
                      className={cn(
                        "press h-7 shrink-0 whitespace-nowrap rounded-full px-2.5 text-[12px] font-semibold transition-colors",
                        active ? "bg-accent text-on-accent" : "bg-fill text-muted hover:bg-fill-strong hover:text-primary",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
