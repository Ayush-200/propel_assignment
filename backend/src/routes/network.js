import express from 'express';
import Pole from '../models/Pole.js';
import Transformer from '../models/Transformer.js';
import Device from '../models/Device.js';

export function createNetworkRoutes() {
  const router = express.Router();

  router.get('/transformers', async (req, res) => {
    try {
      const transformers = await Transformer.find();
      res.json(transformers);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/transformers/:dt_id', async (req, res) => {
    try {
      const transformer = await Transformer.findOne({ dt_id: req.params.dt_id });
      if (!transformer) return res.status(404).json({ error: 'Transformer not found' });
      res.json(transformer);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/poles', async (req, res) => {
    try {
      const filter = {};
      if (req.query.dt_id) filter.dt_id = req.query.dt_id;
      const poles = await Pole.find(filter);
      res.json(poles);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/poles/:pole_id', async (req, res) => {
    try {
      const pole = await Pole.findOne({ pole_id: req.params.pole_id });
      if (!pole) return res.status(404).json({ error: 'Pole not found' });
      res.json(pole);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/devices', async (req, res) => {
    try {
      const filter = {};
      if (req.query.pole_id) filter.pole_id = req.query.pole_id;
      const devices = await Device.find(filter);
      res.json(devices);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/topology/:dt_id', async (req, res) => {
    try {
      const poles = await Pole.find({ dt_id: req.params.dt_id });
      const transformer = await Transformer.findOne({ dt_id: req.params.dt_id });
      res.json({ transformer, poles });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}
