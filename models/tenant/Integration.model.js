import { Schema, ObjectId, ENUMS, wsRef, nullableRef, str, baseOptions } from '../schemas/base.js';

const IntegrationSchema = new Schema(
  {
    workspace_id:   wsRef(),
    kind:           { type: String, enum: ENUMS.integrationKind, required: true },
    name:           { type: String, required: true, trim: true },
    enabled:        { type: Boolean, default: true },
    config:         { type: Schema.Types.Mixed, default: {} },
    assign_to:      nullableRef('User'),
    department_id:  nullableRef('Department'),
    leads_received: { type: Number, default: 0 },
    last_lead_at:   { type: Date, default: null },
    created_by:     nullableRef('User'),
  },
  baseOptions({ minimize: false }),
);

IntegrationSchema.index({ kind: 1, 'config.api_key': 1 });
IntegrationSchema.index({ kind: 1, 'config.page_id': 1 });

export const getIntegrationModel = (connection) => {
  return connection.models.Integration ||
    connection.model('Integration', IntegrationSchema);
};

/* ------------------------------------------------------------------ */

const IntegrationEventSchema = new Schema(
  {
    workspace_id:   wsRef(),
    integration_id: { type: ObjectId, ref: 'Integration', required: true },
    lead_id:        nullableRef('Lead'),
    status:         { type: String, required: true },
    detail:         str,
    payload:        { type: Schema.Types.Mixed, default: null },
  },
  baseOptions({ timestamps: { createdAt: 'created_at', updatedAt: false } }),
);

IntegrationEventSchema.index({ integration_id: 1, created_at: -1 });

export const getIntegrationEventModel = (connection) => {
  return connection.models.IntegrationEvent ||
    connection.model('IntegrationEvent', IntegrationEventSchema);
};
