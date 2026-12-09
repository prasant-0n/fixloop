import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import type { Logger } from '@fixloop/logger';
import type { ApiEnv } from '@fixloop/config';
import type { Pool } from 'pg';
import type { Redis } from 'ioredis';
import type { Database } from './shared/db/client.js';
import { createAuthenticateMiddleware } from './shared/auth/auth.middleware.js';
import { requestContextMiddleware } from './shared/http/request-context.js';
import { createGlobalErrorHandler, notFoundHandler } from './shared/http/error-handler.js';
import {
  ConsoleEmailAdapter,
  type EmailPort,
  SmtpEmailAdapter,
} from './shared/notifications/email.port.js';
import { DevLoggerSmsAdapter, type SmsPort } from './shared/notifications/sms.port.js';
import { LocalDiskStorageAdapter } from './shared/storage/local-disk-storage.adapter.js';
import type { StoragePort } from './shared/storage/storage.port.js';
import { FileStorageService } from './shared/storage/file-storage.service.js';
import { createFilesRouter } from './shared/storage/file-storage.routes.js';
import { HealthService } from './modules/health/health.service.js';
import { ApiMetricsRecorder } from './modules/health/metrics.js';
import { HealthController } from './modules/health/health.controller.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { IamCrypto } from './modules/iam/iam.crypto.js';
import { IamFacade } from './modules/iam/iam.facade.js';
import { IamRepository } from './modules/iam/iam.repository.js';
import { IamService } from './modules/iam/iam.service.js';
import { IamController } from './modules/iam/iam.controller.js';
import { createIamRouters } from './modules/iam/iam.routes.js';
import { CustomersRepository } from './modules/customers/customers.repository.js';
import { CustomersFacade } from './modules/customers/customers.facade.js';
import { CustomersService } from './modules/customers/customers.service.js';
import { CustomersController } from './modules/customers/customers.controller.js';
import { createCustomersRouter } from './modules/customers/customers.routes.js';
import { OrganizationsRepository } from './modules/organizations/organizations.repository.js';
import { OrganizationsFacade } from './modules/organizations/organizations.facade.js';
import { OrganizationsService } from './modules/organizations/organizations.service.js';
import { OrganizationsController } from './modules/organizations/organizations.controller.js';
import { createOrganizationsRouter } from './modules/organizations/organizations.routes.js';
import { TechniciansRepository } from './modules/technicians/technicians.repository.js';
import { TechniciansFacade } from './modules/technicians/technicians.facade.js';
import { TechniciansService } from './modules/technicians/technicians.service.js';
import { TechniciansController } from './modules/technicians/technicians.controller.js';
import { createTechniciansRouters } from './modules/technicians/technicians.routes.js';
import { SchedulingRepository } from './modules/scheduling/scheduling.repository.js';
import { SchedulingFacade } from './modules/scheduling/scheduling.facade.js';
import { SchedulingService } from './modules/scheduling/scheduling.service.js';
import { SchedulingController } from './modules/scheduling/scheduling.controller.js';
import { createSchedulingRouter } from './modules/scheduling/scheduling.routes.js';
import { CatalogueRepository } from './modules/catalogue/catalogue.repository.js';
import { CatalogueFacade } from './modules/catalogue/catalogue.facade.js';
import { CatalogueService } from './modules/catalogue/catalogue.service.js';
import { CatalogueController } from './modules/catalogue/catalogue.controller.js';
import { createCatalogueRouters } from './modules/catalogue/catalogue.routes.js';
import { RequestsRepository } from './modules/requests/requests.repository.js';
import { RequestsFacade } from './modules/requests/requests.facade.js';
import { RequestsService } from './modules/requests/requests.service.js';
import { RequestsController } from './modules/requests/requests.controller.js';
import { createRequestsRouters } from './modules/requests/requests.routes.js';
import { QuotationsRepository } from './modules/quotations/quotations.repository.js';
import { QuotationsService } from './modules/quotations/quotations.service.js';
import { QuotationsController } from './modules/quotations/quotations.controller.js';
import { createQuotationsRouters } from './modules/quotations/quotations.routes.js';
import { BookingsRepository } from './modules/bookings/bookings.repository.js';
import { BookingsFacade } from './modules/bookings/bookings.facade.js';
import { BookingsService } from './modules/bookings/bookings.service.js';
import { BookingsController } from './modules/bookings/bookings.controller.js';
import { createBookingsRouters } from './modules/bookings/bookings.routes.js';
import { NotificationsRepository } from './modules/notifications/notifications.repository.js';
import { NotificationsService } from './modules/notifications/notifications.service.js';
import { NotificationsController } from './modules/notifications/notifications.controller.js';
import { createNotificationsRouters } from './modules/notifications/notifications.routes.js';
import { TrustRepository } from './modules/trust/trust.repository.js';
import { TrustFacade } from './modules/trust/trust.facade.js';
import { TrustService } from './modules/trust/trust.service.js';
import { TrustController } from './modules/trust/trust.controller.js';
import { createTrustRouters } from './modules/trust/trust.routes.js';
import { AdminRepository } from './modules/admin/admin.repository.js';
import { AdminService } from './modules/admin/admin.service.js';
import { AdminController } from './modules/admin/admin.controller.js';
import { createAdminOpsRouter } from './modules/admin/admin.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface AppDependencies {
  env: ApiEnv;
  logger: Logger;
  pool: Pick<Pool, 'query'>;
  db?: Database;
  valkey: Pick<Redis, 'ping' | 'get' | 'set' | 'del' | 'call' | 'status'>;
  emailPort?: EmailPort;
  smsPort?: SmsPort;
  storagePort?: StoragePort;
  authRateLimitMax?: number;
  authRateLimitPrefix?: string;
  extraRoutes?: (app: Express) => void;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.set('trust proxy', 1);

  // 1. Request ID & Correlation Context + Prometheus Latency Telemetry
  app.use(requestContextMiddleware);
  const metricsRecorder = new ApiMetricsRecorder();
  app.use((req, res, next) => {
    const startNs = process.hrtime.bigint();
    res.on('finish', () => {
      const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
      metricsRecorder.recordRequest(req.method, res.statusCode, elapsedMs);
    });
    next();
  });

  // 2. Security Headers
  app.use(helmet());

  // 3. Explicit CORS Allowlist
  app.use(
    cors({
      origin: deps.env.WEB_ORIGIN,
      credentials: true,
    }),
  );

  // 4. Structured HTTP Request Logging (never logs cookies/auth headers)
  app.use(
    pinoHttp({
      logger: deps.logger,
      customProps: (_req, res) => ({ requestId: res.locals.requestId }),
    }),
  );

  // 5. Bounded Body & Cookie Parsing
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // 6. Baseline API Rate Limiter
  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: 300,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => req.path.startsWith('/v1/health'),
    }),
  );

  // Sensitive Cache-Control default
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    next();
  });

  // Development Swagger UI
  if (deps.env.NODE_ENV === 'development') {
    const openApiFile = path.resolve(__dirname, '../../../docs/api/openapi.yaml');
    if (fs.existsSync(openApiFile)) {
      const openApiDoc = YAML.parse(fs.readFileSync(openApiFile, 'utf8')) as Record<
        string,
        unknown
      >;
      app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDoc));
    }
  }

  // Domain Routers (/api/v1)
  const v1 = express.Router();
  const healthService = new HealthService(deps.pool, deps.valkey, metricsRecorder);
  app.get('/metrics', async (_req, res) => {
    const body = await healthService.renderMetricsText();
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.status(200).send(body);
  });
  const healthController = new HealthController(healthService);
  v1.use('/health', createHealthRouter(healthController));

  if (deps.db) {
    const emailPort =
      deps.emailPort ??
      (deps.env.EMAIL_ADAPTER === 'smtp'
        ? new SmtpEmailAdapter(
            { host: deps.env.SMTP_HOST, port: deps.env.SMTP_PORT, from: deps.env.SMTP_FROM },
            deps.logger,
          )
        : new ConsoleEmailAdapter(deps.logger));

    const smsPort = deps.smsPort ?? new DevLoggerSmsAdapter(deps.logger, deps.env.NODE_ENV);
    const storagePort = deps.storagePort ?? new LocalDiskStorageAdapter(deps.env.STORAGE_ROOT_DIR);
    const fileStorageService = new FileStorageService(
      deps.db,
      storagePort,
      deps.env.MAX_DOC_UPLOAD_BYTES,
      deps.env.MAX_IMAGE_UPLOAD_BYTES,
    );

    const iamCrypto = new IamCrypto(deps.env);
    const iamRepo = new IamRepository(deps.db);
    const iamFacade = new IamFacade(iamRepo);
    const iamService = new IamService({
      repo: iamRepo,
      crypto: iamCrypto,
      emailPort,
      smsPort,
      valkey: deps.valkey,
      env: deps.env,
      logger: deps.logger,
    });
    const iamController = new IamController(iamService, deps.env);
    const authenticate = createAuthenticateMiddleware({
      db: deps.db,
      valkey: deps.valkey,
      verifyAccessToken: iamCrypto.verifyAccessToken,
    });

    const { authRouter, adminUsersRouter } = createIamRouters({
      controller: iamController,
      authenticate,
      webOrigin: deps.env.WEB_ORIGIN,
      valkey: deps.valkey,
      authRateLimitMax: deps.authRateLimitMax,
      authRateLimitPrefix: deps.authRateLimitPrefix,
    });

    const customersRepo = new CustomersRepository(deps.db);
    const customersFacade = new CustomersFacade(customersRepo);
    const customersService = new CustomersService(customersRepo);
    const customersController = new CustomersController(customersService);
    const customersRouter = createCustomersRouter(customersController, authenticate);

    const organizationsRepo = new OrganizationsRepository(deps.db);
    const organizationsFacade = new OrganizationsFacade(organizationsRepo);
    const organizationsService = new OrganizationsService({
      repo: organizationsRepo,
      iamFacade,
      emailPort,
      fileStorageService,
      env: deps.env,
      logger: deps.logger,
    });
    const organizationsController = new OrganizationsController(organizationsService);
    const organizationsRouter = createOrganizationsRouter({
      controller: organizationsController,
      authenticate,
      maxDocUploadBytes: deps.env.MAX_DOC_UPLOAD_BYTES,
    });

    const techniciansRepo = new TechniciansRepository(deps.db);
    const techniciansFacade = new TechniciansFacade(techniciansRepo);
    const techniciansService = new TechniciansService({
      repo: techniciansRepo,
      iamFacade,
      organizationsFacade,
      fileStorageService,
    });
    const techniciansController = new TechniciansController(techniciansService);
    const { techniciansRouter, adminVerificationRouter } = createTechniciansRouters({
      controller: techniciansController,
      authenticate,
      maxDocUploadBytes: deps.env.MAX_DOC_UPLOAD_BYTES,
    });

    const schedulingRepo = new SchedulingRepository(deps.db);
    const schedulingFacade = new SchedulingFacade(schedulingRepo);
    const schedulingService = new SchedulingService({
      repo: schedulingRepo,
      techniciansFacade,
    });
    const schedulingController = new SchedulingController(schedulingService);
    const schedulingRouter = createSchedulingRouter({
      controller: schedulingController,
      authenticate,
    });

    const filesRouter = createFilesRouter(fileStorageService, authenticate);

    const catalogueRepo = new CatalogueRepository(deps.db);
    const catalogueFacade = new CatalogueFacade(catalogueRepo);
    const catalogueService = new CatalogueService({
      repo: catalogueRepo,
      organizationsFacade,
      valkey: deps.valkey,
      logger: deps.logger,
    });
    const catalogueController = new CatalogueController(catalogueService);
    const { publicCatalogueRouter, adminCategoriesRouter, adminServicesRouter, orgServicesRouter } =
      createCatalogueRouters({
        controller: catalogueController,
        authenticate,
      });

    const trustRepo = new TrustRepository(deps.db);
    const trustFacade = new TrustFacade(trustRepo);

    const requestsRepo = new RequestsRepository(deps.db);
    const requestsFacade = new RequestsFacade(requestsRepo);
    const requestsService = new RequestsService({
      repo: requestsRepo,
      customersFacade,
      catalogueFacade,
      schedulingFacade,
      techniciansFacade,
      trustFacade,
      fileStorageService,
    });
    const requestsController = new RequestsController(requestsService);
    const { repairRequestsRouter, technicianOpportunitiesRouter } = createRequestsRouters({
      controller: requestsController,
      authenticate,
      maxImageUploadBytes: deps.env.MAX_IMAGE_UPLOAD_BYTES,
    });

    const bookingsRepo = new BookingsRepository(deps.db);
    const bookingsFacade = new BookingsFacade(bookingsRepo);
    const bookingsService = new BookingsService({
      repo: bookingsRepo,
      customersFacade,
      catalogueFacade,
      organizationsFacade,
      techniciansFacade,
      schedulingFacade,
      fileStorageService,
    });
    const bookingsController = new BookingsController(bookingsService);
    const { bookingsRouter, rescheduleRequestsRouter } = createBookingsRouters({
      controller: bookingsController,
      authenticate,
      db: deps.db,
      maxImageUploadBytes: deps.env.MAX_IMAGE_UPLOAD_BYTES,
    });

    const notificationsRepo = new NotificationsRepository(deps.db);
    const notificationsService = new NotificationsService(notificationsRepo, fileStorageService);
    const notificationsController = new NotificationsController(notificationsService);
    const { notificationsRouter, usersMeRouter } = createNotificationsRouters({
      controller: notificationsController,
      authenticate,
    });

    const trustService = new TrustService({
      repo: trustRepo,
      bookingsFacade,
      techniciansFacade,
      organizationsFacade,
      iamFacade,
      fileStorageService,
    });
    const trustController = new TrustController(trustService);
    const { trustApiRouter, publicReviewsRouter } = createTrustRouters({
      controller: trustController,
      authenticate,
      db: deps.db,
      maxDocUploadBytes: deps.env.MAX_DOC_UPLOAD_BYTES,
    });

    const quotationsRepo = new QuotationsRepository(deps.db);
    const quotationsService = new QuotationsService({
      repo: quotationsRepo,
      requestsFacade,
      techniciansFacade,
      organizationsFacade,
      bookingsFacade,
    });
    const quotationsController = new QuotationsController(quotationsService);
    const {
      requestQuotationsRouter,
      technicianQuotationsRouter,
      quotationsRouter,
      changeOrdersRouter,
    } = createQuotationsRouters({
      controller: quotationsController,
      authenticate,
      db: deps.db,
    });

    const adminRepo = new AdminRepository(deps.db);
    const adminService = new AdminService(adminRepo);
    const adminController = new AdminController(adminService);
    const adminOpsRouter = createAdminOpsRouter({
      controller: adminController,
      authenticate,
    });

    v1.use('/auth', authRouter);
    v1.use('/admin/users', adminUsersRouter);
    v1.use('/admin/verification', adminVerificationRouter);
    v1.use('/admin/service-categories', adminCategoriesRouter);
    v1.use('/admin/services', adminServicesRouter);
    v1.use('/admin', adminOpsRouter);
    v1.use('/customer', customersRouter);
    v1.use('/repair-requests', requestQuotationsRouter);
    v1.use('/repair-requests', repairRequestsRouter);
    v1.use('/quotations', quotationsRouter);
    v1.use('/change-orders', changeOrdersRouter);
    v1.use('/bookings', bookingsRouter);
    v1.use('/reschedule-requests', rescheduleRequestsRouter);
    v1.use('/notifications', notificationsRouter);
    v1.use('/users', usersMeRouter);
    v1.use('/organizations', orgServicesRouter);
    v1.use('/organizations', organizationsRouter);
    v1.use('/technicians', technicianQuotationsRouter);
    v1.use('/technicians', technicianOpportunitiesRouter);
    v1.use('/technicians', schedulingRouter);
    v1.use('/technicians', techniciansRouter);
    v1.use('/files', filesRouter);
    v1.use('/public', publicReviewsRouter);
    v1.use('/', trustApiRouter);
    v1.use('/', publicCatalogueRouter);
  }

  app.use('/api/v1', v1);

  if (deps.extraRoutes) {
    deps.extraRoutes(app);
  }

  // 404 & Centralized Error Handling
  app.use(notFoundHandler);
  app.use(createGlobalErrorHandler(deps.logger, deps.env.NODE_ENV));

  return app;
}
