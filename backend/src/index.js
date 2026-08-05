import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';

import { FaultLocalizationEngine } from './services/FaultLocalizationEngine.js';
import { TicketService } from './services/TicketService.js';
import { TelemetryIngestion } from './services/TelemetryIngestion.js';
import { seedIfEmpty } from './utils/seed.js';

import { createTelemetryRoutes } from './routes/telemetry.js';
import { createNetworkRoutes } from './routes/network.js';
import { createTicketRoutes } from './routes/tickets.js';
import { createSimulatorRoutes } from './routes/simulator.js';
import metricsService from './services/MetricsService.js';

dotenv.config();

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

app.use(cors());
app.use(express.json());

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

app.get('/api/metrics', (req, res) => {
  res.json(metricsService.getMetrics());
});

const PORT = process.env.PORT || 4000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/fault_detection';

async function start() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    await seedIfEmpty();
    console.log('Database check complete');

    const faultEngine = new FaultLocalizationEngine(io);
    const ticketService = new TicketService(io);
    const telemetryIngestion = new TelemetryIngestion(faultEngine, ticketService, io);

    app.use('/api/telemetry', createTelemetryRoutes(telemetryIngestion));
    app.use('/api/network', createNetworkRoutes());
    app.use('/api/tickets', createTicketRoutes(ticketService));
    app.use('/api/simulator', createSimulatorRoutes());

    console.log('Routes registered');

    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();

export { app, server, io };
