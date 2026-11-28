const { mongoose, Schema, ObjectId, wsRef, nullableRef, str, baseOptions, relation } = require("./base");

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const digits = (s) => (s ? String(s).replace(/\D/g, "") : null);

const leadSchema = new Schema(
  {
    workspace_id: wsRef(),
    name: { type: String, required: [true, "Name is required"], trim: true, maxlength: 200 },
    phone: str,
    phone_digits: { type: String, default: null },
    email: {
      type: String, default: null, trim: true,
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
    estimated_value: { type: Number, default: 0, min: [0, "Estimated value cannot be negative"] },
    notes: str,
    assigned_to: nullableRef("User"),
    shared_with: { type: [{ type: ObjectId, ref: "User" }], default: [] },
    department_id: nullableRef("Department"),
    created_by: nullableRef("User"),
    converted_client_id: nullableRef("Client"),
    last_contacted_at: { type: Date, default: null },
  },
  baseOptions(),
);

leadSchema.pre("save", function (next) {
  this.phone_digits = digits(this.phone);
  if (this.email === "") this.email = null;
  next();
});

leadSchema.index({ assigned_to: 1 });
leadSchema.index({ department_id: 1 });
leadSchema.index({ status: 1 });
leadSchema.index({ created_at: -1 });
leadSchema.index({ email: 1 });
leadSchema.index({ phone_digits: 1 });
leadSchema.index({ shared_with: 1 });
leadSchema.index({ workspace_id: 1, created_at: -1 });
leadSchema.index({ workspace_id: 1, status: 1 });
leadSchema.index({ workspace_id: 1, assigned_to: 1 });
relation(leadSchema, "assignee", "User", "assigned_to");

module.exports = mongoose.model("Lead", leadSchema);
module.exports.EMAIL_RE = EMAIL_RE;
module.exports.digits = digits;
