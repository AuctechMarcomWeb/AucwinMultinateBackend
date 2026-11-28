const { mongoose, Schema, ObjectId, ENUMS, wsRef, nullableRef, baseOptions, relation } = require("./base");

// ---------------- ChatChannel ----------------
const channelSchema = new Schema(
  {
    workspace_id: wsRef(),
    type: { type: String, enum: ENUMS.channelType, default: "group" },
    name: { type: String, default: null },
    department_id: nullableRef("Department"),
    direct_key: { type: String, default: undefined },
    created_by: nullableRef("User"),
  },
  baseOptions({ timestamps: { createdAt: "created_at", updatedAt: false } }),
);
channelSchema.index({ direct_key: 1 }, { unique: true, sparse: true });
const ChatChannel = mongoose.model("ChatChannel", channelSchema);

// ---------------- ChatMember ----------------
const memberSchema = new Schema(
  {
    workspace_id: wsRef(),
    channel_id: { type: ObjectId, ref: "ChatChannel", required: true },
    user_id: { type: ObjectId, ref: "User", required: true },
    last_read_at: { type: Date, default: () => new Date() },
  },
  baseOptions({ timestamps: false }),
);
memberSchema.index({ channel_id: 1, user_id: 1 }, { unique: true });
memberSchema.index({ user_id: 1 });
const ChatMember = mongoose.model("ChatMember", memberSchema);

// ---------------- ChatMessage ----------------
const messageSchema = new Schema(
  {
    workspace_id: wsRef(),
    channel_id: { type: ObjectId, ref: "ChatChannel", required: true },
    user_id: { type: ObjectId, ref: "User", required: true },
    body: { type: String, required: true, maxlength: 4000 },
    lead_id: nullableRef("Lead"),
    client_id: nullableRef("Client"),
  },
  baseOptions({ timestamps: { createdAt: "created_at", updatedAt: false } }),
);
messageSchema.index({ channel_id: 1, created_at: -1 });
relation(messageSchema, "user", "User", "user_id");
relation(messageSchema, "lead", "Lead", "lead_id");
relation(messageSchema, "client", "Client", "client_id");
const ChatMessage = mongoose.model("ChatMessage", messageSchema);

module.exports = { ChatChannel, ChatMember, ChatMessage };
