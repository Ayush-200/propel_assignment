class MetricsService {
  constructor() {
    this.messagesTotal = 0;
    this.messagesWindow = [];
    this.windowSize = 10000;
    this.localizationLatencies = [];
    this.localizationWindow = [];
    this.ingestTimestamps = [];
  }

  recordIngest() {
    const now = Date.now();
    this.messagesTotal++;
    this.messagesWindow.push(now);
    this.ingestTimestamps.push(now);
    this.pruneWindow(this.messagesWindow, now);
    this.pruneWindow(this.ingestTimestamps, now);
  }

  recordLocalization(latencyMs) {
    const now = Date.now();
    this.localizationLatencies.push(latencyMs);
    this.localizationWindow.push({ ts: now, latency: latencyMs });
    this.pruneWindow(this.localizationWindow, now);
  }

  pruneWindow(arr, now) {
    while (arr.length > 0 && now - (arr[0].ts ?? arr[0]) > this.windowSize) {
      arr.shift();
    }
  }

  getMetrics() {
    const now = Date.now();

    const windowMs = this.windowSize;
    const msgsInWindow = this.messagesWindow.length;
    const messagesPerSecond = msgsInWindow > 0 ? (msgsInWindow / (windowMs / 1000)) : 0;

    const ingestThroughput = this.ingestTimestamps.length > 1
      ? (this.ingestTimestamps.length - 1) / ((this.ingestTimestamps[this.ingestTimestamps.length - 1] - this.ingestTimestamps[0]) / 1000)
      : 0;

    const recentLocalizations = this.localizationWindow.map(w => w.latency);
    const avgLocalizationTime = recentLocalizations.length > 0
      ? recentLocalizations.reduce((a, b) => a + b, 0) / recentLocalizations.length
      : 0;

    const maxLocalization = recentLocalizations.length > 0 ? Math.max(...recentLocalizations) : 0;
    const minLocalization = recentLocalizations.length > 0 ? Math.min(...recentLocalizations) : 0;

    return {
      messagesTotal: this.messagesTotal,
      messagesPerSecond: Math.round(messagesPerSecond * 100) / 100,
      ingestThroughput: Math.round(ingestThroughput * 100) / 100,
      avgLocalizationTime: Math.round(avgLocalizationTime * 100) / 100,
      maxLocalizationTime: Math.round(maxLocalization * 100) / 100,
      minLocalizationTime: Math.round(minLocalization * 100) / 100,
      localizationCount: recentLocalizations.length,
      windowSeconds: this.windowSize / 1000
    };
  }
}

const metricsService = new MetricsService();
export default metricsService;
