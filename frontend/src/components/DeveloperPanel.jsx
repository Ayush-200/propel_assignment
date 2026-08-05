import { useState, useEffect } from 'react';

export default function DeveloperPanel() {
  const [stats, setStats] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetchStats();
  }, [open]);

  const fetchStats = async () => {
    try {
      const [transformers, poles, devices] = await Promise.all([
        fetch('/api/network/transformers').then(r => r.json()),
        fetch('/api/network/poles').then(r => r.json()),
        fetch('/api/network/devices').then(r => r.json())
      ]);

      const knownTopology = poles.filter(p => p.topology_source === 'known').length;
      const inferredTopology = poles.filter(p => p.topology_source === 'inferred').length;
      const polesWithoutParent = poles.filter(p => !p.parent_pole).length;
      const polesWithoutDevice = poles.filter(p => p.device_installed === false).length;

      setStats({
        totalDTs: transformers.length,
        knownTopologyDTs: new Set(
          poles.filter(p => p.topology_source === 'known').map(p => p.dt_id)
        ).size,
        missingTopologyDTs: new Set(
          poles.filter(p => !p.parent_pole).map(p => p.dt_id)
        ).size,
        totalPoles: poles.length,
        polesWithKnownTopology: knownTopology,
        polesWithInferredTopology: inferredTopology,
        polesWithoutParent,
        polesWithoutDevice,
        totalDevices: devices.length
      });
    } catch (err) {
      console.error('Failed to fetch dev stats:', err);
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-50 px-3 py-2 bg-gray-700 text-gray-300 text-xs rounded-lg border border-gray-600 hover:bg-gray-600 flex items-center gap-2"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        Dev Panel
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-72 bg-gray-800 border border-gray-600 rounded-lg shadow-xl">
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-700">
        <span className="text-sm font-medium text-gray-200">Developer Mode</span>
        <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-white">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {stats ? (
        <div className="p-3 space-y-2 text-sm">
          <StatRow label="Total DTs" value={stats.totalDTs} />
          <StatRow label="Known Topology" value={stats.knownTopologyDTs} color="text-green-400" />
          <StatRow label="Missing Topology" value={stats.missingTopologyDTs} color="text-yellow-400" />
          <div className="border-t border-gray-700 my-2"></div>
          <StatRow label="Total Poles" value={stats.totalPoles} />
          <StatRow label="Poles with Known Topology" value={stats.polesWithKnownTopology} color="text-green-400" />
          <StatRow label="Poles with Inferred Topology" value={stats.polesWithInferredTopology} color="text-yellow-400" />
          <StatRow label="Poles Without Parent" value={stats.polesWithoutParent} color="text-orange-400" />
          <div className="border-t border-gray-700 my-2"></div>
          <StatRow label="Total Devices" value={stats.totalDevices} />
          <StatRow label="Poles Without Devices" value={stats.polesWithoutDevice} color="text-red-400" />
        </div>
      ) : (
        <div className="p-3 text-sm text-gray-400">Loading...</div>
      )}
    </div>
  );
}

function StatRow({ label, value, color = 'text-gray-200' }) {
  return (
    <div className="flex justify-between">
      <span className="text-gray-400">{label}</span>
      <span className={`font-mono font-bold ${color}`}>{value}</span>
    </div>
  );
}
