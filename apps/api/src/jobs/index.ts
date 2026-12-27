/**
 * Background worker registration interface (BullMQ / Redis extension point).
 * Stage 1 keeps Redis optional; concrete ingestion jobs are added in Stage 2+.
 */
export interface JobQueueContract {
  name: string;
  enqueue(jobName: string, payload: Record<string, unknown>): Promise<void>;
}

export const registeredQueues: JobQueueContract[] = [];
