import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import type { Contact, ContactCreate, ContactMergeRequest, ContactMergeResult, ContactMergeSuggestion } from '../types/api';
import { invalidateFlightDependentQueries } from './invalidation';

export const useContacts = () => {
  return useQuery<Contact[]>({
    queryKey: ['contacts'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/contacts');
      if (error) throw error;
      return data as Contact[];
    },
  });
};

export const useSearchContacts = (query: string) => {
  return useQuery<Contact[]>({
    queryKey: ['contacts', 'search', query],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/contacts/search', {
        params: { query: { q: query } },
      });
      if (error) throw error;
      return data as Contact[];
    },
    enabled: query.length >= 2,
  });
};

export const useCreateContact = () => {
  const queryClient = useQueryClient();
  return useMutation<Contact, Error, ContactCreate>({
    mutationFn: async (body) => {
      const { data, error } = await apiClient.POST('/contacts', { body });
      if (error) throw error;
      return data as Contact;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
    },
  });
};

export const useUpdateContact = () => {
  const queryClient = useQueryClient();
  return useMutation<Contact, Error, { id: string; data: ContactCreate }>({
    mutationFn: async ({ id, data: body }) => {
      const { data, error } = await apiClient.PUT('/contacts/{contactId}', {
        params: { path: { contactId: id } },
        body,
      });
      if (error) throw error;
      return data as Contact;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      invalidateFlightDependentQueries(queryClient);
    },
  });
};

export const useDeleteContact = () => {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: async (id) => {
      const { error } = await apiClient.DELETE('/contacts/{contactId}', {
        params: { path: { contactId: id } },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      invalidateFlightDependentQueries(queryClient);
    },
  });
};

interface ContactMerge extends ContactMergeRequest {
  targetId: string;
}

const postMerge = async ({ targetId, ...body }: ContactMerge, dryRun: boolean) => {
  const { data, error } = await apiClient.POST('/contacts/{contactId}/merge', {
    params: { path: { contactId: targetId } },
    body: { ...body, dryRun },
  });
  if (error) throw error;
  return data as ContactMergeResult;
};

/** What a merge would change, without storing it. Always computed afresh. */
export const useContactMergePreview = (merge: ContactMerge) => {
  return useQuery<ContactMergeResult>({
    queryKey: ['contacts', 'merge-preview', merge],
    queryFn: () => postMerge(merge, true),
    staleTime: 0,
    gcTime: 0,
  });
};

/** Pairs that may be the same person, refetched after every merge. */
export const useContactMergeSuggestions = () => {
  return useQuery<ContactMergeSuggestion[]>({
    queryKey: ['contacts', 'merge-suggestions'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/contacts/merge-suggestions');
      if (error) throw error;
      return data as ContactMergeSuggestion[];
    },
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
};

export const useMergeContacts = () => {
  const queryClient = useQueryClient();
  return useMutation<ContactMergeResult, Error, ContactMerge>({
    mutationFn: (merge) => postMerge(merge, false),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'], predicate: (q) => q.queryKey[1] !== 'merge-preview' });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      invalidateFlightDependentQueries(queryClient);
    },
  });
};
