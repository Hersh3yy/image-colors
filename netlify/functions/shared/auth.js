// Login for the app's own functions. One shared password (APP_PASSWORD) is
// exchanged for a signed, HttpOnly session cookie; every function that reads
// or writes data checks that cookie on the server. Nothing secret ever ships in
// the page itself (the old "access token" was a public setting, readable in the
// page source, so anyone could call upload).
//
// The cookie is <payload>.<signature>: payload = base64url({ exp }), signature =
// HMAC-SHA256(payload, APP_SESSION_SECRET). SameSite=Lax keeps other sites from
// sending it along on a POST.
const crypto = require("crypto");

const COOKIE = "ic_session";
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const fromB64url = (s) => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");

const secret = () => process.env.APP_SESSION_SECRET || "";
const sign = (payload) => b64url(crypto.createHmac("sha256", secret()).update(payload).digest());

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** True when the auth settings are present (and long enough to mean something). */
const isConfigured = () => Boolean(process.env.APP_PASSWORD) && secret().length >= 16;

const checkPassword = (candidate) => isConfigured() && typeof candidate === "string" && safeEqual(candidate, process.env.APP_PASSWORD);

const createSessionToken = (now = Date.now()) => {
  const payload = b64url(JSON.stringify({ exp: Math.floor(now / 1000) + MAX_AGE_SECONDS }));
  return `${payload}.${sign(payload)}`;
};

const verifySessionToken = (token, now = Date.now()) => {
  if (!isConfigured() || typeof token !== "string" || !token.includes(".")) return false;
  const [payload, signature] = token.split(".");
  if (!safeEqual(signature, sign(payload))) return false;
  try {
    const { exp } = JSON.parse(fromB64url(payload).toString("utf8"));
    return typeof exp === "number" && exp * 1000 > now;
  } catch {
    return false;
  }
};

const readCookie = (event, name = COOKIE) => {
  const header = event?.headers?.cookie || event?.headers?.Cookie || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
};

const isLocalHost = (event) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(event?.headers?.host || "");

const sessionCookie = (event, token, maxAge = MAX_AGE_SECONDS) =>
  [`${COOKIE}=${encodeURIComponent(token)}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${maxAge}`, ...(isLocalHost(event) ? [] : ["Secure"])].join("; ");

const isAuthenticated = (event) => verifySessionToken(readCookie(event));

/** null when the request may go on; otherwise the response to send back. */
const requireAuth = (event) => {
  if (!isConfigured()) {
    return { statusCode: 500, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: "Login is not configured: set APP_PASSWORD and APP_SESSION_SECRET (16+ characters)" }) };
  }
  if (!isAuthenticated(event)) {
    return { statusCode: 401, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: "Please log in" }) };
  }
  return null;
};

module.exports = {
  COOKIE,
  MAX_AGE_SECONDS,
  isConfigured,
  checkPassword,
  createSessionToken,
  verifySessionToken,
  readCookie,
  sessionCookie,
  isAuthenticated,
  requireAuth,
};
