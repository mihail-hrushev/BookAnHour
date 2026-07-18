import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { getDatabaseProvider } from '../DAL/database.js';
import UserModel from '../DAL/models/UserModel.js';
import BookingModel from '../DAL/models/BookingModel.js';
import { requireAuth, requireRole } from './authMiddleware.js';

const JWT_EXPIRES_IN = '1h';
const MIN_PASSWORD_LENGTH = 8;

const signToken = (user) =>
  jwt.sign({ username: user.Username, role: user.Role }, process.env.JWT_SECRET, { subject: String(user.Id), expiresIn: JWT_EXPIRES_IN });

const toPublicUser = (user) => ({ id: user.Id, username: user.Username, email: user.Email, role: user.Role });

const withProvider = (req, res) => {
  const provider = getDatabaseProvider();
  if (!provider) {
    res.status(503).json({ error: 'Database is not available' });
    return null;
  }
  return provider;
};

const router = Router();

router.post('/signup', async (req, res) => {
  const { username, email, password } = req.body || {};
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'username, email and password are required' });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: `password must be at least ${MIN_PASSWORD_LENGTH} characters` });
  }

  const provider = withProvider(req, res);
  if (!provider) return;

  const existing = await UserModel.findByUsernameOrEmail(provider, username, email);
  if (existing) {
    return res.status(409).json({ error: 'Username or email already in use' });
  }

  const user = await UserModel.create(provider, { username, email, password });
  const token = signToken(user);
  res.status(201).json({ token, user: toPublicUser(user) });
});

router.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'username and password are required' });
  }

  const provider = withProvider(req, res);
  if (!provider) return;

  const user = await UserModel.verifyPassword(provider, username, password);
  if (!user) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }

  const token = signToken(user);
  res.json({ token, user: toPublicUser(user) });
});

router.post('/reset-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'currentPassword and newPassword are required' });
  }
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: `newPassword must be at least ${MIN_PASSWORD_LENGTH} characters` });
  }

  const provider = withProvider(req, res);
  if (!provider) return;

  const user = await UserModel.verifyPassword(provider, req.user.username, currentPassword);
  if (!user) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }

  await UserModel.updatePassword(provider, req.user.username, newPassword);
  res.status(204).send();
});

router.delete('/me', requireAuth, async (req, res) => {
  const provider = withProvider(req, res);
  if (!provider) return;

  await UserModel.deleteByUsername(provider, req.user.username);
  res.status(204).send();
});

router.get('/users', requireAuth, requireRole('owner'), async (req, res) => {
  const provider = withProvider(req, res);
  if (!provider) return;

  const users = await UserModel.listAll(provider);
  res.json(
    users.map((u) => ({
      id: u.Id,
      username: u.Username,
      email: u.Email,
      role: u.Role,
      registeredAt: u.CreatedAt,
    }))
  );
});

router.get('/users/:id', requireAuth, requireRole('owner'), async (req, res) => {
  const provider = withProvider(req, res);
  if (!provider) return;

  const user = await UserModel.findById(provider, req.params.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const bookings = await BookingModel.findByCustomerId(provider, user.Id);
  res.json({
    id: user.Id,
    username: user.Username,
    email: user.Email,
    role: user.Role,
    registeredAt: user.CreatedAt,
    bookings: bookings.map((b) => ({
      id: b.Id,
      date: b.BookingDate instanceof Date ? b.BookingDate.toISOString().slice(0, 10) : String(b.BookingDate).slice(0, 10),
      startHour: b.StartHour,
      endHour: b.EndHour,
      status: b.Status,
    })),
  });
});

router.post('/users/:id/reset-password', requireAuth, requireRole('owner'), async (req, res) => {
  const { newPassword } = req.body || {};
  if (!newPassword || newPassword.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: `newPassword must be at least ${MIN_PASSWORD_LENGTH} characters` });
  }

  const provider = withProvider(req, res);
  if (!provider) return;

  const user = await UserModel.findById(provider, req.params.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  await UserModel.updatePassword(provider, user.Username, newPassword);
  res.status(204).send();
});

export default router;
