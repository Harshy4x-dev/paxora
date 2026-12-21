const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const crypto = require("crypto");
const ADMIN_UID = "SZm8BK66HDfcI9SsWyHfeLTyxvh2";

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const header = String(req.headers.authorization || "");
    if (!header.startsWith("Bearer ")) return res.status(401).json({ error: "Authentication required." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(header.slice(7));
    if (user.uid !== ADMIN_UID) return res.status(403).json({ error: "Administrator access required." });

    const projectId = String(req.body?.projectId || "").trim();
    const amount = Number(req.body?.amount);
    const description = String(req.body?.description || "").trim().slice(0, 300);
    if (!projectId || projectId.includes("/") || !Number.isSafeInteger(amount) || amount < 1 || amount > 100000000) {
      return res.status(400).json({ error: "Enter a valid project and invoice amount in NGN." });
    }
    const db = getFirestore();
    const ref = db.collection("projects").doc(projectId);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: "Project not found." });
    const project = snap.data();
    if (!project.customerUid) return res.status(400).json({ error: "This project has no linked PAXORA customer account. Ask the customer to sign in and submit a new enquiry." });
    if (project.invoiceStatus === "paid") return res.status(409).json({ error: "This project invoice is already paid." });
    const invoiceDescription = description || project.service || "PAXORA project service";
    const invoiceNotificationId = crypto.randomUUID();
    const invoiceNumber = "PAX-INV-" + projectId + "-" + invoiceNotificationId.slice(0, 8).toUpperCase();
    await ref.set({
      invoiceAmount: amount,
      invoiceCurrency: "NGN",
      invoiceDescription,
      invoiceNotificationId,
      invoiceNumber,
      invoiceStatus: "issued",
      invoiceIssuedAt: admin.firestore.FieldValue.serverTimestamp(),
      invoiceIssuedBy: user.uid,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    try {
      const customer = await admin.auth().getUser(project.customerUid);
      const { sendInvoice } = require("../_lib/billing");
      if (customer.email) {
        await sendInvoice(db, {
          to: customer.email,
          number: "PAX-INV-" + projectId + "-" + invoiceNotificationId,
          customer: customer.displayName || customer.email,
          description: invoiceDescription,
          amount,
          currency: "NGN",
          note: "Sign in to your PAXORA account and open your Business Portal to review and pay this invoice."
        });
      }
    } catch (emailError) {
      console.error("PAXORA invoice-issued email:", emailError.message);
    }
    return res.status(200).json({ success: true, message: "Invoice issued and available in the customer's PAXORA Business Portal.", invoiceNumber });
  } catch (error) {
    console.error("PAXORA invoice issue failed:", error.message);
    return res.status(500).json({ error: "Could not issue this invoice." });
  }
};
