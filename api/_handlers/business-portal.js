const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

const send = (res, status, data) => res.status(status).json(data);
const iso = value => value && typeof value.toDate === "function" ? value.toDate().toISOString() : null;

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed." });
  }

  try {
    const header = String(req.headers.authorization || "");
    if (!header.startsWith("Bearer ")) return send(res, 401, { error: "Sign in to open your PAXORA Business Portal." });

    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(header.slice(7));
    if (!user.email_verified) return send(res, 403, { error: "Please verify your PAXORA email before opening your Business Portal.", needsVerification: true });

    const snapshot = await getFirestore().collection("projects").where("customerUid", "==", user.uid).get();
    const projects = snapshot.docs.map(doc => {
      const p = doc.data() || {};
      return {
        id: doc.id,
        reference: String(p.projectReference || doc.id),
        service: String(p.service || "PAXORA project"),
        status: String(p.status || "pending"),
        details: String(p.details || ""),
        timeline: String(p.timeline || ""),
        createdAt: iso(p.createdAt),
        updatedAt: iso(p.updatedAt),
        invoiceStatus: String(p.invoiceStatus || "not_issued"),
        invoiceAmount: Number.isSafeInteger(Number(p.invoiceAmount)) ? Number(p.invoiceAmount) : null,
        invoiceCurrency: String(p.invoiceCurrency || "NGN"),
        invoiceDescription: String(p.invoiceDescription || ""),
        invoiceNumber: String(p.invoiceNumber || ""),
        invoiceIssuedAt: iso(p.invoiceIssuedAt),
        receiptNumber: String(p.receiptNumber || ""),
        paymentReference: String(p.paymentReference || ""),
        paidAt: iso(p.paidAt),
        paidAmount: Number.isSafeInteger(Number(p.paidAmount)) ? Number(p.paidAmount) : null,
        deliveryLink: typeof p.deliveryLink === "string" ? p.deliveryLink : "",
        deliveryNote: typeof p.deliveryNote === "string" ? p.deliveryNote : ""
      };
    });

    projects.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    return send(res, 200, { projects });
  } catch (error) {
    console.error("PAXORA Business Portal:", error.message);
    return send(res, 500, { error: "Your project workspace is temporarily unavailable." });
  }
};
