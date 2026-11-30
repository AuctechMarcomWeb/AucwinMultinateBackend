import { Schema, ENUMS, wsRef, nullableRef, str, baseOptions, relation } from '../schemas/base.js';

const ClientSchema = new Schema(
  {
    workspace_id:   wsRef(),
    lead_id:        nullableRef('Lead'),
    name:           { type: String, required: [true, 'Name is required'], trim: true },
    phone:          str,
    email:          str,
    company:        str,
    address:        str,
    service_status: { type: String, enum: ENUMS.serviceStatus, default: 'onboarding' },
    service_name:   str,
    contract_value: { type: Number, default: 0, min: [0, 'Contract value cannot be negative'] },
    notes:          str,
    assigned_to:    nullableRef('User'),
    department_id:  nullableRef('Department'),
    created_by:     nullableRef('User'),
  },
  baseOptions(),
);

ClientSchema.index({ assigned_to: 1 });
ClientSchema.index({ department_id: 1 });
ClientSchema.index({ workspace_id: 1, created_at: -1 });
relation(ClientSchema, 'assignee', 'User', 'assigned_to');

export const getClientModel = (connection) => {
  return connection.models.Client ||
    connection.model('Client', ClientSchema);
};
