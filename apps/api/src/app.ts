import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import type { HealthResponse } from '@ipovista/shared-types';
import { env } from './config/env.js';
import { getDatabaseStatus } from './database/connection.js';
import { getRedisStatus } from './database/redis.js';
import { requestLogger } from './middleware/requestLogger.js';
import { gzipCompression } from './middleware/compression.js';
import { sanitizeRequestInput } from './middleware/sanitize.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { sendSuccess } from './utils/apiResponse.js';
import { ipoRouter } from './modules/ipo/ipo.routes.js';
import { marketRouter } from './modules/market/market.routes.js';
import { gmpRouter } from './modules/gmp/gmp.routes.js';
import { subscriptionRouter } from './modules/subscription/subscription.routes.js';
import { listingScenariosRouter } from './modules/listing-scenarios/listing-scenarios.routes.js';
import { documentRouter } from './modules/documents/document.routes.js';
import { aiResearchRouter } from './modules/ai-research/ai-research.routes.js';
import { reportRouter } from './modules/reports/report.routes.js';
import { watchlistRouter } from './modules/watchlist/watchlist.routes.js';
import { applicationRouter } from './modules/applications/application.routes.js';
import { allotmentRouter } from './modules/allotment/allotment.routes.js';
import { portfolioRouter } from './modules/portfolio/portfolio.routes.js';
import { notificationRouter } from './modules/notifications/notification.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { adminContentRouter, contentRouter, methodologyRouter } from './modules/content/content.routes.js';
import { onboardingRouter } from './modules/onboarding/onboarding.routes.js';
import { adminFeedbackRouter, feedbackRouter } from './modules/feedback/feedback.routes.js';
import { adminGrowthRouter, productAnalyticsRouter } from './modules/product-analytics/analytics.routes.js';
import { intelligenceRouter } from './modules/intelligence/intelligence.routes.js';
import { stockIntelligenceRouter } from './modules/stock-intelligence/stockIntelligence.routes.js';
import { institutionalRouter } from './modules/institutional/institutional.routes.js';
import { reliabilityRouter } from './modules/reliability/reliability.routes.js';
import { newsRouter } from './modules/news/news.routes.js';
import { adminBillingRouter, billingRouter, plansRouter, usageRouter } from './modules/billing/billing.routes.js';
import { adminSupportRouter, supportRouter } from './modules/support/support.routes.js';
import { referralRouter } from './modules/referrals/referral.routes.js';
import { enterpriseRouter } from './modules/enterprise/enterprise.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { upstoxRouter } from './modules/integrations/upstox.routes.js';
import { ipoIngestionRouter } from './modules/ipo-ingestion/ipoIngestion.routes.js';
import { seoRouter } from './modules/seo/seo.routes.js';

const startedAtMs = Date.now();

export function createApp() {
  const app = express();

  // Trust Render / reverse-proxy X-Forwarded-For header so express-rate-limit identifies real client IPs
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: env.REQUEST_BODY_LIMIT }));
  app.use(gzipCompression);
  app.use(sanitizeRequestInput);
  app.use(requestLogger);

  const aiLimiter = rateLimit({
    windowMs: 60_000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: { code: 'RATE_LIMITED', message: 'AI/document request limit reached. Please retry shortly.' },
      meta: { timestamp: new Date().toISOString() },
    },
  });

  const adminLimiter = rateLimit({
    windowMs: 60_000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Admin rate limit reached.' },
      meta: { timestamp: new Date().toISOString() },
    },
  });

  app.use(
    env.API_PREFIX,
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX_REQUESTS,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please slow down.',
        },
        meta: { timestamp: new Date().toISOString() },
      },
    })
  );

  // Health endpoint
  app.get(`${env.API_PREFIX}/health`, (req, res) => {
    const health: HealthResponse = {
      status: 'ok',
      service: 'ipovista-api',
      version: '0.2.0',
      environment: env.NODE_ENV,
      database: getDatabaseStatus(),
      analyticsService: {
        url: env.ANALYTICS_SERVICE_URL,
      },
      gmpModuleEnabled: env.GMP_MODULE_ENABLED,
      devFixturesEnabled: env.DEV_FIXTURES_ENABLED,
      uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
      timestamp: new Date().toISOString(),
    };
    sendSuccess(res, health, 200, { requestId: req.requestId });
  });

  // Readiness probe for container orchestrators & load balancers
  app.get(`${env.API_PREFIX}/ready`, (req, res) => {
    const db = getDatabaseStatus();
    const redis = getRedisStatus();
    const ready = env.NODE_ENV === 'production' ? db.connected : true;
    res.status(ready ? 200 : 503).json({
      success: ready,
      data: {
        ready,
        environment: env.NODE_ENV,
        database: db.status,
        redis: redis.status,
      },
      meta: { timestamp: new Date().toISOString(), requestId: req.requestId },
    });
  });

  // Feature module routers
  app.use(`${env.API_PREFIX}/auth`, authRouter);
  app.use(`${env.API_PREFIX}/ipo`, ipoRouter);
  app.use(`${env.API_PREFIX}/market`, marketRouter);
  app.use(`${env.API_PREFIX}/gmp`, gmpRouter);
  app.use(`${env.API_PREFIX}/subscription`, subscriptionRouter);
  app.use(`${env.API_PREFIX}/listing-scenarios`, listingScenariosRouter);
  app.use(`${env.API_PREFIX}/documents`, aiLimiter, documentRouter);
  app.use(`${env.API_PREFIX}/ai-research`, aiLimiter, aiResearchRouter);
  app.use(`${env.API_PREFIX}/research-reports`, aiLimiter, reportRouter);
  app.use(`${env.API_PREFIX}/watchlist`, watchlistRouter);
  app.use(`${env.API_PREFIX}/applications`, applicationRouter);
  app.use(`${env.API_PREFIX}/allotment`, allotmentRouter);
  app.use(`${env.API_PREFIX}/registrars`, (req, res, next) => {
    req.url = '/registrars';
    allotmentRouter(req, res, next);
  });
  app.use(`${env.API_PREFIX}/portfolio`, portfolioRouter);
  app.use(`${env.API_PREFIX}/notifications`, notificationRouter);
  app.use(`${env.API_PREFIX}/content`, contentRouter);
  app.use(`${env.API_PREFIX}/methodology`, methodologyRouter);
  app.use(`${env.API_PREFIX}/users`, onboardingRouter);
  app.use(`${env.API_PREFIX}/feedback`, feedbackRouter);
  app.use(`${env.API_PREFIX}/analytics`, productAnalyticsRouter);
  app.use(`${env.API_PREFIX}/intelligence`, intelligenceRouter);
  app.use(`${env.API_PREFIX}/stock-intelligence`, stockIntelligenceRouter);
  app.use(`${env.API_PREFIX}/institutional`, institutionalRouter);
  app.use(`${env.API_PREFIX}/reliability`, reliabilityRouter);
  app.use(`${env.API_PREFIX}/news`, newsRouter);
  app.use(`${env.API_PREFIX}/plans`, plansRouter);
  app.use(`${env.API_PREFIX}/billing`, billingRouter);
  app.use(`${env.API_PREFIX}/usage`, usageRouter);
  app.use(`${env.API_PREFIX}/support`, supportRouter);
  app.use(`${env.API_PREFIX}/referrals`, referralRouter);
  app.use(`${env.API_PREFIX}/enterprise`, enterpriseRouter);
  app.use(`${env.API_PREFIX}/integrations/upstox`, upstoxRouter);
  app.use(`${env.API_PREFIX}/admin/billing`, adminLimiter, adminBillingRouter);
  app.use(`${env.API_PREFIX}/admin/support`, adminLimiter, adminSupportRouter);
  app.use(`${env.API_PREFIX}/admin/pdf-ingest`, adminLimiter, ipoIngestionRouter);
  app.use(`${env.API_PREFIX}/admin/content`, adminLimiter, adminContentRouter);
  app.use(`${env.API_PREFIX}/admin/feedback`, adminLimiter, adminFeedbackRouter);
  app.use(`${env.API_PREFIX}/admin/growth`, adminLimiter, adminGrowthRouter);
  app.use(`${env.API_PREFIX}/admin`, adminLimiter, adminRouter);

  // SEO root endpoints (sitemap.xml & robots.txt)
  app.use('/', seoRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
