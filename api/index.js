// Polyfill SlowBuffer for Node.js 24/25+ (used by jsonwebtoken -> jwa -> buffer-equal-constant-time)
const bufferModule = require("buffer");
if (!bufferModule.SlowBuffer) {
  bufferModule.SlowBuffer = bufferModule.Buffer;
}

let app;
let loadError = null;

try {
  app = require("../code/server/index");
} catch (err) {
  loadError = err;
  console.error("Failed to load Express app in api/index.js:", err);
}

module.exports = (req, res) => {
  if (!app) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        error: "Serverless initialization error",
        message: loadError ? loadError.message : "Unknown load error",
      })
    );
    return;
  }

  const originalUrl = req.url || "/";
  if (
    originalUrl === "/api" ||
    originalUrl.startsWith("/api?") ||
    originalUrl === "/api/index"
  ) {
    const fwd = req.headers["x-forwarded-uri"] || req.headers["x-matched-path"];
    if (fwd && fwd !== "/api" && fwd !== "/api/index" && !fwd.includes(":")) {
      req.url = fwd;
    }
  }

  return app(req, res);
};
