import { Schema, ObjectId, ENUMS, wsRef, baseOptions } from '../schemas/base.js';

const TodoSchema = new Schema(
  {
    workspace_id: wsRef(),
    user_id:      { type: ObjectId, ref: 'User', required: true },
    title:        { type: String, required: [true, 'Title is required'], trim: true, maxlength: 300 },
    done:         { type: Boolean, default: false },
    due_at:       { type: Date, default: null },
    priority:     { type: String, enum: ENUMS.priority, default: 'medium' },
    position:     { type: Number, default: 0 },
  },
  baseOptions(),
);

TodoSchema.index({ user_id: 1, done: 1, position: 1 });

export const getTodoModel = (connection) => {
  return connection.models.Todo ||
    connection.model('Todo', TodoSchema);
};
