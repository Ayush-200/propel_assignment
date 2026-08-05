const SEVERITY_COLORS = {
  low: 'bg-gray-600',
  medium: 'bg-yellow-500',
  high: 'bg-orange-500',
  critical: 'bg-red-500'
};

const STATUS_COLORS = {
  detected: 'text-yellow-400',
  confirmed: 'text-orange-400',
  dispatched: 'text-red-400',
  resolved: 'text-green-400',
  verified: 'text-blue-400',
  closed: 'text-gray-400'
};

export default function IncidentList({ tickets, selectedTicket, onSelect }) {
  if (tickets.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-500 p-4 text-center">
        <div>
          <svg className="w-12 h-12 mx-auto mb-3 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-sm">No incidents detected</p>
          <p className="text-xs mt-1">System monitoring active</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto">
      {tickets.map((ticket) => (
        <div
          key={ticket.ticketId}
          onClick={() => onSelect(ticket)}
          className={`p-3 border-b border-gray-700 cursor-pointer hover:bg-gray-700 transition-colors ${
            selectedTicket?.ticketId === ticket.ticketId ? 'bg-gray-700 border-l-2 border-l-yellow-500' : ''
          }`}
        >
          <div className="flex items-start justify-between">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${SEVERITY_COLORS[ticket.severity]}`}></span>
                <span className="font-mono text-sm font-medium truncate">{ticket.ticketId}</span>
              </div>
              <p className="text-xs text-gray-400 mt-1">{ticket.dt_id} | {ticket.faultType}</p>
              <p className="text-xs text-gray-500 mt-0.5">
                {ticket.affectedPoles.length} poles affected
              </p>
            </div>
            <div className="text-right">
              <p className={`text-xs font-medium ${STATUS_COLORS[ticket.status]}`}>
                {ticket.status}
              </p>
              <p className="text-xs text-gray-400 mt-0.5">{ticket.confidence}%</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
