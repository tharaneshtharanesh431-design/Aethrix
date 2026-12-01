"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  className?: string;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  searchPlaceholder,
  searchValue,
  onSearchChange,
  filterSlot,
  pageSize = 10,
  emptyState,
  loading = false,
  onRowClick,
}: {
  rows: T[];
  columns: DataTableColumn<T>[];
  rowKey: (row: T) => string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  filterSlot?: React.ReactNode;
  pageSize?: number;
  emptyState?: React.ReactNode;
  loading?: boolean;
  onRowClick?: (row: T) => void;
}) {
  const [sortKey, setSortKey] = React.useState<string | null>(null);
  const [sortDir, setSortDir] = React.useState<"asc" | "desc">("asc");
  const scope = `${rows.length}:${searchValue ?? ""}`;
  const [pageState, setPageState] = React.useState<{ page: number; scope: string }>({
    page: 1,
    scope,
  });

  const sortedRows = React.useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const getter = col.sortValue;
    return [...rows].sort((a, b) => {
      const av = getter(a);
      const bv = getter(b);
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av;
      }
      const sa = String(av).toLowerCase();
      const sb = String(bv).toLowerCase();
      if (sa < sb) return sortDir === "asc" ? -1 : 1;
      if (sa > sb) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
  }, [columns, rows, sortDir, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const effectivePage = pageState.scope === scope ? pageState.page : 1;
  const clampedPage = Math.min(effectivePage, totalPages);
  const pagedRows = sortedRows.slice(
    (clampedPage - 1) * pageSize,
    clampedPage * pageSize
  );

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  return (
    <div className="space-y-3">
      {(onSearchChange || filterSlot) ? (
        <div className="flex flex-wrap items-center gap-2">
          {onSearchChange ? (
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#7e98c4]" />
              <input
                type="search"
                value={searchValue ?? ""}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder ?? "Filter records..."}
                className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] pl-8 pr-3 text-xs text-white placeholder:text-[#5d7399] focus:border-[#00D9FF] focus:outline-none"
              />
            </div>
          ) : null}
          {filterSlot}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#84b3ff]/14 bg-[#07112b]/80 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                {columns.map((col) => (
                  <th key={col.key} className={cn("px-4 py-2.5 font-medium", col.className)}>
                    {col.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                      >
                        <span>{col.header}</span>
                        {sortKey === col.key ? (
                          sortDir === "asc" ? (
                            <ArrowUp className="h-3 w-3 text-[#00D9FF]" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-[#00D9FF]" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-60" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#84b3ff]/10">
              {loading ? (
                Array.from({ length: Math.min(pageSize, 5) }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={columns.length} className="px-4 py-3">
                      <div className="h-4 w-full animate-pulse rounded bg-[#0c1a3d]/70" />
                    </td>
                  </tr>
                ))
              ) : pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-6 text-center text-[#95a6c4]">
                    {emptyState ?? "No matching records found."}
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(
                      "transition",
                      onRowClick
                        ? "hover:bg-[#0b1838]/75 cursor-pointer"
                        : "hover:bg-[#08122b]/55"
                    )}
                  >
                    {columns.map((col) => (
                      <td key={col.key} className={cn("px-4 py-3 align-middle", col.className)}>
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {sortedRows.length > pageSize ? (
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#8ea5ce]">
          <span className="font-mono">
            Showing {(clampedPage - 1) * pageSize + 1}–
            {Math.min(clampedPage * pageSize, sortedRows.length)} of {sortedRows.length}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={clampedPage <= 1}
              onClick={() =>
                setPageState({ page: Math.max(1, clampedPage - 1), scope })
              }
              className="h-7 rounded-lg px-2 text-[11px]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </Button>
            <span className="font-mono text-white">
              {clampedPage}/{totalPages}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={clampedPage >= totalPages}
              onClick={() =>
                setPageState({ page: Math.min(totalPages, clampedPage + 1), scope })
              }
              className="h-7 rounded-lg px-2 text-[11px]"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
