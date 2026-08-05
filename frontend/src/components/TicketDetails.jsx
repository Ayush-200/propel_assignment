const STATUS_STYLES = {
  detected: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  confirmed: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  dispatched: 'bg-red-500/20 text-red-400 border-red-500/30',
  resolved: 'bg-green-500/20 text-green-400 border-green-500/30',
  verified: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  closed: 'bg-gray-500/20 text-gray-400 border-gray-500/30'
};

export default function TicketDetails({ ticket, onClose, onUpdate }) {
  if (!ticket) return null;

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-mono font-bold text-lg">{ticket.ticketId}</h2>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-white"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="flex items-center gap-2 mt-2 flex-wrap">
        <div className={`inline-block px-2 py-1 rounded text-xs font-medium border ${STATUS_STYLES[ticket.status]}`}>
          {ticket.status.toUpperCase()}
        </div>
        {ticket.topologySource === 'inferred' ? (
          <div className="inline-block px-2 py-1 rounded text-xs font-medium border bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
            Inferred Topology
          </div>
        ) : (
          <div className="inline-block px-2 py-1 rounded text-xs font-medium border bg-green-500/20 text-green-400 border-green-500/30">
            Known Topology
          </div>
        )}
        {ticket.scheduledOutageOverlap && (
          <div className="inline-block px-2 py-1 rounded text-xs font-medium border bg-orange-500/20 text-orange-400 border-orange-500/30">
            Possible Scheduled Outage
          </div>
        )}
      </div>

      {ticket.explanation && (
        <div className="mt-4 bg-blue-500/10 border border-blue-500/20 rounded-lg p-3">
          <div className="flex items-center gap-2 mb-1">
            <svg className="w-4 h-4 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
            <span className="text-xs font-medium text-blue-400">AI Explanation</span>
          </div>
          <p className="text-sm text-gray-300 leading-relaxed">{ticket.explanation}</p>
        </div>
      )}

      <div className="mt-4 space-y-3">
        <Section title="Location">
          {ticket.faultType === 'feeder' ? (
            <>
              <Info label="Feeder" value={ticket.feeder_id || 'N/A'} />
              <Info label="Affected Transformers" value={ticket.affectedTransformers?.length || 0} />
              {ticket.affectedTransformers?.length > 0 && (
                <Info label="Transformers" value={ticket.affectedTransformers.join(', ')} />
              )}
            </>
          ) : (
            <>
              <Info label="Transformer" value={ticket.dt_id} />
              <Info label="Feeder" value={ticket.feeder_id || 'N/A'} />
              {ticket.boundary?.from && (
                <Info label="Fault Boundary" value={`${ticket.boundary.from} → ${ticket.boundary.to}`} />
              )}
            </>
          )}
        </Section>

        <Section title="Impact">
          {ticket.faultType === 'feeder' && (
            <Info label="Affected Transformers" value={ticket.affectedTransformers?.length || 0} />
          )}
          <Info label="Affected Poles" value={ticket.affectedPoles.length} />
          <Info label="Affected Areas" value={ticket.affectedAreas?.join(', ') || 'N/A'} />
          <Info label="Severity" value={
            <span className={`capitalize ${
              ticket.severity === 'critical' ? 'text-red-400' :
              ticket.severity === 'high' ? 'text-orange-400' :
              ticket.severity === 'medium' ? 'text-yellow-400' : 'text-gray-400'
            }`}>
              {ticket.severity}
            </span>
          } />
        </Section>

        <Section title="Confidence">
          <div className="mb-2">
            <div className="flex justify-between text-sm mb-1">
              <span>Score</span>
              <span className="font-mono font-bold">{ticket.confidence}%</span>
            </div>
            <div className="w-full bg-gray-700 rounded-full h-2">
              <div
                className={`h-2 rounded-full ${
                  ticket.confidence >= 80 ? 'bg-green-500' :
                  ticket.confidence >= 50 ? 'bg-yellow-500' : 'bg-red-500'
                }`}
                style={{ width: `${ticket.confidence}%` }}
              ></div>
            </div>
          </div>

          {ticket.confidenceReasons && ticket.confidenceReasons.length > 0 && (
            <div className="mt-2">
              <p className="text-xs text-gray-400 mb-1">Reasons:</p>
              {ticket.confidenceReasons.map((reason, i) => (
                <div key={i} className="flex items-center gap-1 text-xs text-gray-300 ml-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span>
                  {reason}
                </div>
              ))}
            </div>
          )}

          {ticket.confidenceFactors?.increases?.length > 0 && (
            <div className="mt-2">
              <p className="text-xs text-green-400 mb-1">Increases:</p>
              {ticket.confidenceFactors.increases.map((f, i) => (
                <p key={i} className="text-xs text-gray-400 ml-2">
                  +{f.score}: {f.factor}
                </p>
              ))}
            </div>
          )}

          {ticket.confidenceFactors?.decreases?.length > 0 && (
            <div className="mt-2">
              <p className="text-xs text-red-400 mb-1">Decreases:</p>
              {ticket.confidenceFactors.decreases.map((f, i) => (
                <p key={i} className="text-xs text-gray-400 ml-2">
                  {f.score}: {f.factor}
                </p>
              ))}
            </div>
          )}
        </Section>

        <Section title="Reasoning">
          <p className="text-sm text-gray-300">{ticket.reasoning}</p>
        </Section>

        {ticket.topologySource === 'inferred' && (
          <div className="bg-yellow-500/10 border border-yellow-500/20 rounded p-2">
            <p className="text-xs text-yellow-400">
              Topology was inferred geometrically from pole coordinates. Never pretend inferred topology is exact. Confidence reduced.
            </p>
          </div>
        )}

        <Section title="Timeline">
          <Info label="Created" value={new Date(ticket.createdAt).toLocaleString()} />
          {ticket.lastTelemetryAt && (
            <Info label="Last Telemetry" value={new Date(ticket.lastTelemetryAt).toLocaleString()} />
          )}
          {ticket.resolvedAt && (
            <Info label="Resolved" value={new Date(ticket.resolvedAt).toLocaleString()} />
          )}
          {ticket.verifiedAt && (
            <Info label="Verified" value={new Date(ticket.verifiedAt).toLocaleString()} />
          )}
          {ticket.closedAt && (
            <Info label="Closed" value={new Date(ticket.closedAt).toLocaleString()} />
          )}
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="bg-gray-700/50 rounded-lg p-3">
      <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">{title}</h3>
      {children}
    </div>
  );
}

function Info({ label, value }) {
  return (
    <div className="flex justify-between text-sm py-0.5">
      <span className="text-gray-400">{label}</span>
      <span className="text-gray-200 font-medium">{value}</span>
    </div>
  );
}
