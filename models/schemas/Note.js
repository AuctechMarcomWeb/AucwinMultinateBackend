const { mongoose, Schema, ENUMS, wsRef, nullableRef, baseOptions, relation } = require("./base");

const noteSchema = new Schema(
  {
    workspace_id: wsRef(),
    title: { type: String, default: "" },
    body: { type: String, default: "" },
    color: { type: String, enum: ENUMS.noteColor, default: "yellow" },
    pinned: { type: Boolean, default: false },
    lead_id: nullableRef("Lead"),
    client_id: nullableRef("Client"),
    assigned_to: nullableRef("User"),
    department_id: nullableRef("Department"),
    created_by: nullableRef("User"),
  },
  baseOptions(),
);
noteSchema.index({ assigned_to: 1, pinned: -1, updated_at: -1 });
relation(noteSchema, "lead", "Lead", "lead_id");
relation(noteSchema, "client", "Client", "client_id");
relation(noteSchema, "owner", "User", "assigned_to");

module.exports = mongoose.model("Note", noteSchema);
