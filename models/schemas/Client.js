const { mongoose, Schema, ENUMS, wsRef, nullableRef, str, baseOptions, relation } = require("./base");

const clientSchema = new Schema(
  {
    workspace_id: wsRef(),
    lead_id: nullableRef("Lead"),
    name: { type: String, required: [true, "Name is required"], trim: true },
    phone: str,
    email: str,
    company: str,
    address: str,
    service_status: { type: String, enum: ENUMS.serviceStatus, default: "onboarding" },
    service_name: str,
    contract_value: { type: Number, default: 0, min: [0, "Contract value cannot be negative"] },
    notes: str,
    assigned_to: nullableRef("User"),
    department_id: nullableRef("Department"),
    created_by: nullableRef("User"),
  },
  baseOptions(),
);
clientSchema.index({ assigned_to: 1 });
clientSchema.index({ department_id: 1 });
clientSchema.index({ workspace_id: 1, created_at: -1 });
relation(clientSchema, "assignee", "User", "assigned_to");

module.exports = mongoose.model("Client", clientSchema);
