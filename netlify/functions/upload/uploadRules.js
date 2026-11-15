// What the upload function accepts. Pure, so it is tested without S3.
//
// The type is read from the file's own first bytes, not from what the browser
// claims: only JPEG, PNG, WebP and GIF are stored, and they are stored with the
// type they really are. A public bucket that takes anything is what got the
// site flagged by Chrome.

const MAX_BYTES = 10 * 1024 * 1024; // the app resizes to ~3 MB before uploading

const SIGNATURES = [
  { type: "image/jpeg", ext: "jpg", test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/png", ext: "png", test: (b) => b.length > 8 && b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { type: "image/gif", ext: "gif", test: (b) => b.length > 6 && ["GIF87a", "GIF89a"].includes(b.slice(0, 6).toString("ascii")) },
  { type: "image/webp", ext: "webp", test: (b) => b.length > 12 && b.slice(0, 4).toString("ascii") === "RIFF" && b.slice(8, 12).toString("ascii") === "WEBP" },
];

/** { type, ext } of the image in the buffer, or null when it is not one we accept. */
const detectImageType = (buffer) => {
  if (!Buffer.isBuffer(buffer)) return null;
  const hit = SIGNATURES.find((s) => s.test(buffer));
  return hit ? { type: hit.type, ext: hit.ext } : null;
};

/** A name safe to use inside a storage key: lower-case letters, digits, dot, dash, underscore. */
const safeName = (name, fallback = "file") => {
  const base = String(name || "").split(/[\\/]/).pop().normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const cleaned = base.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/\.{2,}/g, ".").replace(/^[-.]+|[-.]+$/g, "");
  return (cleaned || fallback).slice(0, 80);
};

/**
 * Check an upload and work out where it goes.
 * @returns {{ ok: true, key, contentType } | { ok: false, statusCode, message }}
 */
const planUpload = ({ file, filename, folder }, now = Date.now()) => {
  if (!Buffer.isBuffer(file) || file.length === 0) return { ok: false, statusCode: 400, message: "No file in the upload" };
  if (file.length > MAX_BYTES) return { ok: false, statusCode: 413, message: `Images up to ${MAX_BYTES / 1024 / 1024} MB` };
  const image = detectImageType(file);
  if (!image) return { ok: false, statusCode: 415, message: "Only JPEG, PNG, WebP or GIF images" };
  const stem = safeName(String(filename || "").replace(/\.[a-z0-9]+$/i, ""), "image");
  const dir = folder ? `${safeName(folder, "preset")}/` : "";
  return { ok: true, key: `image-colors/${dir}${now}-${stem}.${image.ext}`, contentType: image.type };
};

module.exports = { MAX_BYTES, detectImageType, safeName, planUpload };
