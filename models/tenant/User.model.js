import mongoose from 'mongoose';
import { Schema, ObjectId, ENUMS, wsRef, nullableRef, str, baseOptions, relation } from '../schemas/base.js';

const UserSchema = new Schema(
  {
    workspace_id:     wsRef(),
    email:            { type: String, required: true, unique: true, lowercase: true, trim: true },
    password_hash:    { type: String, required: true },
    full_name:        { type: String, default: '', trim: true },
    phone:            str,
    role:             { type: String, enum: ENUMS.role, default: 'employee' },
    department_id:    nullableRef('Department'),
    manager_id:       nullableRef('User'),
    designation:      str,
    is_active:        { type: Boolean, default: true },
    is_owner:         { type: Boolean, default: false },
    avatar_url:       str,
    push_tokens:      { type: [String], default: [] },
    token_version:    { type: Number, default: 0 },
    reset_token_hash: { type: String, default: null },
    reset_expires:    { type: Date, default: null },
  },
  baseOptions(),
);

UserSchema.index({ department_id: 1 });
UserSchema.index({ role: 1 });
UserSchema.index({ workspace_id: 1, manager_id: 1 });
relation(UserSchema, 'department', 'Department', 'department_id');

export const getUserModel = (connection) => {
  return connection.models.User ||
    connection.model('User', UserSchema);
};
