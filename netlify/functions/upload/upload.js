// Store one analysed image on Spaces so a preset can show it later.
// Logged-in sessions only; only real images (see uploadRules.js).
const { PutObjectCommand } = require("@aws-sdk/client-s3");
const { BUCKET, createS3Client, PUBLIC_BASE_URL } = require("../shared/storage-config");
const { requireAuth } = require("../shared/auth");
const parseFormData = require("./parseFormData");
const { MAX_BYTES, planUpload } = require("./uploadRules");

const s3Client = createS3Client();
const json = (statusCode, body) => ({ statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const handler = async (event) => {
  const denied = requireAuth(event);
  if (denied) return denied;
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "Method Not Allowed" };

  // Refuse oversized bodies before reading them.
  const length = Number(event.headers?.["content-length"] || 0);
  if (length > MAX_BYTES * 1.5) return json(413, { message: `Images up to ${MAX_BYTES / 1024 / 1024} MB` });

  try {
    const { filename, folder, file } = await parseFormData(event);
    const plan = planUpload({ file, filename: typeof filename === "object" ? filename.filename : filename, folder });
    if (!plan.ok) return json(plan.statusCode, { message: plan.message });

    await s3Client.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key: plan.key,
      Body: file,
      ContentType: plan.contentType,
      ContentDisposition: "inline",
      // Images are shown by URL in the app, so they stay public; only images get here.
      ACL: "public-read",
    }));

    return json(200, { url: `${PUBLIC_BASE_URL}/${plan.key}` });
  } catch (error) {
    console.error("Upload error:", error.message);
    return json(500, { message: "The upload failed" }); // details stay in the function log
  }
};

module.exports = { handler };
