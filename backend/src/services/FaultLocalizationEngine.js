import Pole from '../models/Pole.js';
import Transformer from '../models/Transformer.js';
import ScheduledOutage from '../models/ScheduledOutage.js';
import metricsService from './MetricsService.js';

const TOPOLOGY_BONUS = 0;
const CLEAR_BOUNDARY_BONUS = 0;
const DOWNSTREAM_OUTAGE_BONUS = 0;
const CONFIRMING_MESSAGES_BONUS = 10;
const INFERRED_TOPOLOGY_PENALTY = -20;
const MISSING_SENSORS_PENALTY = -5;
const SCHEDULED_OUTAGE_PENALTY = -25;
const NO_CLEAR_BOUNDARY_PENALTY = -20;
const SENSOR_INCONSISTENCY_PENALTY = -20;

const LOW_CONFIDENCE_THRESHOLD = 40;
const MIN_CONFIDENCE = 20;
const MAX_CONFIDENCE = 100;

export class FaultLocalizationEngine {
  constructor(io) {
    this.io = io;
  }

  async localize(dtId, darkPoles) {
    const startTime = Date.now();
    const allPoles = await Pole.find({ dt_id: dtId });
    if (allPoles.length === 0) return null;

    const transformer = await Transformer.findOne({ dt_id: dtId });

    await this.inferTopologyIfMissing(allPoles, transformer);

    const ordered = this.getOrderedList(allPoles);

    const poleMap = new Map(ordered.map(p => [p.pole_id, p]));
    const darkSet = new Set(darkPoles);
    const livePoles = ordered.filter(p => !darkSet.has(p.pole_id));
    const darkPoleDocs = ordered.filter(p => darkSet.has(p.pole_id));

    if (darkPoles.length === 0) return null;

    const hasScheduledOutage = await this.checkScheduledOutage(dtId);

    const topologyInferred = ordered.some(p => p.topology_source === 'inferred');

    let result;
    if (darkPoles.length === ordered.length) {
      const feederFault = await this.checkFeederFault(dtId, hasScheduledOutage, topologyInferred);
      if (feederFault) {
        result = feederFault;
      } else {
        result = this.buildTransformerFaultResult(dtId, ordered, {
          topologyInferred,
          hasScheduledOutage
        });
      }
    } else {
      const fault = this.findSpanBoundary(ordered, darkSet);

      if (fault) {
        const spanResult = this.buildSpanFaultResult(fault, dtId, ordered, darkSet, {
          topologyInferred,
          hasScheduledOutage,
          livePoles,
          darkPoleDocs
        });

        if (spanResult.confidence < LOW_CONFIDENCE_THRESHOLD) {
          result = this.buildTransformerFaultResult(dtId, ordered, {
            topologyInferred,
            hasScheduledOutage,
            overriddenReason: `Low confidence (${spanResult.confidence}%) span fault downgraded to DT-level localization. ${spanResult.reasoning}`
          });
        } else {
          result = spanResult;
        }
      } else {
        result = this.buildPartialFaultResult(dtId, ordered, darkSet, {
          topologyInferred,
          hasScheduledOutage,
          livePoles,
          darkPoleDocs
        });
      }
    }

    const elapsed = Date.now() - startTime;
    metricsService.recordLocalization(elapsed);

    return result;
  }

  async checkFeederFault(dtId, hasScheduledOutage, topologyInferred) {
    const transformer = await Transformer.findOne({ dt_id: dtId });
    if (!transformer) return null;

    const feederId = transformer.feeder_id;
    const feederTransformers = await Transformer.find({ feeder_id: feederId });
    if (feederTransformers.length <= 1) return null;

    const allDarkDtIds = [];
    for (const t of feederTransformers) {
      const poles = await Pole.find({ dt_id: t.dt_id });
      if (poles.length === 0) continue;
      const allDark = poles.every(p => !p.energized);
      if (allDark) {
        allDarkDtIds.push(t.dt_id);
      }
    }

    if (allDarkDtIds.length <= 1) return null;

    const allPoles = await Pole.find({ dt_id: { $in: allDarkDtIds } });
    const totalHouseholds = allPoles.reduce((sum, p) => sum + (p.households_served || 0), 0);

    const confidence = this.calculateConfidence({
      topologyInferred,
      hasClearBoundary: false,
      completeDownstreamOutage: true,
      multipleConfirmingMessages: allDarkDtIds.length >= 2,
      missingSensors: 0,
      hasScheduledOutage,
      sensorInconsistency: false
    });

    return {
      faultType: 'feeder',
      dt_id: dtId,
      feeder_id: feederId,
      boundary: { from: null, to: null },
      coordinates: transformer.location,
      affectedPoles: allPoles.map(p => p.pole_id),
      affectedAreas: [...new Set(allPoles.map(p => p.pincode).filter(Boolean))],
      affectedHouseholds: totalHouseholds,
      affectedTransformers: allDarkDtIds,
      confidence: confidence.score,
      confidenceReasons: confidence.reasons,
      confidenceFactors: confidence,
      topologyInferred,
      topologySource: topologyInferred ? 'inferred' : 'known',
      scheduledOutageOverlap: hasScheduledOutage,
      reasoning: `All transformers supplied by feeder ${feederId} lost power simultaneously. ${allDarkDtIds.length} transformers affected.`,
      severity: this.calculateSeverity(allPoles.length, { hasScheduledOutage })
    };
  }

  async inferTopologyIfMissing(allPoles, transformer) {
    if (!transformer) return;

    const needsInference = allPoles.some(p => !p.parent_pole);
    if (!needsInference) return;

    const dtLat = transformer.location.lat;
    const dtLon = transformer.location.lon;

    const polesWithDistance = allPoles.map(p => ({
      pole: p,
      distance: this.haversineDistance(dtLat, dtLon, p.location.lat, p.location.lon)
    }));

    polesWithDistance.sort((a, b) => a.distance - b.distance);

    const connected = new Set();
    const parentMap = new Map();

    const first = polesWithDistance[0];
    connected.add(first.pole.pole_id);
    parentMap.set(first.pole.pole_id, null);

    for (let i = 1; i < polesWithDistance.length; i++) {
      const candidate = polesWithDistance[i];
      let bestParent = null;
      let bestDistance = Infinity;

      for (const connectedPole of connected) {
        const cp = allPoles.find(p => p.pole_id === connectedPole);
        if (!cp) continue;

        const dist = this.haversineDistance(
          candidate.pole.location.lat, candidate.pole.location.lon,
          cp.location.lat, cp.location.lon
        );

        if (dist < bestDistance) {
          bestDistance = dist;
          bestParent = connectedPole;
        }
      }

      if (bestParent) {
        parentMap.set(candidate.pole.pole_id, bestParent);
        connected.add(candidate.pole.pole_id);
      }
    }

    for (const pole of allPoles) {
      if (!pole.parent_pole && parentMap.has(pole.pole_id)) {
        const inferredParent = parentMap.get(pole.pole_id);

        pole.parent_pole = inferredParent;
        pole.topology_inferred = true;
        pole.topology_source = 'inferred';
        pole.topology_confidence = 70;

        if (inferredParent) {
          const parentPole = allPoles.find(p => p.pole_id === inferredParent);
          if (parentPole && !parentPole.children.includes(pole.pole_id)) {
            parentPole.children.push(pole.pole_id);
          }
        }

        await pole.save();
        if (pole.parent_pole) {
          await allPoles.find(p => p.pole_id === pole.parent_pole)?.save();
        }
      }
    }
  }

  haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  getOrderedList(allPoles) {
    const poleMap = new Map(allPoles.map(p => [p.pole_id, p]));
    const childSet = new Set(allPoles.filter(p => p.parent_pole).map(p => p.parent_pole));
    const roots = allPoles.filter(p => !p.parent_pole || !poleMap.has(p.parent_pole));

    if (roots.length === 0) return allPoles;

    const ordered = [];
    const visited = new Set();

    const dfs = (poleId) => {
      if (visited.has(poleId)) return;
      visited.add(poleId);
      const pole = poleMap.get(poleId);
      if (!pole) return;
      ordered.push(pole);
      for (const childId of (pole.children || [])) {
        dfs(childId);
      }
    };

    for (const root of roots) {
      dfs(root.pole_id);
    }

    for (const pole of allPoles) {
      if (!visited.has(pole.pole_id)) {
        ordered.push(pole);
      }
    }

    return ordered;
  }

  findSpanBoundary(orderedPoles, darkSet) {
    if (orderedPoles.length < 2) return null;

    for (let i = 0; i < orderedPoles.length - 1; i++) {
      const current = orderedPoles[i];
      const next = orderedPoles[i + 1];
      const currentDark = darkSet.has(current.pole_id);
      const nextDark = darkSet.has(next.pole_id);

      if (!currentDark && nextDark) {
        return { from: current.pole_id, to: next.pole_id, index: i };
      }
    }

    const firstDarkIdx = orderedPoles.findIndex(p => darkSet.has(p.pole_id));
    if (firstDarkIdx > 0) {
      return {
        from: orderedPoles[firstDarkIdx - 1].pole_id,
        to: orderedPoles[firstDarkIdx].pole_id,
        index: firstDarkIdx - 1
      };
    }

    return null;
  }

  calculateConfidence(params) {
    let score = 100;
    const reasons = [];

    if (params.topologyInferred) {
      score += INFERRED_TOPOLOGY_PENALTY;
      reasons.push('Inferred topology (-20)');
    } else {
      reasons.push('Known topology');
    }

    if (!params.hasClearBoundary) {
      score += NO_CLEAR_BOUNDARY_PENALTY;
      reasons.push('No clear boundary (-20)');
    } else {
      reasons.push('Clear live/dark boundary');
    }

    if (params.multipleConfirmingMessages) {
      score += CONFIRMING_MESSAGES_BONUS;
      reasons.push('Multiple confirming messages (+10)');
    }

    if (params.missingSensors > 0) {
      const penalty = MISSING_SENSORS_PENALTY * params.missingSensors;
      score += penalty;
      reasons.push(`${params.missingSensors} missing sensor(s) (${penalty})`);
    }

    if (params.hasScheduledOutage) {
      score += SCHEDULED_OUTAGE_PENALTY;
      reasons.push('Scheduled outage overlap (-25)');
    }

    if (params.sensorInconsistency) {
      score += SENSOR_INCONSISTENCY_PENALTY;
      reasons.push('Sensor inconsistency (-20)');
    }

    return {
      score: Math.max(MIN_CONFIDENCE, Math.min(MAX_CONFIDENCE, score)),
      reasons
    };
  }

  async checkScheduledOutage(dtId) {
    const now = new Date();
    const transformer = await Transformer.findOne({ dt_id: dtId });
    if (!transformer) return false;

    const outage = await ScheduledOutage.findOne({
      $or: [
        { scope: 'dt', target_id: dtId, start: { $lte: now }, end: { $gte: now } },
        { scope: 'feeder', target_id: transformer.feeder_id, start: { $lte: now }, end: { $gte: now } }
      ]
    });

    return !!outage;
  }

  buildSpanFaultResult(fault, dtId, allPoles, darkSet, context) {
    const downstreamPoles = this.getDownstreamPoles(fault.to, allPoles, darkSet);
    const hasClearBoundary = true;
    const completeDownstreamOutage = downstreamPoles.every(p => darkSet.has(p.pole_id));
    const missingSensors = this.countMissingSensors(allPoles, darkSet);
    const multipleMessages = darkSet.size >= 2;

    const confidence = this.calculateConfidence({
      topologyInferred: context.topologyInferred,
      hasClearBoundary,
      completeDownstreamOutage,
      multipleConfirmingMessages: multipleMessages,
      missingSensors,
      hasScheduledOutage: context.hasScheduledOutage,
      sensorInconsistency: false
    });

    const fromPole = allPoles.find(p => p.pole_id === fault.from);
    const toPole = allPoles.find(p => p.pole_id === fault.to);
    const midLat = ((fromPole?.location.lat || 0) + (toPole?.location.lat || 0)) / 2;
    const midLon = ((fromPole?.location.lon || 0) + (toPole?.location.lon || 0)) / 2;

    const topologySource = allPoles.find(p => p.topology_source === 'inferred') ? 'inferred' : 'known';

    return {
      faultType: 'span',
      dt_id: dtId,
      boundary: { from: fault.from, to: fault.to },
      coordinates: { lat: midLat, lon: midLon },
      affectedPoles: downstreamPoles.map(p => p.pole_id),
      affectedAreas: this.inferAffectedAreas(dtId),
      confidence: confidence.score,
      confidenceReasons: confidence.reasons,
      confidenceFactors: confidence,
      topologyInferred: context.topologyInferred,
      topologySource,
      scheduledOutageOverlap: context.hasScheduledOutage,
      reasoning: this.buildReasoning(fault, downstreamPoles, context),
      severity: this.calculateSeverity(downstreamPoles.length, context)
    };
  }

  buildTransformerFaultResult(dtId, allPoles, context) {
    const confidence = this.calculateConfidence({
      topologyInferred: context.topologyInferred,
      hasClearBoundary: false,
      completeDownstreamOutage: true,
      multipleConfirmingMessages: allPoles.length >= 2,
      missingSensors: 0,
      hasScheduledOutage: context.hasScheduledOutage,
      sensorInconsistency: false
    });

    const transformer = allPoles[0];
    const totalHouseholds = allPoles.reduce((sum, p) => sum + (p.households_served || 0), 0);

    const topologySource = allPoles.find(p => p.topology_source === 'inferred') ? 'inferred' : 'known';

    return {
      faultType: 'transformer',
      dt_id: dtId,
      boundary: { from: null, to: null },
      coordinates: transformer?.location || { lat: 0, lon: 0 },
      affectedPoles: allPoles.map(p => p.pole_id),
      affectedAreas: this.inferAffectedAreas(dtId),
      affectedHouseholds: totalHouseholds,
      confidence: confidence.score,
      confidenceReasons: confidence.reasons,
      confidenceFactors: confidence,
      topologyInferred: context.topologyInferred,
      topologySource,
      scheduledOutageOverlap: context.hasScheduledOutage,
      reasoning: context.overriddenReason || `All ${allPoles.length} poles under transformer ${dtId} are dark. Likely transformer-level fault.`,
      severity: this.calculateSeverity(allPoles.length, context)
    };
  }

  buildPartialFaultResult(dtId, allPoles, darkSet, context) {
    const ordered = this.getOrderedList(allPoles);
    const fault = this.findSpanBoundary(ordered, darkSet);
    const downstreamPoles = fault ? this.getDownstreamPoles(fault.to, ordered, darkSet) : [];
    const missingSensors = this.countMissingSensors(ordered, darkSet);

    const confidence = this.calculateConfidence({
      topologyInferred: context.topologyInferred,
      hasClearBoundary: !!fault,
      completeDownstreamOutage: downstreamPoles.length > 0 && downstreamPoles.every(p => darkSet.has(p.pole_id)),
      multipleConfirmingMessages: darkSet.size >= 2,
      missingSensors,
      hasScheduledOutage: context.hasScheduledOutage,
      sensorInconsistency: missingSensors > 1
    });

    const topologySource = allPoles.find(p => p.topology_source === 'inferred') ? 'inferred' : 'known';

    return {
      faultType: 'span',
      dt_id: dtId,
      boundary: fault || { from: null, to: null },
      coordinates: this.calculateMidpoint(context.darkPoleDocs),
      affectedPoles: [...darkSet],
      affectedAreas: this.inferAffectedAreas(dtId),
      confidence: confidence.score,
      confidenceReasons: confidence.reasons,
      confidenceFactors: confidence,
      topologyInferred: context.topologyInferred,
      topologySource,
      scheduledOutageOverlap: context.hasScheduledOutage,
      reasoning: this.buildPartialReasoning(darkSet, context),
      severity: this.calculateSeverity(darkSet.size, context)
    };
  }

  getDownstreamPoles(startPoleId, allPoles, darkSet) {
    const poleMap = new Map(allPoles.map(p => [p.pole_id, p]));
    const downstream = [];
    const visited = new Set();

    const dfs = (poleId) => {
      if (visited.has(poleId)) return;
      visited.add(poleId);
      const pole = poleMap.get(poleId);
      if (!pole) return;
      downstream.push(pole);
      for (const childId of (pole.children || [])) {
        dfs(childId);
      }
    };

    dfs(startPoleId);
    return downstream;
  }

  countMissingSensors(allPoles, darkSet) {
    let count = 0;
    for (const pole of allPoles) {
      if (!darkSet.has(pole.pole_id)) {
        const parentDark = pole.parent_pole && darkSet.has(pole.parent_pole);
        const childrenDark = (pole.children || []).some(c => darkSet.has(c));
        if (!parentDark && !childrenDark) {
          count++;
        }
      }
    }
    return count;
  }

  calculateMidpoint(poles) {
    if (poles.length === 0) return { lat: 0, lon: 0 };
    const avgLat = poles.reduce((s, p) => s + p.location.lat, 0) / poles.length;
    const avgLon = poles.reduce((s, p) => s + p.location.lon, 0) / poles.length;
    return { lat: avgLat, lon: avgLon };
  }

  inferAffectedAreas(dtId) {
    return [`DT-${dtId}`];
  }

  calculateSeverity(affectedCount, context) {
    if (affectedCount >= 10 || context.hasScheduledOutage) return 'critical';
    if (affectedCount >= 5) return 'high';
    if (affectedCount >= 2) return 'medium';
    return 'low';
  }

  buildReasoning(fault, downstreamPoles, context) {
    const topologyNote = context.topologyInferred
      ? 'Topology was inferred geometrically from pole coordinates. Confidence reduced.'
      : 'Topology was known from stored data.';
    const parts = [
      `Span fault detected between ${fault.from} and ${fault.to}.`,
      `${downstreamPoles.length} pole(s) downstream are dark.`,
      topologyNote,
      'Live/dark boundary clearly identified.'
    ];
    return parts.join(' ');
  }

  buildPartialReasoning(darkSet, context) {
    const topologyNote = context.topologyInferred
      ? 'Topology inferred geometrically. Confidence reduced. Never pretend inferred topology is exact.'
      : '';
    const parts = [
      `${darkSet.size} pole(s) reported dark.`,
      topologyNote,
      'Fault boundary estimated from available telemetry.'
    ];
    return parts.filter(Boolean).join(' ');
  }

  async verifyRestoration(dtId) {
    const poles = await Pole.find({ dt_id: dtId });
    if (poles.length === 0) {
      return { restored: false, message: 'No poles found.', remainingDark: 0, upstreamDark: false };
    }

    const poleMap = new Map(poles.map(p => [p.pole_id, p]));
    const darkPoles = poles.filter(p => !p.energized);
    const livePoles = poles.filter(p => p.energized);
    const restoredPercentage = (livePoles.length / poles.length) * 100;

    const upstreamDark = poles.some(p => {
      if (p.energized) return false;
      const parent = p.parent_pole ? poleMap.get(p.parent_pole) : null;
      if (!parent) return false;
      return parent.energized && !p.energized;
    });

    if (upstreamDark) {
      return {
        restored: false,
        message: `Upstream poles still dark under ${dtId}. Cannot verify.`,
        remainingDark: darkPoles.length,
        upstreamDark: true,
        restoredPercentage
      };
    }

    if (restoredPercentage >= 75) {
      return {
        restored: true,
        message: `${restoredPercentage.toFixed(1)}% poles restored under ${dtId} (${livePoles.length}/${poles.length}). Verified.`,
        remainingDark: darkPoles.length,
        upstreamDark: false,
        restoredPercentage
      };
    }

    return {
      restored: false,
      message: `Only ${restoredPercentage.toFixed(1)}% poles restored under ${dtId} (${livePoles.length}/${poles.length}). Need >=75%.`,
      remainingDark: darkPoles.length,
      upstreamDark: false,
      restoredPercentage
    };
  }
}
