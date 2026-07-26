import { Router } from 'express';
import { getDatabaseProvider } from '../DAL/database.js';
import BookingModel from '../DAL/models/BookingModel.js';
import BookingLogModel from '../DAL/models/BookingLogModel.js';
import { requireAuth, requireRole } from './authMiddleware.js';

const MIN_HOUR = 0;
const MAX_HOUR = 24;

const withProvider = (req, res) => {
  const provider = getDatabaseProvider();
  if (!provider) {
    res.status(503).json({ error: 'Database is not available' });
    return null;
  }
  return provider;
};

const todayISODate = () => new Date().toISOString().slice(0, 10);

const addDaysISODate = (isoDate, days) => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const isValidISODate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime());

const toDateOnly = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10));

const router = Router();

router.get('/schedule', requireAuth, async (req, res) => {
  const weekStart = isValidISODate(req.query.weekStart) ? req.query.weekStart : todayISODate();
  const weekEnd = addDaysISODate(weekStart, 6);

  const provider = withProvider(req, res);
  if (!provider) return;

  const bookings = await BookingModel.getRange(provider, weekStart, weekEnd);
  const userId = Number(req.user.sub);
  const isOwner = req.user.role === 'owner';
  res.json({
    weekStart,
    weekEnd,
    bookings: bookings.map((b) => ({
      id: b.Id,
      date: toDateOnly(b.BookingDate),
      startHour: b.StartHour,
      endHour: b.EndHour,
      status: b.Status,
      mine: b.CustomerId === userId,
      ...(isOwner ? { username: b.Username } : {}),
    })),
  });
});

router.post('/book', requireAuth, async (req, res) => {
  const { date, startHour, endHour } = req.body || {};

  if (!isValidISODate(date)) {
    return res.status(400).json({ error: 'date must be a valid YYYY-MM-DD date' });
  }
  if (!Number.isInteger(startHour) || !Number.isInteger(endHour) || startHour < MIN_HOUR || endHour > MAX_HOUR || startHour >= endHour) {
    return res.status(400).json({ error: `startHour/endHour must be integers with ${MIN_HOUR} <= startHour < endHour <= ${MAX_HOUR}` });
  }
  if (date < todayISODate()) {
    return res.status(400).json({ error: 'Cannot book a date in the past' });
  }

  const provider = withProvider(req, res);
  if (!provider) return;

  const overlapping = await BookingModel.findOverlapping(provider, date, startHour, endHour);
  if (overlapping.length > 0) {
    return res.status(409).json({ error: 'Slot no longer available' });
  }

  const booking = await BookingModel.create(provider, {
    customerId: Number(req.user.sub),
    date,
    startHour,
    endHour,
  });
  await BookingLogModel.create(provider, { bookingId: booking.Id, actorId: Number(req.user.sub), action: 'Booked' });
  res.status(201).json(booking);
});

router.get('/pending', requireAuth, requireRole('owner'), async (req, res) => {
  const provider = withProvider(req, res);
  if (!provider) return;

  const pending = await BookingModel.listPending(provider);
  res.json(
    pending.map((b) => ({
      id: b.Id,
      username: b.Username,
      date: toDateOnly(b.BookingDate),
      startHour: b.StartHour,
      endHour: b.EndHour,
      status: b.Status,
    }))
  );
});

router.post('/:id/cancel', requireAuth, async (req, res) => {
  const provider = withProvider(req, res);
  if (!provider) return;

  const booking = await BookingModel.findById(provider, req.params.id);
  if (!booking) {
    return res.status(404).json({ error: 'Booking not found' });
  }
  if (booking.CustomerId !== Number(req.user.sub)) {
    return res.status(403).json({ error: 'You can only cancel your own bookings' });
  }
  if (!['Pending', 'Approved'].includes(booking.Status)) {
    return res.status(409).json({ error: 'Booking cannot be cancelled' });
  }

  const cancelAction = booking.Status === 'Approved' ? 'CancelledFromApproved' : 'CancelledFromPending';
  await BookingModel.setStatus(provider, req.params.id, 'Cancelled');
  await BookingLogModel.create(provider, { bookingId: booking.Id, actorId: Number(req.user.sub), action: cancelAction });
  res.status(204).send();
});

router.post('/:id/approve', requireAuth, requireRole('owner'), async (req, res) => {
  const provider = withProvider(req, res);
  if (!provider) return;

  const booking = await BookingModel.findById(provider, req.params.id);
  if (!booking) {
    return res.status(404).json({ error: 'Booking not found' });
  }

  await BookingModel.setStatus(provider, req.params.id, 'Approved');
  await BookingLogModel.create(provider, { bookingId: booking.Id, actorId: Number(req.user.sub), action: 'Approved' });
  res.status(204).send();
});

router.post('/:id/reject', requireAuth, requireRole('owner'), async (req, res) => {
  const provider = withProvider(req, res);
  if (!provider) return;

  const booking = await BookingModel.findById(provider, req.params.id);
  if (!booking) {
    return res.status(404).json({ error: 'Booking not found' });
  }

  await BookingModel.setStatus(provider, req.params.id, 'Rejected');
  await BookingLogModel.create(provider, { bookingId: booking.Id, actorId: Number(req.user.sub), action: 'Rejected' });
  res.status(204).send();
});

router.get('/logs', requireAuth, async (req, res) => {
  const provider = withProvider(req, res);
  if (!provider) return;

  const logs =
    req.user.role === 'owner'
      ? await BookingLogModel.listAll(provider)
      : await BookingLogModel.findByCustomerId(provider, Number(req.user.sub));
  res.json(
    logs.map((l) => ({
      id: l.Id,
      action: l.Action,
      actorUsername: l.ActorUsername,
      customerUsername: l.CustomerUsername,
      date: l.BookingDate ? toDateOnly(l.BookingDate) : null,
      startHour: l.StartHour,
      endHour: l.EndHour,
      createdAt: l.CreatedAt,
    }))
  );
});

export default router;
