'use client';

import * as React from 'react';
import { flexRender, type RowData } from '@tanstack/react-table';
import {
  getCoreRowModel,
  getSortedRowModel,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy';
import { ArrowUpDown } from 'lucide-react';
import { cn } from '../lib/cn.js';
import { SkeletonTableRow } from './skeleton.js';

export type DataTableColumn<TData extends RowData> = LegacyColumnDef<TData, unknown>;

interface DataTableProps<TData extends RowData> {
  columns: DataTableColumn<TData>[];
  data: TData[];
  variant?: 'framed' | 'flush';
  loading?: boolean;
  loadingRows?: number;
  emptyMessage?: string;
  onRowClick?: (row: TData) => void;
  isRowSelected?: (row: TData) => boolean;
  className?: string;
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  variant = 'framed',
  loading = false,
  loadingRows = 4,
  emptyMessage = 'No records found',
  onRowClick,
  isRowSelected,
  className,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = React.useState<Array<{ id: string; desc: boolean }>>([]);

  const table = useLegacyTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div
      className={cn(
        variant === 'framed'
          ? 'overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]'
          : 'overflow-hidden border-y border-[var(--border-hairline)] bg-transparent',
        className,
      )}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr
                key={headerGroup.id}
                className={cn(
                  'border-b border-[var(--border-hairline)]',
                  variant === 'framed' ? 'bg-[var(--bg-subtle)]/60' : 'bg-[var(--bg-subtle)]/40',
                )}
              >
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  return (
                    <th
                      key={header.id}
                      className="h-9 whitespace-nowrap px-4 text-xs font-medium text-[var(--text-secondary)]"
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1.5 rounded-[4px] text-left hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown
                            className="h-3.5 w-3.5 text-[var(--text-muted)]"
                            strokeWidth={1.5}
                          />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {loading ? (
              Array.from({ length: loadingRows }).map((_, idx) => (
                <SkeletonTableRow key={idx} columns={columns.length} />
              ))
            ) : table.getRowModel().rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-sm text-[var(--text-muted)]"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => {
                const selected = isRowSelected ? isRowSelected(row.original) : false;
                return (
                  <tr
                    key={row.id}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    className={cn(
                      'h-11 transition-colors duration-150',
                      onRowClick && 'cursor-pointer',
                      selected ? 'bg-[var(--accent-subtle)]/70' : 'hover:bg-[var(--bg-subtle)]/40',
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-2.5 text-[var(--text-primary)]">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
