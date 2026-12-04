// Central API base URL configured for unified deployment, local laptop dev, and mobile LAN testing.
// - On mobile over Wi-Fi (e.g. http://192.168.x.x:3000), "localhost" would point to the phone itself.
//   Resolving from window.location.hostname ensures port 3000 dev traffic routes to the host machine's port 8080.
// - In unified production (Vercel or Render), requests route directly to window.location.origin.
function resolveApiBaseUrl() {
  const envUrl = process.env.REACT_APP_API_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, "");
  }

  if (typeof window !== "undefined") {
    if (window.location.port === "3000") {
      return `${window.location.protocol}//${window.location.hostname}:8080`;
    }
    if (window.location.origin) {
      return window.location.origin.replace(/\/+$/, "");
    }
  }

  return "http://localhost:8080";
}

export const API_BASE_URL = resolveApiBaseUrl();
