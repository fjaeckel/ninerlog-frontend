import { describe, it, expect, vi, afterEach } from 'vitest';
import { gzipSync } from 'node:zlib';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { apiClient } from '../../api/client';
import { useRestoreJSON } from '../../hooks/useImport';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

const backup = '{"format":"NinerLog JSON Backup","flights":[]}';

describe('useRestoreJSON', () => {
  afterEach(() => vi.restoreAllMocks());

  it('unpacks a cloud backup before sending it', async () => {
    const post = vi.spyOn(apiClient, 'POST').mockResolvedValue({ data: {}, response: new Response() } as never);
    const { result } = renderHook(() => useRestoreJSON(), { wrapper });
    const file = new File([new Uint8Array(gzipSync(backup))], 'backup.json.gz', { type: 'application/gzip' });

    await act(() => result.current.mutateAsync({ file }));

    const options = post.mock.calls[0][1] as unknown as { body: unknown; bodySerializer: () => string };
    expect(options.body).toEqual(JSON.parse(backup));
    expect(options.bodySerializer()).toBe(backup);
  });

  it('rejects a damaged gzip file', async () => {
    const { result } = renderHook(() => useRestoreJSON(), { wrapper });
    const file = new File([new Uint8Array([0x1f, 0x8b, 1, 2, 3])], 'backup.json.gz');
    await expect(act(() => result.current.mutateAsync({ file }))).rejects.toMatchObject({ kind: 'invalid_json' });
  });
});
