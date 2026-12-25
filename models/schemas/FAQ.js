import mongoose from 'mongoose';

const FAQSchema = new mongoose.Schema(
  {
    category: { type: String, required: true, trim: true },
    question: { type: String, required: true, trim: true },
    answer:   { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
    sortOrder:{ type: Number,  default: 0    },
  },
  { timestamps: true }
);

FAQSchema.index({ category: 1 });
FAQSchema.index({ question: 'text', answer: 'text' });

export default mongoose.model('FAQ', FAQSchema);
