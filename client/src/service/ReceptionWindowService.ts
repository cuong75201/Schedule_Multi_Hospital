import { api } from '@/libs/api';
import type { EffectiveCapacity, ReceptionWindow } from '@/response/ReceptionWindowResponse';

export const getReceptionWindows = (hospitalId: string, serviceId: string, date: string, signal?: AbortSignal) =>
  api.get<ReceptionWindow[]>(
    `/reception-windows/hospitals/${encodeURIComponent(hospitalId)}/services/${encodeURIComponent(serviceId)}/reception-windows`,
    { params: { date }, signal },
  );

export const getWindowAvailableCapacity = (windowId: string, signal?: AbortSignal) =>
  api.get<EffectiveCapacity>(
    `/reception-windows/${encodeURIComponent(windowId)}/available-capacity`,
    { signal },
  );
