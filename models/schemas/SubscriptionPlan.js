/**
 * SubscriptionPlan — CRM platform level plans.
 * Stored in main DB (Workspace registry DB).
 */
import mongoose from 'mongoose';

const PlanSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },

    planType: {
      type: String,
      enum: ['Plan'],
      default: 'Plan',
      required: true,
    },

    // Which software this plan belongs to
    software: {
      type: String,
      enum: ['crm', 'all'],
      default: 'all',
      index: true,
    },

    description: { type: String, trim: true },

    price: { type: Number, default: 0 },

    billingCycle: {
      type: String,
      enum: ['Monthly', 'Yearly'],
      default: 'Monthly',
    },

    trialDays:             { type: Number, default: 0 },
    features: [String],

    isPopular:  { type: Boolean, default: false },
    sortOrder:  { type: Number,  default: 0 },
    isActive:   { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('SubscriptionPlan', PlanSchema);
