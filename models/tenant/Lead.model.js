import {
  Schema,
  ObjectId,
  wsRef,
  nullableRef,
  str,
  baseOptions,
  relation,
} from "../schemas/base.js";

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const digits = (s) => (s ? String(s).replace(/\D/g, "") : null);

const LeadSchema = new Schema(
  {
    workspace_id: wsRef(),
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: 200,
    },
    phone: str,
    phone_digits: { type: String, default: null },
    email: {
      type: String,
      default: null,
      trim: true,
      validate: {
        validator: (v) => v == null || v === "" || EMAIL_RE.test(v),
        message: "Invalid value: email address is not valid",
      },
    },
    company: str,
    address: str,
    source: { type: String, default: "other", trim: true },
    source_dataset: { type: String, default: null, trim: true, maxlength: 160 },
    status: { type: String, default: "new_lead", trim: true },
    estimated_value: {
      type: Number,
      default: 0,
      min: [0, "Estimated value cannot be negative"],
    },
    notes: str,
    assigned_to: nullableRef("User"),
    shared_with: { type: [{ type: ObjectId, ref: "User" }], default: [] },
    department_id: nullableRef("Department"),
    created_by: nullableRef("User"),
    converted_client_id: nullableRef("Client"),
    last_contacted_at: { type: Date, default: null },
    // CoreCase (Move to CoreCase button) Integration Fields
    corecase_synced: { type: Boolean, default: false },
    corecase_synced_at: { type: Date, default: null },
    corecase_project_id: str,
    corecase_sync_error: str,
    corecase_sync_attempted_at: { type: Date, default: null },
    // CoreCase Book (Auto-invoice) Integration Fields
    aucbill_synced: { type: Boolean, default: false },
    aucbill_synced_at: { type: Date, default: null },
    aucbill_invoice_id: str,
    aucbill_contract_id: { type: ObjectId, default: null },
  },
  baseOptions(),
);

LeadSchema.pre("save", function (next) {
  this.phone_digits = digits(this.phone);
  if (this.email === "") this.email = null;
  next();
});

LeadSchema.index({ assigned_to: 1 });
LeadSchema.index({ department_id: 1 });
LeadSchema.index({ status: 1 });
LeadSchema.index({ created_at: -1 });
LeadSchema.index({ email: 1 });
LeadSchema.index({ phone_digits: 1 });
LeadSchema.index({ shared_with: 1 });
LeadSchema.index({ workspace_id: 1, created_at: -1 });
LeadSchema.index({ workspace_id: 1, status: 1 });
LeadSchema.index({ workspace_id: 1, assigned_to: 1 });
relation(LeadSchema, "assignee", "User", "assigned_to");

export const getLeadModel = (connection) => {
  return connection.models.Lead || connection.model("Lead", LeadSchema);
};
