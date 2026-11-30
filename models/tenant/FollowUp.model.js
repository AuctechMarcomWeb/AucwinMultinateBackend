import { Schema, ObjectId, ENUMS, wsRef, nullableRef, str, baseOptions, relation } from '../schemas/base.js';

const FollowUpSchema = new Schema(
  {
    workspace_id:  wsRef(),
    lead_id:       nullableRef('Lead'),
    client_id:     nullableRef('Client'),
    type:          { type: String, default: 'call', trim: true },
    title:         { type: String, required: [true, 'Title is required'], trim: true },
    due_at:        { type: Date, required: [true, 'Date is required'] },
    ends_at:       { type: Date, default: null },
    status:        { type: String, enum: ENUMS.followupStatus, default: 'pending' },
    notes:         str,
    outcome:       str,
    location:      str,
    meeting_link:  str,
    attendees:     { type: [{ type: ObjectId, ref: 'User' }], default: [] },
    assigned_to:   nullableRef('User'),
    department_id: nullableRef('Department'),
    created_by:    nullableRef('User'),
    notified_at:   { type: Date, default: null },
    completed_at:  { type: Date, default: null },
  },
  baseOptions(),
);

FollowUpSchema.index({ status: 1, due_at: 1 });
FollowUpSchema.index({ workspace_id: 1, due_at: 1 });
FollowUpSchema.index({ assigned_to: 1 });
FollowUpSchema.index({ lead_id: 1 });
FollowUpSchema.index({ client_id: 1 });
relation(FollowUpSchema, 'lead', 'Lead', 'lead_id');
relation(FollowUpSchema, 'client', 'Client', 'client_id');
relation(FollowUpSchema, 'assignee', 'User', 'assigned_to');

export const getFollowUpModel = (connection) => {
  return connection.models.FollowUp ||
    connection.model('FollowUp', FollowUpSchema);
};
