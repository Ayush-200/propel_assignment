import Ticket from '../models/Ticket.js';
import Pole from '../models/Pole.js';
import { v4 as uuidv4 } from 'uuid';
import explanationGenerator from './ExplanationGenerator.js';

const DEBOUNCE_WINDOW_MS = parseInt(process.env.DEBOUNCE_WINDOW_MS || '10000');

export class TicketService {
  constructor(io) {
    this.io = io;
    this.pendingTickets = new Map();
  }

  async createOrUpdateTicket(faultResult) {
    const existingTicket = await this.findExistingTicket(faultResult);

    if (existingTicket) {
      return this.updateTicket(existingTicket, faultResult);
    }

    return this.createTicket(faultResult);
  }

  async findExistingTicket(faultResult) {
    const { dt_id, boundary, affectedPoles } = faultResult;

    const recentTicket = await Ticket.findOne({
      dt_id,
      status: { $in: ['detected', 'confirmed', 'dispatched'] },
      createdAt: { $gte: new Date(Date.now() - DEBOUNCE_WINDOW_MS * 3) }
    }).sort({ createdAt: -1 });

    if (!recentTicket) return null;

    if (recentTicket.dt_id !== dt_id) {
      return null;
    }

    const sameBoundary = recentTicket.boundary?.from === boundary?.from &&
                         recentTicket.boundary?.to === boundary?.to;

    if (!sameBoundary) {
      return null;
    }

    const sameCluster = affectedPoles && affectedPoles.length > 0 &&
                        recentTicket.affectedPoles.length > 0 &&
                        affectedPoles.some(p => recentTicket.affectedPoles.includes(p));

    if (!sameCluster) {
      return null;
    }

    return recentTicket;
  }

  async createTicket(faultResult) {
    const ticketId = `TICKET-${Date.now()}-${uuidv4().slice(0, 4)}`;
    const explanation = explanationGenerator.generate(faultResult);

    const ticket = new Ticket({
      ticketId,
      dt_id: faultResult.dt_id,
      feeder_id: faultResult.feeder_id,
      boundary: faultResult.boundary,
      affectedPoles: faultResult.affectedPoles,
      affectedAreas: faultResult.affectedAreas,
      affectedHouseholds: faultResult.affectedHouseholds || 0,
      confidence: faultResult.confidence,
      confidenceReasons: faultResult.confidenceReasons || [],
      confidenceFactors: faultResult.confidenceFactors,
      faultType: faultResult.faultType,
      affectedTransformers: faultResult.affectedTransformers || [],
      reasoning: faultResult.reasoning,
      topologyInferred: faultResult.topologyInferred,
      topologySource: faultResult.topologySource || 'known',
      scheduledOutageOverlap: faultResult.scheduledOutageOverlap || false,
      explanation,
      severity: faultResult.severity,
      status: 'detected',
      lastTelemetryAt: new Date()
    });

    await ticket.save();

    if (this.io) {
      this.io.emit('ticket:created', ticket);
    }

    return ticket;
  }

  async updateTicket(existingTicket, faultResult) {
    existingTicket.affectedPoles = [...new Set([
      ...existingTicket.affectedPoles,
      ...faultResult.affectedPoles
    ])];
    existingTicket.confidence = Math.max(existingTicket.confidence, faultResult.confidence);
    existingTicket.lastTelemetryAt = new Date();
    existingTicket.severity = faultResult.severity;

    if (faultResult.boundary?.from && !existingTicket.boundary?.from) {
      existingTicket.boundary = faultResult.boundary;
    }

    if (faultResult.faultType === 'feeder') {
      existingTicket.faultType = 'feeder';
      existingTicket.feeder_id = faultResult.feeder_id;
      existingTicket.affectedTransformers = faultResult.affectedTransformers;
      existingTicket.reasoning = faultResult.reasoning;
      existingTicket.confidenceReasons = faultResult.confidenceReasons;
    }

    await existingTicket.save();

    if (this.io) {
      this.io.emit('ticket:updated', existingTicket);
    }

    return existingTicket;
  }

  async mergeTickets(ticketIds) {
    const tickets = await Ticket.find({ ticketId: { $in: ticketIds } });
    if (tickets.length < 2) return null;

    const primary = tickets[0];
    const allAffectedPoles = new Set();
    tickets.forEach(t => t.affectedPoles.forEach(p => allAffectedPoles.add(p)));

    primary.affectedPoles = [...allAffectedPoles];
    primary.confidence = Math.max(...tickets.map(t => t.confidence));
    primary.severity = tickets.reduce((worst, t) => {
      const order = ['low', 'medium', 'high', 'critical'];
      return order.indexOf(t.severity) > order.indexOf(worst) ? t.severity : worst;
    }, 'low');

    await primary.save();

    for (let i = 1; i < tickets.length; i++) {
      tickets[i].status = 'closed';
      await tickets[i].save();
    }

    if (this.io) {
      this.io.emit('ticket:merged', primary);
    }

    return primary;
  }

  async verifyAndCloseTicket(ticketId) {
    const ticket = await Ticket.findOne({ ticketId });
    if (!ticket) return null;

    ticket.status = 'verified';
    ticket.verifiedAt = new Date();
    await ticket.save();

    setTimeout(async () => {
      ticket.status = 'closed';
      ticket.closedAt = new Date();
      await ticket.save();
      if (this.io) {
        this.io.emit('ticket:closed', ticket);
      }
    }, 5000);

    if (this.io) {
      this.io.emit('ticket:verified', ticket);
    }

    return ticket;
  }

  async resolveTicket(ticketId) {
    const ticket = await Ticket.findOne({ ticketId });
    if (!ticket) return null;

    const poles = await Pole.find({ dt_id: ticket.dt_id });
    if (poles.length > 0) {
      const livePoles = poles.filter(p => p.energized).length;
      const restoredPercentage = (livePoles / poles.length) * 100;
      if (restoredPercentage < 70) {
        return {
          rejected: true,
          message: `Cannot resolve: only ${restoredPercentage.toFixed(1)}% poles restored. Need >=70%.`,
          restoredPercentage,
          remainingDark: poles.length - livePoles
        };
      }
    }

    ticket.status = 'resolved';
    ticket.resolvedAt = new Date();
    await ticket.save();

    if (this.io) {
      this.io.emit('ticket:resolved', ticket);
    }

    return ticket;
  }

  async getAllTickets(filters = {}) {
    const query = {};
    if (filters.status) query.status = filters.status;
    if (filters.dt_id) query.dt_id = filters.dt_id;
    if (filters.severity) query.severity = filters.severity;

    return Ticket.find(query).sort({ createdAt: -1 });
  }

  async getTicketById(ticketId) {
    return Ticket.findOne({ ticketId });
  }
}
