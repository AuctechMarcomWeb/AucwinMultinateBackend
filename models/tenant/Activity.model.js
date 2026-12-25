import { Schema, ENUMS, wsRef, nullableRef, baseOptions, relation } from '../schemas/base.js';

const ActivitySchema = new Schema(
  {
    workspace_id:  wsRef(),
    lead_id:       nullableRef('Lead'),
    client_id:     nullableRef('Client'),
    type:          { type: String, enum: ENUMS.activityType, default: 'note' },
    title:         { type: String, required: true },
    body:          { type: String, default: null },
    metadata:      { type: Schema.Types.Mixed, default: {} },
    department_id: nullableRef('Department'),
    user_id:       nullableRef('User'),
  },
  baseOptions({
    timestamps: { createdAt: 'created_at', updatedAt: false },
    minimize: false,
  }),
);

ActivitySchema.index({ lead_id: 1, created_at: -1 });
ActivitySchema.index({ client_id: 1, created_at: -1 });
ActivitySchema.index({ user_id: 1, created_at: -1 });
ActivitySchema.index({ workspace_id: 1, type: 1, created_at: -1 });
relation(ActivitySchema, 'user', 'User', 'user_id');

export const getActivityModel = (connection) => {
  return connection.models.Activity ||
    connection.model('Activity', ActivitySchema);
};
