import type { RequestHandler, Router } from 'express';

import { config, type Config } from './config';
import { AuthController } from './modules/auth/auth.controller';
import { authenticate } from './modules/auth/auth.middleware';
import { PrismaAuthRepository } from './modules/auth/auth.prisma-repository';
import { createAuthRouter, createUserRoleRouter } from './modules/auth/auth.routes';
import { createAuthCrypto } from './modules/auth/auth.crypto';
import { AuthService } from './modules/auth/auth.service';
import { SubmissionsController } from './modules/submissions/submissions.controller';
import { PrismaSubmissionRepository } from './modules/submissions/submissions.prisma-repository';
import { createSubmissionsRouter } from './modules/submissions/submissions.routes';
import { SubmissionsService } from './modules/submissions/submissions.service';
import { VerificationController } from './modules/verification/verification.controller';
import { PrismaReviewRepository } from './modules/verification/verification.prisma-repository';
import { createVerificationRouter } from './modules/verification/verification.routes';
import { VerificationService } from './modules/verification/verification.service';
import { GovernorateController } from './modules/governorates/governorates.controller';           // NEW
import { PrismaGovernorateRepository } from './modules/governorates/governorates.prisma-repository'; // NEW
import { GovernorateService } from './modules/governorates/governorates.service';                 // NEW
import { SourcesController } from './modules/sources/sources.controller';
import { PrismaSourcesRepository } from './modules/sources/sources.prisma-repository';
import { SourcesService } from './modules/sources/sources.service';
import { SourceCreationController } from './modules/sources/source-creation.controller';
import { SourceCreationService } from './modules/sources/sources.creation.service';
import { createSourceCreationRouter } from './modules/sources/sources.routes';
import { VillageController } from './modules/villages/villages.controller';
import { VillageNamesController } from './modules/villages/villages.names.controller';
import { PrismaVillageNamesRepository } from './modules/villages/villages.names.prisma-repository';
import { VillageNamesService } from './modules/villages/villages.names.service';
import { PrismaVillageRepository } from './modules/villages/villages.prisma-repository';
import { VillageService } from './modules/villages/villages.service';
import type { Cache } from './shared/cache/cache';
import { LruCache } from './shared/cache/lru-cache';
import { prisma } from './shared/db/prisma';
import { createRateLimiters } from './shared/security/security.middleware';
import { SystemClock } from './shared/time/clock';
import { UnitOfWork } from './shared/db/unit-of-work';
export interface Container {
  config: Config;
  prisma: typeof prisma;
  unitOfWork: UnitOfWork;
  cache: Cache;
  authService: AuthService;
  authController: AuthController;
  authRouter: Router;
  userRoleRouter: Router;
  submissionsRouter: Router;
  sourceCreationRouter: Router;
  verificationController: VerificationController;
  verificationRouter: Router;
  generalRateLimiter: RequestHandler;
  governorateController: GovernorateController; // NEW
  villageController: VillageController;
  villageNamesController: VillageNamesController;
  sourcesController: SourcesController;
}

export function createContainer(): Container {
  const cache: Cache = new LruCache();

  const authRepository = new PrismaAuthRepository(prisma);
  const authService = new AuthService(
    authRepository,
    createAuthCrypto(config.JWT_SECRET),
    new SystemClock(),
  );
  const authController = new AuthController(authService);
  const authMiddleware = authenticate(authService);
  const rateLimiters = createRateLimiters({
    windowMs: config.RATE_LIMIT_WINDOW_MS,
    generalLimit: config.RATE_LIMIT_MAX,
    authenticationLimit: config.AUTH_RATE_LIMIT_MAX,
  });
  const authRouter = createAuthRouter(authController, {
    authenticate: authMiddleware,
    authenticationRateLimit: rateLimiters.authentication,
  });
  const userRoleRouter = createUserRoleRouter(authController, {
    authenticate: authMiddleware,
  });

  const submissionsRouter = createSubmissionsRouter(
    new SubmissionsController(new SubmissionsService(new PrismaSubmissionRepository(prisma))),
    authMiddleware,
  );
  const verificationController = new VerificationController(
    new VerificationService(new PrismaReviewRepository(prisma)),
  );
  const verificationRouter = createVerificationRouter(verificationController, authMiddleware);

  // Governorates module                                                      // NEW
  const governorateRepository = new PrismaGovernorateRepository(prisma);      // NEW
  const governorateService = new GovernorateService(governorateRepository);   // NEW
  const governorateController = new GovernorateController(governorateService); // NEW

  const villageRepository = new PrismaVillageRepository(prisma);
  const villageService = new VillageService(villageRepository);
  const villageController = new VillageController(villageService);

  const villageNamesRepository = new PrismaVillageNamesRepository(prisma);
  const villageNamesService = new VillageNamesService(villageNamesRepository);
  const villageNamesController = new VillageNamesController(villageNamesService);

  const sourcesRepository = new PrismaSourcesRepository(prisma);
  const sourcesService = new SourcesService(sourcesRepository);
  const sourcesController = new SourcesController(sourcesService);
  const sourceCreationRouter = createSourceCreationRouter(
    new SourceCreationController(new SourceCreationService(sourcesRepository)),
    authMiddleware,
  );

  return {
    config,
    prisma,
    unitOfWork: new UnitOfWork(),
    cache,
    authService,
    authController,
    authRouter,
    userRoleRouter,
    submissionsRouter,
    sourceCreationRouter,
    verificationController,
    verificationRouter,
    generalRateLimiter: rateLimiters.general,
    governorateController, // NEW
    villageController,
    villageNamesController,
    sourcesController,
  };
}

export const container = createContainer();
