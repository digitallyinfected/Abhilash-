import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import webpush from "web-push";
import { google } from "googleapis";
import * as xlsx from "xlsx";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("community.db");

// Initialize DB
db.exec(`
  CREATE TABLE IF NOT EXISTS meetings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subscription TEXT NOT NULL UNIQUE
  );
  CREATE TABLE IF NOT EXISTS config (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`);

const app = express();
app.use(express.json());

// VAPID keys for push notifications
// In a real app, these should be in .env
let vapidKeys = {
  publicKey: process.env.VAPID_PUBLIC_KEY || "",
  privateKey: process.env.VAPID_PRIVATE_KEY || ""
};

if (!vapidKeys.publicKey || !vapidKeys.privateKey) {
  const keys = webpush.generateVAPIDKeys();
  vapidKeys = keys;
  console.log("Generated VAPID Keys (save these to .env):");
  console.log("VAPID_PUBLIC_KEY=" + keys.publicKey);
  console.log("VAPID_PRIVATE_KEY=" + keys.privateKey);
}

webpush.setVapidDetails(
  "mailto:admin@suryagardens.com",
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

// Google OAuth Setup
const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  `${process.env.APP_URL}/auth/google/callback`
);

// API Routes
app.get("/api/vapid-public-key", (req, res) => {
  res.json({ publicKey: vapidKeys.publicKey });
});

app.post("/api/subscribe", (req, res) => {
  const subscription = JSON.stringify(req.body);
  try {
    db.prepare("INSERT OR IGNORE INTO subscriptions (subscription) VALUES (?)").run(subscription);
    res.status(201).json({});
  } catch (e) {
    res.status(500).json({ error: "Failed to subscribe" });
  }
});

app.get("/api/auth/google/url", (req, res) => {
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: ["https://www.googleapis.com/auth/drive.readonly"],
    prompt: "consent"
  });
  res.json({ url });
});

app.get("/auth/google/callback", async (req, res) => {
  const { code } = req.query;
  try {
    const { tokens } = await oauth2Client.getToken(code as string);
    db.prepare("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)").run("google_tokens", JSON.stringify(tokens));
    
    res.send(`
      <html>
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, '*');
              window.close();
            } else {
              window.location.href = '/';
            }
          </script>
          <p>Authentication successful. You can close this window.</p>
        </body>
      </html>
    `);
  } catch (error) {
    console.error("Error exchanging code for tokens", error);
    res.status(500).send("Authentication failed");
  }
});

app.get("/api/budget", async (req, res) => {
  const row = db.prepare("SELECT value FROM config WHERE key = ?").get("google_tokens") as { value: string } | undefined;
  if (!row) {
    return res.status(401).json({ error: "Not authenticated with Google" });
  }

  const tokens = JSON.parse(row.value);
  oauth2Client.setCredentials(tokens);

  const drive = google.drive({ version: "v3", auth: oauth2Client });

  try {
    // Look for a file named "Surya Gardens Budget"
    const response = await drive.files.list({
      q: "name contains 'Budget' and (mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')",
      fields: "files(id, name, mimeType)",
      pageSize: 1
    });

    const files = response.data.files;
    if (!files || files.length === 0) {
      return res.status(404).json({ error: "Budget file not found in Google Drive" });
    }

    const fileId = files[0].id!;
    const mimeType = files[0].mimeType!;

    let buffer: Buffer;
    if (mimeType === "application/vnd.google-apps.spreadsheet") {
      // Export Google Sheet as Excel
      const exportResponse = await drive.files.export({
        fileId: fileId,
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      }, { responseType: "arraybuffer" });
      buffer = Buffer.from(exportResponse.data as ArrayBuffer);
    } else {
      // Download Excel file directly
      const downloadResponse = await drive.files.get({
        fileId: fileId,
        alt: "media"
      }, { responseType: "arraybuffer" });
      buffer = Buffer.from(downloadResponse.data as ArrayBuffer);
    }

    const workbook = xlsx.read(buffer, { type: "buffer" });
    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];
    const data = xlsx.utils.sheet_to_json(worksheet);

    // Expecting columns like "Category", "Budgeted", "Spent", "Remaining"
    res.json({ data, fileName: files[0].name });
  } catch (error) {
    console.error("Error fetching budget", error);
    res.status(500).json({ error: "Failed to fetch budget data" });
  }
});

app.get("/api/meetings", (req, res) => {
  const meetings = db.prepare("SELECT * FROM meetings ORDER BY date DESC").all();
  res.json(meetings);
});

app.post("/api/meetings", async (req, res) => {
  const { title, date, description } = req.body;
  try {
    const result = db.prepare("INSERT INTO meetings (title, date, description) VALUES (?, ?, ?)").run(title, date, description);
    
    // Notify all subscribers
    const subscriptions = db.prepare("SELECT subscription FROM subscriptions").all() as { subscription: string }[];
    const payload = JSON.stringify({
      title: "New Meeting Scheduled",
      body: `${title} on ${new Date(date).toLocaleString()}`,
      icon: "/logo.png"
    });

    subscriptions.forEach(sub => {
      try {
        webpush.sendNotification(JSON.parse(sub.subscription), payload);
      } catch (e) {
        console.error("Error sending notification", e);
      }
    });

    res.status(201).json({ id: result.lastInsertRowid });
  } catch (e) {
    res.status(500).json({ error: "Failed to schedule meeting" });
  }
});

// Vite middleware for development
if (process.env.NODE_ENV !== "production") {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(__dirname, "dist")));
  app.get("*", (req, res) => {
    res.sendFile(path.join(__dirname, "dist", "index.html"));
  });
}

const PORT = 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});
