import { useMemo } from 'react';
import type { HospitalInfo } from '../../../shared/types.ts';
import { guideOf } from '../services/hospital.ts';
import { usePoll } from './usePoll.ts';

/** Refreshed with everything else, so a new name appears without reloading the page. */
export const useNurseHospital = () => usePoll<HospitalInfo>(['nurse', 'hospital'], '/nurse/hospital').data;

export function usePatientHospital(enabled: boolean) {
  const query = usePoll<HospitalInfo>(['patient', 'hospital'], '/patient/hospital', { enabled });
  const guide = useMemo(() => (query.data ? guideOf(query.data) : undefined), [query.data]);
  return { query, guide };
}
