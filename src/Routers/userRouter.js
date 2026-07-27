import { Router } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { getDatabaseProvider } from '../DAL/database.js';
import UserModel from '../DAL/models/UserModel.js';
import BookingModel from '../DAL/models/BookingModel.js';
import BookingLogModel from '../DAL/models/BookingLogModel.js';
import PasswordResetTokenModel from '../DAL/models/PasswordResetTokenModel.js';
import { requireAuth, requireRole } from './authMiddleware.js';
import { sendPasswordResetEmail } from '../Services/mailer.js';

const JWT_EXPIRES_IN = '1h';
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const RESET_TOKEN_BYTES = 32;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const RESET_REQUEST_COOLDOWN_MS = 5 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const hashResetToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const signToken = (user) =>
  jwt.sign({ username: user.Username, role: user.Role }, process.env.JWT_SECRET, {
    subject: String(user.Id),
    expiresIn: JWT_EXPIRES_IN,
    algorithm: 'HS256',
  });

const toPublicUser = (user) => ({ id: user.Id, username: user.Username, email: user.Email, role: user.Role });

const validatePassword = (password, label = 'password') => {
  if (typeof password !== 'string' || !password) {
    return `${label} is required`;
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `${label} must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `${label} must be at most ${MAX_PASSWORD_LENGTH} characters`;
  }
  return null;
};

const isValidEmail = (email) => typeof email === 'string' && EMAIL_RE.test(email);

const isValidId = (id) => /^\d+$/.test(id);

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
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'email must be a valid email address' });
  }
  const passwordError = validatePassword(password);
  if (passwordError) {
    return res.status(400).json({ error: passwordError });
  }

  const provider = withProvider(req, res);
  if (!provider) return;

  const existing = await UserModel.findByUsernameOrEmail(provider, username, email);
  if (existing) {
    return res.status(409).json({ error: 'Username or email already in use' });
  }

  const user = await UserModel.create(provider, { username, email, password });
  await BookingLogModel.create(provider, { bookingId: -1, actorId: user.Id, action: 'Register' });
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

  await BookingLogModel.create(provider, { bookingId: -1, actorId: user.Id, action: 'Login' });
  const token = signToken(user);
  res.json({ token, user: toPublicUser(user) });
});

router.post('/reset-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'currentPassword and newPassword are required' });
  }
  const passwordError = validatePassword(newPassword, 'newPassword');
  if (passwordError) {
    return res.status(400).json({ error: passwordError });
  }

  const provider = withProvider(req, res);
  if (!provider) return;

  const user = await UserModel.verifyPassword(provider, req.user.username, currentPassword);
  if (!user) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }

  await UserModel.updatePassword(provider, req.user.username, newPassword);
  await BookingLogModel.create(provider, { bookingId: -1, actorId: user.Id, action: 'PasswordReset' });
  res.status(204).send();
});

router.post('/forgot-password', async (req, res) => {
  const { email } = req.body || {};
  if (!email) {
    return res.status(400).json({ error: 'email is required' });
  }

  const provider = withProvider(req, res);
  if (!provider) return;

  const user = await UserModel.findByEmail(provider, email);
  if (user) {
    const latest = await PasswordResetTokenModel.findLatestByUserId(provider, user.Id);
    const onCooldown = latest && Date.now() - new Date(latest.CreatedAt).getTime() < RESET_REQUEST_COOLDOWN_MS;

    if (!onCooldown) {
      const token = crypto.randomBytes(RESET_TOKEN_BYTES).toString('hex');
      const tokenHash = hashResetToken(token);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
      await PasswordResetTokenModel.create(provider, { userId: user.Id, tokenHash, expiresAt });

      const resetLink = `${process.env.APP_BASE_URL}/reset-password.html?token=${token}`;
      try {
        await sendPasswordResetEmail(user.Email, resetLink);
      } catch (err) {
        console.error('Failed to send password reset email:', err);
      }
    }
  }

  // Respond identically whether or not the email is registered, so this endpoint can't be used to enumerate accounts.
  res.json({ message: 'If that email is registered, a password reset link has been sent.' });
});

router.post('/reset-password/:token', async (req, res) => {
  const { newPassword } = req.body || {};
  const passwordError = validatePassword(newPassword, 'newPassword');
  if (passwordError) {
    return res.status(400).json({ error: passwordError });
  }

  const provider = withProvider(req, res);
  if (!provider) return;

  const tokenHash = hashResetToken(req.params.token);
  const record = await PasswordResetTokenModel.findValidByHash(provider, tokenHash, new Date());
  if (!record) {
    return res.status(400).json({ error: 'Reset link is invalid or has expired' });
  }

  const user = await UserModel.findById(provider, record.UserId);
  if (!user) {
    return res.status(400).json({ error: 'Reset link is invalid or has expired' });
  }

  await UserModel.updatePassword(provider, user.Username, newPassword);
  await PasswordResetTokenModel.markUsed(provider, record.Id, new Date());
  await BookingLogModel.create(provider, { bookingId: -1, actorId: user.Id, action: 'PasswordReset' });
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
  if (!isValidId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid user id' });
  }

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
  if (!isValidId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid user id' });
  }

  const { newPassword } = req.body || {};
  const passwordError = validatePassword(newPassword, 'newPassword');
  if (passwordError) {
    return res.status(400).json({ error: passwordError });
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
