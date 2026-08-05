import mongoose from 'mongoose';

const ticketSchema = new mongoose.Schema({
  ticketId: { type: String, required: true, unique: true },
  dt_id: { type: String, required: true },
  feeder_id: { type: String },
  boundary: {
    from: { type: String },
    to: { type: String }
  },
  affectedPoles: [{ type: String }],
  affectedAreas: [{ type: String }],
  affectedHouseholds: { type: Number, default: 0 },
  confidence: { type: Number, required: true, min: 0, max: 100 },
  confidenceReasons: [{ type: String }],
  confidenceFactors: {
    increases: [{ factor: String, score: Number }],
    decreases: [{ factor: String, score: Number }]
  },
  status: {
    type: String,
    enum: ['detected', 'confirmed', 'dispatched', 'resolved', 'verified', 'closed'],
    default: 'detected'
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  faultType: { type: String, enum: ['span', 'transformer', 'feeder'], default: 'span' },
  affectedTransformers: [{ type: String }],
  reasoning: { type: String },
  topologyInferred: { type: Boolean, default: false },
  topologySource: { type: String, enum: ['known', 'inferred'], default: 'known' },
  scheduledOutageOverlap: { type: Boolean, default: false },
  explanation: { type: String },
  lastTelemetryAt: { type: Date },
  resolvedAt: { type: Date },
  verifiedAt: { type: Date },
  closedAt: { type: Date }
}, { timestamps: true });

ticketSchema.index({ dt_id: 1 });
ticketSchema.index({ status: 1 });
ticketSchema.index({ createdAt: -1 });

export default mongoose.model('Ticket', ticketSchema);
