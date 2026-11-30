import { Schema, wsRef, baseOptions } from '../schemas/base.js';

const DepartmentSchema = new Schema(
  {
    workspace_id: wsRef(),
    name:         { type: String, required: true, trim: true },
  },
  baseOptions({ timestamps: { createdAt: 'created_at', updatedAt: false } }),
);

DepartmentSchema.index({ workspace_id: 1, name: 1 }, { unique: true });

export const getDepartmentModel = (connection) => {
  return connection.models.Department ||
    connection.model('Department', DepartmentSchema);
};
