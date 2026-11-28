const { mongoose, Schema, wsRef, nullableRef, str, baseOptions, relation } = require("./base");

const documentSchema = new Schema(
  {
    workspace_id: wsRef(),
    lead_id: nullableRef("Lead"),
    client_id: nullableRef("Client"),
    name: { type: String, required: true },
    storage_path: { type: String, required: true, unique: true },
    mime_type: str,
    size_bytes: { type: Number, default: null },
    department_id: nullableRef("Department"),
    uploaded_by: nullableRef("User"),
  },
  baseOptions({ timestamps: { createdAt: "created_at", updatedAt: false } }),
);
documentSchema.index({ client_id: 1 });
documentSchema.index({ lead_id: 1 });
relation(documentSchema, "uploader", "User", "uploaded_by");

module.exports = mongoose.model("Document", documentSchema);
