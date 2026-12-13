import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ImportPage from '../../pages/import/ImportPage';
import { needsUnitOptions } from '../../pages/import/unitOptions';
import * as useImportHook from '../../hooks/useImport';
import type { ImportColumnMapping } from '../../hooks/useImport';

const preview = vi.fn();

type MappingInput = Pick<ImportColumnMapping, 'sourceColumn' | 'targetField'> & Partial<ImportColumnMapping>;
const m = (input: MappingInput): ImportColumnMapping => ({ durationFormat: 'auto', totalTimePolicy: 'calculated', ...input });

function mockUpload(columns: string[], suggested: MappingInput[]) {
  const suggestedMappings = suggested.map(m);
  vi.spyOn(useImportHook, 'useUploadImport').mockReturnValue({ mutateAsync: vi.fn().mockResolvedValue({
    uploadToken: 'tok', format: 'CSV', columns, previewRows: [], totalRows: 1, suggestedMappings,
  }), isPending: false } as never);
}

async function renderMapping() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BrowserRouter><ImportPage /></BrowserRouter>
    </QueryClientProvider>
  );
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(['x'], 'log.csv', { type: 'text/csv' })] } });
  await screen.findByText('Column Mapping');
}

const disclosure = () => screen.getByRole('button', { name: 'Units, dates and totals' });

describe('ImportPage units, dates and totals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(useImportHook, 'usePreviewImport').mockReturnValue({ mutateAsync: preview, isPending: false } as never);
    vi.spyOn(useImportHook, 'useConfirmImport').mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.spyOn(useImportHook, 'useImportTemplates').mockReturnValue({ data: [], isLoading: false, isError: false } as never);
    vi.spyOn(useImportHook, 'useImportHistory').mockReturnValue({ data: undefined, isLoading: false, isError: false } as never);
  });

  it('G1: an existing file shows only the column mapping, with the options folded', async () => {
    mockUpload(['Date', 'Total'], [
      { sourceColumn: 'Date', targetField: 'date', dateFormat: '2006-01-02' },
      { sourceColumn: 'Total', targetField: 'totalTime', durationFormat: 'decimal' },
    ]);
    await renderMapping();
    expect(disclosure()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/choose units for duration columns/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /use decimal hours/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Duration units for Total')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Date format for Date')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Conflicting total policy for Total')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Map Total').parentElement).not.toHaveClass('flex-wrap');
    fireEvent.click(disclosure());
    expect(disclosure()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Duration units for Total')).toHaveValue('decimal_hours');
    expect(screen.getByText(/choose units for duration columns/i)).toHaveClass('dark:text-slate-400');
  });

  it('opens on its own when a suggested mapping uses a Hobbs field', async () => {
    mockUpload(['Hobbs Out', 'Total'], [
      { sourceColumn: 'Hobbs Out', targetField: 'hobbsStart' },
      { sourceColumn: 'Total', targetField: 'totalTime' },
    ]);
    await renderMapping();
    expect(disclosure()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Conflicting total policy for Total')).toBeInTheDocument();
  });

  it('opens on its own when the pilot maps a column to an entered credit', async () => {
    mockUpload(['PIC'], []);
    await renderMapping();
    expect(disclosure()).toHaveAttribute('aria-expanded', 'false');
    fireEvent.change(screen.getByLabelText('Map PIC'), { target: { value: 'picTime' } });
    expect(disclosure()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Duration units for PIC')).toHaveValue('auto');
    expect(screen.getByRole('option', { name: 'Automatic units' })).toBeInTheDocument();
    expect(screen.queryByText(/legacy/i)).not.toBeInTheDocument();
  });

  it('labels every date format, maps a suggested Go layout and explains the fallback', async () => {
    mockUpload(['Datum'], [{ sourceColumn: 'Datum', targetField: 'date', dateFormat: '02/01/2006' }]);
    await renderMapping();
    fireEvent.click(disclosure());
    const select = screen.getByLabelText('Date format for Datum') as HTMLSelectElement;
    expect(select).toHaveValue('02/01/2006');
    const labels = Array.from(select.options).map((o) => o.textContent);
    expect(labels).toEqual(['Detect date format', 'DD.MM.YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY', 'MM/DD/YY', 'YYYY-MM-DD']);
    expect(labels.join(' ')).not.toMatch(/2006/);
    expect(select).toHaveAccessibleDescription("Rows that don't match this format fall back to automatic detection.");
    fireEvent.change(select, { target: { value: '02.01.2006' } });
    expect(select).toHaveValue('02.01.2006');
  });

  it('allows total time on one column only', async () => {
    mockUpload(['Total', 'Block'], [
      { sourceColumn: 'Total', targetField: 'totalTime' },
      { sourceColumn: 'Block', targetField: 'ignore' },
    ]);
    await renderMapping();
    const validate = screen.getByRole('button', { name: /validate.*preview/i });
    expect(validate).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Map Block'), { target: { value: 'totalTime' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Total time can be mapped to one column only. Choose one of: Total, Block.');
    expect(screen.getByLabelText('Map Block')).toHaveAttribute('aria-invalid', 'true');
    expect(validate).toBeDisabled();
    fireEvent.click(validate);
    expect(preview).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Map Total'), { target: { value: 'ignore' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(validate);
    await waitFor(() => expect(preview).toHaveBeenCalledOnce());
  });
});

describe('needsUnitOptions', () => {
  const base = m({ sourceColumn: 'A', targetField: 'totalTime' });
  it('ignores suggested values and flags changed ones', () => {
    expect(needsUnitOptions([{ ...base, durationUnit: 'auto', totalTimePolicy: 'calculated' }], [])).toBe(false);
    expect(needsUnitOptions([{ ...base, dateFormat: '2006-01-02' }], [{ ...base, dateFormat: '2006-01-02' }])).toBe(false);
    expect(needsUnitOptions([{ ...base, dateFormat: '1/2/06' }], [{ ...base, dateFormat: '2006-01-02' }])).toBe(true);
    expect(needsUnitOptions([{ ...base, durationUnit: 'minutes' }], [])).toBe(true);
    expect(needsUnitOptions([{ ...base, totalTimePolicy: 'review' }], [])).toBe(true);
    for (const field of ['flightTimeMethod', 'hobbsStart', 'hobbsEnd', 'manualTotalTime', 'picTime', 'dualTime', 'picTimeOverride', 'dualTimeOverride'] as const) {
      expect(needsUnitOptions([m({ sourceColumn: 'A', targetField: field })], [])).toBe(true);
    }
  });
});
