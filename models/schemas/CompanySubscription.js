/**
 * CompanySubscription — subscription record per CRM workspace/company.
 * Maps workspaceId → current plan + billing + history.
 */
import mongoose from 'mongoose';

const installmentSchema = new mongoose.Schema(
  {
    installmentNo: { type: Number, required: true },
    billingMonth:  { type: String, required: true },   // "YYYY-MM"
    dueDate:  Date,
    amount:   { type: Number, default: 0 },
    status:   { type: String, enum: ['PENDING', 'PAID', 'OVERDUE'], default: 'PENDING' },
    paidDate:   Date,
    paymentRef: String,
    remarks:    String,
  },
  { _id: false }
);

const CompanySubscriptionSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      unique: true,
    },

    currentPlan: {
      planId:       { type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionPlan' },
      name:         String,
      price:        Number,
      studentLimit: Number,
      billingCycle: String,
      startDate:    Date,
      endDate:      Date,
    },

    isTrial:      { type: Boolean, default: false },
    trialEndDate: Date,

    currentAddons: [
      {
        addonId:      { type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionPlan' },
        name:         String,
        price:        Number,
        studentLimit: Number,
        billingCycle: { type: String, default: 'Monthly' },
        quantity:     { type: Number, default: 1 },
        addedAt:      { type: Date, default: Date.now },
      },
    ],

    totalStudentLimit: { type: Number, default: 0 },
    usedStudents:      { type: Number, default: 0 },
    totalAmount:       { type: Number, default: 0 },

    paidStatus: {
      type: String,
      enum: ['PAID', 'UNPAID', 'PENDING', 'OVERDUE'],
      default: 'PENDING',
    },
    paidDate:     Date,
    paymentRef:   String,
    billingMonth: String,
    dueDate:      Date,

    installments: [installmentSchema],

    status: {
      type: String,
      enum: ['TRIAL', 'ACTIVE', 'EXPIRED', 'CANCELLED', 'PENDING'],
      default: 'PENDING',
    },

    history: [
      {
        type: {
          type: String,
          enum: ['PLAN_PURCHASE', 'PLAN_UPGRADE', 'ADDON_PURCHASE', 'RENEWAL', 'TRIAL_START'],
        },
        planId:       { type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionPlan' },
        name:         String,
        price:        Number,
        studentLimit: Number,
        quantity:     Number,
        startDate:    Date,
        endDate:      Date,
        createdAt:    { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model('CompanySubscription', CompanySubscriptionSchema);
