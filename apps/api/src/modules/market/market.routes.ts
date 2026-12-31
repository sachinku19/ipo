import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { smartCacheHeaders } from '../../middleware/cacheHeaders.js';
import { handleMarketOverview } from './market.controller.js';
import { getLiveStockQuote, resolveIndianSymbol } from './marketQuote.service.js';
import { getMarketIndicesSnapshot } from './marketIndices.service.js';
import { getTopGainersSnapshot } from './marketTopGainers.service.js';

export const marketRouter = Router();

marketRouter.get('/overview', smartCacheHeaders(30, 60), asyncHandler(handleMarketOverview));

marketRouter.get(
  '/indices',
  smartCacheHeaders(12, 30),
  asyncHandler(async (req, res) => {
    const snapshot = await getMarketIndicesSnapshot();
    sendSuccess(res, snapshot, 200, {
      requestId: req.requestId,
      dataStatus: snapshot.indices.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
    });
  })
);

marketRouter.get(
  '/top-gainers',
  smartCacheHeaders(20, 40),
  asyncHandler(async (req, res) => {
    const snapshot = await getTopGainersSnapshot();
    sendSuccess(res, snapshot, 200, {
      requestId: req.requestId,
      dataStatus: snapshot.trackedCount > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
    });
  })
);

marketRouter.get(
  '/quote-search',
  smartCacheHeaders(300, 600),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (!q || q.length < 2) {
      throw HttpErrors.badRequest('Query parameter "q" must be at least 2 characters.');
    }
    const yahooSymbol = await resolveIndianSymbol(q);
    sendSuccess(res, { query: q, yahooSymbol }, 200, {
      requestId: req.requestId,
      dataStatus: yahooSymbol ? 'AVAILABLE' : 'UNAVAILABLE',
    });
  })
);

marketRouter.get(
  '/quote/:symbol',
  smartCacheHeaders(20, 40),
  asyncHandler(async (req, res) => {
    const symbol = String(req.params.symbol ?? '').trim();
    const range = req.query.range ? String(req.query.range) : '1d';
    const exchangeHint = req.query.exchange ? String(req.query.exchange) : undefined;
    const fallbackName = req.query.name ? String(req.query.name) : undefined;

    if (!symbol && !fallbackName) {
      throw HttpErrors.badRequest('Stock symbol is required.');
    }

    const quote = await getLiveStockQuote({ symbol, range, exchangeHint, fallbackName });
    if (!quote) {
      throw HttpErrors.notFound(`Live NSE/BSE quote not found for "${symbol || fallbackName}".`);
    }

    sendSuccess(res, quote, 200, {
      requestId: req.requestId,
      dataStatus: 'AVAILABLE',
    });
  })
);
