const { mongoose, Schema, ObjectId, ENUMS, wsRef, nullableRef, str, baseOptions } = require("./base");

const paymentSchema = new Schema(
  {
    workspace_id: wsRef(),
    client_id: { type: ObjectId, ref: "Client", required: true },
    amount: {
      type: Number, required: true,
      validate: { validator: (v) => v > 0, message: "Amount must be greater than 0" },
    },
    currency: { type: String, default: "CAD" },
    status: { type: String, enum: ENUMS.paymentStatus, default: "pending" },
    description: str,
    due_at: { type: String, default: null },
    paid_at: { type: Date, default: null },
    department_id: nullableRef("Department"),
    created_by: nullableRef("User"),
  },
  baseOptions(),
);
paymentSchema.index({ client_id: 1 });
paymentSchema.index({ status: 1 });

module.exports = mongoose.model("Payment", paymentSchema);
