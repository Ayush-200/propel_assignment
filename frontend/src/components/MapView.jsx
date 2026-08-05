import { MapContainer, TileLayer, CircleMarker, Popup, Polyline } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const STATUS_COLORS = {
  detected: '#f59e0b',
  confirmed: '#f97316',
  dispatched: '#ef4444',
  resolved: '#22c55e',
  verified: '#3b82f6',
  closed: '#6b7280'
};

export default function MapView({ transformers, poles, tickets, selectedTicket, onSelectTicket }) {
  const center = transformers.length > 0
    ? [transformers[0].location.lat, transformers[0].location.lon]
    : [12.9716, 77.5946];

  const activeTickets = tickets.filter(t => t.status !== 'closed' && t.coordinates);

  return (
    <MapContainer
      center={center}
      zoom={16}
      className="w-full h-full"
      style={{ background: '#1f2937' }}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; OpenStreetMap contributors'
      />

      {transformers.map((t) => (
        <CircleMarker
          key={t.dt_id}
          center={[t.location.lat, t.location.lon]}
          radius={12}
          pathOptions={{
            color: '#3b82f6',
            fillColor: '#3b82f6',
            fillOpacity: 0.8,
            weight: 2
          }}
        >
          <Popup>
            <div className="text-sm">
              <strong>{t.dt_id}</strong><br />
              Feeder: {t.feeder_id}<br />
              Capacity: {t.capacity_kva} kVA<br />
              Households: {t.households_served}
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {poles.map((p) => {
        const isDark = selectedTicket?.affectedPoles?.includes(p.pole_id);
        const isLive = p.energized && !isDark;
        const hasDevice = p.device_installed !== false;

        let fillColor = '#6b7280';
        let borderColor = '#9ca3af';

        if (!hasDevice) {
          fillColor = '#6b7280';
          borderColor = '#9ca3af';
        } else if (isDark) {
          fillColor = '#ef4444';
          borderColor = '#f87171';
        } else if (isLive) {
          fillColor = '#22c55e';
          borderColor = '#4ade80';
        }

        return (
          <CircleMarker
            key={p.pole_id}
            center={[p.location.lat, p.location.lon]}
            radius={isDark ? 8 : 5}
            pathOptions={{
              color: borderColor,
              fillColor: fillColor,
              fillOpacity: 0.9,
              weight: 1
            }}
          >
            <Popup>
              <div className="text-sm">
                <strong>{p.pole_id}</strong><br />
                DT: {p.dt_id}<br />
                Status: {p.energized ? 'Live' : 'Dark'}<br />
                Device: {hasDevice ? 'Installed' : 'None'}<br />
                Pincode: {p.pincode || 'N/A'}<br />
                {p.parent_pole && `Parent: ${p.parent_pole}`}
              </div>
            </Popup>
          </CircleMarker>
        );
      })}

      {selectedTicket?.boundary?.from && selectedTicket?.boundary?.to && (() => {
        const fromPole = poles.find(p => p.pole_id === selectedTicket.boundary.from);
        const toPole = poles.find(p => p.pole_id === selectedTicket.boundary.to);
        if (!fromPole || !toPole) return null;
        return (
          <Polyline
            positions={[
              [fromPole.location.lat, fromPole.location.lon],
              [toPole.location.lat, toPole.location.lon]
            ]}
            pathOptions={{ color: '#ef4444', weight: 4, dashArray: '8 8' }}
          />
        );
      })()}

      {activeTickets.map((ticket) => {
        if (ticket.ticketId === selectedTicket?.ticketId) return null;
        return (
          <CircleMarker
            key={ticket.ticketId}
            center={[ticket.coordinates?.lat || 0, ticket.coordinates?.lon || 0]}
            radius={10}
            pathOptions={{
              color: STATUS_COLORS[ticket.status] || '#f59e0b',
              fillColor: STATUS_COLORS[ticket.status] || '#f59e0b',
              fillOpacity: 0.5,
              weight: 2
            }}
            eventHandlers={{
              click: () => onSelectTicket(ticket)
            }}
          >
            <Popup>
              <div className="text-sm">
                <strong>{ticket.ticketId}</strong><br />
                Status: {ticket.status}<br />
                Confidence: {ticket.confidence}%
              </div>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
