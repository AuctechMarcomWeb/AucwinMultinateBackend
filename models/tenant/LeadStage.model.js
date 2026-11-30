import { Schema, wsRef, baseOptions } from '../schemas/base.js';

const LeadStageSchema = new Schema(
  {
    workspace_id: wsRef(),
    key:      { type: String, required: true, trim: true },
    label:    { type: String, required: true, trim: true },
    color:    { type: String, default: '#64748B' },
    position: { type: Number, default: 0 },
    is_open:  { type: Boolean, default: true },
    role:     { type: String, enum: ['new', 'won', 'junk', null], default: null },
  },
  baseOptions(),
);

LeadStageSchema.index({ workspace_id: 1, key: 1 }, { unique: true });
LeadStageSchema.index({ workspace_id: 1, position: 1 });

export const getLeadStageModel = (connection) => {
  return connection.models.LeadStage ||
    connection.model('LeadStage', LeadStageSchema);
};
