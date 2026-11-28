const { mongoose, Schema, wsRef, baseOptions } = require("./base");

const leadStageSchema = new Schema(
  {
    workspace_id: wsRef(),
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    color: { type: String, default: "#64748B" },
    position: { type: Number, default: 0 },
    is_open: { type: Boolean, default: true },
    role: { type: String, enum: ["new", "won", "junk", null], default: null },
  },
  baseOptions(),
);
leadStageSchema.index({ workspace_id: 1, key: 1 }, { unique: true });
leadStageSchema.index({ workspace_id: 1, position: 1 });

module.exports = mongoose.model("LeadStage", leadStageSchema);
