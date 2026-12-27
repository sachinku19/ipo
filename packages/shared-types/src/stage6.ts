export interface WatchlistItemRecord {
  id: string;
  userId: string;
  ipoSlug: string;
  companyName: string;
  notes: string | null;
  targetPriceNote: number | null; // Personal preference only
  tag: string | null;
  addedAt: string;
  updatedAt: string;
}

export type ApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'MANDATE_PENDING'
  | 'MANDATE_APPROVED'
  | 'MANDATE_FAILED'
  | 'APPLICATION_CONFIRMED'
  | 'ALLOTMENT_PENDING'
  | 'ALLOTTED'
  | 'PARTIALLY_ALLOTTED'
  | 'NOT_ALLOTTED'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'LISTED'
  | 'CANCELLED';

export interface ApplicationEventRecord {
  id: string;
  applicationId: string;
  previousStatus: ApplicationStatus | null;
  newStatus: ApplicationStatus;
  timestamp: string;
  source: 'USER' | 'SYSTEM';
  actor: string;
  note: string | null;
}

export interface ApplicationRecord {
  id: string;
  userId: string;
  ipoSlug: string;
  companyName: string;
  applicationDate: string;
  category: 'RETAIL' | 'SHNI' | 'BHNI' | 'EMPLOYEE' | 'SHAREHOLDER';
  lots: number;
  lotSize: number;
  appliedQuantity: number;
  appliedPrice: number;
  totalAmount: number;
  upiMandateStatus: 'PENDING' | 'APPROVED' | 'FAILED' | 'NOT_APPLICABLE';
  applicationRef: string | null; // Optional non-sensitive label (NEVER PIN/OTP/bank creds)
  registrarName: string | null;
  notes: string | null;
  status: ApplicationStatus;
  createdAt: string;
  updatedAt: string;
}

export type AllotmentDataOrigin =
  | 'OFFICIAL_VERIFIED'
  | 'USER_ENTERED'
  | 'THIRD_PARTY'
  | 'UNAVAILABLE';

export interface AllotmentOutcomeRecord {
  id: string;
  userId: string;
  ipoSlug: string;
  companyName: string;
  outcome: 'ALLOTTED' | 'PARTIALLY_ALLOTTED' | 'NOT_ALLOTTED' | 'PENDING';
  allottedQuantity: number | null;
  refundStatus: 'PENDING' | 'REFUNDED' | 'NOT_APPLICABLE';
  dematCreditStatus: 'PENDING' | 'CREDITED' | 'NOT_APPLICABLE';
  dataOrigin: AllotmentDataOrigin;
  referenceNote: string | null;
  recordedAt: string;
}

export interface RegistrarInfo {
  id: string;
  name: string;
  officialPortalUrl: string;
  apiSupported: boolean;
  availabilityNote: string;
}

export interface PortfolioEntryRecord {
  id: string;
  userId: string;
  ipoSlug: string;
  companyName: string;
  appliedQuantity: number;
  allottedQuantity: number;
  issuePrice: number;
  investmentValue: number; // allottedQuantity * issuePrice
  listingPrice: number | null;
  currentPrice: number | null;
  currentPriceSource: 'USER_MANUAL' | 'VERIFIED_MARKET' | 'UNAVAILABLE';
  currentPriceAt: string | null;
  exitPrice: number | null;
  exitDate: string | null;
  charges: number;
  unrealizedPnl: number | null;
  realizedPnl: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioPerformanceSummary {
  totalEntries: number;
  totalAllottedShares: number;
  totalInvestmentValue: number;
  totalCurrentValue: number | null;
  totalUnrealizedPnl: number | null;
  totalRealizedPnl: number;
  entriesWithLivePrice: number;
  entriesExited: number;
}

export type NotificationCategory =
  | 'IPO_ANNOUNCED'
  | 'IPO_OPENING_SOON'
  | 'IPO_CLOSING_SOON'
  | 'SUBSCRIPTION_MILESTONE'
  | 'GMP_UPDATE'
  | 'ALLOTMENT_REMINDER'
  | 'ALLOTMENT_AVAILABLE'
  | 'REFUND_REMINDER'
  | 'DEMAT_CREDIT_REMINDER'
  | 'LISTING_REMINDER'
  | 'WATCHLIST_UPDATE'
  | 'AI_REPORT_COMPLETED';

export interface NotificationRecord {
  id: string;
  userId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  ipoSlug: string | null;
  isRead: boolean;
  priority: 'LOW' | 'NORMAL' | 'HIGH';
  source: string;
  dedupeKey: string | null;
  createdAt: string;
}

export interface NotificationPreferencesRecord {
  userId: string;
  globalMute: boolean;
  ipoOpeningAlerts: boolean;
  ipoClosingReminders: boolean;
  allotmentReminders: boolean;
  listingReminders: boolean;
  subscriptionUpdates: boolean;
  gmpUpdates: boolean;
  watchlistNotifications: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
  updatedAt: string;
}

export interface DeviceRegistrationRecord {
  id: string;
  userId: string;
  platform: 'WEB' | 'ANDROID';
  tokenHash: string;
  provider: 'FCM_PENDING' | 'WEB_PUSH_PENDING';
  registeredAt: string;
}
