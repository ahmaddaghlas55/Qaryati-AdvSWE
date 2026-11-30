import type { RequestHandler, Router } from 'express';

import { config, type Config } from './config';
import { AuditController } from './modules/audit/audit.controller';
import { PrismaAuditRepository } from './modules/audit/audit.prisma-repository';
import { AuditService } from './modules/audit/audit.service';
import { AuthController } from './modules/auth/auth.controller';
import { authenticate } from './modules/auth/auth.middleware';
import { PrismaAuthRepository } from './modules/auth/auth.prisma-repository';
import { createAuthRouter, createUserRoleRouter } from './modules/auth/auth.routes';
import { createAuthCrypto } from './modules/auth/auth.crypto';
import { AuthService } from './modules/auth/auth.service';
import { EconomyController } from './modules/economy/economy.controller';
import { PrismaEconomyRepository } from './modules/economy/economy.prisma-repository';
import { EconomyService } from './modules/economy/economy.service';
import { GovernorateController } from './modules/governorates/governorates.controller';           // NEW
import { PrismaGovernorateRepository } from './modules/governorates/governorates.prisma-repository'; // NEW
import { GovernorateService } from './modules/governorates/governorates.service';                 // NEW
import { HeritageController } from './modules/heritage/heritage.controller';
import { PrismaHeritageRepository } from './modules/heritage/heritage.prisma-repository';
import { HeritageService } from './modules/heritage/heritage.service';
import { HistoryController } from './modules/history/history.controller';
import { PrismaHistoryRepository } from './modules/history/history.prisma-repository';
import { HistoryService } from './modules/history/history.service';
import { PopulationController } from './modules/population/population.controller';
import { PrismaPopulationRepository } from './modules/population/population.prisma-repository';
import { PopulationService } from './modules/population/population.service';
import { SourcesController } from './modules/sources/sources.controller';
import { PrismaSourcesRepository } from './modules/sources/sources.prisma-repository';
import { SourcesService } from './modules/sources/sources.service';
import { SourceCreationController } from './modules/sources/source-creation.controller';
import { SourceCreationService } from './modules/sources/sources.creation.service';
import { createSourceCreationRouter } from './modules/sources/sources.routes';
import { SubmissionsController } from './modules/submissions/submissions.controller';
import { PrismaSubmissionRepository } from './modules/submissions/submissions.prisma-repository';
import { createSubmissionsRouter } from './modules/submissions/submissions.routes';
import { SubmissionsService } from './modules/submissions/submissions.service';
import { createAuditRouter } from './modules/audit/audit.routes';
import { VerificationController } from './modules/verification/verification.controller';
import { PrismaReviewRepository } from './modules/verification/verification.prisma-repository';
import { createVerificationRouter } from './modules/verification/verification.routes';
import { VerificationService } from './modules/verification/verification.service';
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
import { NominatimGeocodingProvider } from './integrations/geocoding/nominatim-geocoding.provider';
import type { GeocodingFallbackHandler } from './integrations/geocoding/nominatim-geocoding.provider';
import { GeocodingController } from './modules/geocoding/geocoding.controller';
import { GeocodingService } from './modules/geocoding/geocoding.service';
import { createGeocodingRouter } from './modules/geocoding/geocoding.routes';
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
  generalRateLimiter: RequestHandler;
  auditController: AuditController;
  auditRouter: Router;
  economyController: EconomyController;
  heritageController: HeritageController;
  historyController: HistoryController;
  populationController: PopulationController;
  verificationController: VerificationController;
  verificationRouter: Router;
  governorateController: GovernorateController; // NEW
  villageController: VillageController;
  villageNamesController: VillageNamesController;
  sourcesController: SourcesController;
  geocodingRouter: Router;
}

export function createContainer(): Container {
  const cache: Cache = new LruCache();

  const authRepository = new PrismaAuthRepository(prisma);
  const authService = new AuthService(
    authRepository,
    createAuthCrypto(config.JWT_SECRET, config.JWT_ACCESS_TTL),
    new SystemClock(),
    config.JWT_REFRESH_TTL,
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

  const auditController = new AuditController(
    new AuditService(new PrismaAuditRepository(prisma)),
  );
  const auditRouter = createAuditRouter(auditController, authMiddleware);

  const economyController = new EconomyController(
    new EconomyService(new PrismaEconomyRepository(prisma)),
  );
  const heritageController = new HeritageController(
    new HeritageService(new PrismaHeritageRepository(prisma)),
  );
  const historyController = new HistoryController(
    new HistoryService(new PrismaHistoryRepository(prisma)),
  );
  const populationController = new PopulationController(
    new PopulationService(new PrismaPopulationRepository(prisma)),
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

  const geocodingFallback: GeocodingFallbackHandler = {
    onFallback(reason) {
      // Keep provider failures graceful; callers receive an empty result.
      void reason;
    },
  };
  const geocodingProvider = new NominatimGeocodingProvider({
    baseUrl: config.GEOCODING_BASE_URL,
    userAgent: config.GEOCODING_USER_AGENT,
    cache,
    fallbackHandler: geocodingFallback,
    timeoutMs: config.GEOCODING_TIMEOUT_MS,
  });
  const geocodingRouter = createGeocodingRouter(
    new GeocodingController(new GeocodingService(villageService, geocodingProvider)),
    authMiddleware,
  );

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
    generalRateLimiter: rateLimiters.general,
    auditController,
    auditRouter,
    economyController,
    heritageController,
    historyController,
    populationController,
    verificationController,
    verificationRouter,
    governorateController, // NEW
    villageController,
    villageNamesController,
    sourcesController,
    geocodingRouter,
  };
}

export const container = createContainer();
