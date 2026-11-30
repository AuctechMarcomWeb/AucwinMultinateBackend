import { getLeadStageModel } from '../models/tenant/LeadStage.model.js';

export const DEFAULT_STAGES = [
  { key:'new_lead',           label:'New Lead',           color:'#1E8F99', is_open:true,  role:'new'  },
  { key:'prospect',           label:'Prospect',           color:'#1E8F99', is_open:true               },
  { key:'follow_up',          label:'Follow Up',          color:'#6B4A9E', is_open:true               },
  { key:'qualified',          label:'Qualified',          color:'#B7791F', is_open:true               },
  { key:'meeting_scheduled',  label:'Meeting Scheduled',  color:'#2563EB', is_open:true               },
  { key:'rspv',               label:'RSVP',               color:'#7C3AED', is_open:true               },
  { key:'meeting_done',       label:'Meeting Done',       color:'#0D9488', is_open:true               },
  { key:'sale_done',          label:'Sale Done',          color:'#2F7D4A', is_open:false, role:'won'  },
  { key:'unreachable',        label:'Unreachable',        color:'#64748B', is_open:true               },
  { key:'dnp',                label:'DNP',                color:'#D97706', is_open:true               },
  { key:'not_interested',     label:'Not Interested',     color:'#DC2626', is_open:false              },
  { key:'hanged_up',          label:'Hanged Up',          color:'#E11D48', is_open:false              },
  { key:'junk',               label:'Junk',               color:'#94A3B8', is_open:false, role:'junk' },
];

export const slugify = (label) => String(label || '').trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0, 60);

export async function uniqueKey(db, workspaceId, base) {
  const LeadStage = getLeadStageModel(db);
  let key = base || 'stage', n = 1;
  while (await LeadStage.exists({ workspace_id: workspaceId, key })) key = `${base}_${++n}`;
  return key;
}

export async function seedStagesForWorkspace(db, workspaceId) {
  const LeadStage = getLeadStageModel(db);
  const existing = await LeadStage.countDocuments({ workspace_id: workspaceId });
  if (existing > 0) return 0;
  await LeadStage.insertMany(DEFAULT_STAGES.map((s, i) => ({ workspace_id: workspaceId, key: s.key, label: s.label, color: s.color, position: i, is_open: s.is_open, role: s.role || null })));
  return DEFAULT_STAGES.length;
}
