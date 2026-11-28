import { Prisma, PrismaClient } from '@prisma/client';

import { prisma } from './prisma';

export class UnitOfWork {
  constructor(private readonly client: PrismaClient = prisma) {}

  run<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.client.$transaction(fn);
  }
}
