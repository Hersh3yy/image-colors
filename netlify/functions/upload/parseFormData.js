// Read a multipart upload: one file plus its text fields. Busboy stops reading
// past the size limit, and nothing from the request is logged (the headers
// carry the session cookie).
const Busboy = require("busboy");
const { MAX_BYTES } = require("./uploadRules");

const parseFormData = (event) =>
  new Promise((resolve, reject) => {
    let busboy;
    try {
      busboy = Busboy({ headers: event.headers, limits: { files: 1, fileSize: MAX_BYTES + 1, fields: 10, fieldSize: 1024 } });
    } catch (error) {
      return reject(error);
    }
    const result = {};
    const chunks = [];

    busboy.on("file", (_field, file, info) => {
      result.filename = info.filename;
      file.on("data", (data) => chunks.push(data));
      file.on("limit", () => {
        result.tooLarge = true;
        file.resume();
      });
    });
    busboy.on("field", (name, value) => {
      result[name] = value;
    });
    busboy.on("finish", () => {
      result.file = result.tooLarge ? Buffer.alloc(MAX_BYTES + 1) : Buffer.concat(chunks);
      resolve(result);
    });
    busboy.on("error", reject);

    busboy.end(Buffer.from(event.body || "", event.isBase64Encoded === false ? "utf8" : "base64"));
  });

module.exports = parseFormData;
