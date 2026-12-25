import { Schema, ENUMS, wsRef, nullableRef, str, baseOptions, relation } from '../schemas/base.js';

const TaskSchema = new Schema(
  {
    workspace_id:  wsRef(),
    title:         { type: String, required: [true, 'Title is required'], trim: true },
    description:   str,
    status:        { type: String, enum: ENUMS.taskStatus, default: 'todo' },
    priority:      { type: String, enum: ENUMS.priority, default: 'medium' },
    due_at:        { type: Date, default: null },
    lead_id:       nullableRef('Lead'),
    client_id:     nullableRef('Client'),
    assigned_to:   nullableRef('User'),
    department_id: nullableRef('Department'),
    created_by:    nullableRef('User'),
    completed_at:  { type: Date, default: null },
  },
  baseOptions(),
);

TaskSchema.index({ assigned_to: 1 });
TaskSchema.index({ status: 1 });
TaskSchema.index({ workspace_id: 1, status: 1 });
relation(TaskSchema, 'lead', 'Lead', 'lead_id');
relation(TaskSchema, 'client', 'Client', 'client_id');
relation(TaskSchema, 'assignee', 'User', 'assigned_to');

export const getTaskModel = (connection) => {
  return connection.models.Task ||
    connection.model('Task', TaskSchema);
};
