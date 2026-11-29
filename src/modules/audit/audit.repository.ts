export interface AuditLogEntry {
  id: string;
  occurredAt: string;
  actorId: string | null;
  requestId: string | null;
  entityType: string;
  entityId: string;
  action: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface FindAuditPageArgs {
  entityType?: string;
  entityId?: string;
  actorId?: string;
  from?: Date;
  to?: Date;
  skip: number;
  take: number;
}

export interface AuditRepository {
  findPage(args: FindAuditPageArgs): Promise<{
    items: AuditLogEntry[];
    totalItems: number;
  }>;
}
