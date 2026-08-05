import express from 'express';

export function createTicketRoutes(ticketService) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    try {
      const filters = {};
      if (req.query.status) filters.status = req.query.status;
      if (req.query.dt_id) filters.dt_id = req.query.dt_id;
      if (req.query.severity) filters.severity = req.query.severity;
      const tickets = await ticketService.getAllTickets(filters);
      res.json(tickets);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/:ticketId', async (req, res) => {
    try {
      const ticket = await ticketService.getTicketById(req.params.ticketId);
      if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
      res.json(ticket);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/:ticketId/resolve', async (req, res) => {
    try {
      const ticket = await ticketService.resolveTicket(req.params.ticketId);
      if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
      if (ticket.rejected) {
        return res.status(400).json({ error: ticket.message, restoredPercentage: ticket.restoredPercentage, remainingDark: ticket.remainingDark });
      }
      res.json(ticket);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/:ticketId/verify', async (req, res) => {
    try {
      const ticket = await ticketService.verifyAndCloseTicket(req.params.ticketId);
      if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
      res.json(ticket);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/merge', async (req, res) => {
    try {
      const { ticketIds } = req.body;
      if (!Array.isArray(ticketIds) || ticketIds.length < 2) {
        return res.status(400).json({ error: 'Provide at least 2 ticketIds' });
      }
      const merged = await ticketService.mergeTickets(ticketIds);
      if (!merged) return res.status(404).json({ error: 'No tickets to merge' });
      res.json(merged);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}
