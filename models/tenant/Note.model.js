import { Schema, ENUMS, wsRef, nullableRef, baseOptions, relation } from '../schemas/base.js';

const NoteSchema = new Schema(
  {
    workspace_id:  wsRef(),
    title:         { type: String, default: '' },
    body:           { type: String, default: '' },
    color:          { type: String, enum: ENUMS.noteColor, default: 'yellow' },
    pinned:         { type: Boolean, default: false },
    lead_id:        nullableRef('Lead'),
    client_id:      nullableRef('Client'),
    assigned_to:    nullableRef('User'),
    department_id:  nullableRef('Department'),
    created_by:     nullableRef('User'),
  },
  baseOptions(),
);

NoteSchema.index({ assigned_to: 1, pinned: -1, updated_at: -1 });
relation(NoteSchema, 'lead', 'Lead', 'lead_id');
relation(NoteSchema, 'client', 'Client', 'client_id');
relation(NoteSchema, 'owner', 'User', 'assigned_to');

export const getNoteModel = (connection) => {
  return connection.models.Note ||
    connection.model('Note', NoteSchema);
};
