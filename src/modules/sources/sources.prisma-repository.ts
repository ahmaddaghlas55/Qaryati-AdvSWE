
import { Prisma, PrismaClient } from '@prisma/client';

import { UnitOfWork } from '../../shared/db/unit-of-work';
import { NotFoundError } from '../../shared/errors/app-error';
import {
  CreatedSource,
  FindSourcesPageArgs,
  SourceCreationContext,
  SourceCreationInput,
  SourceCreationRepository,
  SourceDetail,
  SourceSummary,
  SourcesRepository,
} from './sources.repository';

export class PrismaSourcesRepository implements SourcesRepository, SourceCreationRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly unitOfWork: UnitOfWork = new UnitOfWork(prisma),
  ) {}

  async findPage(
    args: FindSourcesPageArgs
  ): Promise<{ items: SourceSummary[]; totalItems: number }> {
    const where = {
      ...(args.type !== undefined && { type: args.type }),
      ...(args.publicationYear !== undefined && {
        publicationYear: args.publicationYear,
      }),
    };

    const [sources, totalItems] = await Promise.all([
      this.prisma.source.findMany({
        where,
        select: {
          id: true,
          title: true,
          type: true,
          publicationYear: true,
          author: true,
          updatedAt: true,
        },
        orderBy: [{ title: 'asc' }, { id: 'asc' }],
        skip: args.skip,
        take: args.take,
      }),
      this.prisma.source.count({ where }),
    ]);

    const items: SourceSummary[] = sources.map((source) => ({
      id: Number(source.id),
      title: source.title,
      type: source.type,
      publicationYear: source.publicationYear,
      author: source.author,
      updatedAt: source.updatedAt.toISOString(),
    }));

    return { items, totalItems };
  }

  async findById(id: number): Promise<SourceDetail | null> {
    const source = await this.prisma.source.findUnique({
      where: { id: BigInt(id) },
      select: {
        id: true,
        title: true,
        type: true,
        publicationYear: true,
        author: true,
        updatedAt: true,
        publisher: true,
        url: true,
      },
    });

    if (!source) {
      return null;
    }

    return {
      id: Number(source.id),
      title: source.title,
      type: source.type,
      publicationYear: source.publicationYear,
      author: source.author,
      updatedAt: source.updatedAt.toISOString(),
      publisher: source.publisher,
      url: source.url,
    };
  }

  async createSource(
    input: SourceCreationInput,
    actorId: string,
    context: SourceCreationContext,
  ): Promise<CreatedSource> {
    try {
      return await this.unitOfWork.run(async (tx) => {
        const source = await tx.source.create({
          data: {
            title: input.title,
            author: input.author,
            publisher: input.publisher,
            url: input.url,
            publicationYear: input.publicationYear,
            type: input.type,
            createdBy: BigInt(actorId),
            createdAt: context.occurredAt,
            updatedAt: context.occurredAt,
          },
        });

        const created: CreatedSource = {
          id: source.id.toString(),
          title: source.title,
          author: source.author,
          publisher: source.publisher,
          url: source.url,
          publicationYear: source.publicationYear,
          type: input.type,
          createdBy: source.createdBy.toString(),
          createdAt: source.createdAt.toISOString(),
        };

        const auditValue: Prisma.InputJsonObject = {
          id: created.id,
          title: created.title,
          author: created.author,
          publisher: created.publisher,
          url: created.url,
          publicationYear: created.publicationYear,
          type: created.type,
          createdBy: created.createdBy,
          createdAt: created.createdAt,
        };
        await tx.auditLog.create({
          data: {
            actorId: BigInt(actorId),
            requestId: context.requestId,
            entityType: 'source',
            entityId: source.id,
            action: 'source.created',
            occurredAt: context.occurredAt,
            oldValue: Prisma.JsonNull,
            newValue: auditValue,
          },
        });

        return created;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError
        && error.code === 'P2003'
      ) {
        throw new NotFoundError('Source creator was not found');
      }
      throw error;
    }
  }
}
