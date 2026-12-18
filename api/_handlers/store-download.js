const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const { get } = require("@vercel/blob");
const { Readable } = require("stream");

if (process.env.BLOB_READ_WRITE_TOKEN_READ_WRITE_TOKEN) {
  process.env.BLOB_READ_WRITE_TOKEN = process.env.BLOB_READ_WRITE_TOKEN_READ_WRITE_TOKEN;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
  try {
    const auth = String(req.headers.authorization || "");
    if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "Sign in to access your purchase." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(auth.slice(7));
    if (!user.email_verified) return res.status(403).json({ error: "Verify your account email to download." });
    const productId = String(req.query?.productId || "").trim();
    if (!productId || productId.length > 150 || productId.includes("/")) return res.status(400).json({ error: "Product ID is required." });
    const db = getFirestore();
    const purchase = await db.collection("storePurchases").doc(user.uid + "_" + productId).get();
    if (!purchase.exists || purchase.data().status !== "active" || !["verified", "wallet"].includes(purchase.data().paymentStatus)) return res.status(403).json({ error: "This product is not in your purchases." });
    const fileRecord = await db.collection("storeProductFiles").doc(productId).get();
    if (!fileRecord.exists || !fileRecord.data().fileRef) return res.status(404).json({ error: "Download file not found." });
    const file = await get(fileRecord.data().fileRef, { access: "private" });
    if (!file || !file.stream || file.statusCode !== 200) return res.status(404).json({ error: "Download file is unavailable." });
    const product = await db.collection("storeProducts").doc(productId).get();
    const safeTitle = String(product.data()?.title || "PAXORA download").replace(/[^a-zA-Z0-9 _.-]/g, "").trim() || "PAXORA download";
    const extension = String(file.blob.pathname || "").split(".").pop().replace(/[^a-zA-Z0-9]/g, "").slice(0, 8);
    res.setHeader("Content-Type", file.blob.contentType || "application/octet-stream");
    res.setHeader("Content-Disposition", 'attachment; filename="' + (safeTitle + (extension ? "." + extension : "")).replace(/"/g, "") + '"');
    if (file.blob.size) res.setHeader("Content-Length", String(file.blob.size));
    Readable.fromWeb(file.stream).pipe(res);
  } catch (error) {
    console.error("Store download:", error);
    if (!res.headersSent) return res.status(500).json({ error: "Could not prepare your download. Please try again." });
    res.end();
  }
};
