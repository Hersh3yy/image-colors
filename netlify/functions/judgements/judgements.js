// Judgements: a person's statement that a colour belongs to a parent colour,
// one VAMS `judgement` entry each. GET lists them all (the evaluation harness
// reads them); POST stores a batch from play mode or from a correction.
// Needs a logged-in session; VAMS only.
//
//   GET  /api/judgements   -> { data: [{ id, hex, parentId, parentName, parentHex, suggestedParentId,
//                                                      comparer, parentSet, source, participant, context, createdAt }] }
//   POST /api/judgements   -> { data: [created…], failed: [{ index, localId, status, message }] }
//        body: { judgements: [{ localId, hex, parentId, parentName, parentHex, suggestedParentId, comparer:{id,version},
//                               parentSet:{id,version,name}, source:'play'|'review', participant, context }] }  (≤ 20 per call)
const { requireAuth } = require("../shared/auth");
const { fetchJudgementsFromVams, createJudgementsInVams } = require("../shared/vams");

const MAX_BATCH = 20;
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
      return event.httpMethod === "GET" ? json(200, { data: [] }) : json(501, { message: "Judgements need CMS_SOURCE=vams" });
    }
    if (event.httpMethod === "GET") {
      return json(200, { data: await fetchJudgementsFromVams() });
    }
    const body = JSON.parse(event.body || "{}");
    const judgements = Array.isArray(body.judgements) ? body.judgements : [];
    if (!judgements.length) return json(400, { message: "No judgements in the request" });
    if (judgements.length > MAX_BATCH) return json(413, { message: `At most ${MAX_BATCH} judgements per call` });
    const { created, failed } = await createJudgementsInVams(judgements);
    return json(200, { data: created, failed });
  } catch (error) {
    console.error("judgements error:", error.message);
    return json(error.response?.status || 500, { message: error.response?.data?.message || error.message });
  }
};

module.exports = { handler, MAX_BATCH };
