import Pole from '../models/Pole.js';
import Device from '../models/Device.js';

export class FaultSimulator {
  constructor(baseUrl = 'http://localhost:4000') {
    this.baseUrl = baseUrl;
    this.sequence = 1000;
    this.isRunning = false;
    this.interval = null;
  }

  async sendTelemetry(payload) {
    try {
      const res = await fetch(`${this.baseUrl}/api/telemetry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      return data;
    } catch (err) {
      console.error('Telemetry send failed:', err.message);
      return null;
    }
  }

  generateHeartbeat(pole, device) {
    return {
      device_id: device.device_id,
      pole_id: pole.pole_id,
      event: 'heartbeat',
      energized: pole.energized,
      sequence: this.sequence++,
      timestamp: new Date().toISOString()
    };
  }

  generatePowerLost(pole, device) {
    return {
      device_id: device.device_id,
      pole_id: pole.pole_id,
      event: 'power_lost',
      energized: false,
      sequence: this.sequence++,
      timestamp: new Date().toISOString()
    };
  }

  generatePowerRestored(pole, device) {
    return {
      device_id: device.device_id,
      pole_id: pole.pole_id,
      event: 'power_restored',
      energized: true,
      sequence: this.sequence++,
      timestamp: new Date().toISOString()
    };
  }

  async simulateSpanFault(dtId, faultAfterPoleIndex = 2) {
    console.log(`\nSimulating span fault on ${dtId} after pole index ${faultAfterPoleIndex}...`);

    const poles = await Pole.find({ dt_id: dtId }).sort({ pole_id: 1 });
    const devices = await Device.find({
      pole_id: { $in: poles.map(p => p.pole_id) }
    });
    const deviceMap = new Map(devices.map(d => [d.pole_id, d]));

    for (let i = faultAfterPoleIndex + 1; i < poles.length; i++) {
      const pole = poles[i];
      const device = deviceMap.get(pole.pole_id);
      if (!device) continue;

      const payload = this.generatePowerLost(pole, device);
      console.log(`  -> ${pole.pole_id}: power_lost`);
      await this.sendTelemetry(payload);

      await new Promise(r => setTimeout(r, 200));
    }

    console.log('Span fault simulation complete.');
  }

  async simulateTransformerFault(dtId) {
    console.log(`\nSimulating transformer fault on ${dtId}...`);

    const poles = await Pole.find({ dt_id: dtId }).sort({ pole_id: 1 });
    const devices = await Device.find({
      pole_id: { $in: poles.map(p => p.pole_id) }
    });
    const deviceMap = new Map(devices.map(d => [d.pole_id, d]));

    for (const pole of poles) {
      const device = deviceMap.get(pole.pole_id);
      if (!device) continue;

      const payload = this.generatePowerLost(pole, device);
      console.log(`  -> ${pole.pole_id}: power_lost`);
      await this.sendTelemetry(payload);

      await new Promise(r => setTimeout(r, 100));
    }

    console.log('Transformer fault simulation complete.');
  }

  async simulateRestoration(dtId) {
    console.log(`\nSimulating restoration on ${dtId}...`);

    const poles = await Pole.find({ dt_id: dtId }).sort({ pole_id: 1 });
    const devices = await Device.find({
      pole_id: { $in: poles.map(p => p.pole_id) }
    });
    const deviceMap = new Map(devices.map(d => [d.pole_id, d]));

    for (const pole of poles) {
      const device = deviceMap.get(pole.pole_id);
      if (!device) continue;

      const payload = this.generatePowerRestored(pole, device);
      console.log(`  -> ${pole.pole_id}: power_restored`);
      await this.sendTelemetry(payload);

      await new Promise(r => setTimeout(r, 200));
    }

    console.log('Restoration simulation complete.');
  }

  async simulateNoise(dtId) {
    console.log(`\nSimulating noise on ${dtId}...`);

    const poles = await Pole.find({ dt_id: dtId }).sort({ pole_id: 1 });
    const devices = await Device.find({
      pole_id: { $in: poles.map(p => p.pole_id) }
    });
    const deviceMap = new Map(devices.map(d => [d.pole_id, d]));

    const pole = poles[0];
    const device = deviceMap.get(pole.pole_id);
    if (device) {
      const duplicate = this.generateHeartbeat(pole, device);
      console.log(`  -> Sending duplicate for ${pole.pole_id}`);
      await this.sendTelemetry(duplicate);
      await this.sendTelemetry(duplicate);
    }

    const outOfOrder = poles.slice(-2);
    for (const p of outOfOrder.reverse()) {
      const d = deviceMap.get(p.pole_id);
      if (d) {
        console.log(`  -> Sending delayed message for ${p.pole_id}`);
        await this.sendTelemetry(this.generateHeartbeat(p, d));
      }
    }

    console.log('Noise simulation complete.');
  }

  startHeartbeat(dtId, intervalMs = 5000) {
    if (this.isRunning) return;
    this.isRunning = true;

    this.interval = setInterval(async () => {
      const poles = await Pole.find({ dt_id: dtId });
      const devices = await Device.find({
        pole_id: { $in: poles.map(p => p.pole_id) }
      });
      const deviceMap = new Map(devices.map(d => [d.pole_id, d]));

      for (const pole of poles) {
        const device = deviceMap.get(pole.pole_id);
        if (device) {
          await this.sendTelemetry(this.generateHeartbeat(pole, device));
        }
      }
    }, intervalMs);

    console.log(`Heartbeat started for ${dtId} (every ${intervalMs}ms)`);
  }

  stopHeartbeat() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
    this.isRunning = false;
    console.log('Heartbeat stopped');
  }
}

if (process.argv[1] && process.argv[1].includes('simulator.js')) {
  const baseUrl = process.env.API_URL || 'http://localhost:4000';
  const sim = new FaultSimulator(baseUrl);
  const command = process.argv[2] || 'span';
  const dtId = process.argv[3] || 'D-0112';

  (async () => {
    switch (command) {
      case 'span':
        await sim.simulateSpanFault(dtId);
        break;
      case 'transformer':
        await sim.simulateTransformerFault(dtId);
        break;
      case 'restore':
        await sim.simulateRestoration(dtId);
        break;
      case 'noise':
        await sim.simulateNoise(dtId);
        break;
      case 'heartbeat':
        sim.startHeartbeat(dtId);
        break;
      default:
        console.log('Usage: node simulator.js [span|transformer|restore|noise|heartbeat] [dt_id]');
    }
  })();
}
