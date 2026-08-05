import { useState, useEffect, useCallback } from 'react';
import { useSocket, useSocketEvent } from '../hooks/useSocket';
import { fetchTickets, fetchTransformers, fetchPoles } from '../lib/api';
import MapView from './MapView';
import IncidentList from './IncidentList';
import TicketDetails from './TicketDetails';
import SimulatorPanel from './SimulatorPanel';
import DeveloperPanel from './DeveloperPanel';
import MetricsPanel from './MetricsPanel';

export default function Dashboard() {
  const { socket, connected } = useSocket();
  const [tickets, setTickets] = useState([]);
  const [transformers, setTransformers] = useState([]);
  const [poles, setPoles] = useState([]);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [filters, setFilters] = useState({});

  const loadData = useCallback(async () => {
    try {
      const [t, tr, p] = await Promise.all([
        fetchTickets(filters),
        fetchTransformers(),
        fetchPoles()
      ]);
      setTickets(t);
      setTransformers(tr);
      setPoles(p);
    } catch (err) {
      console.error('Failed to load data:', err);
    }
  }, [filters]);

  useEffect(() => { loadData(); }, [loadData]);

  useSocketEvent(socket, 'ticket:created', (ticket) => {
    setTickets(prev => [ticket, ...prev]);
  });

  useSocketEvent(socket, 'ticket:updated', (updated) => {
    setTickets(prev => prev.map(t => t.ticketId === updated.ticketId ? updated : t));
    if (selectedTicket?.ticketId === updated.ticketId) {
      setSelectedTicket(updated);
    }
  });

  useSocketEvent(socket, 'ticket:resolved', (ticket) => {
    setTickets(prev => prev.map(t => t.ticketId === ticket.ticketId ? ticket : t));
  });

  useSocketEvent(socket, 'ticket:verified', (ticket) => {
    setTickets(prev => prev.map(t => t.ticketId === ticket.ticketId ? ticket : t));
  });

  useSocketEvent(socket, 'ticket:closed', (ticket) => {
    setTickets(prev => prev.map(t => t.ticketId === ticket.ticketId ? ticket : t));
  });

  useSocketEvent(socket, 'telemetry:received', () => {
    loadData();
  });

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <header className="bg-gray-800 border-b border-gray-700 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-yellow-500 rounded-lg flex items-center justify-center">
            <svg className="w-5 h-5 text-gray-900" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h1 className="text-lg font-semibold">Fault Detection & Localization</h1>
        </div>
        <div className="flex items-center gap-4">
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400' : 'bg-red-400'}`}></span>
          <span className="text-sm text-gray-400">{connected ? 'Live' : 'Disconnected'}</span>
          <span className="text-sm text-gray-400">{tickets.filter(t => t.status !== 'closed').length} active</span>
        </div>
      </header>

      <div className="flex h-[calc(100vh-52px)]">
        <div className="w-80 bg-gray-800 border-r border-gray-700 flex flex-col">
          <div className="p-3 border-b border-gray-700">
            <div className="flex gap-2">
              {['all', 'detected', 'confirmed', 'dispatched', 'resolved', 'closed'].map(status => (
                <button
                  key={status}
                  onClick={() => setFilters(prev => ({
                    ...prev,
                    status: status === 'all' ? undefined : status
                  }))}
                  className={`px-2 py-1 text-xs rounded ${
                    (status === 'all' && !filters.status) || filters.status === status
                      ? 'bg-yellow-500 text-gray-900'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
          <IncidentList
            tickets={tickets}
            selectedTicket={selectedTicket}
            onSelect={setSelectedTicket}
          />
        </div>

        <div className="flex-1 flex flex-col">
          <div className="flex-1 relative">
            <MapView
              transformers={transformers}
              poles={poles}
              tickets={tickets}
              selectedTicket={selectedTicket}
              onSelectTicket={setSelectedTicket}
            />
          </div>
          <SimulatorPanel onSimulate={loadData} />
        </div>

        {selectedTicket && (
          <div className="w-96 bg-gray-800 border-l border-gray-700 overflow-y-auto">
            <TicketDetails
              ticket={selectedTicket}
              onClose={() => setSelectedTicket(null)}
              onUpdate={loadData}
            />
          </div>
        )}
      </div>
      <DeveloperPanel />
      <MetricsPanel />
    </div>
  );
}
