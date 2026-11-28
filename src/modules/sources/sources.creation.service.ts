import { z } from 'zod';

import type { AuthActor } from '../../shared/auth/auth-actor';
import {
  RoleMutationAuthorization,
  type MutationAuthorizationPort,
} from '../../shared/auth/authorization';
import {
  DomainRuleViolationError,
  ValidationError,
} from '../../shared/errors/app-error';
import { SystemClock, type Clock } from '../../shared/time/clock';
import type {
  CreatedSource,
  SourceCreationInput,
  SourceCreationRepository,
} from './sources.repository';
import { sourceCreationSchema } from './sources.creation.schemas';

export class SourceCreationService {
  constructor(
    private readonly repository: SourceCreationRepository,
    private readonly authorization: MutationAuthorizationPort = new RoleMutationAuthorization(),
    private readonly clock: Clock = new SystemClock(),
  ) {}

  async create(
    input: unknown,
    actor: AuthActor,
    requestId: string,
  ): Promise<CreatedSource> {
    this.authorization.assertCanSubmit(actor);
    const parsed = parseSource(input);
    const now = this.clock.now();
    if (
      parsed.publicationYear !== undefined
      && parsed.publicationYear !== null
      && parsed.publicationYear > now.getUTCFullYear()
    ) {
      throw new DomainRuleViolationError('Source publication year cannot be in the future');
    }

    const validRequestId = parseRequestId(requestId);
    const normalized: SourceCreationInput = {
      title: parsed.title,
      author: parsed.author ?? null,
      publisher: parsed.publisher ?? null,
      url: parsed.url ?? null,
      publicationYear: parsed.publicationYear ?? null,
      type: parsed.type,
    };

    return this.repository.createSource(normalized, actor.userId, {
      requestId: validRequestId,
      occurredAt: now,
    });
  }
}

const requestIdSchema = z.string().trim().min(1).max(200);

function parseRequestId(requestId: string): string {
  const parsed = requestIdSchema.safeParse(requestId);
  if (!parsed.success) {
    throw new ValidationError('A request ID is required');
  }
  return parsed.data;
}

function parseSource(input: unknown): z.infer<typeof sourceCreationSchema> {
  const result = sourceCreationSchema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(
      'Invalid source metadata',
      result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        issue: issue.message,
      })),
    );
  }
  return result.data;
}
