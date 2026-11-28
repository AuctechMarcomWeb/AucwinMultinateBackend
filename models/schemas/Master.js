const { mongoose, Schema, wsRef, baseOptions } = require("./base");

const masterSchema = new Schema(
  {
    workspace_id: wsRef(),
    type: { type: String, required: true, trim: true },
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    color: { type: String, default: null },
    position: { type: Number, default: 0 },
  },
  baseOptions(),
);
masterSchema.index({ workspace_id: 1, type: 1, key: 1 }, { unique: true });
masterSchema.index({ workspace_id: 1, type: 1, position: 1 });

module.exports = mongoose.model("Master", masterSchema);
