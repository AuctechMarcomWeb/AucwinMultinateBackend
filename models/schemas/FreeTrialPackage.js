/**
 * FreeTrialPackage — CRM platform level trial packages.
 * Admin manages these; new companies get the default one.
 */
import mongoose from 'mongoose';

const FreeTrialPackageSchema = new mongoose.Schema(
  {
    name:         { type: String, required: true, trim: true, unique: true },
    description:  { type: String, trim: true },
    durationDays: { type: Number, required: true, min: 1 },
    studentLimit: { type: Number, default: 350, min: 1 },
    features:     [String],
    isDefault:    { type: Boolean, default: false },
    eligibleOnce: { type: Boolean, default: true },
    isActive:     { type: Boolean, default: true },
    createdBy:    { type: String, default: 'admin' },
    updatedBy:    { type: String, default: 'admin' },
  },
  { timestamps: true }
);

/* Only one default package at a time */
FreeTrialPackageSchema.pre('save', async function (next) {
  if (this.isModified('isDefault') && this.isDefault) {
    await this.constructor.updateMany(
      { _id: { $ne: this._id }, isDefault: true },
      { $set: { isDefault: false } }
    );
  }
  next();
});

export default mongoose.model('FreeTrialPackage', FreeTrialPackageSchema);
