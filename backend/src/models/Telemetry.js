import mongoose from 'mongoose';

const telemetrySchema = new mongoose.Schema({
  device_id: { type: String, required: true },
  pole_id: { type: String, required: true },
  event: { type: String, required: true, enum: ['power_lost', 'power_restored', 'heartbeat'] },
  energized: { type: Boolean, required: true },
  sequence: { type: Number, required: true },
  timestamp: { type: Date, required: true },
  receivedAt: { type: Date, default: Date.now },
  stale: { type: Boolean, default: false }
}, { timestamps: true });

telemetrySchema.index({ device_id: 1, sequence: 1 }, { unique: true });
telemetrySchema.index({ pole_id: 1 });
telemetrySchema.index({ receivedAt: -1 });

export default mongoose.model('Telemetry', telemetrySchema);
