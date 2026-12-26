import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PasskeySection } from '../../components/auth/PasskeySection';
import { useAuthStore } from '../../stores/authStore';
import type { User } from '../../types/api';

const postMock = vi.fn();

vi.mock('../../api/client', () => ({
  apiClient: {
    GET: () => Promise.resolve({ data: [], error: undefined }),
    POST: (...args: unknown[]) => postMock(...args),
  },
}));

vi.mock('@simplewebauthn/browser', () => ({
  browserSupportsWebAuthn: () => true,
  startRegistration: vi.fn().mockResolvedValue({ id: 'attestation' }),
  startAuthentication: vi.fn(),
}));

const OPTIONS_PATH = '/auth/webauthn/register/options';

const renderSection = (twoFactorEnabled = false) => {
  useAuthStore.setState({ user: { twoFactorEnabled } as User });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <PasskeySection />
    </QueryClientProvider>
  );
};

const submit = async (password: string, code?: string) => {
  await userEvent.type(screen.getByLabelText(/current password/i), password);
  if (code) await userEvent.type(screen.getByLabelText(/2FA code/i), code);
  await userEvent.click(screen.getByRole('button', { name: /add passkey/i }));
};

describe('PasskeySection', () => {
  beforeEach(() => {
    postMock.mockReset();
    postMock.mockImplementation((path: string) =>
      Promise.resolve({
        data: path === OPTIONS_PATH ? { sessionId: 's', publicKey: {} } : { id: 'p1' },
      })
    );
  });

  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null });
  });

  it('sends the current password and clears it once the passkey is added', async () => {
    renderSection();
    expect(screen.queryByLabelText(/2FA code/i)).toBeNull();
    await submit('SecurePass123!');

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    expect(postMock).toHaveBeenNthCalledWith(1, OPTIONS_PATH, {
      body: { currentPassword: 'SecurePass123!', twoFactorCode: undefined },
    });
    await waitFor(() => expect(screen.getByLabelText(/current password/i)).toHaveValue(''));
  });

  it('asks for a 2FA code when the account uses 2FA', async () => {
    renderSection(true);
    await submit('SecurePass123!', '123456');

    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(OPTIONS_PATH, {
        body: { currentPassword: 'SecurePass123!', twoFactorCode: '123456' },
      })
    );
  });

  it('shows the code field when the server asks for a second factor', async () => {
    postMock.mockResolvedValue({ error: { error: 'x', code: 'two_factor_required' } });
    renderSection();
    await submit('SecurePass123!');

    expect(await screen.findByLabelText(/2FA code/i)).toBeInTheDocument();
  });

  it.each([
    [{ error: 'x', code: 'invalid_credentials' }, /incorrect password/i],
    [{ error: 'x', code: 'invalid_two_factor_code' }, /not valid/i],
    [{ error: 'x', httpStatus: 429 }, /too many failed attempts/i],
    [{ error: 'x', httpStatus: 500 }, /could not register/i],
  ])('explains the refusal %o', async (error, message) => {
    postMock.mockResolvedValue({ error });
    renderSection(true);
    await submit('SecurePass123!', '123456');

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });
});
