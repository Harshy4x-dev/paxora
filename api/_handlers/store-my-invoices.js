const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
  try {
    const auth = String(req.headers.authorization || "");
    if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "Sign in to view your Store invoices." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(auth.slice(7));
    const db = getFirestore();
    const snap = await db.collection("storeInvoices").where("userId", "==", user.uid).limit(100).get();
    const invoices = snap.docs.map(doc => {
      const p = doc.data();
      const date = p.createdAt && p.createdAt.toDate ? p.createdAt.toDate().toISOString() : null;
      const paidDate = p.paidAt && p.paidAt.toDate ? p.paidAt.toDate().toISOString() : null;
      return {
        id: doc.id,
        invoiceNumber: p.invoiceNumber || ("PAX-INV-" + doc.id),
        productId: p.productId || "",
        description: p.description || "PAXORA digital product",
        amount: Number(p.amount || 0),
        currency: p.currency || "NGN",
        status: p.status || "issued",
        gateway: p.gateway || "",
        paymentReference: p.paymentReference || p.txRef || "",
        paymentLink: p.status === "issued" ? (p.paymentLink || null) : null,
        createdAt: date,
        paidAt: paidDate
      };
    }).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    return res.status(200).json({ success: true, invoices });
  } catch (error) {
    console.error("PAXORA Store invoices:", error);
    return res.status(500).json({ error: "Could not load your Store invoices right now." });
  }
};
