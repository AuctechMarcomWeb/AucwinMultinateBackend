// Run from the deployed backend, with its environment loaded.
// Default is read-only; --apply changes only a verified workspace URI.
// Example: node scripts/repair-tenant-uri.js rahul crm
import mongoose from 'mongoose';
import config from '../config/index.js';
import Workspace from '../models/schemas/Workspace.js';
import { buildTenantUri, validateTenantUri } from '../utils/tenantUri.js';

const [subdomain, software = 'crm', flag] = process.argv.slice(2);
if (!subdomain || !['crm', 'hr', 'school'].includes(software) || (flag && flag !== '--apply')) {
  console.error('Usage: node scripts/repair-tenant-uri.js <subdomain> <crm|hr|school> [--apply]');
  process.exit(1);
}

let connection;
try {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
  const workspace = await Workspace.findOne({ subdomain, software });
  if (!workspace) throw new Error('Workspace not found');
  let valid = false;
  try { validateTenantUri(workspace.dbUri); valid = true; } catch {}
  if (valid) throw new Error('Stored URI is syntactically valid; investigate its network/authentication before changing it');
  // Legacy versions used the bare subdomain for all software.
  const names = [...new Set([subdomain, software === 'crm' ? subdomain : subdomain + '_' + software])];
  const matches = [];
  for (const name of names) {
    const uri = buildTenantUri(name);
    connection = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false }).asPromise();
    const user = await connection.db.collection('users').findOne({
      workspace_id: workspace._id, role: 'super_admin',
      email: workspace.admin_email, is_active: true
    }, { projection: { _id: 1 } });
    await connection.close();
    connection = null;
    if (user) matches.push({ name, uri });
  }
  if (matches.length !== 1) {
    throw new Error(matches.length === 0
      ? 'No matching active admin found. Workspace may be partially provisioned; manual recovery required. Nothing changed.'
      : 'Multiple matching databases; manual review required. Nothing changed.');
  }
  console.log('Verified workspace and admin in database:', matches[0].name);
  if (flag === '--apply') {
    const result = await Workspace.updateOne({ _id: workspace._id, dbUri: workspace.dbUri }, { $set: { dbUri: matches[0].uri } });
    if (result.modifiedCount !== 1) throw new Error('Record changed concurrently; no repair applied');
    console.log('Workspace URI repaired; retry Direct Login.');
  } else console.log('Dry run only. Add --apply to save the verified URI.');
} catch (error) {
  // Avoid printing raw driver errors that might contain credentials.
  console.error('Recovery stopped:', error.name === 'Error' ? error.message : error.name);
  process.exitCode = 1;
} finally {
  if (connection) await connection.close();
  await mongoose.disconnect();
}
