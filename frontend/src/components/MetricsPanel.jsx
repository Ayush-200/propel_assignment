import { useState, useEffect } from 'react';

export default function MetricsPanel() {
  const [metrics, setMetrics] = useState(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/metrics');
        const data = await res.json();
        setMetrics(data);
      } catch (err) {
        console.error('Failed to load metrics:', err);
      }
    };
    load();
    const interval = setInterval(load, 2000);
    return () => clearInterval(interval);
  }, []);

  if (!metrics) return null;

  return (
    <div className="fixed bottom-20 right-4 z-50">
      <button
        onClick={() => setExpanded(!expanded)}
        className="bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-xs text-gray-300 hover:bg-gray-700 flex items-center gap-2"
      >
        <svg className="w-3.5 h-3.5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
        <span className="font-medium">Metrics</span>
        <span className="text-blue-400">{metrics.messagesPerSecond.toFixed(1)} msg/s</span>
      </button>

      {expanded && (
        <div className="absolute bottom-10 right-0 w-80 bg-gray-800 border border-gray-600 rounded-lg p-4 shadow-xl">
          <h3 className="text-sm font-semibold text-gray-200 mb-3">Performance Metrics</h3>

          <div className="grid grid-cols-2 gap-3">
            <MetricCard
              label="Messages/sec"
              value={metrics.messagesPerSecond}
              unit="msg/s"
              color="blue"
            />
            <MetricCard
              label="Ingest Throughput"
              value={metrics.ingestThroughput}
              unit="msg/s"
              color="green"
            />
            <MetricCard
              label="Avg Localization"
              value={metrics.avgLocalizationTime}
              unit="ms"
              color="yellow"
            />
            <MetricCard
              label="Localization Count"
              value={metrics.localizationCount}
              unit=""
              color="purple"
            />
          </div>

          <div className="mt-3 pt-3 border-t border-gray-700">
            <div className="flex justify-between text-xs text-gray-400">
              <span>Total messages</span>
              <span className="font-mono">{metrics.messagesTotal.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-xs text-gray-400 mt-1">
              <span>Min localization</span>
              <span className="font-mono">{metrics.minLocalizationTime}ms</span>
            </div>
            <div className="flex justify-between text-xs text-gray-400 mt-1">
              <span>Max localization</span>
              <span className="font-mono">{metrics.maxLocalizationTime}ms</span>
            </div>
            <div className="flex justify-between text-xs text-gray-400 mt-1">
              <span>Window</span>
              <span className="font-mono">{metrics.windowSeconds}s</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({ label, value, unit, color }) {
  const colorMap = {
    blue: 'text-blue-400',
    green: 'text-green-400',
    yellow: 'text-yellow-400',
    purple: 'text-purple-400',
  };

  return (
    <div className="bg-gray-900 rounded p-2">
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <p className={`text-lg font-bold font-mono ${colorMap[color]}`}>
        {typeof value === 'number' ? value.toFixed(1) : value}
        {unit && <span className="text-xs text-gray-500 ml-1">{unit}</span>}
      </p>
    </div>
  );
}
