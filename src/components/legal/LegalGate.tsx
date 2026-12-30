import { useEffect, useState, type ReactNode } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useMyLegalStatus } from '../../hooks/useLegal';
import { LegalAcceptance } from './LegalAcceptance';
import { LegalHoldContext } from './legalHold';

/** How long the app waits for the status before it opens without it. */
const STATUS_WAIT_MS = 3_000;

/**
 * Holds the app back until the current documents are accepted. When a new
 * version takes effect while the app is open, the page underneath stays mounted
 * and keeps what was typed. A status that is unreachable or slow lets the app
 * through; the API refuses on its own, and a late answer still raises the gate.
 */
export function LegalGate({ children, loader }: { children: ReactNode; loader: ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { data: status, isLoading } = useMyLegalStatus();
  const [opened, setOpened] = useState(false);
  const [waitedLongEnough, setWaitedLongEnough] = useState(false);

  const required = isAuthenticated && (status?.acceptanceRequired ?? false);
  const waiting = isAuthenticated && isLoading && !waitedLongEnough;

  useEffect(() => {
    if (!isAuthenticated || !isLoading) return;
    const timer = setTimeout(() => setWaitedLongEnough(true), STATUS_WAIT_MS);
    return () => {
      clearTimeout(timer);
      setWaitedLongEnough(false);
    };
  }, [isAuthenticated, isLoading]);

  if (!opened && isAuthenticated && !required && !waiting) setOpened(true);
  if (opened && !isAuthenticated) setOpened(false);

  if (waiting && !opened) return loader;

  return (
    <>
      {(opened || !required) && (
        <div inert={required} className={required ? 'hidden' : undefined}>
          <LegalHoldContext value={required}>{children}</LegalHoldContext>
        </div>
      )}
      {required && status && (
        <LegalAcceptance documents={status.documents.filter((d) => !d.accepted)} />
      )}
    </>
  );
}
