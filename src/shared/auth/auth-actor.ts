export const DOMAIN_ROLES = ['contributor', 'verifier', 'admin'] as const;

export type DomainRole = (typeof DOMAIN_ROLES)[number];

export interface AuthActor {
  userId: string;
  role: DomainRole;
}

export const REVIEWER_ROLES = ['verifier', 'admin'] as const satisfies readonly DomainRole[];

export function isDomainRole(role: string): role is DomainRole {
  return DOMAIN_ROLES.some((allowed) => allowed === role);
}

export function canReviewRole(role: DomainRole): boolean {
  return REVIEWER_ROLES.some((allowed) => allowed === role);
}
