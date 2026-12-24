import mongoose from 'mongoose';

function splitUri(value) {
  if (typeof value !== 'string') throw new Error('MongoDB URI is missing');
  const match = value.trim().match(/^(mongodb(?:\+srv)?:\/\/[^/?#]+)(?:\/([^?#]*))?(?:\?([^#]*))?$/);
  if (!match) throw new Error('Invalid MongoDB URI format');
  return { authority: match[1], path: match[2] || '', params: new URLSearchParams(match[3] || '') };
}

function parameter(params, key) {
  return [...params.keys()].find(k => k.toLowerCase() === key.toLowerCase());
}

function validate(uri) {
  try { new mongoose.mongo.MongoClient(uri); }
  catch { throw new Error('Invalid MongoDB connection URI or options'); }
  return uri;
}

export function buildTenantUri(dbName, base = process.env.BASE_DB_URI, main = process.env.MONGODB_URI) {
  if (!/^[a-z0-9_-]{1,63}$/.test(dbName)) throw new Error('Invalid tenant database name');
  const source = splitUri(base?.trim() || main);
  const primary = main?.trim() ? splitUri(main) : null;
  if (primary && primary.authority === source.authority) {
    for (const key of primary.params.keys()) {
      if (!parameter(source.params, key)) {
        for (const value of primary.params.getAll(key)) source.params.append(key, value);
      }
    }
    // A standard MongoDB URI without authSource authenticates against its
    // original database. SRV URIs may get authSource from DNS; leave them intact.
    if (source.authority.startsWith('mongodb://') && source.authority.includes('@') && !parameter(source.params, 'authSource')) {
      source.params.set('authSource', primary.path || 'admin');
    }
  }
  const query = source.params.toString();
  return validate(source.authority + '/' + dbName + (query ? '?' + query : ''));
}

export function validateTenantUri(value) {
  const uri = splitUri(value);
  if (!uri.path || uri.path.includes('/')) throw new Error('Tenant URI must contain one database name');
  return validate(value.trim());
}
