import crypto from 'node:crypto';
import { Router } from 'express';
import type { AllotmentOutcomeRecord, RegistrarInfo } from '@ipovista/shared-types';
import { manualAllotmentSchema } from '@ipovista/validation';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateBody } from '../../middleware/validate.js';
import { resolveOwnerId } from '../documents/document.repository.js';

/**
 * Provider-independent registrar directory.
 * None are falsely marked `apiSupported: true` because Indian registrars
 * protect allotment lookup forms with auth/CAPTCHAs that IPOVISTA never bypasses.
 */
export const REGISTRAR_DIRECTORY: RegistrarInfo[] = [
  {
    id: 'link-intime',
    name: 'MUFG Intime (formerly Link Intime India)',
    officialPortalUrl: 'https://linkintime.co.in/initial_offer/public-issues.html',
    apiSupported: false,
    availabilityNote: 'No verified free public API. Check directly on the official portal.',
  },
  {
    id: 'kfintech',
    name: 'KFin Technologies Ltd.',
    officialPortalUrl: 'https://ris.kfintech.com/ipostatus/',
    apiSupported: false,
    availabilityNote: 'No verified free public API. Check directly on the official portal.',
  },
  {
    id: 'bigshare',
    name: 'Bigshare Services Pvt. Ltd.',
    officialPortalUrl: 'https://www.bigshareonline.com/ipo_Allotment.html',
    apiSupported: false,
    availabilityNote: 'No verified free public API. Check directly on the official portal.',
  },
];

const outcomesStore = new Map<string, AllotmentOutcomeRecord>();

export const allotmentRouter = Router();

allotmentRouter.get('/registrars', (req, res) => {
  sendSuccess(res, REGISTRAR_DIRECTORY, 200, { requestId: req.requestId });
});

allotmentRouter.get('/', (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const outcomes = Array.from(outcomesStore.values())
    .filter((o) => o.userId === userId)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  sendSuccess(
    res,
    { outcomes, registrars: REGISTRAR_DIRECTORY },
    200,
    {
      requestId: req.requestId,
      notice:
        'Manual entries are clearly marked USER_ENTERED. IPOVISTA never simulates registrar allotment lookups or stores PAN/UPI PINs.',
    }
  );
});

allotmentRouter.get('/:ipoId', (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const ipoId = String(req.params.ipoId);
  const outcomes = Array.from(outcomesStore.values()).filter(
    (o) => o.userId === userId && o.ipoSlug === ipoId
  );
  sendSuccess(res, outcomes, 200, {
    requestId: req.requestId,
    dataStatus: outcomes.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
  });
});

allotmentRouter.post('/manual-result', validateBody(manualAllotmentSchema), (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const body = req.body;
  const record: AllotmentOutcomeRecord = {
    id: `alt-${crypto.randomUUID().slice(0, 10)}`,
    userId,
    ipoSlug: body.ipoSlug,
    companyName: body.companyName,
    outcome: body.outcome,
    allottedQuantity: body.allottedQuantity ?? null,
    refundStatus: body.refundStatus,
    dematCreditStatus: body.dematCreditStatus,
    dataOrigin: 'USER_ENTERED', // Never impersonates OFFICIAL_VERIFIED
    referenceNote: body.referenceNote ?? null,
    recordedAt: new Date().toISOString(),
  };
  outcomesStore.set(record.id, record);
  sendSuccess(res, record, 201, { requestId: req.requestId });
});
