import crypto from 'node:crypto';
import type { FeedbackCategory, FeedbackStatus, FeedbackTicket } from '@ipovista/shared-types';

const ticketsStore: FeedbackTicket[] = [];

export function createFeedbackTicket(input: {
  userId: string | null;
  category: FeedbackCategory;
  description: string;
  relatedPath?: string | null;
  relatedIpoSlug?: string | null;
}): FeedbackTicket {
  const ts = new Date().toISOString();
  const ticket: FeedbackTicket = {
    id: `fb-${crypto.randomUUID().slice(0, 8)}`,
    userId: input.userId,
    category: input.category,
    description: input.description,
    relatedPath: input.relatedPath ?? null,
    relatedIpoSlug: input.relatedIpoSlug ?? null,
    status: 'OPEN',
    adminNote: null,
    createdAt: ts,
    updatedAt: ts,
  };
  ticketsStore.unshift(ticket);
  return ticket;
}

export function getFeedbackTicketById(id: string): FeedbackTicket | null {
  return ticketsStore.find((t) => t.id === id) ?? null;
}

export function listAllFeedbackTickets(status?: FeedbackStatus, category?: FeedbackCategory): FeedbackTicket[] {
  return ticketsStore.filter((t) => {
    if (status && t.status !== status) return false;
    if (category && t.category !== category) return false;
    return true;
  });
}

export function updateFeedbackTicket(
  id: string,
  patch: { status: FeedbackStatus; adminNote?: string | null }
): FeedbackTicket | null {
  const ticket = ticketsStore.find((t) => t.id === id);
  if (!ticket) return null;
  ticket.status = patch.status;
  if (patch.adminNote !== undefined) ticket.adminNote = patch.adminNote;
  ticket.updatedAt = new Date().toISOString();
  return ticket;
}

export function getFeedbackCounts() {
  return {
    open: ticketsStore.filter((t) => t.status === 'OPEN').length,
    inReview: ticketsStore.filter((t) => t.status === 'IN_REVIEW' || t.status === 'NEEDS_INFORMATION').length,
    resolved: ticketsStore.filter((t) => t.status === 'RESOLVED').length,
    total: ticketsStore.length,
  };
}
