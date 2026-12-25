/**
 * Tenant DB connection pool.
 * Each workspace gets its own MongoDB connection, cached by dbUri.
 * Promises are cached (not connections) to avoid race conditions where
 * two simultaneous requests both see an empty cache and create duplicates.
 */
import mongoose from 'mongoose';

const connectionPromises = {};

/**
 * Get (or create) a Mongoose connection for the given dbUri.
 * @param {string} dbUri - Full MongoDB URI for this workspace's database.
 * @returns {Promise<mongoose.Connection>}
 */
export const getTenantDB = async (dbUri) => {
  if (!dbUri) throw new Error('getTenantDB: dbUri is required');

  // Return cached promise so concurrent requests share one connection attempt
  if (connectionPromises[dbUri]) return connectionPromises[dbUri];

  connectionPromises[dbUri] = (async () => {
    try {
      const conn = mongoose.createConnection(dbUri);

      await new Promise((resolve, reject) => {
        conn.once('connected', () => {
          console.log(`✅ Workspace DB connected: ${dbUri.replace(/\/\/[^@]*@/, '//***@')}`);
          resolve();
        });
        conn.once('error', (err) => {
          console.error(`❌ Workspace DB error: ${dbUri.replace(/\/\/[^@]*@/, '//***@')}`, err.message);
          delete connectionPromises[dbUri]; // allow retry
          reject(err);
        });
      });

      return conn;
    } catch (err) {
      delete connectionPromises[dbUri];
      throw err;
    }
  })();

  return connectionPromises[dbUri];
};
