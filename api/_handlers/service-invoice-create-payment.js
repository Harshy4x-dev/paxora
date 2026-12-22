const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const crypto = require("crypto");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const secretKey = process.env.FLW_SECRET_KEY;
    if (!secretKey) return res.status(503).json({ error: "PAXORA payments are temporarily unavailable." });
    const header = String(req.headers.authorization || "");
    if (!header.startsWith("Bearer ")) return res.status(401).json({ error: "Sign in to pay this invoice." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(header.slice(7));
    if (!user.email_verified || !user.email) return res.status(403).json({ error: "Verify your PAXORA email before payment." });
    const projectId = String(req.body?.projectId || "").trim();
    if (!projectId || projectId.includes("/") || projectId.length > 150) return res.status(400).json({ error: "Invalid invoice." });
    const db = getFirestore();
    const projectRef = db.collection("projects").doc(projectId);
    const snap = await projectRef.get();
    if (!snap.exists) return res.status(404).json({ error: "Invoice not found." });
    const project = snap.data() || {};
    if (project.customerUid !== user.uid) return res.status(403).json({ error: "This invoice does not belong to your PAXORA account." });
    if (project.invoiceStatus === "paid") return res.status(409).json({ error: "This invoice has already been paid." });
    if (project.invoiceStatus !== "issued") return res.status(409).json({ error: "This invoice is not awaiting payment." });
    const amount = Number(project.invoiceAmount);
    if (!Number.isSafeInteger(amount) || amount < 1) return res.status(400).json({ error: "Invoice amount is invalid." });
    const txRef = "PAXORA_SERVICE_" + crypto.randomUUID();
    const paymentRef = db.collection("serviceInvoicePayments").doc(txRef);
    await paymentRef.set({
      tx_ref: txRef, projectId, userId: user.uid, email: user.email,
      invoiceNumber: String(project.invoiceNumber || ("PAX-INV-" + projectId)),
      description: String(project.invoiceDescription || project.service || "PAXORA service"),
      amount, currency: "NGN", status: "pending", gateway: "flutterwave",
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
    const returnUrl = new URL("https://paxora.icu/business-portal.html");
    const response = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { Authorization: "Bearer " + secretKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_ref: txRef, amount: amount.toFixed(2), currency: "NGN",
        redirect_url: returnUrl.toString(),
        customer: { email: user.email, name: user.name || user.email },
        payment_options: "card, banktransfer, ussd, account, internetbanking, nqr, enaira, opay",
        meta: { userId: user.uid, projectId, invoiceNumber: String(project.invoiceNumber || "") },
        customizations: { title: "PAXORA", description: String(project.invoiceDescription || project.service || "Service invoice") }
      })
    });
    const gateway = await response.json();
    if (!response.ok || gateway.status !== "success" || !gateway.data?.link) {
      await paymentRef.update({ status: "gateway_error" });
      console.error("PAXORA service Flutterwave initialization:", gateway.message || response.status);
      return res.status(502).json({ error: "Flutterwave could not start checkout. Please try again." });
    }
    await paymentRef.update({ paymentLink: gateway.data.link });
    return res.status(200).json({ success: true, paymentLink: gateway.data.link, txRef });
  } catch (error) {
    console.error("PAXORA service invoice checkout:", error.message);
    return res.status(500).json({ error: "Could not prepare invoice payment. Please try again." });
  }
};
