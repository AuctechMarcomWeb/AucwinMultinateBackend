/**
 * setupOwner.mjs
 * Creates the owner workspace + super admin for CRM login.
 * Run: node scripts/setupOwner.mjs
 */
import '../config/env.js';
import mongoose from 'mongoose';
import bcrypt   from 'bcryptjs';
import Workspace from '../models/schemas/Workspace.js';
import { getTenantDB }             from '../utils/dbManager.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';
import { getUserModel }            from '../models/tenant/User.model.js';

const OWNER = {
  email:     'inairaah@gmail.com',
  password:  '32432434',
  full_name: 'Super Admin',
};

const WS = {
  name:      'AucWin CRM',
  subdomain: 'aucwin-crm',
  software:  'crm',
};

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to main DB:', process.env.MONGODB_URI?.split('@')[1]);

  // ── 1. Create / find workspace ─────────────────────────────
  let workspace = await Workspace.findOne({ subdomain: WS.subdomain, software: WS.software });
  if (!workspace) {
    const dbUri = `${process.env.BASE_DB_URI || process.env.MONGODB_URI.replace(/\/[^/]+$/, '')}/${WS.subdomain}_${WS.software}`;
    workspace = await Workspace.create({ ...WS, dbUri, is_active: true });
    console.log('🏢 Workspace created:', workspace.name, '| DB:', dbUri);
  } else {
    console.log('🔄 Workspace already exists:', workspace.name);
  }

  // ── 2. Connect workspace DB ────────────────────────────────
  const db = await getTenantDB(workspace.dbUri);
  registerWorkspaceModels(db, 'crm');
  const User = getUserModel(db);

  // ── 3. Create / update super admin ────────────────────────
  const hash = await bcrypt.hash(OWNER.password, 10);
  const existing = await User.findOne({ email: OWNER.email });
  if (existing) {
    existing.password_hash = hash;
    existing.role          = 'super_admin';
    existing.is_active     = true;
    existing.is_owner      = true;
    await existing.save();
    console.log('🔄 Owner updated:', existing.email);
  } else {
    const user = await User.create({
      workspace_id:  workspace._id,
      email:         OWNER.email,
      password_hash: hash,
      full_name:     OWNER.full_name,
      role:          'super_admin',
      is_active:     true,
      is_owner:      true,
    });
    console.log('🚀 Owner created:', user.email);
  }

  console.log('\n✅ Done!');
  console.log('   Login email:    ', OWNER.email);
  console.log('   Password:       ', OWNER.password);
  console.log('   x-workspace-id: ', WS.subdomain);
  console.log('   x-software:      crm');

  await mongoose.disconnect();
}

run().catch(e => { console.error(e); process.exit(1); });
