import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Transformer from '../models/Transformer.js';
import Pole from '../models/Pole.js';
import Device from '../models/Device.js';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/fault_detection';

// 1 degree latitude ≈ 111,000 meters
// 20 meters ≈ 0.00018 degrees latitude
// 30 meters ≈ 0.00027 degrees latitude

const transformers = [
  {
    dt_id: 'DT-001',
    feeder_id: 'F-07-03',
    location: { lat: 12.9716, lon: 77.5946 },
    capacity_kva: 250,
    households_served: 318
  },
  {
    dt_id: 'DT-002',
    feeder_id: 'F-07-03',
    location: { lat: 12.9730, lon: 77.5960 },
    capacity_kva: 200,
    households_served: 245
  },
  {
    dt_id: 'DT-003',
    feeder_id: 'F-07-04',
    location: { lat: 12.9705, lon: 77.5930 },
    capacity_kva: 315,
    households_served: 402
  }
];

// Transformer 1: Known Topology (12 poles, branches)
//               DT-001
//                  |
//                 P1
//                  |
//                 P2
//               /     \
//             P3       P8
//             |         |
//             P4        P9
//             |         |
//             P5       P10
//            /  \
//          P6   P7
const DT1_POLES = [
  { pole_id: 'DT001-P1',  seq: 1,  parent: null,       children: ['DT001-P2'],  lat: 12.97160, lon: 77.59460 },
  { pole_id: 'DT001-P2',  seq: 2,  parent: 'DT001-P1',  children: ['DT001-P3', 'DT001-P8'], lat: 12.97178, lon: 77.59460 },
  { pole_id: 'DT001-P3',  seq: 3,  parent: 'DT001-P2',  children: ['DT001-P4'],  lat: 12.97196, lon: 77.59445 },
  { pole_id: 'DT001-P4',  seq: 4,  parent: 'DT001-P3',  children: ['DT001-P5'],  lat: 12.97214, lon: 77.59445 },
  { pole_id: 'DT001-P5',  seq: 5,  parent: 'DT001-P4',  children: ['DT001-P6', 'DT001-P7'], lat: 12.97232, lon: 77.59445 },
  { pole_id: 'DT001-P6',  seq: 6,  parent: 'DT001-P5',  children: [],            lat: 12.97250, lon: 77.59430 },
  { pole_id: 'DT001-P7',  seq: 7,  parent: 'DT001-P5',  children: [],            lat: 12.97250, lon: 77.59460 },
  { pole_id: 'DT001-P8',  seq: 8,  parent: 'DT001-P2',  children: ['DT001-P9'],  lat: 12.97196, lon: 77.59475 },
  { pole_id: 'DT001-P9',  seq: 9,  parent: 'DT001-P8',  children: ['DT001-P10'], lat: 12.97214, lon: 77.59475 },
  { pole_id: 'DT001-P10', seq: 10, parent: 'DT001-P9',  children: [],            lat: 12.97232, lon: 77.59475 },
  { pole_id: 'DT001-P11', seq: 11, parent: 'DT001-P10', children: [],            lat: 12.97250, lon: 77.59475 },
  { pole_id: 'DT001-P12', seq: 12, parent: 'DT001-P11', children: [],            lat: 12.97268, lon: 77.59475 }
];

// Transformer 2: Missing Topology (14 poles, branches)
// Same structure as DT1 but parent_pole and seq_on_line NOT stored
const DT2_POLES = [
  { pole_id: 'DT002-P1',  seq: 1,  parent: null,       children: ['DT002-P2'],  lat: 12.97300, lon: 77.59600 },
  { pole_id: 'DT002-P2',  seq: 2,  parent: 'DT002-P1',  children: ['DT002-P3', 'DT002-P9'], lat: 12.97318, lon: 77.59600 },
  { pole_id: 'DT002-P3',  seq: 3,  parent: 'DT002-P2',  children: ['DT002-P4'],  lat: 12.97336, lon: 77.59585 },
  { pole_id: 'DT002-P4',  seq: 4,  parent: 'DT002-P3',  children: ['DT002-P5'],  lat: 12.97354, lon: 77.59585 },
  { pole_id: 'DT002-P5',  seq: 5,  parent: 'DT002-P4',  children: ['DT002-P6'],  lat: 12.97372, lon: 77.59585 },
  { pole_id: 'DT002-P6',  seq: 6,  parent: 'DT002-P5',  children: ['DT002-P7'],  lat: 12.97390, lon: 77.59585 },
  { pole_id: 'DT002-P7',  seq: 7,  parent: 'DT002-P6',  children: ['DT002-P8'],  lat: 12.97408, lon: 77.59585 },
  { pole_id: 'DT002-P8',  seq: 8,  parent: 'DT002-P7',  children: [],            lat: 12.97426, lon: 77.59585 },
  { pole_id: 'DT002-P9',  seq: 9,  parent: 'DT002-P2',  children: ['DT002-P10'], lat: 12.97336, lon: 77.59615 },
  { pole_id: 'DT002-P10', seq: 10, parent: 'DT002-P9',  children: ['DT002-P11'], lat: 12.97354, lon: 77.59615 },
  { pole_id: 'DT002-P11', seq: 11, parent: 'DT002-P10', children: [],            lat: 12.97372, lon: 77.59615 },
  { pole_id: 'DT002-P12', seq: 12, parent: 'DT002-P11', children: [],            lat: 12.97390, lon: 77.59615 },
  { pole_id: 'DT002-P13', seq: 13, parent: 'DT002-P12', children: [],            lat: 12.97408, lon: 77.59615 },
  { pole_id: 'DT002-P14', seq: 14, parent: 'DT002-P13', children: [],            lat: 12.97426, lon: 77.59615 }
];

// Transformer 3: Known Topology with Missing Devices (14 poles, ~10% without devices)
//               DT-003
//                  |
//                 P1
//                  |
//                 P2
//                  |
//                 P3
//               /     \
//             P4       P10
//             |         |
//             P5       P11
//             |         |
//             P6       P12
//            /  \       |
//          P7   P8     P13
//               |
//               P9
const DT3_POLES = [
  { pole_id: 'DT003-P1',  seq: 1,  parent: null,       children: ['DT003-P2'],  lat: 12.97050, lon: 77.59300, device: true },
  { pole_id: 'DT003-P2',  seq: 2,  parent: 'DT003-P1',  children: ['DT003-P3'],  lat: 12.97068, lon: 77.59300, device: true },
  { pole_id: 'DT003-P3',  seq: 3,  parent: 'DT003-P2',  children: ['DT003-P4', 'DT003-P10'], lat: 12.97086, lon: 77.59300, device: true },
  { pole_id: 'DT003-P4',  seq: 4,  parent: 'DT003-P3',  children: ['DT003-P5'],  lat: 12.97104, lon: 77.59285, device: true },
  { pole_id: 'DT003-P5',  seq: 5,  parent: 'DT003-P4',  children: ['DT003-P6'],  lat: 12.97122, lon: 77.59285, device: false },
  { pole_id: 'DT003-P6',  seq: 6,  parent: 'DT003-P5',  children: ['DT003-P7', 'DT003-P8'], lat: 12.97140, lon: 77.59285, device: true },
  { pole_id: 'DT003-P7',  seq: 7,  parent: 'DT003-P6',  children: [],            lat: 12.97158, lon: 77.59270, device: true },
  { pole_id: 'DT003-P8',  seq: 8,  parent: 'DT003-P6',  children: ['DT003-P9'],  lat: 12.97158, lon: 77.59300, device: true },
  { pole_id: 'DT003-P9',  seq: 9,  parent: 'DT003-P8',  children: [],            lat: 12.97176, lon: 77.59300, device: false },
  { pole_id: 'DT003-P10', seq: 10, parent: 'DT003-P3',  children: ['DT003-P11'], lat: 12.97104, lon: 77.59315, device: true },
  { pole_id: 'DT003-P11', seq: 11, parent: 'DT003-P10', children: ['DT003-P12'], lat: 12.97122, lon: 77.59315, device: true },
  { pole_id: 'DT003-P12', seq: 12, parent: 'DT003-P11', children: ['DT003-P13'], lat: 12.97140, lon: 77.59315, device: false },
  { pole_id: 'DT003-P13', seq: 13, parent: 'DT003-P12', children: [],            lat: 12.97158, lon: 77.59315, device: true },
  { pole_id: 'DT003-P14', seq: 14, parent: 'DT003-P13', children: [],            lat: 12.97176, lon: 77.59315, device: true }
];

const PINCODES = ['560001', '560078', '560076', '560095'];

function buildPolesForDT1() {
  return DT1_POLES.map((p, i) => ({
    pole_id: p.pole_id,
    dt_id: 'DT-001',
    feeder_id: 'F-07-03',
    location: { lat: p.lat, lon: p.lon },
    parent_pole: p.parent,
    children: p.children,
    seq_on_line: p.seq,
    energized: true,
    last_update: new Date(),
    topology_inferred: false,
    topology_source: 'known',
    topology_confidence: 100,
    device_installed: true,
    pincode: PINCODES[i % PINCODES.length]
  }));
}

function buildPolesForDT2() {
  return DT2_POLES.map((p, i) => ({
    pole_id: p.pole_id,
    dt_id: 'DT-002',
    feeder_id: 'F-07-03',
    location: { lat: p.lat, lon: p.lon },
    parent_pole: null,
    children: [],
    seq_on_line: null,
    energized: true,
    last_update: new Date(),
    topology_inferred: false,
    topology_source: 'known',
    topology_confidence: 100,
    device_installed: true,
    pincode: PINCODES[i % PINCODES.length]
  }));
}

function buildPolesForDT3() {
  return DT3_POLES.map((p, i) => ({
    pole_id: p.pole_id,
    dt_id: 'DT-003',
    feeder_id: 'F-07-04',
    location: { lat: p.lat, lon: p.lon },
    parent_pole: p.parent,
    children: p.children,
    seq_on_line: p.seq,
    energized: true,
    last_update: new Date(),
    topology_inferred: false,
    topology_source: 'known',
    topology_confidence: 100,
    device_installed: p.device,
    pincode: PINCODES[i % PINCODES.length]
  }));
}

function buildDevicesForPoles(poles) {
  const devices = [];
  let devIdx = 1;

  for (const pole of poles) {
    if (!pole.device_installed) continue;

    const isOldFirmware = devIdx % 13 === 0;
    const firmware = isOldFirmware ? '1.2.0' : '1.4.2';

    devices.push({
      device_id: `KSPDB-SD${String(devIdx).padStart(3, '0')}-${pole.dt_id}-${pole.pole_id.slice(-3)}`,
      pole_id: pole.pole_id,
      firmware,
      battery_mv: 3400 + (devIdx * 7) % 200,
      rssi: -90 - (devIdx * 3) % 15,
      lastHeartbeat: new Date(),
      status: 'online'
    });
    devIdx++;
  }

  return devices;
}

async function seedData() {
  const dt1Poles = buildPolesForDT1();
  const dt2Poles = buildPolesForDT2();
  const dt3Poles = buildPolesForDT3();

  const allPoles = [...dt1Poles, ...dt2Poles, ...dt3Poles];
  await Pole.insertMany(allPoles);

  const allDevices = buildDevicesForPoles(allPoles);
  await Device.insertMany(allDevices);

  const dt3NoDevice = dt3Poles.filter(p => !p.device_installed).length;

  console.log('\n=== Network Summary ===');
  console.log('DT-001 (Known Topology):     12 poles');
  console.log('DT-002 (Missing Topology):   14 poles');
  console.log('DT-003 (Known + Missing Dev): 14 poles');
  console.log(`Total: ${allPoles.length} poles, ${allDevices.length} devices`);
  console.log(`DT-003 poles without devices: ${dt3NoDevice}`);
  console.log('========================\n');
}

export async function seedIfEmpty() {
  const poleCount = await Pole.countDocuments();
  if (poleCount > 0) {
    console.log(`Database already has ${poleCount} poles. Skipping seed.`);
    return false;
  }

  await Transformer.deleteMany({});
  await Pole.deleteMany({});
  await Device.deleteMany({});

  const savedTransformers = await Transformer.insertMany(transformers);
  console.log(`Seeded ${savedTransformers.length} transformers`);

  await seedData();
  return true;
}

async function seed() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    const poleCount = await Pole.countDocuments();
    if (poleCount > 0) {
      console.log(`Database already has ${poleCount} poles. Skipping seed.`);
      process.exit(0);
    }

    await Transformer.deleteMany({});
    await Pole.deleteMany({});
    await Device.deleteMany({});

    const savedTransformers = await Transformer.insertMany(transformers);
    console.log(`Seeded ${savedTransformers.length} transformers`);

    await seedData();
    process.exit(0);
  } catch (err) {
    console.error('Seed error:', err);
    process.exit(1);
  }
}

if (process.argv[1] && process.argv[1].includes('seed.js')) {
  seed();
}
