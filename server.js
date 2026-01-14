import express from "express";
import { createServer } from "http";
import mongoose from "mongoose";
import dotenv from "dotenv";
import cors from "cors";
import testRoutes from "./routes/testRoutes.js";
import { uploadTest } from "./controllers/testController.js"; // 👈 correct controller import

dotenv.config();

const app = express();
const httpServer = createServer(app);

app.use(cors({
  origin: "http://localhost:5173",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  credentials: true
}));
// ⚡ 1. Upload route BEFORE body parsers
app.post("/api/upload-test", uploadTest);

// ⚡ 2. Middleware
app.use(cors({
  origin: "http://localhost:5173",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// ⚡ 3. Logging middleware
export function log(message, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse && process.env.NODE_ENV !== "production") {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      log(logLine);
    }
  });
  next();
});

(async () => {
  // Database
  const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/speedtest";
  try {
    await mongoose.connect(MONGODB_URI);
    log("Connected to MongoDB");
  } catch (err) {
    log(`MongoDB connection error: ${err.message}`, "error");
    process.exit(1);
  }

  // Root route
  app.get("/", (req, res) => {
    res.status(200).json({ status: "OK", service: "SpeedTester API" });
  });

  // Other API routes
  app.use("/api", testRoutes);

  // Error handler
  app.use((err, _req, res, _next) => {
    log(err.message || "Unknown error", "error");
    res.status(err.status || 500).json({ message: err.message || "Internal Server Error" });
  });

  const port = parseInt(process.env.PORT || "5002", 10);
  httpServer.listen({ port, host: "0.0.0.0" }, () => {
    log(`serving on port ${port}`);
  });
})();
