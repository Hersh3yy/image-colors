// Parent Colour Sets: versioned lists of anchor colours, one VAMS `parent-colors`
// entry per version. GET lists every version; POST freezes the working list as a
// new version. Needs a logged-in session; VAMS only.
//
//   GET  /api/parent-sets            -> { data: [{ id, name, version, colors, notes, createdAt }] }
//   POST /api/parent-sets            -> { data: { id, ... } }
//        body: { name, version, colors: [{ id, name, hex }], notes }
const { requireAuth } = require("../shared/auth");
const { fetchParentSetsFromVams, createParentSetInVams } = require("../shared/vams");

const isVams = () => process.env.CMS_SOURCE === "vams";
const json = (statusCode, body) => ({ statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const handler = async (event) => {
  // Only a logged-in session may read or write (shared/auth.js).
  const denied = requireAuth(event);
  if (denied) return denied;
  if (!["GET", "POST"].includes(event.httpMethod)) {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  try {
    if (!isVams()) {
      // Without VAMS there is nowhere to keep versions; the app falls back to its built-in sets.
      return event.httpMethod === "GET" ? json(200, { data: [] }) : json(501, { message: "Parent Colour Sets need CMS_SOURCE=vams" });
    }
    if (event.httpMethod === "GET") {
      return json(200, { data: await fetchParentSetsFromVams() });
    }
    const body = JSON.parse(event.body || "{}");
    const created = await createParentSetInVams({ name: body.name, version: body.version, colors: body.colors, notes: body.notes });
    return json(200, { data: created });
  } catch (error) {
    console.error("parent-sets error:", error.message);
    return json(error.response?.status || 500, { message: error.response?.data?.message || error.message, details: error.response?.data?.errors });
  }
};

module.exports = { handler };
