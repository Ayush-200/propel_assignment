import express from 'express';

export function createTelemetryRoutes(telemetryIngestion) {
  const router = express.Router();

  router.post('/', async (req, res) => {
    try {
      const result = await telemetryIngestion.process(req.body);
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }
      res.json({ status: result.status });
    } catch (err) {
      console.error('Telemetry processing error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.post('/batch', async (req, res) => {
    try {
      const { events } = req.body;
      if (!Array.isArray(events)) {
        return res.status(400).json({ error: 'events must be an array' });
      }

      const results = [];
      for (const event of events) {
        const result = await telemetryIngestion.process(event);
        results.push(result);
      }

      res.json({
        processed: results.filter(r => r.success && r.status === 'processed').length,
        duplicates: results.filter(r => r.success && r.status === 'duplicate').length,
        errors: results.filter(r => !r.success).length
      });
    } catch (err) {
      console.error('Batch telemetry error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}
