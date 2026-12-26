import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';

interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  searchPlaceholder?: string;
  emptyText?: string;
  title?: string;
  pageSize?: number;
  toolbar?: React.ReactNode;
  recordLabel?: string;
  countTone?: 'green' | 'blue';
}

export function DataTable<TData>({
  columns,
  data,
  searchPlaceholder = 'Search records...',
  emptyText = 'No records found.',
  title,
  pageSize = 10,
  toolbar,
  recordLabel = 'Records',
  countTone = 'green',
}: DataTableProps<TData>) {
  const [globalFilter, setGlobalFilter] = useState('');

  const table = useReactTable({
    data,
    columns,
    state: { globalFilter },
    onGlobalFilterChange: setGlobalFilter,
    initialState: { pagination: { pageSize } },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const filteredCount = table.getFilteredRowModel().rows.length;
  const { pageIndex } = table.getState().pagination;
  const pageCount = Math.max(1, table.getPageCount());
  const start = filteredCount === 0 ? 0 : pageIndex * pageSize + 1;
  const end = Math.min(filteredCount, (pageIndex + 1) * pageSize);

  const visiblePages = Array.from({ length: pageCount }, (_, i) => i).filter(
    (p) => p === 0 || p === pageCount - 1 || Math.abs(p - pageIndex) <= 1
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-[#E2EAE6] bg-white shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF3F0] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          {title && <h3 className="mr-1 text-sm font-bold text-[#0F172A]">{title}</h3>}
          <div className="relative w-64 max-w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={globalFilter}
              onChange={(e) => {
                setGlobalFilter(e.target.value);
                table.setPageIndex(0);
              }}
              placeholder={searchPlaceholder}
              className="w-full rounded-xl border border-[#DCE6E2] bg-[#F8FBFA] py-2 pl-9 pr-3 text-xs text-slate-700 placeholder:text-slate-400 focus:bg-white"
            />
          </div>
          {toolbar}
        </div>
        <span
          className={`rounded-full px-3 py-1 text-[11px] font-bold ${
            countTone === 'blue'
              ? 'bg-[#DBEAFE] text-[#1D4ED8]'
              : 'bg-[#DCFCE7] text-[#15803D]'
          }`}
        >
          {filteredCount} {recordLabel}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-sm">
          <thead className="bg-[#E8F6EE]">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => (
                  <th
                    key={header.id}
                    className="whitespace-nowrap border border-[#B4CABF] px-4 py-3 text-left text-[11px] font-bold tracking-wide text-[#0F2A1F]"
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="bg-white">
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="border border-[#CBD8D2] px-5 py-12 text-center text-sm text-slate-400"
                >
                  {emptyText}
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="transition-colors hover:bg-[#F5FBF8]">
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className="whitespace-nowrap border border-[#CBD8D2] px-4 py-3 text-[12.5px] text-slate-700"
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF3F0] px-5 py-3 text-xs text-slate-500">
        <span>
          Showing {start} – {end} of {filteredCount} {recordLabel.toLowerCase()}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DCE6E2] bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          {visiblePages.map((p, idx) => {
            const prev = visiblePages[idx - 1];
            const showDots = prev !== undefined && p - prev > 1;
            return (
              <div key={p} className="flex items-center gap-1.5">
                {showDots && <span className="px-1 text-slate-400">…</span>}
                <button
                  type="button"
                  onClick={() => table.setPageIndex(p)}
                  className={`flex h-7 min-w-[28px] items-center justify-center rounded-lg px-2 text-xs font-bold transition ${
                    p === pageIndex
                      ? 'bg-[#064E3B] text-white shadow-sm'
                      : 'border border-[#DCE6E2] bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {p + 1}
                </button>
              </div>
            );
          })}
          <button
            type="button"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DCE6E2] bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
            aria-label="Next page"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
