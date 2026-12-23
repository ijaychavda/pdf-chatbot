"use client";

import type { ReactNode } from "react";
import { ArrowUpDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortKey?: string;
  className?: string;
  headerClassName?: string;
}

interface DataTableProps<T> {
  rows: T[];
  columns: DataTableColumn<T>[];
  keyOf: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  total: number;
  limit: number;
  offset: number;
  onPageChange: (offset: number) => void;
  sort?: string;
  onSortChange?: (sort: string) => void;
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  bulkActions?: ReactNode;
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => ReactNode;
  renderMobileCard?: (row: T) => ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  emptyIcon?: ReactNode;
  skeletonRows?: number;
}

function RowCheckbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      onClick={(event) => event.stopPropagation()}
      className="size-[16px] cursor-pointer rounded-[5px] border-separator-strong accent-[var(--accent)]"
    />
  );
}

export function DataTable<T>({
  rows,
  columns,
  keyOf,
  loading = false,
  error,
  total,
  limit,
  offset,
  onPageChange,
  sort,
  onSortChange,
  selectedIds,
  onSelectionChange,
  bulkActions,
  onRowClick,
  rowActions,
  renderMobileCard,
  emptyTitle = "Nothing here yet",
  emptyDescription,
  emptyAction,
  emptyIcon,
  skeletonRows = 6,
}: DataTableProps<T>) {
  const selectable = Boolean(selectedIds && onSelectionChange);
  const selected = selectedIds ?? new Set<string>();
  const pageKeys = rows.map(keyOf);
  const allPageSelected = pageKeys.length > 0 && pageKeys.every((key) => selected.has(key));
  const someSelected = pageKeys.some((key) => selected.has(key));

  const toggleAll = (checked: boolean) => {
    if (!onSelectionChange) return;
    const next = new Set(selected);
    for (const key of pageKeys) {
      if (checked) next.add(key);
      else next.delete(key);
    }
    onSelectionChange(next);
  };

  const toggleRow = (key: string, checked: boolean) => {
    if (!onSelectionChange) return;
    const next = new Set(selected);
    if (checked) next.add(key);
    else next.delete(key);
    onSelectionChange(next);
  };

  const clearSelection = () => onSelectionChange?.(new Set());

  const start = total === 0 ? 0 : offset + 1;
  const end = Math.min(offset + limit, total);
  const hasPrev = offset > 0;
  const hasNext = offset + limit < total;
  const columnCount = columns.length + (selectable ? 1 : 0) + (rowActions ? 1 : 0);

  return (
    <div className="space-y-3">
      {error ? <InlineError message={error} /> : null}

      {loading ? (
        <div className="overflow-hidden rounded-[20px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]">
          <div className="space-y-3">
            {Array.from({ length: skeletonRows }).map((_, index) => (
              <div key={index} className="flex items-center gap-3">
                {selectable ? <Skeleton className="size-4 rounded-[5px]" /> : null}
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="hidden h-4 w-28 sm:block" />
                <Skeleton className="hidden h-4 w-20 md:block" />
              </div>
            ))}
          </div>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06]">
          <EmptyState
            title={emptyTitle}
            description={emptyDescription}
            action={emptyAction}
            icon={emptyIcon}
          />
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-[20px] bg-surface shadow-card dark:border dark:border-white/[0.06] lg:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-secondary/70">
                    {selectable ? (
                      <th className="w-10 px-4 py-2.5">
                        <span className="relative inline-flex">
                          <RowCheckbox
                            checked={allPageSelected}
                            onChange={toggleAll}
                            label="Select all rows on this page"
                          />
                          {!allPageSelected && someSelected ? (
                            <span className="pointer-events-none absolute inset-0 m-auto h-0.5 w-2.5 rounded bg-accent" />
                          ) : null}
                        </span>
                      </th>
                    ) : null}
                    {columns.map((column) => (
                      <th
                        key={column.key}
                        scope="col"
                        className={cn(
                          "whitespace-nowrap px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint",
                          column.headerClassName,
                        )}
                      >
                        {column.sortKey && onSortChange ? (
                          <button
                            type="button"
                            onClick={() => onSortChange(column.sortKey!)}
                            className={cn(
                              "press inline-flex items-center gap-1.5 rounded-[6px] uppercase tracking-[0.05em] transition-colors hover:text-primary",
                              sort === column.sortKey ? "text-accent" : "text-faint",
                            )}
                          >
                            {column.header}
                            <ArrowUpDown className="size-3" aria-hidden />
                          </button>
                        ) : (
                          column.header
                        )}
                      </th>
                    ))}
                    {rowActions ? (
                      <th className="w-12 px-4 py-2.5 text-right text-[11.5px] font-semibold uppercase tracking-[0.05em] text-faint">
                        <span className="sr-only">Actions</span>
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const key = keyOf(row);
                    const isSelected = selected.has(key);
                    return (
                      <tr
                        key={key}
                        onClick={onRowClick ? () => onRowClick(row) : undefined}
                        className={cn(
                          "border-t border-separator transition-colors",
                          isSelected ? "bg-accent-soft/40" : "hover:bg-secondary/60",
                          onRowClick && "cursor-pointer",
                        )}
                      >
                        {selectable ? (
                          <td className="w-10 px-4 py-3">
                            <RowCheckbox
                              checked={isSelected}
                              onChange={(checked) => toggleRow(key, checked)}
                              label={`Select row ${key}`}
                            />
                          </td>
                        ) : null}
                        {columns.map((column) => (
                          <td key={column.key} className={cn("px-4 py-3 align-middle text-[13.5px]", column.className)}>
                            {column.cell(row)}
                          </td>
                        ))}
                        {rowActions ? (
                          <td className="px-4 py-3 text-right" onClick={(event) => event.stopPropagation()}>
                            {rowActions(row)}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {total > 0 ? (
              <div className="flex items-center justify-between gap-3 border-t border-separator px-4 py-3">
                <p className="text-[12.5px] tabular text-muted">
                  Showing <span className="font-semibold text-primary">{start}</span>–
                  <span className="font-semibold text-primary">{end}</span> of{" "}
                  <span className="font-semibold text-primary">{total}</span>
                </p>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!hasPrev}
                    onClick={() => onPageChange(Math.max(0, offset - limit))}
                    leftIcon={<ChevronLeft className="size-4" />}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!hasNext}
                    onClick={() => onPageChange(offset + limit)}
                    rightIcon={<ChevronRight className="size-4" />}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </div>

          {/* Mobile cards */}
          <div className="space-y-2.5 lg:hidden">
            {renderMobileCard
              ? rows.map((row) => (
                  <div key={keyOf(row)} onClick={onRowClick ? () => onRowClick(row) : undefined}>
                    {renderMobileCard(row)}
                  </div>
                ))
              : rows.map((row) => (
                  <div
                    key={keyOf(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(
                      "rounded-[18px] bg-surface p-4 shadow-card dark:border dark:border-white/[0.06]",
                      selected.has(keyOf(row)) && "ring-1 ring-accent/50",
                      onRowClick && "cursor-pointer",
                    )}
                  >
                    <div className="space-y-1.5">
                      {columns.map((column) => (
                        <div key={column.key} className="flex items-start justify-between gap-3 text-[13px]">
                          <span className="shrink-0 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-faint">
                            {column.header}
                          </span>
                          <span className="min-w-0 text-right text-primary">{column.cell(row)}</span>
                        </div>
                      ))}
                    </div>
                    {rowActions ? (
                      <div className="mt-3 flex justify-end" onClick={(event) => event.stopPropagation()}>
                        {rowActions(row)}
                      </div>
                    ) : null}
                  </div>
                ))}
            {total > 0 ? (
              <div className="flex items-center justify-between gap-2 px-1 pt-1">
                <p className="text-[12.5px] tabular text-muted">
                  {start}–{end} of {total}
                </p>
                <div className="flex gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!hasPrev}
                    onClick={() => onPageChange(Math.max(0, offset - limit))}
                  >
                    Prev
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!hasNext}
                    onClick={() => onPageChange(offset + limit)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </>
      )}

      {selectable && selected.size > 0 ? (
        <div className="sticky bottom-4 z-20 flex flex-wrap items-center gap-2 rounded-[18px] border border-separator bg-surface/95 px-3 py-2.5 shadow-float backdrop-blur-xl dark:border-white/10">
          <span className="px-1 text-[13px] font-semibold text-primary">
            {selected.size} selected
          </span>
          <div className="min-w-0 flex-1" />
          <div className="flex flex-wrap items-center gap-2">{bulkActions}</div>
          <Button
            variant="ghost"
            size="sm"
            onClick={clearSelection}
            leftIcon={<X className="size-3.5" />}
          >
            Clear
          </Button>
        </div>
      ) : null}
    </div>
  );
}
