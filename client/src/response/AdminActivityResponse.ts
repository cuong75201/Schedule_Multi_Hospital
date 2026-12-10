export type AuditEntry = {
  id: number;
  actorId: string | null;
  actorType: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
};

export type NotificationEntry = {
  id: number;
  channel: string;
  templateCode: string;
  status: string;
  retryCount: number;
  createdAt: string;
  sentAt: string | null;
};
