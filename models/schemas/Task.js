const { mongoose, Schema, ENUMS, wsRef, nullableRef, str, baseOptions, relation } = require("./base");

const taskSchema = new Schema(
  {
    workspace_id: wsRef(),
    title: { type: String, required: [true, "Title is required"], trim: true },
    description: str,
    status: { type: String, enum: ENUMS.taskStatus, default: "todo" },
    priority: { type: String, enum: ENUMS.priority, default: "medium" },
    due_at: { type: Date, default: null },
    lead_id: nullableRef("Lead"),
    client_id: nullableRef("Client"),
    assigned_to: nullableRef("User"),
    department_id: nullableRef("Department"),
    created_by: nullableRef("User"),
    completed_at: { type: Date, default: null },
  },
  baseOptions(),
);
taskSchema.index({ assigned_to: 1 });
taskSchema.index({ status: 1 });
taskSchema.index({ workspace_id: 1, status: 1 });
relation(taskSchema, "lead", "Lead", "lead_id");
relation(taskSchema, "client", "Client", "client_id");
relation(taskSchema, "assignee", "User", "assigned_to");

module.exports = mongoose.model("Task", taskSchema);
