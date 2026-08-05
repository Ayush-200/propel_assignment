import mongoose from 'mongoose';

const poleSchema = new mongoose.Schema({
  pole_id: { type: String, required: true, unique: true },
  dt_id: { type: String, required: true },
  feeder_id: { type: String, required: true },
  location: {
    lat: { type: Number, required: true },
    lon: { type: Number, required: true }
  },
  parent_pole: { type: String, default: null },
  children: [{ type: String }],
  seq_on_line: { type: Number, default: null },
  energized: { type: Boolean, default: true },
  last_update: { type: Date, default: Date.now },
  topology_inferred: { type: Boolean, default: false },
  topology_source: { type: String, enum: ['known', 'inferred'], default: 'known' },
  topology_confidence: { type: Number, default: 100 },
  device_installed: { type: Boolean, default: true },
  pincode: { type: String, default: '560001' }
}, { timestamps: true });

poleSchema.index({ dt_id: 1 });
poleSchema.index({ parent_pole: 1 });

export default mongoose.model('Pole', poleSchema);
