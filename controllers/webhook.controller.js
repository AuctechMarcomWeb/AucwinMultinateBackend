import crypto  from 'crypto';
import express  from 'express';
import config   from '../config/index.js';
import { getIntegrationModel, getIntegrationEventModel } from '../models/tenant/Integration.model.js';
import { ingestIntegrationLead } from '../utils/ingest.js';

const GRAPH = 'https://graph.facebook.com/v19.0';

// NOTE: Webhooks are public (no workspace middleware). They look up the workspace
// from the integration's api_key / verify_token stored in the MAIN DB.
// We need to find the right workspace DB from the integration, then pass that db to ingest.
// For simplicity, webhooks query the main Workspace model and open the tenant DB on demand.
import Workspace from '../models/schemas/Workspace.js';
import { getTenantDB } from '../utils/dbManager.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';

async function getDbForWorkspace(workspaceId) {
  const ws = await Workspace.findById(workspaceId).select('dbUri').lean();
  if (!ws) return null;
  const db = await getTenantDB(ws.dbUri);
  registerWorkspaceModels(db);
  return db;
}

// ---- Facebook Verify ----
export const verifyFacebook = async (req, res) => {
  const mode      = req.query['hub.mode'];
  const token     = String(req.query['hub.verify_token'] || '');
  const challenge = req.query['hub.challenge'] || '';
  if (!token) return res.status(403).send('Verification failed');

  // Search all workspace DBs for a matching integration
  const workspaces = await Workspace.find({ is_active: true }).select('_id dbUri').lean();
  for (const ws of workspaces) {
    try {
      const db          = await getTenantDB(ws.dbUri);
      registerWorkspaceModels(db);
      const Integration = getIntegrationModel(db);
      const integ       = await Integration.findOne({ kind: 'facebook', enabled: true, 'config.verify_token': token }).lean();
      if (integ && mode === 'subscribe') return res.status(200).send(String(challenge));
    } catch { /* skip unavailable workspace */ }
  }
  res.status(403).send('Verification failed');
};

// ---- Facebook Receive ----
export const receiveFacebook = [
  express.raw({ type: '*/*', limit: '1mb' }),
  async (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    let body;
    try { body = JSON.parse(raw); } catch { return res.status(400).send('Bad JSON'); }
    if (body.object !== 'page') return res.status(200).send('Ignored');
    if (config.metaAppSecret) {
      const sig      = req.headers['x-hub-signature-256'] || '';
      const expected = 'sha256=' + crypto.createHmac('sha256', config.metaAppSecret).update(raw).digest('hex');
      if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
        return res.status(401).send('Bad signature');
    }
    let created = 0;
    const workspaces = await Workspace.find({ is_active: true }).select('_id dbUri').lean();
    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        if (change.field !== 'leadgen') continue;
        const { leadgen_id, page_id, form_id } = change.value || {};
        for (const ws of workspaces) {
          try {
            const db          = await getTenantDB(ws.dbUri);
            registerWorkspaceModels(db);
            const Integration      = getIntegrationModel(db);
            const IntegrationEvent = getIntegrationEventModel(db);
            const integ = await Integration.findOne({ kind: 'facebook', enabled: true, 'config.page_id': String(page_id) }).lean();
            if (!integ) continue;
            try {
              const r    = await fetch(`${GRAPH}/${leadgen_id}?fields=created_time,field_data,ad_name,campaign_name&access_token=${encodeURIComponent(integ.config.page_access_token)}`);
              const lead = await r.json();
              if (!r.ok) throw new Error(lead?.error?.message || 'Graph API error');
              const f = {};
              for (const fd of lead.field_data || []) f[fd.name] = (fd.values || [])[0] || '';
              const name = f.full_name || [f.first_name, f.last_name].filter(Boolean).join(' ') || 'Facebook lead';
              const skip = ['full_name','first_name','last_name','email','phone_number','phone','company_name'];
              const payload = { name, email: f.email || null, phone: f.phone_number || f.phone || null, company: f.company_name || null, address: [f.street_address, f.city, f.province, f.post_code].filter(Boolean).join(', ') || null, notes: ['Facebook Lead Ad', lead.campaign_name && `Campaign: ${lead.campaign_name}`, lead.ad_name && `Ad: ${lead.ad_name}`, form_id && `Form: ${form_id}`, ...Object.entries(f).filter(([k]) => !skip.includes(k)).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join('\n') };
              await ingestIntegrationLead(db, integ._id, payload, { leadgen_id, form_id, field_data: lead.field_data });
              created++;
            } catch (e) {
              await IntegrationEvent.create({ integration_id: integ._id, status: 'error', detail: String(e.message || e), payload: change.value });
            }
            break; // found the right workspace
          } catch { /* skip unavailable workspace */ }
        }
      }
    }
    res.status(200).json({ ok: true, created });
  },
];

// ---- Website form CORS ----
const hits = new Map();
function rateLimited(ip, max = 10, windowMs = 60_000) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > max;
}

export function websiteCors(req, res, next) {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Headers', 'content-type, x-api-key');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
}

// ---- Website form receive ----
export const receiveWebsiteLead = [
  websiteCors,
  express.json({ limit: '100kb' }),
  async (req, res) => {
    try {
      const ip = req.ip || 'unknown';
      if (rateLimited(ip)) return res.status(429).json({ error: 'Too many requests, try again in a minute.' });
      const key = String(req.headers['x-api-key'] || '');
      if (!key) return res.status(401).json({ error: 'Missing API key' });

      // Find matching integration across all workspace DBs
      const workspaces = await Workspace.find({ is_active: true }).select('_id dbUri').lean();
      let integ = null, db = null;
      for (const ws of workspaces) {
        try {
          const wsDb         = await getTenantDB(ws.dbUri);
          registerWorkspaceModels(wsDb);
          const Integration  = getIntegrationModel(wsDb);
          const found        = await Integration.findOne({ kind: 'website', enabled: true, 'config.api_key': key }).lean();
          if (found) { integ = found; db = wsDb; break; }
        } catch { /* skip */ }
      }
      if (!integ) return res.status(401).json({ error: 'Invalid API key' });

      const origin  = req.headers.origin || '*';
      const allowed = String(integ.config.allowed_origins || '*');
      if (allowed !== '*' && origin !== '*' && !allowed.split(',').map((s) => s.trim()).includes(origin))
        return res.status(403).json({ error: 'Origin not allowed' });

      const b = req.body || {};
      if (b.website_url || b._hp) return res.json({ ok: true });
      const name = String(b.name || '').trim(), email = String(b.email || '').trim(), phone = String(b.phone || '').trim();
      if (!name) return res.status(400).json({ error: 'Name is required' });
      if (!email && !phone) return res.status(400).json({ error: 'Email or phone is required' });
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Email looks invalid' });

      const id = await ingestIntegrationLead(db, integ._id, { name, email: email || null, phone: phone || null, company: b.company || null, address: b.address || null, notes: [b.message && `Message: ${b.message}`, b.page && `Page: ${b.page}`].filter(Boolean).join('\n') || null }, { ...b, ip, origin });
      res.json({ ok: true, id: String(id) });
    } catch (e) {
      console.error('[website-lead]', e);
      res.status(500).json({ error: 'Could not save your enquiry' });
    }
  },
];
