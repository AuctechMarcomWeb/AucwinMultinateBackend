import { getMasterModel } from '../models/tenant/Master.model.js';

export const DEFAULTS = {
  lead_source:  [{ key:'website',label:'Website' },{ key:'referral',label:'Referral' },{ key:'social_media',label:'Social Media' },{ key:'facebook',label:'Facebook' },{ key:'phone',label:'Phone' },{ key:'walk_in',label:'Walk-in' },{ key:'advertisement',label:'Advertisement' },{ key:'other',label:'Other' }],
  followup_type:[{ key:'call',label:'Call' },{ key:'meeting',label:'Meeting' },{ key:'reminder',label:'Reminder' },{ key:'email',label:'Email' },{ key:'whatsapp',label:'WhatsApp' }],
  designation:  [{ key:'sales_executive',label:'Sales Executive' },{ key:'senior_sales_executive',label:'Senior Sales Executive' },{ key:'team_lead',label:'Team Lead' },{ key:'telecaller',label:'Telecaller' },{ key:'manager',label:'Manager' }],
};
export const TYPES = Object.keys(DEFAULTS);

export const slugify = (label) => String(label || '').trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0, 60);

export async function uniqueKey(db, workspaceId, type, base) {
  const Master = getMasterModel(db);
  let key = base || 'item', n = 1;
  while (await Master.exists({ workspace_id: workspaceId, type, key })) key = `${base}_${++n}`;
  return key;
}

export async function seedMastersForWorkspace(db, workspaceId) {
  const Master = getMasterModel(db);
  let created = 0;
  for (const type of TYPES) {
    const existing = await Master.countDocuments({ workspace_id: workspaceId, type });
    if (existing > 0) continue;
    await Master.insertMany(DEFAULTS[type].map((m, i) => ({ workspace_id: workspaceId, type, key: m.key, label: m.label, position: i })));
    created++;
  }
  return created;
}

/** Set of valid keys for one master type in a workspace (for validation). */
export async function masterKeySet(db, workspaceId, type) {
  const Master = getMasterModel(db);
  const rows = await Master.find({ workspace_id: workspaceId, type }).select('key').lean();
  return new Set(rows.map((r) => r.key));
}
