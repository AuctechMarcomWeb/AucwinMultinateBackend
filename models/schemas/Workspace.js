const { mongoose, Schema, nullableRef, baseOptions } = require("./base");

const workspaceSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    is_active: { type: Boolean, default: true },
    created_by: nullableRef("User"),
  },
  baseOptions(),
);

module.exports = mongoose.model("Workspace", workspaceSchema);
