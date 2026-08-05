import { useState } from 'react';

const FAULT_TYPES = [
  { id: 'span', label: 'Span Fault', color: 'red' },
  { id: 'transformer', label: 'Transformer Fault', color: 'orange' },
  { id: 'feeder', label: 'Feeder Fault', color: 'pink' },
  { id: 'device_failure', label: 'Device Failure', color: 'yellow' },
  { id: 'scheduled_outage', label: 'Scheduled Outage', color: 'blue' },
  { id: 'repair', label: 'Repair', color: 'green' },
  { id: 'restore', label: 'Restore', color: 'emerald' },
];

const MODIFIERS = [
  { id: 'duplicate', label: 'Duplicate %', type: 'slider', min: 0, max: 50, default: 0 },
  { id: 'late', label: 'Late %', type: 'slider', min: 0, max: 50, default: 0 },
  { id: 'out_of_order', label: 'Out-of-Order %', type: 'slider', min: 0, max: 50, default: 0 },
  { id: 'missing_dying', label: 'Missing Dying Pulse', type: 'toggle', default: false },
  { id: 'firmware_1_2', label: 'Force Firmware 1.2', type: 'toggle', default: false },
];

export default function SimulatorPanel({ onSimulate }) {
  const [dtId, setDtId] = useState('DT-001');
  const [modifiers, setModifiers] = useState(() => {
    const init = {};
    MODIFIERS.forEach(m => { init[m.id] = m.default; });
    return init;
  });
  const [loading, setLoading] = useState(false);
  const [lastAction, setLastAction] = useState('');
  const [logs, setLogs] = useState([]);
  const [showLogs, setShowLogs] = useState(false);

  const updateModifier = (id, value) => {
    setModifiers(prev => ({ ...prev, [id]: value }));
  };

  const simulate = async (faultType) => {
    setLoading(true);
    setLastAction(faultType);
    setLogs([]);
    try {
      const res = await fetch('/api/simulator/fault', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dt_id: dtId, fault_type: faultType, ...modifiers })
      });
      const data = await res.json();
      setLogs(data.logs || []);
      setShowLogs(true);
      await onSimulate();
    } catch (err) {
      console.error('Simulation error:', err);
    }
    setLoading(false);
    setTimeout(() => setLastAction(''), 2000);
  };

  const colorMap = {
    red: 'bg-red-500/20 text-red-400 border-red-500/30 hover:bg-red-500/30',
    orange: 'bg-orange-500/20 text-orange-400 border-orange-500/30 hover:bg-orange-500/30',
    pink: 'bg-pink-500/20 text-pink-400 border-pink-500/30 hover:bg-pink-500/30',
    yellow: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30 hover:bg-yellow-500/30',
    blue: 'bg-blue-500/20 text-blue-400 border-blue-500/30 hover:bg-blue-500/30',
    green: 'bg-green-500/20 text-green-400 border-green-500/30 hover:bg-green-500/30',
    emerald: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/30',
  };

  return (
    <div className="bg-gray-800 border-t border-gray-700 p-3">
      <div className="flex items-center gap-3 mb-2">
        <svg className="w-4 h-4 text-yellow-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        <span className="text-sm font-medium text-gray-300">Simulator</span>

        <div className="flex items-center gap-2 ml-4">
          <label className="text-xs text-gray-400">DT:</label>
          <select
            value={dtId}
            onChange={(e) => setDtId(e.target.value)}
            className="bg-gray-700 text-sm rounded px-2 py-1 text-white border border-gray-600"
          >
            <option value="DT-001">DT-001</option>
            <option value="DT-002">DT-002</option>
            <option value="DT-003">DT-003</option>
          </select>
        </div>

        {loading && (
          <span className="text-xs text-yellow-400 animate-pulse ml-auto">Simulating {lastAction}...</span>
        )}
        {!loading && lastAction && (
          <span className="text-xs text-green-400 ml-auto">Done!</span>
        )}
      </div>

      <div className="flex flex-wrap gap-4 mb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-gray-500 mr-1">Modifiers:</span>
          {MODIFIERS.map(m => (
            <div key={m.id} className="flex items-center gap-1 bg-gray-700/50 rounded px-2 py-1">
              {m.type === 'toggle' ? (
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={modifiers[m.id]}
                    onChange={(e) => updateModifier(m.id, e.target.checked)}
                    className="w-3 h-3 rounded bg-gray-600 border-gray-500 text-blue-500 focus:ring-blue-500"
                  />
                  <span className="text-xs text-gray-300">{m.label}</span>
                </label>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-gray-300">{m.label}</span>
                  <input
                    type="range"
                    min={m.min}
                    max={m.max}
                    value={modifiers[m.id]}
                    onChange={(e) => updateModifier(m.id, parseInt(e.target.value))}
                    className="w-16 h-1 accent-blue-500"
                  />
                  <span className="text-xs text-blue-400 w-6 text-right">{modifiers[m.id]}%</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {FAULT_TYPES.map(ft => (
          <button
            key={ft.id}
            onClick={() => simulate(ft.id)}
            disabled={loading}
            className={`px-3 py-1 text-xs border rounded disabled:opacity-50 ${colorMap[ft.color]}`}
          >
            {ft.label}
          </button>
        ))}
      </div>

      {showLogs && logs.length > 0 && (
        <div className="mt-2 max-h-32 overflow-y-auto bg-gray-900 rounded p-2">
          {logs.map((log, i) => (
            <p key={i} className="text-xs text-gray-400 font-mono">{log}</p>
          ))}
        </div>
      )}
    </div>
  );
}
