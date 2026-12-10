import { api } from '@/libs/api';
import type { AuditEntry, NotificationEntry } from '@/response/AdminActivityResponse';

export const getHospitalAuditLogs = (hospitalId: string, signal?: AbortSignal) =>
  api.get<AuditEntry[]>(
    `/hospitals/${encodeURIComponent(hospitalId)}/admin-activity/audit`,
    { signal },
  );

export const getHospitalNotifications = (hospitalId: string, signal?: AbortSignal) =>
  api.get<NotificationEntry[]>(
    `/hospitals/${encodeURIComponent(hospitalId)}/admin-activity/notifications`,
    { signal },
  );
