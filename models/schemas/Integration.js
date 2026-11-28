const { mongoose, Schema, ObjectId, ENUMS, wsRef, nullableRef, str, baseOptions } = require("./base");

// ---------------- Integration ----------------
const integrationSchema = new Schema(
  {
    workspace_id: wsRef(),
    kind: { type: String, enum: ENUMS.integrationKind, required: true },
    name: { type: String, required: true, trim: true },
    enabled: { type: Boolean, default: true },
    config: { type: Schema.Types.Mixed, default: {} },
    assign_to: nullableRef("User"),
    department_id: nullableRef("Department"),
    leads_received: { type: Number, default: 0 },
    last_lead_at: { type: Date, default: null },
    created_by: nullableRef("User"),
  },
  baseOptions({ minimize: false }),
);
integrationSchema.index({ kind: 1, "config.api_key": 1 });
integrationSchema.index({ kind: 1, "config.page_id": 1 });
const Integration = mongoose.model("Integration", integrationSchema);

// ---------------- IntegrationEvent ----------------
const integrationEventSchema = new Schema(
  {
    workspace_id: wsRef(),
    integration_id: { type: ObjectId, ref: "Integration", required: true },
    lead_id: nullableRef("Lead"),
    status: { type: String, required: true },
    detail: str,
    payload: { type: Schema.Types.Mixed, default: null },
  },
  baseOptions({ timestamps: { createdAt: "created_at", updatedAt: false } }),
);
integrationEventSchema.index({ integration_id: 1, created_at: -1 });
const IntegrationEvent = mongoose.model("IntegrationEvent", integrationEventSchema);

module.exports = { Integration, IntegrationEvent };
