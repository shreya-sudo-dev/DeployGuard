import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true, maxlength: 80 },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      required: true,
      unique: true,
      maxlength: 254,
    },
    passwordHash: { type: String, required: true, select: false },
    sessionVersion: { type: Number, default: 0, required: true },
  },
  { timestamps: true, strict: 'throw' },
);

export const User = mongoose.model('User', userSchema);
