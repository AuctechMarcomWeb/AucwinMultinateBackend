import { Schema, wsRef, baseOptions } from '../schemas/base.js';

const MasterSchema = new Schema(
  {
    workspace_id: wsRef(),
    type:     { type: String, required: true, trim: true },
    key:      { type: String, required: true, trim: true },
    label:    { type: String, required: true, trim: true },
    color:    { type: String, default: null },
    position: { type: Number, default: 0 },
  },
  baseOptions(),
);

MasterSchema.index({ workspace_id: 1, type: 1, key: 1 }, { unique: true });
MasterSchema.index({ workspace_id: 1, type: 1, position: 1 });

export const getMasterModel = (connection) => {
  return connection.models.Master ||
    connection.model('Master', MasterSchema);
};
