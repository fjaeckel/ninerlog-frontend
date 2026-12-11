import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import type { components } from '../api/schema';

export type LicencePrivilege = components['schemas']['LicencePrivilege'];
export type LicencePrivilegeCreate = components['schemas']['LicencePrivilegeCreate'];

const privilegesKey = (licenseId: string) => ['licencePrivileges', licenseId] as const;

const useInvalidatePrivileges = () => {
  const queryClient = useQueryClient();
  return (_: unknown, { licenseId }: { licenseId: string }) => {
    queryClient.invalidateQueries({ queryKey: privilegesKey(licenseId) });
    queryClient.invalidateQueries({ queryKey: ['currency'] });
  };
};

export const useLicencePrivileges = (licenseId: string, enabled = true) =>
  useQuery<LicencePrivilege[]>({
    queryKey: privilegesKey(licenseId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/licenses/{licenseId}/privileges', {
        params: { path: { licenseId } },
      });
      if (error) throw error;
      return data ?? [];
    },
    enabled: enabled && !!licenseId,
  });

export const useCreateLicencePrivilege = () =>
  useMutation<LicencePrivilege, Error, { licenseId: string; data: LicencePrivilegeCreate }>({
    mutationFn: async ({ licenseId, data: body }) => {
      const { data, error } = await apiClient.POST('/licenses/{licenseId}/privileges', {
        params: { path: { licenseId } },
        body,
      });
      if (error) throw error;
      return data as LicencePrivilege;
    },
    onSuccess: useInvalidatePrivileges(),
  });

/** Deletes every given privilege of a licence. */
export const useDeleteLicencePrivileges = () => {
  const invalidate = useInvalidatePrivileges();
  return useMutation<void, Error, { licenseId: string; privilegeIds: string[] }>({
    mutationFn: async ({ licenseId, privilegeIds }) => {
      for (const privilegeId of privilegeIds) {
        const { error } = await apiClient.DELETE('/licenses/{licenseId}/privileges/{privilegeId}', {
          params: { path: { licenseId, privilegeId } },
        });
        if (error) throw error;
      }
    },
    onSettled: (data, _error, vars) => invalidate(data, vars),
  });
};
