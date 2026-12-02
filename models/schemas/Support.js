import mongoose from 'mongoose';

/**
 * Support — stored in MAIN DB (not tenant DB).
 * schoolId → Workspace._id  (the company that raised the ticket)
 *
 * Uses plain mongoose timestamps (createdAt / updatedAt) so the
 * frontend can read them directly without field-name translation.
 */
const SupportSchema = new mongoose.Schema(
  {
    ticketNo: {
      type:   String,
      unique: true,
    },
    title: {
      type:     String,
      required: true,
      trim:     true,
    },
    description: {
      type:     String,
      required: true,
      trim:     true,
    },
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref:  'Workspace',
    },
    route: {
      type:    String,
      trim:    true,
      default: '',
    },
    status: {
      type:    String,
      enum:    ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'],
      default: 'OPEN',
    },
    adminReply: {
      type:    String,
      trim:    true,
      default: '',
    },
    attachment: {
      type:    String,
      default: '',
    },
    role: {
      type:    String,
      trim:    true,
      default: '',
    },
    raisedBy: {
      type:    String,
      trim:    true,
      default: '',
    },
  },
  { timestamps: true },   // gives createdAt / updatedAt
);

/* Auto-generate ticketNo before first save */
SupportSchema.pre('save', async function (next) {
  if (this.ticketNo) return next();
  const count = await mongoose.model('Support').countDocuments();
  this.ticketNo = `TKT-${String(count + 1).padStart(5, '0')}`;
  next();
});

SupportSchema.index({ status: 1 });
SupportSchema.index({ schoolId: 1 });
SupportSchema.index({ createdAt: -1 });
SupportSchema.index({ title: 'text', description: 'text' });

export default mongoose.model('Support', SupportSchema);
