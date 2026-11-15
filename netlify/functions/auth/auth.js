// The app's login.
//   GET    /api/auth   -> { authenticated, configured }
//   POST   /api/auth   body { password } -> sets the session cookie, or 401
//   DELETE /api/auth   -> clears the cookie
const { isConfigured, checkPassword, createSessionToken, sessionCookie, isAuthenticated } = require("../shared/auth");

const json = (statusCode, body, extraHeaders = {}) => ({ statusCode, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extraHeaders }, body: JSON.stringify(body) });

// A small delay on a wrong password makes guessing slower.
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const handler = async (event) => {
  if (event.httpMethod === "GET") {
    return json(200, { authenticated: isAuthenticated(event), configured: isConfigured() });
  }
  if (event.httpMethod === "DELETE") {
    return json(200, { authenticated: false }, { "Set-Cookie": sessionCookie(event, "", 0) });
  }
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "Method Not Allowed" };

  if (!isConfigured()) return json(500, { message: "Login is not configured on the server" });
  let password = null;
  try {
    password = JSON.parse(event.body || "{}").password;
  } catch {
    return json(400, { message: "Send { password }" });
  }
  if (!checkPassword(password)) {
    await pause(600);
    return json(401, { message: "Wrong password" });
  }
  return json(200, { authenticated: true }, { "Set-Cookie": sessionCookie(event, createSessionToken()) });
};

module.exports = { handler };
