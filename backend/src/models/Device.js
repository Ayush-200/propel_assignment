import mongoose from 'mongoose';

const deviceSchema = new mongoose.Schema({
  device_id: { type: String, required: true, unique: true },
  pole_id: { type: String, required: true },
  firmware: { type: String, default: '1.4.2' },
  battery_mv: { type: Number, default: 3500 },
  rssi: { type: Number, default: -80 },
  lastHeartbeat: { type: Date, default: Date.now },
  status: { type: String, enum: ['online', 'offline', 'dead'], default: 'online' },
  healthState: { type: String, enum: ['ONLINE', 'OFFLINE', 'UNKNOWN'], default: 'ONLINE' },
  lastHealthCheck: { type: Date, default: Date.now },
  current_sequence: { type: Number, default: 0 }
}, { timestamps: true });

deviceSchema.index({ pole_id: 1 });

export default mongoose.model('Device', deviceSchema);
