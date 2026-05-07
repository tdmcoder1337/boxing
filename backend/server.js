const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const User = require('./models/User');
const ChatThread = require('./models/ChatThread');
const FighterComment = require('./models/FighterComment');

const app = express();
const PORT = process.env.PORT || 4000;
const MONGO_DB_NAME = process.env.MONGO_DB_NAME || 'boxing';
const RAW_MONGO_URI = process.env.MONGO_URI || '';
const LOGIN_ERROR_MESSAGE = "Bu foydalanuvchi ro'yxatdan o'tmagan, login yoki parol xato";
const EMAIL_HOST = process.env.EMAIL_HOST || '';
const EMAIL_PORT = Number(process.env.EMAIL_PORT || 587);
const EMAIL_SECURE = process.env.EMAIL_SECURE === 'true';
const EMAIL_USER = process.env.EMAIL_USER || '';
const EMAIL_PASS = process.env.EMAIL_PASS || '';
const EMAIL_FROM = process.env.EMAIL_FROM || EMAIL_USER || 'no-reply@boxing.app';

const getMongoUri = () => {
  if (!RAW_MONGO_URI) {
    throw new Error("MONGO_URI .env faylida ko'rsatilmagan.");
  }

  const uri = new URL(RAW_MONGO_URI);

  if (!uri.pathname || uri.pathname === '/') {
    uri.pathname = `/${MONGO_DB_NAME}`;
  }

  if (!uri.searchParams.has('retryWrites')) {
    uri.searchParams.set('retryWrites', 'true');
  }

  if (!uri.searchParams.has('w')) {
    uri.searchParams.set('w', 'majority');
  }

  if (!uri.searchParams.has('authSource')) {
    uri.searchParams.set('authSource', 'admin');
  }

  return uri.toString();
};

const MONGO_URI = getMongoUri();

app.use(
  cors({
    origin: ['http://localhost:3000', 'http://127.0.0.1:3000']
  })
);
app.use(express.json({ limit: '8mb' }));

const createPasswordHash = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
};

const verifyPassword = (password, passwordHash) => {
  const [salt, storedHash] = passwordHash.split(':');
  const derivedHash = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(storedHash, 'hex'), Buffer.from(derivedHash, 'hex'));
};

const sanitizeUser = (user) => ({
  id: user._id.toString(),
  name: user.name,
  username: user.username,
  email: user.email,
  bio: user.bio || '',
  avatar: user.avatar || ''
});

const summarizeMessage = (message) => {
  if (message.text) {
    return message.text;
  }

  if (message.attachments?.length) {
    const [firstAttachment] = message.attachments;
    if (firstAttachment.type === 'image') {
      return 'Rasm yuborildi';
    }

    if (firstAttachment.type === 'video') {
      return 'Video yuborildi';
    }

    return 'Ovozli xabar yuborildi';
  }

  return 'Yangi xabar';
};

const sanitizeMessage = (message) => ({
  id: message.id,
  senderType: message.senderType,
  senderName: message.senderName,
  text: message.text || '',
  attachments: (message.attachments || []).map((attachment) => ({
    type: attachment.type,
    name: attachment.name,
    url: attachment.url
  })),
  readByUser: Boolean(message.readByUser),
  readByFighter: Boolean(message.readByFighter),
  createdAt: message.createdAt
});

const sanitizeThreadSummary = (thread) => ({
  id: thread._id.toString(),
  userId: thread.userId,
  userName: thread.userName,
  userUsername: thread.userUsername || '',
  userAvatar: thread.userAvatar || '',
  userBio: thread.userBio || '',
  fighterId: thread.fighterId,
  fighterSlug: thread.fighterSlug,
  fighterName: thread.fighterName,
  fighterImage: thread.fighterImage || '',
  unreadForAdmin: Boolean(thread.unreadForAdmin),
  unreadForUser: Boolean(thread.unreadForUser),
  lastMessageText: thread.lastMessageText || '',
  lastMessageAt: thread.lastMessageAt
});

const sanitizeThread = (thread) => ({
  ...sanitizeThreadSummary(thread),
  messages: (thread.messages || []).map(sanitizeMessage)
});

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const generateVerificationCode = () => Math.floor(100000 + Math.random() * 900000).toString();

const createEmailTransport = () => {
  if (!EMAIL_HOST || !EMAIL_USER || !EMAIL_PASS) {
    return null;
  }

  return nodemailer.createTransport({
    host: EMAIL_HOST,
    port: EMAIL_PORT,
    secure: EMAIL_SECURE,
    auth: {
      user: EMAIL_USER,
      pass: EMAIL_PASS
    }
  });
};

const sendResetCodeEmail = async (email, code) => {
  const transporter = createEmailTransport();

  if (!transporter) {
    throw new Error('Email serveri konfiguratsiya qilinmagan. Iltimos backend .env faylga EMAIL_HOST, EMAIL_USER va EMAIL_PASS qo‘shing.');
  }

  const message = {
    from: EMAIL_FROM,
    to: email,
    subject: 'Boxing parol tiklash kodi',
    text: `Parolni tiklash kodi: ${code}`,
    html: `<p>Parolni tiklash kodi: <strong>${code}</strong></p><p>Ushbu kodni saytga kiritib parolni tiklang.</p>`
  };

  await transporter.sendMail(message);
};

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const name = req.body.name?.trim();
    const username = req.body.username?.trim().toLowerCase();
    const email = req.body.email?.trim().toLowerCase();
    const password = req.body.password || '';

    if (!name || !username || !email || !password) {
      return res.status(400).json({ message: "Barcha maydonlarni to'ldiring." });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: "Parol kamida 6 ta belgidan iborat bo'lishi kerak." });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Email manzil noto'g'ri kiritildi." });
    }

    const existingUser = await User.findOne({
      $or: [{ username }, { email }]
    });

    if (existingUser) {
      return res.status(409).json({ message: "Bu username yoki email allaqachon ro'yxatdan o'tgan." });
    }

    const user = await User.create({
      name,
      username,
      email,
      passwordHash: createPasswordHash(password)
    });

    return res.status(201).json({
      message: "Ro'yxatdan o'tish muvaffaqiyatli yakunlandi.",
      user: sanitizeUser(user)
    });
  } catch (error) {
    return res.status(500).json({ message: 'Serverda xatolik yuz berdi.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const username = req.body.username?.trim().toLowerCase();
    const password = req.body.password || '';

    if (!username || !password) {
      return res.status(400).json({ message: "Username va parolni kiriting." });
    }

    const user = await User.findOne({ username });

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ message: LOGIN_ERROR_MESSAGE });
    }

    return res.json({
      message: 'Kirish muvaffaqiyatli amalga oshirildi.',
      user: sanitizeUser(user)
    });
  } catch (error) {
    return res.status(500).json({ message: 'Serverda xatolik yuz berdi.' });
  }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const username = req.body.username?.trim().toLowerCase();
    const email = req.body.email?.trim().toLowerCase();

    if (!username || !email) {
      return res.status(400).json({ message: 'Username va emailni kiriting.' });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Email manzil noto'g'ri kiritildi." });
    }

    const user = await User.findOne({ username, email });

    if (!user) {
      return res.status(404).json({ message: "Bu username va email bo'yicha foydalanuvchi topilmadi." });
    }

    const resetCode = generateVerificationCode();
    user.resetCode = resetCode;
    user.resetCodeExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    try {
      await sendResetCodeEmail(email, resetCode);
    } catch (emailError) {
      console.error('Email yuborishda xatolik:', emailError);
      return res.status(500).json({
        message: 'Emailga kod yuborishda xatolik yuz berdi. Iltimos, keyinroq qayta urinib ko‘ring.'
      });
    }

    return res.json({
      message: 'Kod yuborildi. Iltimos, emailingizni tekshiring.'
    });
  } catch (error) {
    return res.status(500).json({ message: 'Serverda xatolik yuz berdi.' });
  }
});

app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const username = req.body.username?.trim().toLowerCase();
    const email = req.body.email?.trim().toLowerCase();
    const code = req.body.code?.trim();
    const password = req.body.password || '';

    if (!username || !email || !code || !password) {
      return res.status(400).json({ message: "Username, email, kod va yangi parolni kiriting." });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: "Yangi parol kamida 6 ta belgidan iborat bo'lishi kerak." });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Email manzil noto'g'ri kiritildi." });
    }

    const user = await User.findOne({ username, email });

    if (!user) {
      return res
        .status(404)
        .json({ message: "Bu username va email bo'yicha foydalanuvchi topilmadi." });
    }

    if (!user.resetCode || !user.resetCodeExpiresAt || user.resetCodeExpiresAt < new Date()) {
      return res.status(400).json({ message: 'Kod muddati tugagan yoki yuborilmagan. Yana kod so‘rang.' });
    }

    if (user.resetCode !== code) {
      return res.status(400).json({ message: 'Kiritilgan kod noto‘g‘ri.' });
    }

    user.passwordHash = createPasswordHash(password);
    user.resetCode = '';
    user.resetCodeExpiresAt = null;
    await user.save();

    return res.json({ message: 'Parol muvaffaqiyatli yangilandi. Endi yangi parol bilan kiring.' });
  } catch (error) {
    return res.status(500).json({ message: 'Serverda xatolik yuz berdi.' });
  }
});

app.get('/api/users/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ message: LOGIN_ERROR_MESSAGE });
    }

    return res.json({ user: sanitizeUser(user) });
  } catch (error) {
    return res.status(500).json({ message: 'Serverda xatolik yuz berdi.' });
  }
});

app.patch('/api/users/:id', async (req, res) => {
  try {
    const name = req.body.name?.trim();
    const bio = req.body.bio?.trim() || '';
    const avatar = req.body.avatar || '';

    if (!name) {
      return res.status(400).json({ message: 'Ism bo`sh bo`lmasligi kerak.' });
    }

    if (bio.length > 280) {
      return res.status(400).json({ message: 'Bio 280 ta belgidan oshmasligi kerak.' });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        name,
        bio,
        avatar
      },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ message: LOGIN_ERROR_MESSAGE });
    }

    return res.json({
      message: 'Profil yangilandi.',
      user: sanitizeUser(user)
    });
  } catch (error) {
    return res.status(500).json({ message: 'Serverda xatolik yuz berdi.' });
  }
});

app.post('/api/chats/start', async (req, res) => {
  try {
    const { userId, fighterId, fighterSlug, fighterName, fighterImage } = req.body;

    if (!userId || !fighterSlug || !fighterName || !fighterId) {
      return res.status(400).json({ message: 'Chat ochish uchun ma`lumot yetarli emas.' });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ message: LOGIN_ERROR_MESSAGE });
    }

    let thread = await ChatThread.findOne({ userId, fighterSlug });

    if (!thread) {
      thread = await ChatThread.create({
        userId,
        userName: user.name,
        userUsername: user.username,
        userAvatar: user.avatar || '',
        userBio: user.bio || '',
        fighterId,
        fighterSlug,
        fighterName,
        fighterImage: fighterImage || '',
        messages: [],
        lastMessageAt: new Date()
      });
    } else {
      thread.userName = user.name;
      thread.userUsername = user.username;
      thread.userAvatar = user.avatar || '';
      thread.userBio = user.bio || '';
      thread.fighterName = fighterName;
      thread.fighterImage = fighterImage || '';
      await thread.save();
    }

    return res.json({ thread: sanitizeThread(thread) });
  } catch (error) {
    return res.status(500).json({ message: 'Chatni ochishda xatolik yuz berdi.' });
  }
});

app.get('/api/chats', async (req, res) => {
  try {
    const { viewer, userId } = req.query;
    let query = {};

    if (viewer === 'user') {
      if (!userId) {
        return res.status(400).json({ message: 'Foydalanuvchi aniqlanmadi.' });
      }

      query = { userId };
    }

    const threads = await ChatThread.find(query).sort({ lastMessageAt: -1 });
    return res.json({ threads: threads.map(sanitizeThreadSummary) });
  } catch (error) {
    return res.status(500).json({ message: 'Chatlar ro`yxatini olib bo`lmadi.' });
  }
});

app.get('/api/chats/:threadId', async (req, res) => {
  try {
    const { viewer, userId } = req.query;
    const thread = await ChatThread.findById(req.params.threadId);

    if (!thread) {
      return res.status(404).json({ message: 'Chat topilmadi.' });
    }

    if (viewer === 'user' && thread.userId !== userId) {
      return res.status(403).json({ message: 'Bu chatni ko`rish mumkin emas.' });
    }

    let updated = false;

    thread.messages = thread.messages.map((message) => {
      if (viewer === 'admin' && message.senderType === 'user' && !message.readByFighter) {
        updated = true;
        return {
          ...message.toObject(),
          readByFighter: true
        };
      }

      if (viewer === 'user' && message.senderType === 'fighter' && !message.readByUser) {
        updated = true;
        return {
          ...message.toObject(),
          readByUser: true
        };
      }

      return message;
    });

    if (viewer === 'admin' && thread.unreadForAdmin) {
      thread.unreadForAdmin = false;
      updated = true;
    }

    if (viewer === 'user' && thread.unreadForUser) {
      thread.unreadForUser = false;
      updated = true;
    }

    if (updated) {
      await thread.save();
    }

    return res.json({ thread: sanitizeThread(thread) });
  } catch (error) {
    return res.status(500).json({ message: 'Chatni ochishda xatolik yuz berdi.' });
  }
});

app.post('/api/chats/:threadId/messages', async (req, res) => {
  try {
    const { senderType, text, attachments = [], userId, userAvatar, userName } = req.body;
    const thread = await ChatThread.findById(req.params.threadId);

    if (!thread) {
      return res.status(404).json({ message: 'Chat topilmadi.' });
    }

    if (!['user', 'fighter'].includes(senderType)) {
      return res.status(400).json({ message: 'Xabar jo`natuvchi turi noto`g`ri.' });
    }

    if (senderType === 'user' && thread.userId !== userId) {
      return res.status(403).json({ message: 'Bu chatga xabar yuborish mumkin emas.' });
    }

    const normalizedText = (text || '').trim();
    const normalizedAttachments = Array.isArray(attachments)
      ? attachments
          .filter((attachment) => attachment?.type && attachment?.url)
          .map((attachment) => ({
            type: attachment.type,
            name: attachment.name || '',
            url: attachment.url
          }))
      : [];

    if (!normalizedText && normalizedAttachments.length === 0) {
      return res.status(400).json({ message: 'Xabar matni yoki fayl yuborilishi kerak.' });
    }

    const message = {
      id: new mongoose.Types.ObjectId().toString(),
      senderType,
      senderName:
        senderType === 'user' ? userName || thread.userName || 'Foydalanuvchi' : thread.fighterName,
      text: normalizedText,
      attachments: normalizedAttachments,
      readByUser: senderType === 'user',
      readByFighter: senderType === 'fighter',
      createdAt: new Date()
    };

    thread.messages.push(message);
    thread.lastMessageText = summarizeMessage(message);
    thread.lastMessageAt = message.createdAt;
    thread.unreadForAdmin = senderType === 'user';
    thread.unreadForUser = senderType === 'fighter';

    if (senderType === 'user') {
      const user = await User.findById(userId);

      if (!user) {
        return res.status(404).json({ message: LOGIN_ERROR_MESSAGE });
      }

      thread.userAvatar = userAvatar || thread.userAvatar || '';
      thread.userName = userName || user.name || thread.userName;
      thread.userUsername = user.username || thread.userUsername;
      thread.userBio = user.bio || '';
    }

    await thread.save();

    return res.status(201).json({ thread: sanitizeThread(thread) });
  } catch (error) {
    return res.status(500).json({ message: 'Xabar yuborishda xatolik yuz berdi.' });
  }
});

const sanitizeComment = (comment) => ({
  id: comment._id.toString(),
  fighterSlug: comment.fighterSlug,
  userId: comment.userId,
  userName: comment.userName,
  username: comment.username,
  userAvatar: comment.userAvatar || '',
  content: comment.content,
  createdAt: comment.createdAt,
  updatedAt: comment.updatedAt
});

app.get('/api/fighters/:slug/comments', async (req, res) => {
  try {
    const comments = await FighterComment.find({ fighterSlug: req.params.slug }).sort({ createdAt: -1 });
    return res.json({ comments: comments.map(sanitizeComment) });
  } catch (_error) {
    return res.status(500).json({ message: 'Kommentariyalarni olib bo`lmadi.' });
  }
});

app.post('/api/fighters/:slug/comments', async (req, res) => {
  try {
    const { userId, content } = req.body;
    const normalizedContent = (content || '').trim();

    if (!userId || !normalizedContent) {
      return res.status(400).json({ message: 'Kommentariya yuborish uchun ma`lumot yetarli emas.' });
    }

    if (normalizedContent.length > 500) {
      return res.status(400).json({ message: 'Kommentariya 500 belgidan oshmasligi kerak.' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: LOGIN_ERROR_MESSAGE });
    }

    const comment = await FighterComment.create({
      fighterSlug: req.params.slug,
      userId: user._id.toString(),
      userName: user.name,
      username: user.username,
      userAvatar: user.avatar || '',
      content: normalizedContent
    });

    return res.status(201).json({ comment: sanitizeComment(comment) });
  } catch (_error) {
    return res.status(500).json({ message: 'Kommentariya yozishda xatolik yuz berdi.' });
  }
});

app.patch('/api/fighters/:slug/comments/:commentId', async (req, res) => {
  try {
    const { userId, content } = req.body;
    const normalizedContent = (content || '').trim();

    if (!userId || !normalizedContent) {
      return res.status(400).json({ message: 'Kommentariyani tahrirlash uchun ma`lumot yetarli emas.' });
    }

    if (normalizedContent.length > 500) {
      return res.status(400).json({ message: 'Kommentariya 500 belgidan oshmasligi kerak.' });
    }

    const comment = await FighterComment.findById(req.params.commentId);
    if (!comment || comment.fighterSlug !== req.params.slug) {
      return res.status(404).json({ message: 'Kommentariya topilmadi.' });
    }

    if (comment.userId !== userId) {
      return res.status(403).json({ message: 'Faqat o`z kommentariyangizni tahrirlashingiz mumkin.' });
    }

    comment.content = normalizedContent;
    await comment.save();

    return res.json({ comment: sanitizeComment(comment) });
  } catch (_error) {
    return res.status(500).json({ message: 'Kommentariyani tahrirlab bo`lmadi.' });
  }
});

app.delete('/api/fighters/:slug/comments/:commentId', async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ message: 'Kommentariyani o`chirish uchun foydalanuvchi aniqlanmadi.' });
    }

    const comment = await FighterComment.findById(req.params.commentId);
    if (!comment || comment.fighterSlug !== req.params.slug) {
      return res.status(404).json({ message: 'Kommentariya topilmadi.' });
    }

    if (comment.userId !== userId) {
      return res.status(403).json({ message: 'Faqat o`z kommentariyangizni o`chirishingiz mumkin.' });
    }

    await comment.deleteOne();
    return res.json({ message: 'Kommentariya o`chirildi.' });
  } catch (_error) {
    return res.status(500).json({ message: 'Kommentariyani o`chirib bo`lmadi.' });
  }
});

let mongoConnectionPromise;

const connectMongo = () => {
  if (mongoose.connection.readyState === 1) {
    return Promise.resolve();
  }

  if (!mongoConnectionPromise) {
    mongoConnectionPromise = mongoose.connect(MONGO_URI).catch((error) => {
      mongoConnectionPromise = undefined;
      throw error;
    });
  }

  return mongoConnectionPromise;
};

const start = async () => {
  try {
    await connectMongo();
    app.listen(PORT, () => {
      console.log(`Backend server ${PORT} portda ishga tushdi`);
    });
  } catch (error) {
    console.error('MongoDB ulanishida xatolik:', error.message);
    process.exit(1);
  }
};

if (require.main === module) {
  start();
}

module.exports = { app, connectMongo };
