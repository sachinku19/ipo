import mongoose from 'mongoose';
import { env } from '../config/env.js';

let connected = false;

export async function connectDatabase(): Promise<boolean> {
  if (!env.MONGODB_URI) {
    console.info('[db] MONGODB_URI not configured; database connection skipped for Stage 1.');
    return false;
  }

  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: env.MONGODB_CONNECT_TIMEOUT_MS,
      maxPoolSize: 10,
      minPoolSize: 1,
      maxIdleTimeMS: 30_000,
      socketTimeoutMS: 20_000,
    });
    connected = true;
    console.info('[db] Connected to MongoDB.');
    return true;
  } catch (err) {
    connected = false;
    console.warn(`[db] MongoDB connection unavailable (${(err as Error).message}).`);
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (connected) {
    await mongoose.disconnect();
    connected = false;
  }
}

export function getDatabaseStatus() {
  const isConnected = connected && mongoose.connection.readyState === 1;
  return {
    configured: Boolean(env.MONGODB_URI),
    connected: isConnected,
    status: isConnected ? ('connected' as const) : ('disconnected' as const),
  };
}
