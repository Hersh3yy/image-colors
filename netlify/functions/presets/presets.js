// Presets: a named set of analysed images. Stored on VAMS, one `preset` entry
// plus one `processed-image` entry per image (the gateway in shared/vams.js
// translates). Images themselves are uploaded to Spaces by the caller first;
// only JSON passes through here. Needs a logged-in session; VAMS only.
//
//   GET    /api/presets              -> { data: [{ id, attributes: { Name, sourceImage, processed_images } }] }
//   POST   /api/presets              -> { data: { id, attributes: { Name } } }     body: { data: { Name, processed_images } }
//   PUT    /api/presets/:presetId    -> { data: { id, attributes: { Name } } }     body: the same; replaces every image
//   DELETE /api/presets?presetId=…   -> { data: { id } }
//
// Until 2026-12 this function fell back to the old Strapi server when
// CMS_SOURCE was not "vams". Itamar's app runs on VAMS only, so that branch is
// gone: without the setting the function says so instead of quietly reading
// and writing somewhere else.
const { requireAuth } = require("../shared/auth");
const {
  fetchPresetsFromVams,
  createPresetInVams,
  updatePresetInVams,
  deletePresetInVams,
} = require("../shared/vams");

const isVams = () => process.env.CMS_SOURCE === "vams";
const json = (statusCode, body) => ({ statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const handler = async (event) => {
  // Only a logged-in session may read or write (shared/auth.js).
  const denied = requireAuth(event);
  if (denied) return denied;

  if (!["POST", "PUT", "DELETE", "GET"].includes(event.httpMethod)) {
    return { statusCode: 405, body: "Method Not Allowed" };
  }
  if (!isVams()) return json(501, { message: "Presets need CMS_SOURCE=vams" });

  try {
    if (event.httpMethod === "GET") {
      return json(200, await fetchPresetsFromVams());
    }
    if (event.httpMethod === "POST") {
      const body = JSON.parse(event.body || "{}");
      if (!body.data?.Name) return json(400, { message: "A preset needs a name" });
      return json(200, await createPresetInVams(body.data));
    }
    if (event.httpMethod === "PUT") {
      const presetId = (event.path || "").split("/").pop();
      const body = JSON.parse(event.body || "{}");
      if (!presetId || presetId === "presets") return json(400, { message: "Which preset? The address needs its id" });
      if (!body.data?.Name) return json(400, { message: "A preset needs a name" });
      return json(200, await updatePresetInVams(presetId, body.data));
    }
    const presetId = event.queryStringParameters?.presetId;
    if (!presetId) return json(400, { message: "Which preset? Pass presetId" });
    return json(200, await deletePresetInVams(presetId));
  } catch (error) {
    console.error("presets error:", error.message);
    const status = error.response?.status || 500;
    // The gateway already put the image's name and VAMS's reason into the message,
    // or (VAMS_NO_ROOM) said that the save would not fit and nothing was changed.
    // A bare 429 is VAMS itself refusing: say what that means instead of "status code 429".
    const message = status === 429 && error.code !== "VAMS_NO_ROOM"
      ? "VAMS has no room left for this minute. Wait a minute, then look at the preset before you save again."
      : error.message;
    return json(status, { message });
  }
};

module.exports = { handler };
