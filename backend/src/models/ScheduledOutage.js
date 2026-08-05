import mongoose from 'mongoose';

const scheduledOutageSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  scope: { type: String, enum: ['feeder', 'dt'], required: true },
  target_id: { type: String, required: true },
  start: { type: Date, required: true },
  end: { type: Date, required: true },
  reason: { type: String, default: 'Maintenance' }
}, { timestamps: true });

scheduledOutageSchema.index({ target_id: 1, start: 1, end: 1 });

export default mongoose.model('ScheduledOutage', scheduledOutageSchema);
