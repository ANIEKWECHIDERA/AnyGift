/** Server configuration. Never derive bearer links from a request Host header. */
export function validateAppBaseUrl(value: string | undefined): string {
  if (!value) throw new Error("Set APP_BASE_URL to the application's trusted origin.");
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("APP_BASE_URL must be an origin."); }
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))) ||
    url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error("APP_BASE_URL must be an HTTPS origin or HTTP loopback origin.");
  return url.origin;
}
export const getAppBaseUrl = () => validateAppBaseUrl(process.env.APP_BASE_URL);
