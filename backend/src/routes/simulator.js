import express from 'express';
import Pole from '../models/Pole.js';
import Device from '../models/Device.js';
import Transformer from '../models/Transformer.js';

export function createSimulatorRoutes() {
  const router = express.Router();

  let sequence = 1000;

  async function sendTelemetry(payload) {
    const res = await fetch('http://localhost:4000/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return res.json();
  }

  function isFirmwareOld(firmware) {
    return firmware && firmware.startsWith('1.2');
  }

  function isFirmwareNew(firmware) {
    return firmware && !firmware.startsWith('1.2');
  }

  async function sendToDevice(device, pole, event, energized, opts = {}) {
    const seq = opts.sequence || sequence++;
    const payload = {
      device_id: device.device_id,
      pole_id: pole.pole_id,
      event,
      energized,
      sequence: seq,
      timestamp: opts.timestamp || new Date().toISOString()
    };

    if (opts.duplicateRate > 0 && Math.random() < opts.duplicateRate) {
      await sendTelemetry(payload);
    }

    if (opts.lateRate > 0 && Math.random() < opts.lateRate) {
      const delay = 2000 + Math.random() * 5000;
      setTimeout(() => sendTelemetry({ ...payload, sequence: sequence++ }), delay);
    }

    if (opts.outOfOrderRate > 0 && Math.random() < opts.outOfOrderRate) {
      await sendTelemetry({ ...payload, sequence: seq - 2 });
    }

    return sendTelemetry(payload);
  }

  router.post('/fault', async (req, res) => {
    try {
      const {
        dt_id,
        fault_type,
        duplicate = 0,
        late = 0,
        out_of_order = 0,
        missing_dying = false,
        firmware_1_2 = false
      } = req.body;

      if (!dt_id) {
        return res.status(400).json({ error: 'dt_id is required' });
      }

      const poles = await Pole.find({ dt_id }).sort({ pole_id: 1 });
      const devices = await Device.find({ pole_id: { $in: poles.map(p => p.pole_id) } });
      const deviceMap = new Map(devices.map(d => [d.pole_id, d]));

      const logs = [];
      const opts = {
        duplicateRate: duplicate / 100,
        lateRate: late / 100,
        outOfOrderRate: out_of_order / 100
      };

      let feederId, feederDtIds, feederPoles;

      if (fault_type === 'span') {
        const faultPoles = poles.slice(3);
        for (const pole of faultPoles) {
          const device = deviceMap.get(pole.pole_id);
          if (!device) { logs.push(`${pole.pole_id}: no device`); continue; }

          const useOldFw = firmware_1_2 || isFirmwareOld(device.firmware);
          if (useOldFw) {
            logs.push(`${pole.pole_id}: firmware 1.2 - STOPPING heartbeat (no power_lost sent)`);
          } else {
            if (missing_dying && Math.random() < 0.5) {
              logs.push(`${pole.pole_id}: MISSING dying pulse (skipped)`);
            } else {
              await sendToDevice(device, pole, 'power_lost', false, opts);
              logs.push(`${pole.pole_id}: sent power_lost`);
            }
          }
          await new Promise(r => setTimeout(r, 200));
        }
      } else if (fault_type === 'transformer') {
        for (const pole of poles) {
          const device = deviceMap.get(pole.pole_id);
          if (!device) { logs.push(`${pole.pole_id}: no device`); continue; }

          const useOldFw = firmware_1_2 || isFirmwareOld(device.firmware);
          if (useOldFw) {
            logs.push(`${pole.pole_id}: firmware 1.2 - STOPPING heartbeat (no power_lost sent)`);
          } else {
            if (missing_dying && Math.random() < 0.5) {
              logs.push(`${pole.pole_id}: MISSING dying pulse (skipped)`);
            } else {
              await sendToDevice(device, pole, 'power_lost', false, opts);
              logs.push(`${pole.pole_id}: sent power_lost`);
            }
          }
          await new Promise(r => setTimeout(r, 100));
        }
      } else if (fault_type === 'feeder') {
        const selectedTransformer = await Transformer.findOne({ dt_id: dt_id });
        if (!selectedTransformer) {
          return res.status(400).json({ error: `Transformer ${dt_id} not found` });
        }

        feederId = selectedTransformer.feeder_id;
        const feederTransformers = await Transformer.find({ feeder_id: feederId });
        feederDtIds = feederTransformers.map(t => t.dt_id);

        feederPoles = await Pole.find({ dt_id: { $in: feederDtIds } }).sort({ pole_id: 1 });
        const feederDevices = await Device.find({ pole_id: { $in: feederPoles.map(p => p.pole_id) } });
        const feederDeviceMap = new Map(feederDevices.map(d => [d.pole_id, d]));

        for (const pole of feederPoles) {
          const device = feederDeviceMap.get(pole.pole_id);

          await Pole.findOneAndUpdate(
            { pole_id: pole.pole_id },
            { energized: false, last_update: new Date() }
          );

          if (!device) { logs.push(`${pole.pole_id}: no device`); continue; }

          const useOldFw = firmware_1_2 || isFirmwareOld(device.firmware);
          if (useOldFw) {
            logs.push(`${pole.pole_id}: firmware 1.2 - STOPPING heartbeat (no power_lost sent)`);
          } else {
            if (missing_dying && Math.random() < 0.5) {
              logs.push(`${pole.pole_id}: MISSING dying pulse (skipped)`);
            } else {
              await sendToDevice(device, pole, 'power_lost', false, opts);
              logs.push(`${pole.pole_id}: sent power_lost`);
            }
          }
          await new Promise(r => setTimeout(r, 10));
        }

        logs.unshift(`Feeder ${feederId}: affected ${feederDtIds.length} transformers (${feederDtIds.join(', ')}), ${feederPoles.length} poles`);
      } else if (fault_type === 'device_failure') {
        const failedPoles = poles.slice(0, Math.ceil(poles.length / 3));
        for (const pole of failedPoles) {
          const device = deviceMap.get(pole.pole_id);
          if (!device) continue;

          await Device.findOneAndUpdate(
            { device_id: device.device_id },
            { healthState: 'OFFLINE', status: 'offline' }
          );
          logs.push(`${pole.pole_id}: device ${device.device_id} marked OFFLINE`);

          if (Math.random() < 0.5) {
            await sendToDevice(device, pole, 'power_lost', false, {
              ...opts,
              duplicateRate: 0,
              lateRate: 0,
              outOfOrderRate: 0
            });
            logs.push(`${pole.pole_id}: sent ghost power_lost before dying`);
          }
          await new Promise(r => setTimeout(r, 200));
        }
      } else if (fault_type === 'repair') {
        for (const pole of poles) {
          const device = deviceMap.get(pole.pole_id);
          if (!device) continue;

          await Device.findOneAndUpdate(
            { device_id: device.device_id },
            { healthState: 'ONLINE', status: 'active' }
          );
          await sendTelemetry({
            device_id: device.device_id,
            pole_id: pole.pole_id,
            event: 'power_restored',
            energized: true,
            sequence: sequence++,
            timestamp: new Date().toISOString()
          });
          logs.push(`${pole.pole_id}: repaired, sent power_restored`);
          await new Promise(r => setTimeout(r, 200));
        }
      } else if (fault_type === 'scheduled_outage') {
        for (const pole of poles) {
          const device = deviceMap.get(pole.pole_id);
          if (!device) continue;

          if (isFirmwareOld(device.firmware)) {
            logs.push(`${pole.pole_id}: firmware 1.2 - STOPPING heartbeat`);
          } else {
            await sendToDevice(device, pole, 'power_lost', false, {
              ...opts,
              duplicateRate: 0,
              lateRate: 0,
              outOfOrderRate: 0
            });
            logs.push(`${pole.pole_id}: sent power_lost (scheduled)`);
          }
          await new Promise(r => setTimeout(r, 100));
        }
      } else if (fault_type === 'restore') {
        for (const pole of poles) {
          const device = deviceMap.get(pole.pole_id);
          if (!device) continue;

          await sendTelemetry({
            device_id: device.device_id,
            pole_id: pole.pole_id,
            event: 'power_restored',
            energized: true,
            sequence: sequence++,
            timestamp: new Date().toISOString()
          });
          logs.push(`${pole.pole_id}: sent power_restored`);
          await new Promise(r => setTimeout(r, 200));
        }
      } else {
        return res.status(400).json({
          error: 'fault_type must be span, transformer, feeder, device_failure, repair, scheduled_outage, or restore'
        });
      }

      const responseData = {
        status: 'completed',
        fault_type,
        dt_id,
        modifiers: {
          duplicate: `${duplicate}%`,
          late: `${late}%`,
          out_of_order: `${out_of_order}%`,
          missing_dying,
          firmware_1_2
        },
        firmware_summary: {
          old_firmware_1_2: devices.filter(d => isFirmwareOld(d.firmware)).length,
          new_firmware_1_4: devices.filter(d => isFirmwareNew(d.firmware)).length
        },
        logs
      };

      if (fault_type === 'feeder') {
        responseData.feeder_id = feederId;
        responseData.affected_transformers = feederDtIds;
        responseData.affected_poles_count = feederPoles.length;
      }

      res.json(responseData);
    } catch (err) {
      console.error('Simulator error:', err);
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}
