const { mongoose, Schema, wsRef, baseOptions } = require("./base");

const departmentSchema = new Schema(
  {
    workspace_id: wsRef(),
    name: { type: String, required: true, trim: true },
  },
  baseOptions({ timestamps: { createdAt: "created_at", updatedAt: false } }),
);
departmentSchema.index({ workspace_id: 1, name: 1 }, { unique: true });

module.exports = mongoose.model("Department", departmentSchema);
