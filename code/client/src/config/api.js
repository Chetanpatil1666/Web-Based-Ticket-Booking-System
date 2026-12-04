// Central API base URL configured for local laptop dev, mobile LAN testing, and deployed hosts.
// - Explicit REACT_APP_API_URL always wins (for split frontend/backend deployments).
// - On CRA dev / LAN (port 3000), route requests to port 8080 on the same host/LAN IP so phones work too.
// - On static-only Vercel frontend mirrors (e.g. *-mz4.vercel.app), route API calls to the deployed backend.
// - On unified production deployments (Vercel fullstack or Render), requests route directly to window.location.origin.
const DEPLOYED_BACKEND_URL = "https://web-based-ticket-booking-system.vercel.app";

function resolveApiBaseUrl() {
  const envUrl = process.env.REACT_APP_API_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
  }

  if (typeof window !== "undefined") {
    const { protocol, hostname, port, origin } = window.location;

    if (port === "3000") {
      return `${protocol}//${hostname}:8080`;
    }

    // Frontend-only Vercel deployments (code/client root) do not host Express routes; route to the live API host.
    if (
      hostname &&
      (hostname.includes("web-based-ticket-booking-system-mz4") ||
        hostname.includes("web-based-ticket-booking-system-lbk9"))
    ) {
      return DEPLOYED_BACKEND_URL;
    }

    if (origin) {
      return origin.replace(/\/+$/, "");
    }
  }

  return "http://localhost:8080";
}

export const API_BASE_URL = resolveApiBaseUrl();
