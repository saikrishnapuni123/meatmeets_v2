import dns from 'dns';
import mongoose from 'mongoose';
import { env } from './env';

// Some Windows setups point Node's resolver at 127.0.0.1, which refuses the
// SRV lookup that mongodb+srv:// URIs need. Fall back to public DNS then.
function ensureSrvResolvable() {
  if (!env.MONGO_URI.startsWith('mongodb+srv://')) return;
  const servers = dns.getServers();
  if (servers.every((s) => s === '127.0.0.1' || s === '::1')) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
}

/** `dbName` replaces the database named in MONGO_URI. The tests use it. */
export async function connectDatabase(dbName?: string) {
  ensureSrvResolvable();
  mongoose.set('runValidators', true);
  await mongoose.connect(env.MONGO_URI, { dbName });
  console.log('MongoDB connected');
}
