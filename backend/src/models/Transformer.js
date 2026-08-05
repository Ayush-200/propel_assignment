import mongoose from 'mongoose';

const transformerSchema = new mongoose.Schema({
  dt_id: { type: String, required: true, unique: true },
  feeder_id: { type: String, required: true },
  location: {
    lat: { type: Number, required: true },
    lon: { type: Number, required: true }
  },
  capacity_kva: { type: Number, required: true },
  households_served: { type: Number, required: true }
}, { timestamps: true });

transformerSchema.index({ feeder_id: 1 });

export default mongoose.model('Transformer', transformerSchema);
