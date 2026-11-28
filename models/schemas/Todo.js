const { mongoose, Schema, ObjectId, ENUMS, wsRef, baseOptions } = require("./base");

const todoSchema = new Schema(
  {
    workspace_id: wsRef(),
    user_id: { type: ObjectId, ref: "User", required: true },
    title: { type: String, required: [true, "Title is required"], trim: true, maxlength: 300 },
    done: { type: Boolean, default: false },
    due_at: { type: Date, default: null },
    priority: { type: String, enum: ENUMS.priority, default: "medium" },
    position: { type: Number, default: 0 },
  },
  baseOptions(),
);
todoSchema.index({ user_id: 1, done: 1, position: 1 });

module.exports = mongoose.model("Todo", todoSchema);
