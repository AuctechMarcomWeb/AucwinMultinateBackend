import mongoose from 'mongoose';

const ContactInquirySchema = new mongoose.Schema(
  {
    name:    { type: String, required: true, trim: true },
    email:   { type: String, required: true, trim: true, lowercase: true },
    phone:   { type: String, trim: true, default: null },
    subject: { type: String, trim: true, default: null },
    message: { type: String, required: true, trim: true },
    status:  {
      type: String,
      enum: ['PENDING', 'REVIEWED', 'RESOLVED'],
      default: 'PENDING',
    },
  },
  { timestamps: true }
);

ContactInquirySchema.index({ status: 1 });
ContactInquirySchema.index({ email: 1 });

export default mongoose.model('ContactInquiry', ContactInquirySchema);
