const { mongoose, Schema, ENUMS, wsRef, nullableRef, baseOptions, relation } = require("./base");

const activitySchema = new Schema(
  {
    workspace_id: wsRef(),
    lead_id: nullableRef("Lead"),
    client_id: nullableRef("Client"),
    type: { type: String, enum: ENUMS.activityType, default: "note" },
    title: { type: String, required: true },
    body: { type: String, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
    department_id: nullableRef("Department"),
    user_id: nullableRef("User"),
  },
  baseOptions({
    timestamps: { createdAt: "created_at", updatedAt: false },
    minimize: false,
  }),
);
activitySchema.index({ lead_id: 1, created_at: -1 });
activitySchema.index({ client_id: 1, created_at: -1 });
activitySchema.index({ user_id: 1, created_at: -1 });
activitySchema.index({ workspace_id: 1, type: 1, created_at: -1 });
relation(activitySchema, "user", "User", "user_id");

module.exports = mongoose.model("Activity", activitySchema);
