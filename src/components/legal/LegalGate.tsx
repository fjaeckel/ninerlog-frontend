import { useState, type ReactNode } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useMyLegalStatus } from '../../hooks/useLegal';
import { LegalAcceptance } from './LegalAcceptance';

/**
 * Holds the app back until the current documents are accepted. When a new
 * version takes effect while the app is open, the page underneath stays mounted
 * and keeps what was typed. An unreachable status lets the app through; the
 * API refuses on its own.
 */
export function LegalGate({ children, loader }: { children: ReactNode; loader: ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { data: status, isLoading } = useMyLegalStatus();
  const [opened, setOpened] = useState(false);

  const required = isAuthenticated && (status?.acceptanceRequired ?? false);
  const waiting = isAuthenticated && isLoading;

  if (!opened && isAuthenticated && !required && !waiting) setOpened(true);
  if (opened && !isAuthenticated) setOpened(false);

  if (waiting && !opened) return loader;

  return (
    <>
      {(opened || !required) && (
        <div inert={required} className={required ? 'hidden' : undefined}>
          {children}
        </div>
      )}
      {required && status && (
        <LegalAcceptance documents={status.documents.filter((d) => !d.accepted)} />
      )}
    </>
  );
}
