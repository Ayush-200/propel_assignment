import Telemetry from '../models/Telemetry.js';
import Pole from '../models/Pole.js';
import Device from '../models/Device.js';
import metricsService from './MetricsService.js';

const HEARTBEAT_TIMEOUT_MS = 30000;
const DEBOUNCE_WINDOW_MS = 7000;

export class TelemetryIngestion {
  constructor(faultEngine, ticketService, io) {
    this.faultEngine = faultEngine;
    this.ticketService = ticketService;
    this.io = io;
    this.processingQueues = new Map();
    this.outageQueues = new Map();
  }

  getOutageQueue(dtId) {
    if (!this.outageQueues.has(dtId)) {
      this.outageQueues.set(dtId, { darkPoles: new Set(), timer: null });
    }
    return this.outageQueues.get(dtId);
  }

  startDebounceTimer(dtId) {
    const queue = this.getOutageQueue(dtId);
    if (queue.timer) {
      clearTimeout(queue.timer);
    }
    queue.timer = setTimeout(() => {
      this.processOutageQueue(dtId);
    }, DEBOUNCE_WINDOW_MS);
  }

  async processOutageQueue(dtId) {
    const queue = this.outageQueues.get(dtId);
    if (!queue || queue.darkPoles.size === 0) return;

    queue.darkPoles.clear();
    queue.timer = null;

    const darkPoles = await Pole.find({ dt_id: dtId, energized: false });
    const darkPoleIds = darkPoles.map(p => p.pole_id);

    if (darkPoleIds.length === 0) return;

    const faultResult = await this.faultEngine.localize(dtId, darkPoleIds);
    if (!faultResult) {
      await this.runDeadSensorDetection(dtId);
      return;
    }

    await this.ticketService.createOrUpdateTicket(faultResult);
  }

  async runDeadSensorDetection(dtId) {
    const poles = await Pole.find({ dt_id: dtId });
    const devices = await Device.find({
      pole_id: { $in: poles.map(p => p.pole_id) }
    });

    const poleMap = new Map(poles.map(p => [p.pole_id, p]));
    const deviceMap = new Map(devices.map(d => [d.pole_id, d]));

    const now = new Date();

    for (const pole of poles) {
      if (!pole.parent_pole) continue;

      const device = deviceMap.get(pole.pole_id);
      if (!device) continue;

      const timeSinceHeartbeat = now.getTime() - device.lastHeartbeat.getTime();
      if (timeSinceHeartbeat < HEARTBEAT_TIMEOUT_MS) continue;

      const isDead = this.checkIfDeadSensorFromMaps(pole, poleMap);
      if (isDead) {
        device.healthState = 'OFFLINE';
        device.status = 'offline';
        device.lastHealthCheck = now;
        await device.save();

        if (this.io) {
          this.io.emit('sensor:dead', {
            pole_id: pole.pole_id,
            device_id: device.device_id,
            diagnosis: 'dead_sensor',
            reason: 'Parent and children are live. Sensor likely offline.'
          });
        }
      }
    }
  }

  checkIfDeadSensorFromMaps(pole, poleMap) {
    if (!pole.parent_pole) return false;

    const parentPole = poleMap.get(pole.parent_pole);
    const childPoles = (pole.children || []).map(cId => poleMap.get(cId)).filter(Boolean);

    const parentLive = parentPole ? parentPole.energized : true;
    const childrenLive = childPoles.length > 0
      ? childPoles.every(c => c.energized)
      : true;

    if (parentLive && childrenLive) {
      let ancestorDark = false;
      let current = parentPole;
      while (current) {
        if (!current.energized) { ancestorDark = true; break; }
        current = current.parent_pole ? poleMap.get(current.parent_pole) : null;
      }
      if (ancestorDark) return false;
      return true;
    }

    return false;
  }

  async process(payload) {
    metricsService.recordIngest();
    const validation = this.validate(payload);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    const isDuplicate = await this.checkDuplicate(payload.device_id, payload.sequence);
    if (isDuplicate) {
      return { success: true, status: 'duplicate' };
    }

    const device = await Device.findOne({ device_id: payload.device_id });
    const isStale = device && device.current_sequence > 0 && payload.sequence < device.current_sequence;

    const timestamp = this.handleTimestamp(payload.timestamp);

    const telemetry = new Telemetry({
      device_id: payload.device_id,
      pole_id: payload.pole_id,
      event: payload.event,
      energized: payload.energized,
      sequence: payload.sequence,
      timestamp,
      receivedAt: new Date(),
      stale: isStale
    });

    await telemetry.save();

    if (isStale) {
      if (this.io) {
        this.io.emit('telemetry:stale', {
          device_id: payload.device_id,
          pole_id: payload.pole_id,
          sequence: payload.sequence,
          current_sequence: device.current_sequence,
          event: payload.event
        });
      }
      return { success: true, status: 'stale_stored' };
    }

    if (device) {
      device.current_sequence = payload.sequence;
      await device.save();
    }

    if (payload.event === 'heartbeat') {
      await this.handleHeartbeat(payload);
    } else if (payload.event === 'power_lost') {
      await this.updatePoleState(payload);
      const pole = await Pole.findOne({ pole_id: payload.pole_id });
      if (pole) {
        const queue = this.getOutageQueue(pole.dt_id);
        queue.darkPoles.add(pole.pole_id);
        this.startDebounceTimer(pole.dt_id);
      }
    } else if (payload.event === 'power_restored') {
      await this.updatePoleState(payload);
      await this.handleRestoration(payload);
    }

    if (this.io) {
      this.io.emit('telemetry:received', {
        device_id: payload.device_id,
        pole_id: payload.pole_id,
        event: payload.event,
        energized: payload.energized,
        timestamp
      });
    }

    return { success: true, status: 'processed' };
  }

  validate(payload) {
    if (!payload.device_id || typeof payload.device_id !== 'string') {
      return { valid: false, error: 'device_id is required and must be a string' };
    }
    if (!payload.pole_id || typeof payload.pole_id !== 'string') {
      return { valid: false, error: 'pole_id is required and must be a string' };
    }
    if (!['power_lost', 'power_restored', 'heartbeat'].includes(payload.event)) {
      return { valid: false, error: 'event must be power_lost, power_restored, or heartbeat' };
    }
    if (typeof payload.energized !== 'boolean') {
      return { valid: false, error: 'energized must be a boolean' };
    }
    if (typeof payload.sequence !== 'number') {
      return { valid: false, error: 'sequence must be a number' };
    }
    return { valid: true };
  }

  async checkDuplicate(deviceId, sequence) {
    const existing = await Telemetry.findOne({ device_id: deviceId, sequence });
    return !!existing;
  }

  handleTimestamp(ts) {
    const date = new Date(ts);
    if (isNaN(date.getTime())) {
      return new Date();
    }
    const now = new Date();
    if (date.getTime() > now.getTime() + 60000) {
      return now;
    }
    if (date.getTime() < now.getTime() - 86400000) {
      return now;
    }
    return date;
  }

  async handleHeartbeat(payload) {
    const device = await Device.findOne({ device_id: payload.device_id });
    if (!device) return;

    device.lastHeartbeat = new Date();
    device.status = 'online';
    device.healthState = 'ONLINE';
    device.lastHealthCheck = new Date();
    await device.save();

    const pole = await Pole.findOne({ pole_id: payload.pole_id });
    if (pole && !pole.energized) {
      pole.energized = true;
      pole.last_update = new Date();
      await pole.save();
    }
  }

  async updatePoleState(payload) {
    const pole = await Pole.findOne({ pole_id: payload.pole_id });
    if (!pole) return;

    pole.energized = payload.energized;
    pole.last_update = new Date();
    await pole.save();

    const device = await Device.findOne({ device_id: payload.device_id });
    if (device) {
      device.lastHeartbeat = new Date();
      device.status = payload.energized ? 'online' : 'offline';
      device.healthState = 'ONLINE';
      device.lastHealthCheck = new Date();
      await device.save();
    }
  }

  async handleRestoration(payload) {
    const pole = await Pole.findOne({ pole_id: payload.pole_id });
    if (!pole) return;

    const verification = await this.faultEngine.verifyRestoration(pole.dt_id);
    if (verification.restored) {
      const ticket = await this.ticketService.findExistingTicket({
        dt_id: pole.dt_id,
        affectedPoles: []
      });
      if (ticket && ['detected', 'confirmed', 'dispatched'].includes(ticket.status)) {
        await this.ticketService.resolveTicket(ticket.ticketId);
        setTimeout(async () => {
          await this.ticketService.verifyAndCloseTicket(ticket.ticketId);
        }, 2000);
      }
    }
  }

  async checkDeadSensors(dtId) {
    const poles = await Pole.find({ dt_id: dtId });
    const devices = await Device.find({
      pole_id: { $in: poles.map(p => p.pole_id) }
    });

    const poleMap = new Map(poles.map(p => [p.pole_id, p]));
    const deviceMap = new Map(devices.map(d => [d.pole_id, d]));

    const now = new Date();
    const results = [];

    for (const pole of poles) {
      const device = deviceMap.get(pole.pole_id);
      if (!device) continue;

      const timeSinceHeartbeat = now.getTime() - device.lastHeartbeat.getTime();
      if (timeSinceHeartbeat < HEARTBEAT_TIMEOUT_MS) continue;

      const parentPole = pole.parent_pole ? poleMap.get(pole.parent_pole) : null;
      const childPoles = (pole.children || []).map(cId => poleMap.get(cId)).filter(Boolean);

      const parentLive = parentPole ? parentPole.energized : true;
      const childrenLive = childPoles.every(c => c.energized);

      if (parentLive && childrenLive) {
        device.healthState = 'OFFLINE';
        device.status = 'offline';
        device.lastHealthCheck = now;
        await device.save();

        results.push({
          pole_id: pole.pole_id,
          device_id: device.device_id,
          diagnosis: 'dead_sensor',
          reason: 'Parent and children are live. Sensor likely offline.',
          parentLive: true,
          childrenLive: true
        });
      } else {
        device.healthState = 'UNKNOWN';
        device.lastHealthCheck = now;
        await device.save();

        results.push({
          pole_id: pole.pole_id,
          device_id: device.device_id,
          diagnosis: 'possible_outage',
          reason: 'Neighbors also dark. Possible electrical fault.',
          parentLive,
          childrenLive
        });
      }
    }

    return results;
  }
}
