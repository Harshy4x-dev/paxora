const { handleUpload } = require("@vercel/blob/client");

// Prefer the token issued for the connected PAXORA Blob store. A manually
// added generic token can point at a different or deleted store.
if (process.env.BLOB_READ_WRITE_TOKEN_READ_WRITE_TOKEN) {
  process.env.BLOB_READ_WRITE_TOKEN =
    process.env.BLOB_READ_WRITE_TOKEN_READ_WRITE_TOKEN;
}
const crypto = require("crypto");

const ADMIN_UID = "ZhH0ahUDdgTppa7l1aimdDO89nx1";
const PROJECT_ID = "paxora-1";

let certCache = null;
let certExpiry = 0;

async function verifyAdminToken(token) {
  if (!token || typeof token !== "string") {
    throw new Error("Missing Firebase authorization.");
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid Firebase token.");
  }

  const decode = value =>
    JSON.parse(Buffer.from(value, "base64url").toString());

  const header = decode(parts[0]);
  const claims = decode(parts[1]);

  const now = Math.floor(Date.now() / 1000);

  if (
    header.alg !== "RS256" ||
    claims.aud !== PROJECT_ID ||
    claims.iss !==
      `https://securetoken.google.com/${PROJECT_ID}` ||
    claims.sub !== ADMIN_UID ||
    claims.user_id !== ADMIN_UID ||
    !claims.exp ||
    claims.exp <= now
  ) {
    throw new Error("Master Admin authorization failed.");
  }

  if (!certCache || Date.now() > certExpiry) {
    const response = await fetch(
      "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
    );

    if (!response.ok) {
      throw new Error("Unable to verify Firebase token.");
    }

    certCache = await response.json();

    const cacheControl =
      response.headers.get("cache-control") || "";

    const maxAge =
      Number(cacheControl.match(/max-age=(\d+)/)?.[1]) ||
      3600;

    certExpiry = Date.now() + maxAge * 1000;
  }

  const certificate = certCache[header.kid];

  if (!certificate) {
    throw new Error("Firebase signing key not found.");
  }

  const valid = crypto.verify(
    "RSA-SHA256",
    Buffer.from(`${parts[0]}.${parts[1]}`),
    certificate,
    Buffer.from(parts[2], "base64url")
  );

  if (!valid) {
    throw new Error("Invalid token signature.");
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed."
    });
  }

  try {
    const result = await handleUpload({
      body: req.body,
      request: req,

      onBeforeGenerateToken: async (
        pathname,
        clientPayload
      ) => {
        const payload = JSON.parse(clientPayload || "{}");

        await verifyAdminToken(payload.firebaseIdToken);

        return {
          allowedContentTypes: [
            "application/pdf",
            "application/zip",
            "text/plain",
            "image/png",
            "image/jpeg",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          ],
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({
            adminUid: ADMIN_UID
          })
        };
      },

      onUploadCompleted: async ({ tokenPayload }) => {
        const payload = JSON.parse(tokenPayload || "{}");

        if (payload.adminUid !== ADMIN_UID) {
          throw new Error("Upload completion authorization failed.");
        }
      }
    });

    return res.status(200).json(result);

  } catch (error) {
    console.error("Store upload error:", error.message);

    return res.status(400).json({
      error: error.message || "Upload failed."
    });
  }
};
