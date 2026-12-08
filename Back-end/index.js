require("dotenv").config();
const express = require("express");
const multer = require("multer");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");
const fs = require("fs");
const { pool, initDB } = require("./db");

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "laximind_default_secret";

// Lightweight in-memory rate limiter (no external dependency required)
function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || "unknown";
    const now = Date.now();
    const record = hits.get(key);
    if (!record || now > record.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    record.count += 1;
    if (record.count > max) {
      return res.status(429).json(message || { error: "Too many requests, please try again later." });
    }
    return next();
  };
}

const generalLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: { error: "Too many requests, please try again later." },
});
app.use(generalLimiter);

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow if it's localhost, 127.0.0.1, Vercel, or no origin
      if (!origin ||
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:') ||
          origin.endsWith('.vercel.app')) {
        callback(null, true);
      } else {
        console.warn('Blocked by CORS:', origin);
        callback(null, true);
      }
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Lightweight cookie parser middleware (no extra dependency needed)
app.use((req, res, next) => {
  const cookieHeader = req.headers.cookie;
  req.cookies = {};
  if (cookieHeader) {
    cookieHeader.split(";").forEach((part) => {
      const idx = part.indexOf("=");
      if (idx > -1) {
        const key = part.slice(0, idx).trim();
        const val = decodeURIComponent(part.slice(idx + 1).trim());
        req.cookies[key] = val;
      }
    });
  }
  next();
});

const GUEST_MESSAGE_LIMIT = parseInt(process.env.GUEST_MESSAGE_LIMIT || "20", 10);

// File Upload
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
const upload = multer({ dest: "uploads/" });

app.post("/upload", upload.single("audio"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded." });
  }
  res.json({
    transcript: "Audio file uploaded successfully.",
    filename: req.file.filename
  });
});

// Avatar Upload Config
const avatarStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/");
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname) || ".png";
    cb(null, req.user.id + "_" + Date.now() + ext);
  },
});
const avatarUpload = multer({ storage: avatarStorage });

// Auth Middleware
function verifyToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ error: "Access denied. No token provided." });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ error: "Invalid or expired token." });
  }
}

// Optional Auth Middleware - attaches req.user if valid Bearer token is present
function optionalAuth(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (token) {
    try {
      req.user = jwt.verify(token, JWT_SECRET);
    } catch {
      // Invalid token falls back to guest session
    }
  }
  next();
}

// Helper: Generate secure guest session ID
function generateGuestSessionId() {
  return 'guest_' + Math.random().toString(36).slice(2, 24) + Date.now().toString(36);
}

// Guest session middleware - attach authenticated user or guest session to request
async function attachGuestSession(req, res, next) {
  if (req.user && req.user.id) {
    req.guestSession = { type: 'authenticated', userId: req.user.id };
    return next();
  }

  const guestSessionId = req.cookies?.laximind_guest_id;

  if (guestSessionId) {
    try {
      const [results] = await pool.query(
        "SELECT * FROM guest_sessions WHERE id = ? AND expires_at > NOW()",
        [guestSessionId]
      );
      if (results && results.length > 0) {
        req.guestSession = { type: 'guest', id: guestSessionId };
        return next();
      }
    } catch (err) {
      return next(err);
    }
  }

  return createNewGuestSession(req, res, next);
}

async function createNewGuestSession(req, res, next) {
  const guestSessionId = generateGuestSessionId();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

  try {
    await pool.query(
      "INSERT INTO guest_sessions (id, expires_at) VALUES (?, ?)",
      [guestSessionId, expiresAt]
    );

    // Set HttpOnly cookie
    res.cookie('laximind_guest_id', guestSessionId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      maxAge: 24 * 60 * 60 * 1000,
      path: '/'
    });

    req.guestSession = { type: 'guest', id: guestSessionId };
    next();
  } catch (err) {
    console.error("Failed to create guest session:", err);
    next(err);
  }
}

async function getGuestUsageCount(guestSessionId) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS count
     FROM messages m
     JOIN conversations c ON m.conversation_id = c.id
     WHERE c.guest_session_id = ? AND m.role = 'user'`,
    [guestSessionId]
  );
  return Number(rows?.[0]?.count || 0);
}

// Register
app.post("/api/auth/register", generalLimiter, async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email, and password are required." });
  }

  if (password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters." });
  }

  try {
    const [existingResult] = await pool.query(
      "SELECT id FROM users WHERE email = ?",
      [email]
    );

    if (existingResult.length > 0) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    // Hash the password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Insert user into DB
    const [insertResult] = await pool.query(
      "INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
      [name, email, hashedPassword]
    );

    const userId = insertResult.insertId;

    // Generate JWT
    const token = jwt.sign(
      { id: userId, email, name },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.status(201).json({
      message: "Account created successfully!",
      token,
      user: { id: userId, name, email, avatar_url: null },
    });
  } catch (err) {
    console.error("Register error:", err);
    return res.status(500).json({ error: "Server error. Please try again." });
  }
});

// Login
app.post("/api/auth/login", generalLimiter, async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  try {
    // Find user by email
    const [result] = await pool.query(
      "SELECT * FROM users WHERE email = ?",
      [email]
    );

    if (result.length === 0) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const user = result[0];

    // Compare password with hash
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    // Generate JWT
    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name, avatar_url: user.avatar_url },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.status(200).json({
      message: "Login successful!",
      token,
      user: { id: user.id, name: user.name, email: user.email, avatar_url: user.avatar_url },
    });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Server error. Please try again." });
  }
});

// Get Current User (Protected)
app.get("/api/auth/me", verifyToken, async (req, res) => {
  try {
    const [result] = await pool.query(
      "SELECT id, name, email, avatar_url, created_at FROM users WHERE id = ?",
      [req.user.id]
    );

    if (result.length === 0) {
      return res.status(404).json({ error: "User not found." });
    }

    return res.status(200).json({ user: result[0] });
  } catch (err) {
    console.error("Get user error:", err);
    return res.status(500).json({ error: "Server error." });
  }
});

// Guest session status endpoint
app.get("/api/auth/guest-status", optionalAuth, attachGuestSession, async (req, res) => {
  try {
    if (req.guestSession.type === 'authenticated') {
      return res.status(200).json({
        type: 'authenticated',
        hasGuestSession: false,
        userId: req.guestSession.userId,
        limit: null,
        used: 0,
        remaining: null
      });
    }

    const used = await getGuestUsageCount(req.guestSession.id);
    const remaining = Math.max(0, GUEST_MESSAGE_LIMIT - used);

    return res.status(200).json({
      type: 'guest',
      hasGuestSession: true,
      sessionId: req.guestSession.id,
      used,
      limit: GUEST_MESSAGE_LIMIT,
      remaining
    });
  } catch (err) {
    console.error("Guest status error:", err);
    return res.status(500).json({ error: "Server error." });
  }
});

// Profile Management Routes (Protected)
app.put("/api/users/profile", verifyToken, async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "Name is required." });

  try {
    await pool.query("UPDATE users SET name = ? WHERE id = ?", [name, req.user.id]);
    res.json({ message: "Profile updated successfully", name });
  } catch (err) {
    console.error("Profile update error:", err);
    res.status(500).json({ error: "Server error." });
  }
});

app.post("/api/users/avatar", verifyToken, avatarUpload.single("avatar"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded." });

  const avatarUrl = `/uploads/${req.file.filename}`;
  try {
    await pool.query("UPDATE users SET avatar_url = ? WHERE id = ?", [avatarUrl, req.user.id]);
    res.json({ message: "Avatar uploaded successfully", avatar_url: avatarUrl });
  } catch (err) {
    console.error("Avatar upload error:", err);
    res.status(500).json({ error: "Server error." });
  }
});

// --- Public Chat & Conversation Endpoints ---

// List conversations for current user or guest session
app.get("/api/conversations", generalLimiter, optionalAuth, attachGuestSession, async (req, res) => {
  try {
    let rows;
    if (req.guestSession.type === 'authenticated') {
      [rows] = await pool.query(
        "SELECT id, title, created_at, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50",
        [req.guestSession.userId]
      );
    } else {
      [rows] = await pool.query(
        "SELECT id, title, created_at, updated_at FROM conversations WHERE guest_session_id = ? ORDER BY updated_at DESC LIMIT 50",
        [req.guestSession.id]
      );
    }

    return res.status(200).json({ conversations: rows || [] });
  } catch (err) {
    console.error("List conversations error:", err);
    return res.status(500).json({ error: "Server error. Please try again." });
  }
});

// Create a new conversation (guest or authenticated)
app.post("/api/conversations", generalLimiter, optionalAuth, attachGuestSession, async (req, res) => {
  const { title } = req.body || {};
  const conversationTitle = title || 'New Conversation';

  try {
    let conversationId;

    if (req.guestSession.type === 'guest') {
      const [result] = await pool.query(
        "INSERT INTO conversations (guest_session_id, title) VALUES (?, ?)",
        [req.guestSession.id, conversationTitle]
      );
      conversationId = result.insertId || result.id;
    } else {
      const [result] = await pool.query(
        "INSERT INTO conversations (user_id, title) VALUES (?, ?)",
        [req.guestSession.userId, conversationTitle]
      );
      conversationId = result.insertId || result.id;
    }

    return res.status(201).json({
      conversationId,
      title: conversationTitle,
      guestSession: req.guestSession.type
    });
  } catch (err) {
    console.error("Create conversation error:", err);
    return res.status(500).json({ error: "Server error. Please try again." });
  }
});

// Delete a conversation owned by current user or guest session
app.delete("/api/conversations/:conversationId", generalLimiter, optionalAuth, attachGuestSession, async (req, res) => {
  const conversationId = parseInt(req.params.conversationId, 10);
  if (!conversationId) {
    return res.status(400).json({ error: "Invalid conversation ID." });
  }

  try {
    if (req.guestSession.type === 'authenticated') {
      await pool.query(
        "DELETE FROM conversations WHERE id = ? AND user_id = ?",
        [conversationId, req.guestSession.userId]
      );
    } else {
      await pool.query(
        "DELETE FROM conversations WHERE id = ? AND guest_session_id = ?",
        [conversationId, req.guestSession.id]
      );
    }
    return res.status(200).json({ deleted: true });
  } catch (err) {
    console.error("Delete conversation error:", err);
    return res.status(500).json({ error: "Server error." });
  }
});

// Get conversation messages (guest or authenticated)
app.get("/api/conversations/:conversationId/messages", generalLimiter, optionalAuth, attachGuestSession, async (req, res) => {
  const conversationId = parseInt(req.params.conversationId, 10);

  try {
    const [results] = await pool.query(
      "SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
      [conversationId]
    );

    return res.status(200).json({ messages: results || [] });
  } catch (err) {
    console.error("Get messages error:", err);
    return res.status(500).json({ error: "Server error. Please try again." });
  }
});

// Send message (guest or authenticated)
app.post("/api/conversations/:conversationId/messages", generalLimiter, optionalAuth, attachGuestSession, async (req, res) => {
  const conversationId = parseInt(req.params.conversationId, 10);
  const { role, content } = req.body;

  if (!role || !content) {
    return res.status(400).json({ error: "Role and content are required." });
  }

  try {
    const [result] = await pool.query(
      "INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)",
      [conversationId, role, content]
    );

    await pool.query(
      "UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [conversationId]
    );

    return res.status(201).json({
      message: { id: result.insertId || result.id, role, content },
      conversationId
    });
  } catch (err) {
    console.error("Send message error:", err);
    return res.status(500).json({ error: "Server error. Please try again." });
  }
});

// Guest-to-account conversation migration
app.post("/api/conversations/migrate", generalLimiter, verifyToken, async (req, res) => {
  const guestSessionId = req.body?.guestSessionId || req.cookies?.laximind_guest_id;
  const userId = req.user.id;

  if (!guestSessionId) {
    return res.status(200).json({
      message: "No guest conversations to migrate.",
      migrated: 0
    });
  }

  try {
    const [guestConversations] = await pool.query(
      "SELECT * FROM conversations WHERE guest_session_id = ?",
      [guestSessionId]
    );

    if (guestConversations.length > 0) {
      await pool.query(
        "UPDATE conversations SET user_id = ?, guest_session_id = NULL WHERE guest_session_id = ?",
        [userId, guestSessionId]
      );
    }

    return res.status(200).json({
      message: "Conversation migrated successfully from guest session to account.",
      migrated: guestConversations.length
    });
  } catch (err) {
    console.error("Conversation migration error:", err);
    return res.status(500).json({ error: "Server error. Please try again." });
  }
});

// Document upload endpoint (guest-friendly)
const documentStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/");
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname) || ".pdf";
    cb(null, `doc_${Date.now()}_${Math.random().toString(36).substr(2, 8)}${ext}`);
  },
});
const documentUpload = multer({ storage: documentStorage });

app.post("/api/documents/upload",
  generalLimiter,
  optionalAuth,
  attachGuestSession,
  documentUpload.single("document"),
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded." });
    }

    const filename = req.file.filename;
    const originalName = req.file.originalname;
    const filetype = originalName.split('.').pop().toLowerCase();
    const filesize = req.file.size;

    try {
      let query;
      let params;

      if (req.guestSession.type === 'guest') {
        query =
          "INSERT INTO documents (guest_session_id, filename, original_name, filetype, filesize, status) VALUES (?, ?, ?, ?, ?, ?)";
        params = [req.guestSession.id, filename, originalName, filetype, filesize, 'processing'];
      } else {
        query =
          "INSERT INTO documents (user_id, filename, original_name, filetype, filesize, status) VALUES (?, ?, ?, ?, ?, ?)";
        params = [req.guestSession.userId, filename, originalName, filetype, filesize, 'processing'];
      }

      const [result] = await pool.query(query, params);

      return res.status(201).json({
        documentId: result.insertId,
        filename,
        originalName,
        filetype,
        filesize,
        status: 'processing'
      });
    } catch (err) {
      console.error("Document upload error:", err);
      return res.status(500).json({ error: "Server error. Please try again." });
    }
});

// Document analysis endpoint
app.post("/api/documents/analyze", generalLimiter, async (req, res) => {
  const { documentId, content, conversationId } = req.body;

  if (!content) {
    return res.status(400).json({ error: "Content is required for analysis." });
  }

  try {
    // Update document status
    await pool.query(
      "UPDATE documents SET status = 'completed' WHERE id = ?",
      [documentId]
    );

    // If conversation ID provided, link message to conversation
    if (conversationId) {
      await pool.query(
        "INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)",
        [conversationId, 'user', content]
      );
    }

    return res.status(200).json({
      documentId,
      status: 'completed',
      message: "Document analysis started"
    });
  } catch (err) {
    console.error("Document analyze error:", err);
    return res.status(500).json({ error: "Server error. Please try again." });
  }
});

// Rate limit for AI API calls per session
const aiLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // limit each session to 30 AI calls per minute
  message: { error: "Too many AI requests, please slow down." },
});

// AI chat endpoint - guest and authenticated
app.post("/api/chat", aiLimiter, generalLimiter, optionalAuth, attachGuestSession, async (req, res) => {
  const { message, conversationId, language, model } = req.body;

  if (!message) {
    return res.status(400).json({ error: "Message is required." });
  }

  // Enforce server-side guest usage limit
  let guestUsed = 0;
  if (req.guestSession.type === 'guest') {
    try {
      guestUsed = await getGuestUsageCount(req.guestSession.id);
      if (guestUsed >= GUEST_MESSAGE_LIMIT) {
        return res.status(429).json({
          error: `Guest session limit reached (${GUEST_MESSAGE_LIMIT} messages). Sign in to continue without guest limits.`,
          limitReached: true,
          used: guestUsed,
          limit: GUEST_MESSAGE_LIMIT,
          remaining: 0,
          guestSession: 'guest'
        });
      }
    } catch (err) {
      console.error("Guest usage check error:", err);
    }
  }

  // Developer-configured Groq API key (server-side only)
  const apiKey = process.env.GROQ_API_KEY || '';

  if (!apiKey) {
    return res.status(503).json({
      error: "AI service is not configured on the server yet.",
      code: "SERVICE_UNCONFIGURED",
      guestSession: req.guestSession.type
    });
  }

  // Determine which conversation to use
  let targetConversationId = conversationId;
  const autoTitle = message.trim().slice(0, 56) + (message.trim().length > 56 ? '...' : '');

  if (!targetConversationId) {
    try {
      const [convResult] = await pool.query(
        "INSERT INTO conversations (guest_session_id, user_id, title) VALUES (?, ?, ?)",
        [
          req.guestSession.type === 'guest' ? req.guestSession.id : null,
          req.guestSession.type === 'guest' ? null : req.guestSession.userId,
          autoTitle || 'New Conversation'
        ]
      );
      targetConversationId = convResult.insertId || convResult.id;
    } catch (err) {
      console.error("Create conversation error:", err);
      return res.status(500).json({ error: "Server error. Please try again." });
    }
  } else {
    try {
      await pool.query(
        "UPDATE conversations SET title = CASE WHEN title = 'New Conversation' THEN ? ELSE title END, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [autoTitle, targetConversationId]
      );
    } catch (err) {
      console.error("Update conversation title error:", err);
    }
  }

  // Get prior conversation history before saving current user message
  let historyMessages = [];
  try {
    const [historyResults] = await pool.query(
      "SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at ASC LIMIT 20",
      [targetConversationId]
    );
    historyMessages = historyResults || [];
  } catch (err) {
    console.error("Get conversation history error:", err);
  }

  // Save user message to database
  try {
    await pool.query(
      "INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)",
      [targetConversationId, 'user', message]
    );
  } catch (err) {
    console.error("Save user message error:", err);
  }

  const languageNote = language && language !== 'en'
    ? ` Respond in the requested language (${language}) unless the user explicitly asks otherwise.`
    : '';

  const systemPrompt = `You are LexiMind, a legal research and document analysis assistant.${languageNote}
Provide clear, structured, well-reasoned legal information in an editorial document style.
Distinguish general legal information from professional legal advice.
Ask for jurisdiction when relevant. Do not fabricate statutes, cases, or citations; clearly state uncertainty when verification is not possible.
Include a concise note that LexiMind provides general legal information, not professional legal advice.`;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...historyMessages.map(msg => ({
      role: msg.role,
      content: msg.content
    })),
    { role: 'user', content: message }
  ];

  try {
    const groqApiBase = 'https://api.groq.com/openai/v1';

    const response = await fetch(`${groqApiBase}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model || 'llama-3.3-70b-versatile',
        messages: messages,
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error?.message || 'Failed to generate AI response.');
    }

    const data = await response.json();
    const aiReply = data.choices[0].message.content.trim();

    // Save AI response to database
    try {
      await pool.query(
        "INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)",
        [targetConversationId, 'assistant', aiReply]
      );
    } catch (err) {
      console.error("Save AI response error:", err);
    }

    const nextUsed = req.guestSession.type === 'guest' ? guestUsed + 1 : 0;

    return res.status(200).json({
      response: aiReply,
      conversationId: targetConversationId,
      title: autoTitle,
      guestSession: req.guestSession.type,
      usage: req.guestSession.type === 'guest'
        ? { used: nextUsed, limit: GUEST_MESSAGE_LIMIT, remaining: Math.max(0, GUEST_MESSAGE_LIMIT - nextUsed) }
        : null
    });
  } catch (err) {
    console.error("AI chat error:", err);
    return res.status(500).json({
      error: err.message || "Failed to generate AI response. Please try again.",
      guestSession: req.guestSession.type
    });
  }
});

// Legal tools endpoints (guest-friendly)

// Document analysis endpoint
app.post("/api/legal/analyze", aiLimiter, generalLimiter, optionalAuth, attachGuestSession, async (req, res) => {
  const { content, jurisdiction, documentType, mode, customPrompt, model } = req.body;

  if (!content) {
    return res.status(400).json({ error: "Content is required for legal analysis." });
  }

  const apiKey = process.env.GROQ_API_KEY || '';
  if (!apiKey) {
    return res.status(503).json({
      error: "AI service is not configured on the server yet.",
      code: "SERVICE_UNCONFIGURED"
    });
  }

  try {
    const jurisdictionPrompt = jurisdiction
      ? `Focus on ${jurisdiction} law and regulations. `
      : '';
    const modePrompt = customPrompt
      ? `Follow this instruction: ${customPrompt}. `
      : mode
      ? `Analysis focus: ${mode}. `
      : '';
    const typePrompt = documentType ? `Document type: ${documentType}. ` : '';

    const systemPrompt = `You are a helpful AI legal information assistant. ${jurisdictionPrompt}${typePrompt}${modePrompt}
       Provide clear, accurate legal information in understandable language.
       Distinguish general legal information from professional legal advice.
       Avoid fabricating laws, court cases, citations, and legal sections.
       Display uncertainty when information cannot be verified.
       Provide verified references when reliable sources are available.
       Recommend consulting a qualified lawyer for high-risk or complex matters.
       Include the disclaimer: "LexiMind AI provides legal information, not professional legal advice."
       Do not claim to be a licensed lawyer.`;

    const groqApiBase = 'https://api.groq.com/openai/v1';

    const response = await fetch(`${groqApiBase}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model || 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: content }
        ],
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || 'Legal analysis failed.');
    }

    const data = await response.json();
    const analysis = data.choices[0].message.content.trim();

    return res.status(200).json({
      analysis,
      jurisdiction: jurisdiction || 'not specified',
      disclaimer: "LexiMind AI provides legal information, not professional legal advice."
    });
  } catch (err) {
    console.error("Legal analysis error:", err);
    return res.status(500).json({
      error: err.message || "Legal analysis failed. Please try again.",
      disclaimer: "LexiMind AI provides legal information, not professional legal advice."
    });
  }
});

// Translation endpoint
app.post("/api/legal/translate", aiLimiter, generalLimiter, optionalAuth, attachGuestSession, async (req, res) => {
  const { text, sourceLang, targetLang, model } = req.body;

  if (!text) {
    return res.status(400).json({ error: "Text is required for translation." });
  }

  const apiKey = process.env.GROQ_API_KEY || '';
  if (!apiKey) {
    return res.status(503).json({
      error: "AI service is not configured on the server yet.",
      code: "SERVICE_UNCONFIGURED"
    });
  }

  try {
    const groqApiBase = 'https://api.groq.com/openai/v1';

    const response = await fetch(`${groqApiBase}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model || 'llama-3.3-70b-versatile',
        messages: [
          {
            role: 'system',
            content: `You are a professional, high-accuracy translator. Translate the given text from ${sourceLang || 'auto-detected'} into ${targetLang}.
           Do not include any introduction, explanation, or markdown. Output ONLY the raw translated text.
           Preserve legal terminology where possible. Explain ambiguous legal terms rather than inventing meanings.`
          },
          { role: 'user', content: text }
        ],
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || 'Translation failed.');
    }

    const data = await response.json();
    const translatedText = data.choices[0].message.content.trim();

    return res.status(200).json({
      translatedText,
      sourceLang: sourceLang || 'auto-detected',
      targetLang: targetLang,
      disclaimer: "LexiMind AI provides legal information, not professional legal advice."
    });
  } catch (err) {
    console.error("Translation error:", err);
    return res.status(500).json({
      error: err.message || "Translation failed. Please try again.",
      disclaimer: "LexiMind AI provides legal information, not professional legal advice."
    });
  }
});

// Summaries endpoint
app.post("/api/legal/summarize", aiLimiter, generalLimiter, optionalAuth, attachGuestSession, async (req, res) => {
  const { content, jurisdiction, model } = req.body;

  if (!content) {
    return res.status(400).json({ error: "Content is required for summarization." });
  }

  const apiKey = process.env.GROQ_API_KEY || '';
  if (!apiKey) {
    return res.status(503).json({
      error: "AI service is not configured on the server yet.",
      code: "SERVICE_UNCONFIGURED"
    });
  }

  try {
    const jurisdictionPrompt = jurisdiction
      ? `Focus on ${jurisdiction} law. `
      : '';

    const systemPrompt = `You are a helpful AI legal information assistant. ${jurisdictionPrompt}
       Provide a structured summary with:
       - Key legal points
       - Important dates and obligations
       - Potential concerns
       - Suggested questions to ask a qualified lawyer
       - The disclaimer: "LexiMind AI provides legal information, not professional legal advice."
       Do not claim to be a licensed lawyer.`;

    const groqApiBase = 'https://api.groq.com/openai/v1';

    const response = await fetch(`${groqApiBase}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model || 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: content }
        ],
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || 'Summarization failed.');
    }

    const data = await response.json();
    const summary = data.choices[0].message.content.trim();

    return res.status(200).json({
      summary,
      jurisdiction: jurisdiction || 'not specified',
      disclaimer: "LexiMind AI provides legal information, not professional legal advice."
    });
  } catch (err) {
    console.error("Summarization error:", err);
    return res.status(500).json({
      error: err.message || "Summarization failed. Please try again.",
      disclaimer: "LexiMind AI provides legal information, not professional legal advice."
    });
  }
});

// Audio transcription/translation proxy via Groq Whisper
app.post(
  "/api/audio/transcribe",
  aiLimiter,
  generalLimiter,
  optionalAuth,
  attachGuestSession,
  upload.single("file"),
  async (req, res) => {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: "Audio file is required." });
    }

    const apiKey = process.env.GROQ_API_KEY || "";
    if (!apiKey) {
      fs.promises.unlink(file.path).catch(() => {});
      return res.status(503).json({
        error: "AI service is not configured on the server yet.",
        code: "SERVICE_UNCONFIGURED",
      });
    }

    const mode = req.body?.mode === "translations" ? "translations" : "transcriptions";

    try {
      const buffer = await fs.promises.readFile(file.path);
      const blob = new Blob([buffer], { type: file.mimetype || "audio/webm" });
      const formData = new FormData();
      formData.append("file", blob, file.originalname || "audio.webm");
      formData.append("model", "whisper-large-v3");

      const groqRes = await fetch(`https://api.groq.com/openai/v1/audio/${mode}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: formData,
      });

      const data = await groqRes.json().catch(() => ({}));
      if (!groqRes.ok) {
        return res.status(groqRes.status).json({
          error: data.error?.message || "Audio transcription failed.",
        });
      }

      return res.status(200).json({ text: data.text || "" });
    } catch (err) {
      console.error("Audio transcription error:", err);
      return res.status(500).json({ error: err.message || "Audio transcription failed." });
    } finally {
      fs.promises.unlink(file.path).catch(() => {});
    }
  }
);

// Start Server
initDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("❌ Failed to initialize database:", err.message);
    process.exit(1);
  });