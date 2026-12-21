'use client';

import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  type RowSelectionState,
  type SortingState,
  useReactTable,
  type VisibilityState,
} from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Search,
} from 'lucide-react';
import * as React from 'react';
import { cn } from '../lib/cn';
import { Button } from './button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { EmptyState, ErrorState, LoadingRegion, Skeleton } from './feedback';
import { Checkbox, Input, Select, type SelectOption } from './form-controls';

export interface SortItem {
  id: string;
  desc: boolean;
}

/** Query state of a server-paginated table; maps to `?page&pageSize&sort&q&<filters>` (SYSTEM_ARCHITECTURE.md 12.2). */
export interface DataTableQueryState {
  page: number;
  pageSize: number;
  sort: SortItem[];
  q: string;
  filters: Record<string, string | undefined>;
}

export const initialTableState = (
  overrides: Partial<DataTableQueryState> = {},
): DataTableQueryState => ({
  page: 1,
  pageSize: 25,
  sort: [],
  q: '',
  filters: {},
  ...overrides,
});

/** `[{id:'createdAt',desc:true},{id:'title',desc:false}]` → `-createdAt,title` */
export function serializeSort(sort: SortItem[]): string | undefined {
  if (sort.length === 0) return undefined;
  return sort.map((s) => `${s.desc ? '-' : ''}${s.id}`).join(',');
}

export interface DataTableFilter {
  id: string;
  label: string;
  options: SelectOption[];
}

export interface DataTableProps<T> {
  /** Accessible name of the table, also shown as a visually hidden caption. */
  label: string;
  columns: ColumnDef<T, unknown>[];
  data: T[] | undefined;
  total: number;
  state: DataTableQueryState;
  onStateChange: (state: DataTableQueryState) => void;
  status: 'pending' | 'error' | 'success';
  errorMessage?: string;
  requestId?: string;
  onRetry?: () => void;
  getRowId: (row: T) => string;
  filters?: DataTableFilter[];
  searchPlaceholder?: string;
  /** Rendered when rows are selected. Enables row selection when present. */
  bulkActions?: (selectedIds: string[], clearSelection: () => void) => React.ReactNode;
  empty: { title: string; description: string; action?: React.ReactNode };
  pageSizeOptions?: number[];
  className?: string;
}

const ALL = '__all__';

function columnLabel<T>(column: ColumnDef<T, unknown>, fallback: string): string {
  return typeof column.header === 'string' ? column.header : fallback;
}

export function DataTable<T>({
  label,
  columns,
  data,
  total,
  state,
  onStateChange,
  status,
  errorMessage = 'Please check your connection and try again.',
  requestId,
  onRetry,
  getRowId,
  filters = [],
  searchPlaceholder = 'Search',
  bulkActions,
  empty,
  pageSizeOptions = [10, 25, 50, 100],
  className,
}: DataTableProps<T>) {
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
  const [search, setSearch] = React.useState(state.q);
  const searchId = React.useId();

  // Debounced search: page resets to 1 when the query changes.
  React.useEffect(() => {
    if (search === state.q) return;
    const timer = setTimeout(() => onStateChange({ ...state, q: search, page: 1 }), 300);
    return () => clearTimeout(timer);
  }, [search, state, onStateChange]);

  const selectable = bulkActions !== undefined;
  const allColumns = React.useMemo<ColumnDef<T, unknown>[]>(() => {
    if (!selectable) return columns;
    const selectColumn: ColumnDef<T, unknown> = {
      id: '__select',
      enableSorting: false,
      enableHiding: false,
      header: ({ table }) => (
        <Checkbox
          aria-label="Select all rows on this page"
          checked={
            table.getIsAllPageRowsSelected()
              ? true
              : table.getIsSomePageRowsSelected()
                ? 'indeterminate'
                : false
          }
          onCheckedChange={(v) => table.toggleAllPageRowsSelected(v === true)}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          aria-label={`Select row ${row.index + 1}`}
          checked={row.getIsSelected()}
          onCheckedChange={(v) => row.toggleSelected(v === true)}
        />
      ),
    };
    return [selectColumn, ...columns];
  }, [columns, selectable]);

  const sorting: SortingState = state.sort;
  const table = useReactTable({
    data: data ?? [],
    columns: allColumns,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    enableRowSelection: selectable,
    enableMultiSort: false,
    // Every column sorts ascending on the first click, numbers included.
    sortDescFirst: false,
    state: { sorting, columnVisibility, rowSelection },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater;
      onStateChange({ ...state, sort: next.map((s) => ({ id: s.id, desc: s.desc })), page: 1 });
    },
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
  });

  const selectedIds = Object.keys(rowSelection).filter((k) => rowSelection[k]);
  const clearSelection = () => setRowSelection({});
  const pageCount = Math.max(1, Math.ceil(total / state.pageSize));
  const from = total === 0 ? 0 : (state.page - 1) * state.pageSize + 1;
  const to = Math.min(total, state.page * state.pageSize);
  const visibleColumnCount = table.getVisibleLeafColumns().length;
  const hideable = table.getAllLeafColumns().filter((c) => c.getCanHide());

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative w-full lg:max-w-xs">
          <label htmlFor={searchId} className="sr-only">
            {searchPlaceholder}
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id={searchId}
            type="search"
            value={search}
            placeholder={searchPlaceholder}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        {filters.map((filter) => (
          <div key={filter.id} className="w-full lg:w-48">
            <Select
              aria-label={filter.label}
              value={state.filters[filter.id] ?? ALL}
              onValueChange={(value) =>
                onStateChange({
                  ...state,
                  page: 1,
                  filters: { ...state.filters, [filter.id]: value === ALL ? undefined : value },
                })
              }
              options={[{ value: ALL, label: `${filter.label}: all` }, ...filter.options]}
            />
          </div>
        ))}
        {hideable.length > 0 ? (
          <div className="lg:ml-auto">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary">
                  <Columns3 aria-hidden="true" />
                  Columns
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Show columns</DropdownMenuLabel>
                {hideable.map((column) => (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    checked={column.getIsVisible()}
                    onCheckedChange={(v) => column.toggleVisibility(v === true)}
                    onSelect={(e) => e.preventDefault()}
                  >
                    {columnLabel(column.columnDef, column.id)}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </div>

      {selectable && selectedIds.length > 0 ? (
        <div
          className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface-sunken px-4 py-2 text-sm"
          role="region"
          aria-label="Bulk actions"
        >
          <span className="font-medium">{selectedIds.length} selected</span>
          {bulkActions(selectedIds, clearSelection)}
          <Button variant="ghost" size="sm" onClick={clearSelection}>
            Clear selection
          </Button>
        </div>
      ) : null}

      {status === 'error' ? (
        <ErrorState message={errorMessage} onRetry={onRetry} requestId={requestId} />
      ) : (
        <div className="overflow-x-auto rounded-card border border-border bg-surface">
          <table
            className="w-full border-collapse text-sm"
            aria-busy={status === 'pending' || undefined}
          >
            <caption className="sr-only">{label}</caption>
            <thead className="bg-surface-sunken/60">
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={
                          sorted === 'asc'
                            ? 'ascending'
                            : sorted === 'desc'
                              ? 'descending'
                              : canSort
                                ? 'none'
                                : undefined
                        }
                        className="whitespace-nowrap border-b border-border px-4 py-2.5 text-left font-semibold text-foreground"
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="-mx-1 inline-flex items-center gap-1.5 rounded-[6px] px-1 py-0.5 hover:bg-surface-sunken"
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {sorted === 'asc' ? (
                              <ArrowUp className="size-3.5" aria-hidden="true" />
                            ) : sorted === 'desc' ? (
                              <ArrowDown className="size-3.5" aria-hidden="true" />
                            ) : (
                              <ArrowUpDown
                                className="size-3.5 text-muted-foreground"
                                aria-hidden="true"
                              />
                            )}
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
            <tbody>
              {status === 'pending' ? (
                <tr>
                  <td colSpan={visibleColumnCount} className="p-4">
                    <LoadingRegion label={`Loading ${label}`} className="flex flex-col gap-3">
                      {Array.from({ length: 5 }, (_, i) => (
                        <Skeleton key={i} className="h-6 w-full" />
                      ))}
                    </LoadingRegion>
                  </td>
                </tr>
              ) : table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={visibleColumnCount} className="p-4">
                    <EmptyState
                      className="border-0"
                      title={empty.title}
                      description={empty.description}
                      action={empty.action}
                    />
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    data-state={row.getIsSelected() ? 'selected' : undefined}
                    className="border-b border-border last:border-b-0 hover:bg-surface-sunken/50 data-[state=selected]:bg-surface-sunken"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-2.5 align-middle">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {status !== 'error' ? (
        <div className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground" aria-live="polite">
            {status === 'pending' ? 'Loading…' : `Showing ${from}–${to} of ${total}`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-32">
              <Select
                aria-label="Rows per page"
                value={String(state.pageSize)}
                onValueChange={(v) => onStateChange({ ...state, pageSize: Number(v), page: 1 })}
                options={pageSizeOptions.map((n) => ({ value: String(n), label: `${n} per page` }))}
              />
            </div>
            <span className="text-muted-foreground">
              Page {Math.min(state.page, pageCount)} of {pageCount}
            </span>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Previous page"
              disabled={state.page <= 1 || status === 'pending'}
              onClick={() => onStateChange({ ...state, page: state.page - 1 })}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Next page"
              disabled={state.page >= pageCount || status === 'pending'}
              onClick={() => onStateChange({ ...state, page: state.page + 1 })}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Applies a table query to an in-memory array, the same way the API will on the server.
 * Used by the design-system page and by tests.
 */
export function queryLocalRows<T extends Record<string, unknown>>(
  rows: T[],
  state: DataTableQueryState,
  searchKeys: (keyof T)[],
): { data: T[]; total: number } {
  const q = state.q.trim().toLowerCase();
  let result = rows.filter((row) =>
    q === ''
      ? true
      : searchKeys.some((key) =>
          String(row[key] ?? '')
            .toLowerCase()
            .includes(q),
        ),
  );
  for (const [key, value] of Object.entries(state.filters)) {
    if (value !== undefined) result = result.filter((row) => String(row[key]) === value);
  }
  const [sort] = state.sort;
  if (sort) {
    result = [...result].sort((a, b) => {
      const av = a[sort.id];
      const bv = b[sort.id];
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true });
      return sort.desc ? -cmp : cmp;
    });
  }
  const start = (state.page - 1) * state.pageSize;
  return { data: result.slice(start, start + state.pageSize), total: result.length };
}
