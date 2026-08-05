export class ExplanationGenerator {
  generate(faultResult) {
    const parts = [];

    const faultDesc = this.describeFault(faultResult);
    if (faultDesc) parts.push(faultDesc);

    const boundaryDesc = this.describeBoundary(faultResult);
    if (boundaryDesc) parts.push(boundaryDesc);

    const scopeDesc = this.describeScope(faultResult);
    if (scopeDesc) parts.push(scopeDesc);

    const outageDesc = this.describeOutageOverlap(faultResult);
    if (outageDesc) parts.push(outageDesc);

    const topologyDesc = this.describeTopology(faultResult);
    if (topologyDesc) parts.push(topologyDesc);

    const confidenceDesc = this.describeConfidence(faultResult);
    if (confidenceDesc) parts.push(confidenceDesc);

    return parts.join('. ') + '.';
  }

  describeFault(result) {
    if (result.faultType === 'feeder') {
      const count = result.affectedTransformers?.length || 0;
      return `Feeder fault on ${result.feeder_id || 'unknown feeder'}. ${count} transformer${count !== 1 ? 's' : ''} affected`;
    }
    if (result.faultType === 'transformer') {
      return `Transformer fault detected under ${result.dt_id}`;
    }
    if (result.boundary?.from && result.boundary?.to) {
      return `Likely span fault between ${result.boundary.from} and ${result.boundary.to}`;
    }
    return `Span fault detected under ${result.dt_id}`;
  }

  describeBoundary(result) {
    if (!result.boundary?.from || !result.boundary?.to) return null;
    return `Boundary from ${result.boundary.from} to ${result.boundary.to}`;
  }

  describeScope(result) {
    const count = result.affectedPoles?.length || 0;
    if (count === 0) return null;
    if (result.faultType === 'feeder') {
      const dtCount = result.affectedTransformers?.length || 0;
      return `${count} poles across ${dtCount} transformer${dtCount !== 1 ? 's' : ''} lost power`;
    }
    if (result.faultType === 'transformer') {
      return `All ${count} poles under transformer lost power`;
    }
    return `${count} downstream pole${count !== 1 ? 's' : ''} lost power`;
  }

  describeOutageOverlap(result) {
    if (result.scheduledOutageOverlap) {
      return 'Scheduled outage overlap detected';
    }
    return 'No scheduled outage matched';
  }

  describeTopology(result) {
    if (result.topologyInferred) {
      return 'Topology was inferred (low confidence source data)';
    }
    return null;
  }

  describeConfidence(result) {
    if (!result.confidence) return null;
    return `Confidence ${result.confidence}%`;
  }
}

const explanationGenerator = new ExplanationGenerator();
export default explanationGenerator;
