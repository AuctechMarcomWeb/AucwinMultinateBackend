import { Schema, ObjectId, ENUMS, wsRef, nullableRef, baseOptions, relation } from '../schemas/base.js';

const ChatChannelSchema = new Schema(
  {
    workspace_id:  wsRef(),
    type:          { type: String, enum: ENUMS.channelType, default: 'group' },
    name:          { type: String, default: null },
    department_id: nullableRef('Department'),
    direct_key:    { type: String, default: undefined },
    created_by:    nullableRef('User'),
  },
  baseOptions({ timestamps: { createdAt: 'created_at', updatedAt: false } }),
);

ChatChannelSchema.index({ direct_key: 1 }, { unique: true, sparse: true });

export const getChatChannelModel = (connection) => {
  return connection.models.ChatChannel ||
    connection.model('ChatChannel', ChatChannelSchema);
};

/* ------------------------------------------------------------------ */

const ChatMemberSchema = new Schema(
  {
    workspace_id: wsRef(),
    channel_id:   { type: ObjectId, ref: 'ChatChannel', required: true },
    user_id:      { type: ObjectId, ref: 'User', required: true },
    last_read_at: { type: Date, default: () => new Date() },
  },
  baseOptions({ timestamps: false }),
);

ChatMemberSchema.index({ channel_id: 1, user_id: 1 }, { unique: true });
ChatMemberSchema.index({ user_id: 1 });

export const getChatMemberModel = (connection) => {
  return connection.models.ChatMember ||
    connection.model('ChatMember', ChatMemberSchema);
};

/* ------------------------------------------------------------------ */

const ChatMessageSchema = new Schema(
  {
    workspace_id: wsRef(),
    channel_id:   { type: ObjectId, ref: 'ChatChannel', required: true },
    user_id:      { type: ObjectId, ref: 'User', required: true },
    body:         { type: String, required: true, maxlength: 4000 },
    lead_id:      nullableRef('Lead'),
    client_id:    nullableRef('Client'),
  },
  baseOptions({ timestamps: { createdAt: 'created_at', updatedAt: false } }),
);

ChatMessageSchema.index({ channel_id: 1, created_at: -1 });
relation(ChatMessageSchema, 'user', 'User', 'user_id');
relation(ChatMessageSchema, 'lead', 'Lead', 'lead_id');
relation(ChatMessageSchema, 'client', 'Client', 'client_id');

export const getChatMessageModel = (connection) => {
  return connection.models.ChatMessage ||
    connection.model('ChatMessage', ChatMessageSchema);
};
