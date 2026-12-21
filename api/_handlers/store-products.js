const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const { del } = require("@vercel/blob");

const MASTER_ADMIN_UID = "SZm8BK66HDfcI9SsWyHfeLTyxvh2";
const send = (res, status, data) => res.status(status).json(data);

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST, PATCH, DELETE");
    return send(res, 405, { error: "Method not allowed." });
  }
  try {
    const bearer = String(req.headers.authorization || "");
    const token = bearer.startsWith("Bearer ") ? bearer.slice(7) : "";
    if (!token) return send(res, 401, { error: "Authentication required." });
    const admin = getFirebaseAdmin();
    const decoded = await admin.auth().verifyIdToken(token);
    if (decoded.uid !== MASTER_ADMIN_UID) return send(res, 403, { error: "Master Admin access required." });

    const db = getFirestore();
    const products = db.collection("storeProducts");
    const files = db.collection("storeProductFiles");

    if (req.method === "GET") {
      const snap = await products.get();
      const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      items.sort((a,b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      return send(res, 200, { products: items });
    }

    const body = req.body || {};
    const id = String(body.id || "").trim();

    if (req.method === "POST") {
      const title = String(body.title || "").trim();
      const category = String(body.category || "").trim();
      const description = String(body.description || "").trim();
      const priceNGN = Number(body.priceNGN);
      const priceUSD = body.priceUSD == null || body.priceUSD === "" ? null : Number(body.priceUSD);
      const fileRef = String(body.fileRef || "").trim();
      if (!title || title.length > 120 || !category || !description || description.length > 2000 || !Number.isFinite(priceNGN) || priceNGN <= 0 || (priceUSD !== null && (!Number.isFinite(priceUSD) || priceUSD < 0))) {
        return send(res, 400, { error: "Enter valid product name, category, description and price." });
      }
      const doc = products.doc();
      const batch = db.batch();
      batch.set(doc, { title, category, description, priceNGN, priceUSD, hasPrivateFile: Boolean(fileRef), status: "draft", createdAt: admin.firestore.FieldValue.serverTimestamp(), updatedAt: admin.firestore.FieldValue.serverTimestamp(), createdBy: decoded.uid });
      if (fileRef) batch.set(files.doc(doc.id), { productId: doc.id, fileRef, createdAt: admin.firestore.FieldValue.serverTimestamp(), createdBy: decoded.uid });
      await batch.commit();
      return send(res, 201, { id: doc.id, message: "Product saved as draft." });
    }

    if (!id) return send(res, 400, { error: "Product ID is required." });
    const productRef = products.doc(id);
    const fileDoc = files.doc(id);

    if (req.method === "PATCH") {
      const status = String(body.status || "");
      if (!["draft", "published"].includes(status)) return send(res, 400, { error: "Status must be draft or published." });
      await productRef.update({ status, updatedAt: admin.firestore.FieldValue.serverTimestamp(), updatedBy: decoded.uid });
      return send(res, 200, { message: status === "published" ? "Product published." : "Product unpublished." });
    }

    if (req.method === "DELETE") {
      const fileSnapshot = await fileDoc.get();
      const fileRef = fileSnapshot.exists ? String(fileSnapshot.data().fileRef || "") : "";
      if (fileRef && process.env.BLOB_READ_WRITE_TOKEN) {
        try { await del(fileRef, { token: process.env.BLOB_READ_WRITE_TOKEN }); }
        catch (e) { console.error("Blob delete issue:", e.message); }
      }
      const batch = db.batch();
      batch.delete(productRef);
      batch.delete(fileDoc);
      await batch.commit();
      return send(res, 200, { message: "Product and private file reference deleted." });
    }
  } catch (error) {
    console.error("Store products API:", error.message);
    return send(res, 500, { error: error.message || "Store operation failed." });
  }
};