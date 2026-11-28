export const DOMAIN_ROLES = ['contributor', 'verifier', 'admin'] as const;

export type DomainRole = (typeof DOMAIN_ROLES)[number];

export interface AuthActor {
  userId: string;
  role: DomainRole;
}
