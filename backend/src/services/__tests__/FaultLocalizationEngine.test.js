import { FaultLocalizationEngine } from '../services/FaultLocalizationEngine.js';

describe('FaultLocalizationEngine', () => {
  let engine;

  beforeEach(() => {
    engine = new FaultLocalizationEngine(null);
  });

  describe('calculateConfidence', () => {
    test('should return high confidence with known topology and clear boundary', () => {
      const result = engine.calculateConfidence({
        topologyInferred: false,
        hasClearBoundary: true,
        completeDownstreamOutage: true,
        multipleConfirmingMessages: true,
        missingSensors: 0,
        hasScheduledOutage: false,
        sensorInconsistency: false
      });

      expect(result.score).toBeGreaterThanOrEqual(80);
      expect(result.increases.length).toBeGreaterThan(0);
      expect(result.decreases.length).toBe(0);
    });

    test('should reduce confidence with inferred topology', () => {
      const result = engine.calculateConfidence({
        topologyInferred: true,
        hasClearBoundary: true,
        completeDownstreamOutage: true,
        multipleConfirmingMessages: true,
        missingSensors: 0,
        hasScheduledOutage: false,
        sensorInconsistency: false
      });

      expect(result.score).toBeLessThan(85);
      expect(result.decreases.some(d => d.factor === 'Inferred topology')).toBe(true);
    });

    test('should reduce confidence with scheduled outage overlap', () => {
      const result = engine.calculateConfidence({
        topologyInferred: false,
        hasClearBoundary: true,
        completeDownstreamOutage: true,
        multipleConfirmingMessages: true,
        missingSensors: 0,
        hasScheduledOutage: true,
        sensorInconsistency: false
      });

      expect(result.score).toBeLessThan(80);
      expect(result.decreases.some(d => d.factor === 'Scheduled outage overlap')).toBe(true);
    });

    test('should reduce confidence with missing sensors', () => {
      const result = engine.calculateConfidence({
        topologyInferred: false,
        hasClearBoundary: true,
        completeDownstreamOutage: true,
        multipleConfirmingMessages: true,
        missingSensors: 2,
        hasScheduledOutage: false,
        sensorInconsistency: false
      });

      expect(result.decreases.some(d => d.factor.includes('missing sensors'))).toBe(true);
    });

    test('should clamp score between 0 and 100', () => {
      const result = engine.calculateConfidence({
        topologyInferred: true,
        hasClearBoundary: false,
        completeDownstreamOutage: false,
        multipleConfirmingMessages: false,
        missingSensors: 5,
        hasScheduledOutage: true,
        sensorInconsistency: true
      });

      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(100);
    });
  });

  describe('findSpanBoundary', () => {
    test('should find boundary between live and dark poles', () => {
      const poles = [
        { pole_id: 'P1', children: ['P2'] },
        { pole_id: 'P2', children: ['P3'] },
        { pole_id: 'P3', children: ['P4'] },
        { pole_id: 'P4', children: [] }
      ];
      const darkSet = new Set(['P3', 'P4']);

      const fault = engine.findSpanBoundary(poles, darkSet);

      expect(fault).not.toBeNull();
      expect(fault.from).toBe('P2');
      expect(fault.to).toBe('P3');
    });

    test('should return null when no boundary exists', () => {
      const poles = [
        { pole_id: 'P1', children: ['P2'] },
        { pole_id: 'P2', children: [] }
      ];
      const darkSet = new Set([]);

      const fault = engine.findSpanBoundary(poles, darkSet);

      expect(fault).toBeNull();
    });

    test('should handle all poles dark', () => {
      const poles = [
        { pole_id: 'P1', children: ['P2'] },
        { pole_id: 'P2', children: [] }
      ];
      const darkSet = new Set(['P1', 'P2']);

      const fault = engine.findSpanBoundary(poles, darkSet);

      expect(fault).toBeNull();
    });
  });

  describe('getDownstreamPoles', () => {
    test('should return all downstream poles from a given pole', () => {
      const poles = [
        { pole_id: 'P1', children: ['P2'] },
        { pole_id: 'P2', children: ['P3'] },
        { pole_id: 'P3', children: ['P4'] },
        { pole_id: 'P4', children: [] }
      ];

      const downstream = engine.getDownstreamPoles('P2', poles, new Set());

      expect(downstream.map(p => p.pole_id)).toEqual(['P2', 'P3', 'P4']);
    });

    test('should return only the pole itself if no children', () => {
      const poles = [
        { pole_id: 'P1', children: [] }
      ];

      const downstream = engine.getDownstreamPoles('P1', poles, new Set());

      expect(downstream.map(p => p.pole_id)).toEqual(['P1']);
    });
  });

  describe('calculateMidpoint', () => {
    test('should calculate correct midpoint', () => {
      const poles = [
        { location: { lat: 12.0, lon: 77.0 } },
        { location: { lat: 12.1, lon: 77.1 } }
      ];

      const mid = engine.calculateMidpoint(poles);

      expect(mid.lat).toBeCloseTo(12.05);
      expect(mid.lon).toBeCloseTo(77.05);
    });

    test('should handle empty array', () => {
      const mid = engine.calculateMidpoint([]);

      expect(mid).toEqual({ lat: 0, lon: 0 });
    });
  });

  describe('calculateSeverity', () => {
    test('should return critical for many affected poles', () => {
      const severity = engine.calculateSeverity(10, { hasScheduledOutage: false });
      expect(severity).toBe('critical');
    });

    test('should return high for 5+ affected poles', () => {
      const severity = engine.calculateSeverity(5, { hasScheduledOutage: false });
      expect(severity).toBe('high');
    });

    test('should return medium for 2-4 affected poles', () => {
      const severity = engine.calculateSeverity(3, { hasScheduledOutage: false });
      expect(severity).toBe('medium');
    });

    test('should return low for 1 affected pole', () => {
      const severity = engine.calculateSeverity(1, { hasScheduledOutage: false });
      expect(severity).toBe('low');
    });

    test('should return critical when scheduled outage overlap', () => {
      const severity = engine.calculateSeverity(1, { hasScheduledOutage: true });
      expect(severity).toBe('critical');
    });
  });
});
