const API_BASE = '/api';

export async function fetchTickets(filters = {}) {
  const params = new URLSearchParams(filters);
  const res = await fetch(`${API_BASE}/tickets?${params}`);
  if (!res.ok) throw new Error('Failed to fetch tickets');
  return res.json();
}

export async function fetchTicket(ticketId) {
  const res = await fetch(`${API_BASE}/tickets/${ticketId}`);
  if (!res.ok) throw new Error('Failed to fetch ticket');
  return res.json();
}

export async function fetchTransformers() {
  const res = await fetch(`${API_BASE}/network/transformers`);
  if (!res.ok) throw new Error('Failed to fetch transformers');
  return res.json();
}

export async function fetchPoles(dtId) {
  const url = dtId
    ? `${API_BASE}/network/poles?dt_id=${dtId}`
    : `${API_BASE}/network/poles`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch poles');
  return res.json();
}

export async function fetchTopology(dtId) {
  const res = await fetch(`${API_BASE}/network/topology/${dtId}`);
  if (!res.ok) throw new Error('Failed to fetch topology');
  return res.json();
}

export async function triggerSimFault(dtId, faultType) {
  const res = await fetch(`${API_BASE}/simulator/fault`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dt_id: dtId, fault_type: faultType })
  });
  if (!res.ok) throw new Error('Failed to trigger fault');
  return res.json();
}
