/**
 * connectWebsite.js
 *
 * Ek-baar chalane wala script:
 *   1. Main DB se pehla active CRM workspace dhundta hai
 *   2. Us workspace DB mein Website Integration create karta hai (agar pehle se nahi hai)
 *   3. API key Aucwin-web/js/main.js mein automatically inject karta hai
 *
 * Usage:
 *   node scripts/connectWebsite.js
 */

import path    from 'path';
import fs      from 'fs';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import crypto   from 'crypto';
import dotenv   from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const MONGO_MAIN = 'mongodb+srv://AWSM-ERP:awsmerp@cluster0.yjpvj5y.mongodb.net/aucwin-crm-main';
const MAIN_JS   = path.resolve(__dirname, '../../Aucwin-web/js/main.js');
const LOCAL_WEBHOOK = 'http://localhost:5000/api/webhooks/website-lead';

/* ── Minimal schemas (no model files needed) ── */
const WorkspaceSchema = new mongoose.Schema({ name:String, subdomain:String, dbUri:String, software:String, is_active:Boolean }, { strict:false });
const IntegrationSchema = new mongoose.Schema({
  workspace_id: mongoose.Schema.Types.ObjectId,
  kind: String, name: String, enabled: Boolean,
  config: mongoose.Schema.Types.Mixed,
  assign_to: { type: mongoose.Schema.Types.ObjectId, default: null },
  department_id: { type: mongoose.Schema.Types.ObjectId, default: null },
  leads_received: { type: Number, default: 0 },
}, { strict: false });
const UserSchema = new mongoose.Schema({ role:String, is_active:Boolean, full_name:String, email:String }, { strict:false });

async function run() {
  /* 1 — connect main DB */
  await mongoose.connect(MONGO_MAIN);
  console.log('✅ Connected to main DB');

  const Workspace = mongoose.model('Workspace', WorkspaceSchema);

  /* 2 — find first active CRM workspace (software field optional) */
  // "aucwincompany" ko priority do — wahi CRM app use karta hai
  let ws = await Workspace.findOne({ is_active: true, subdomain: 'aucwincompany' }).lean();
  if (!ws) ws = await Workspace.findOne({ is_active: true, software: 'crm', dbUri: { $exists: true, $ne: null } }).lean();
  if (!ws) ws = await Workspace.findOne({ is_active: true }).lean();
  if (!ws) {
    console.error('❌ No active workspace found in main DB');
    process.exit(1);
  }
  console.log(`🏢 Workspace: ${ws.name} (${ws.subdomain}) → ${ws.dbUri}`);

  /* 3 — connect tenant DB */
  const tenantConn = await mongoose.createConnection(ws.dbUri).asPromise();
  const Integration = tenantConn.model('Integration', IntegrationSchema);
  const User        = tenantConn.model('User', UserSchema);

  /* 4 — check if website integration already exists */
  let integ = await Integration.findOne({ kind: 'website', enabled: true }).lean();

  if (integ) {
    console.log(`ℹ️  Website integration already exists: "${integ.name}"`);
    console.log(`🔑 API key: ${integ.config?.api_key}`);
  } else {
    /* find super_admin to assign leads to */
    const superAdmin = await User.findOne({ role: 'super_admin', is_active: true }).lean();

    integ = await Integration.create({
      workspace_id:   ws._id,
      kind:           'website',
      name:           'AucWin Website Form',
      enabled:        true,
      config: {
        api_key:          'wk_live_' + crypto.randomBytes(16).toString('hex'),
        allowed_origins:  '*',
      },
      assign_to:      superAdmin?._id || null,
      department_id:  null,
      leads_received: 0,
    });
    console.log(`✅ Website integration created: "${integ.name}"`);
    console.log(`🔑 API key: ${integ.config.api_key}`);
  }

  const apiKey = integ.config?.api_key;
  if (!apiKey) { console.error('❌ No API key found'); process.exit(1); }

  /* 5 — patch main.js */
  if (!fs.existsSync(MAIN_JS)) {
    console.error(`❌ main.js not found at: ${MAIN_JS}`);
    process.exit(1);
  }

  let src = fs.readFileSync(MAIN_JS, 'utf8');

  // Replace API_KEY line
  src = src.replace(
    /var API_KEY\s*=\s*["'][^"']*["'];/,
    `var API_KEY = "${apiKey}";`,
  );
  // Replace API_URL line (point to local backend)
  src = src.replace(
    /var API_URL\s*=\s*["'][^"']*["'];/,
    `var API_URL = "${LOCAL_WEBHOOK}";`,
  );

  fs.writeFileSync(MAIN_JS, src, 'utf8');
  console.log(`✅ main.js updated`);
  console.log(`   API_KEY = "${apiKey}"`);
  console.log(`   API_URL = "${LOCAL_WEBHOOK}"`);
  console.log('');
  console.log('🎉 Done! Website form ab localhost:3000 se leads CRM mein bhejega.');
  console.log('   CRM app → Leads page pe source: "website" ke saath lead dikhega.');

  await tenantConn.close();
  await mongoose.disconnect();
}

run().catch(e => { console.error(e); process.exit(1); });
