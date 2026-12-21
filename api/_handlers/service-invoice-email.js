const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const { receiptDocument } = require("../_lib/billing");
const { sendPaxoraEmail } = require("../_lib/email");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const header = String(req.headers.authorization || "");
    if (!header.startsWith("Bearer ")) return res.status(401).json({ error: "Sign in to email your billing document." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(header.slice(7));
    if (!user.email_verified || !user.email) return res.status(403).json({ error: "Verify your PAXORA email first." });
    const projectId = String(req.body?.projectId || "").trim();
    if (!projectId || projectId.includes("/")) return res.status(400).json({ error: "Invalid project invoice." });
    const db = getFirestore();
    const snap = await db.collection("projects").doc(projectId).get();
    if (!snap.exists) return res.status(404).json({ error: "Billing document not found." });
    const p = snap.data() || {};
    if (p.customerUid !== user.uid) return res.status(403).json({ error: "This billing document does not belong to your account." });
    if (!["issued", "paid"].includes(p.invoiceStatus)) return res.status(409).json({ error: "No invoice or receipt is available to email." });
    const paid = p.invoiceStatus === "paid";
    const account = await admin.auth().getUser(user.uid);
    const doc = receiptDocument({
      kind: paid ? "receipt" : "invoice",
      number: paid ? (p.receiptNumber || "PAX-RCP-" + projectId) : (p.invoiceNumber || "PAX-INV-" + projectId),
      date: paid && p.paidAt?.toDate ? p.paidAt.toDate().toISOString().slice(0, 10) : (p.invoiceIssuedAt?.toDate ? p.invoiceIssuedAt.toDate().toISOString().slice(0, 10) : undefined),
      customer: account.displayName || user.email,
      description: p.invoiceDescription || p.service || "PAXORA service",
      amount: paid ? (p.paidAmount || p.invoiceAmount) : p.invoiceAmount,
      currency: p.invoiceCurrency || "NGN",
      reference: paid ? (p.paymentReference || "Wallet payment") : undefined,
      note: paid ? "This receipt confirms payment for the paid invoice " + (p.invoiceNumber || "") + "." : "Open your PAXORA Business Portal to pay this invoice. This invoice is not proof of payment."
    });
    const subject = paid ? "PAXORA payment receipt " + (p.receiptNumber || "") : "PAXORA invoice " + (p.invoiceNumber || "") + " — payment due";
    const emailId = await sendPaxoraEmail({ to: user.email, subject, html: doc.html, text: doc.text });
    return res.status(200).json({ success: true, message: paid ? "Payment receipt emailed to your verified PAXORA address." : "Invoice emailed to your verified PAXORA address.", emailId });
  } catch (error) {
    console.error("PAXORA billing document email:", error.message);
    return res.status(500).json({ error: "Could not email your billing document." });
  }
};
