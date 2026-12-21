const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
  try {
    const auth = String(req.headers.authorization || "");
    if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "Sign in to view your purchases." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(auth.slice(7));
    const db = getFirestore();
    const snap = await db.collection("storePurchases").where("userId", "==", user.uid).limit(100).get();
    const purchases = snap.docs
      .filter(doc => doc.data().status === "active" && ["verified", "wallet"].includes(doc.data().paymentStatus))
      .map(doc => {
        const p = doc.data();
        return { productId: p.productId || doc.id.slice(user.uid.length + 1), title: p.productTitle || "PAXORA digital product" };
      })
      .filter(p => p.productId);
    return res.status(200).json({ success: true, purchases });
  } catch (error) {
    console.error("Store purchases:", error);
    return res.status(500).json({ error: "Could not load your purchases right now." });
  }
};
