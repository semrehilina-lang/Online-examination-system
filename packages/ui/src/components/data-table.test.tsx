import type { ColumnDef } from '@tanstack/react-table';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button';
import {
  DataTable,
  type DataTableQueryState,
  initialTableState,
  queryLocalRows,
  serializeSort,
} from './data-table';

interface Row extends Record<string, unknown> {
  id: string;
  name: string;
  status: string;
  students: number;
}

const rows: Row[] = Array.from({ length: 30 }, (_, i) => ({
  id: `r${i + 1}`,
  name: `Institution ${String(i + 1).padStart(2, '0')}`,
  status: i % 3 === 0 ? 'SUSPENDED' : 'ACTIVE',
  students: (i + 1) * 10,
}));

const columns: ColumnDef<Row, unknown>[] = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'status', header: 'Status' },
  { accessorKey: 'students', header: 'Students' },
];

function Harness({
  status = 'success',
  onRetry,
  source = rows,
  withBulk = false,
}: {
  status?: 'pending' | 'error' | 'success';
  onRetry?: () => void;
  source?: Row[];
  withBulk?: boolean;
}) {
  const [state, setState] = React.useState<DataTableQueryState>(
    initialTableState({ pageSize: 10 }),
  );
  const result = queryLocalRows(source, state, ['name']);
  return (
    <DataTable<Row>
      label="Institutions"
      columns={columns}
      data={result.data}
      total={result.total}
      state={state}
      onStateChange={setState}
      status={status}
      onRetry={onRetry}
      getRowId={(r) => r.id}
      filters={[
        {
          id: 'status',
          label: 'Status',
          options: [
            { value: 'ACTIVE', label: 'Active' },
            { value: 'SUSPENDED', label: 'Suspended' },
          ],
        },
      ]}
      bulkActions={withBulk ? (ids) => <Button size="sm">Export {ids.length}</Button> : undefined}
      empty={{ title: 'No institutions match', description: 'Change the search or filters.' }}
    />
  );
}

function bodyRows() {
  const table = screen.getByRole('table', { name: 'Institutions' });
  return within(table).getAllByRole('row').slice(1);
}

describe('DataTable', () => {
  it('paginates and reports the visible range', async () => {
    render(<Harness />);
    expect(bodyRows()).toHaveLength(10);
    expect(screen.getByText('Showing 1–10 of 30')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Showing 11–20 of 30')).toBeInTheDocument();
    expect(screen.getByText('Institution 11')).toBeInTheDocument();
  });

  it('sorts by a column and exposes aria-sort', async () => {
    render(<Harness />);
    const header = screen.getByRole('columnheader', { name: /Students/ });
    expect(header).toHaveAttribute('aria-sort', 'none');
    await userEvent.click(within(header).getByRole('button'));
    expect(header).toHaveAttribute('aria-sort', 'ascending');
    await userEvent.click(within(header).getByRole('button'));
    expect(header).toHaveAttribute('aria-sort', 'descending');
    expect(within(bodyRows()[0]!).getByText('300')).toBeInTheDocument();
  });

  it('searches after a short debounce and shows the empty state', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<Harness />);
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'no such school');
    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    expect(screen.getByText('No institutions match')).toBeInTheDocument();
    expect(screen.getByText('Showing 0–0 of 0')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('shows skeletons while loading and an error with retry', async () => {
    const onRetry = vi.fn();
    const { rerender } = render(<Harness status="pending" />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading Institutions');
    rerender(<Harness status="error" onRetry={onRetry} />);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('selects rows and shows bulk actions', async () => {
    render(<Harness withBulk />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }));
    expect(screen.getByRole('region', { name: 'Bulk actions' })).toHaveTextContent('10 selected');
    expect(screen.getByRole('button', { name: 'Export 10' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument();
  });
});

describe('queryLocalRows and serializeSort', () => {
  it('filters, sorts and pages like the API', () => {
    const result = queryLocalRows(
      rows,
      {
        page: 1,
        pageSize: 5,
        q: '',
        sort: [{ id: 'students', desc: true }],
        filters: { status: 'SUSPENDED' },
      },
      ['name'],
    );
    expect(result.total).toBe(10);
    expect(result.data.map((r) => r.students)).toEqual([280, 250, 220, 190, 160]);
  });

  it('serializes sort as the API expects', () => {
    expect(serializeSort([])).toBeUndefined();
    expect(
      serializeSort([
        { id: 'createdAt', desc: true },
        { id: 'title', desc: false },
      ]),
    ).toBe('-createdAt,title');
  });
});
