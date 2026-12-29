import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiClient, LEGAL_ACCEPTANCE_REQUIRED_EVENT } from '../api/client';
import { useAuthStore } from '../stores/authStore';
import { flushQuickLogQueue } from './useFlightSession';
import { invalidateFlightDependentQueries } from './invalidation';
import { supportedLanguages, type SupportedLanguage } from '../i18n';
import type { components } from '../api/schema';

export type LegalDocumentType = components['schemas']['LegalDocumentType'];
export type LegalDocumentRef = components['schemas']['LegalDocumentRef'];
export type LegalOverview = components['schemas']['LegalOverview'];
export type LegalDocument = components['schemas']['LegalDocument'];
export type LegalDocumentChanges = components['schemas']['LegalDocumentChanges'];
export type LegalStatus = components['schemas']['LegalStatus'];
export type LegalDocumentStatus = components['schemas']['LegalDocumentStatus'];

const STATUS_KEY = ['legal', 'status'] as const;
const OVERVIEW_KEY = ['legal', 'overview'] as const;

function useDocumentLanguage(): SupportedLanguage {
  const { i18n } = useTranslation();
  return supportedLanguages.find((l) => i18n.language?.startsWith(l)) ?? 'en';
}

/** The operator's current documents and the retention periods the server enforces. */
export const useLegalOverview = () =>
  useQuery({
    queryKey: OVERVIEW_KEY,
    queryFn: async (): Promise<LegalOverview> => {
      const { data, error } = await apiClient.GET('/legal');
      if (error) throw error;
      return data as LegalOverview;
    },
    staleTime: 5 * 60_000,
  });

/** One document in the interface language; without a version, the current one. */
export const useLegalDocument = (documentType: LegalDocumentType, version?: string, enabled = true) => {
  const language = useDocumentLanguage();
  return useQuery({
    queryKey: ['legal', 'document', documentType, version ?? 'current', language],
    queryFn: async (): Promise<LegalDocument> => {
      const { data, error } = await apiClient.GET('/legal/{documentType}', {
        params: { path: { documentType }, query: { version, language } },
      });
      if (error) throw error;
      return data as LegalDocument;
    },
    enabled,
    staleTime: 5 * 60_000,
  });
};

/** What changed between two versions of a document. */
export const useLegalChanges = (documentType: LegalDocumentType, from: string | undefined, to: string) => {
  const language = useDocumentLanguage();
  return useQuery({
    queryKey: ['legal', 'changes', documentType, from, to, language],
    queryFn: async (): Promise<LegalDocumentChanges> => {
      const { data, error } = await apiClient.GET('/legal/{documentType}/changes', {
        params: { path: { documentType }, query: { from: from!, to, language } },
      });
      if (error) throw error;
      return data as LegalDocumentChanges;
    },
    enabled: from !== undefined,
    staleTime: Infinity,
  });
};

/**
 * What the signed-in account has accepted. Refetched whenever a request is
 * refused because an acceptance is missing.
 */
export const useMyLegalStatus = () => {
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    const refetch = () => void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
    window.addEventListener(LEGAL_ACCEPTANCE_REQUIRED_EVENT, refetch);
    return () => window.removeEventListener(LEGAL_ACCEPTANCE_REQUIRED_EVENT, refetch);
  }, [queryClient]);

  return useQuery({
    queryKey: STATUS_KEY,
    queryFn: async (): Promise<LegalStatus> => {
      const { data, error } = await apiClient.GET('/users/me/legal');
      if (error) throw error;
      return data as LegalStatus;
    },
    enabled: isAuthenticated,
    staleTime: 5 * 60_000,
  });
};

/** Identifies one version of a document, so that a confirmation never carries over to another. */
export const legalVersionKey = ({ type, version }: LegalDocumentRef): string => `${type}@${version}`;

/** Accepts current versions, then reloads everything refused until now and sends waiting Quick Log taps. */
export const useAcceptLegalDocuments = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (documents: LegalDocumentRef[]): Promise<LegalStatus> => {
      const { data, error } = await apiClient.POST('/users/me/legal', { body: { documents } });
      if (error) throw error;
      return data as LegalStatus;
    },
    onSuccess: (status) => {
      queryClient.setQueryData(STATUS_KEY, status);
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'legal' });
      if (status.acceptanceRequired) return;
      void flushQuickLogQueue().then((sent) => {
        if (sent === 0) return;
        void queryClient.invalidateQueries({ queryKey: ['flightSession'] });
        invalidateFlightDependentQueries(queryClient);
      });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
    },
  });
};

/** Reloads the current versions, after the server refused a superseded one. */
export const useRefreshLegalOverview = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: OVERVIEW_KEY });
};
