const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const secretKey = process.env.FLW_SECRET_KEY;
    if (!secretKey) return res.status(503).json({ error: "Payment verification is temporarily unavailable." });
    const header = String(req.headers.authorization || "");
    if (!header.startsWith("Bearer ")) return res.status(401).json({ error: "Sign in to confirm this payment." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(header.slice(7));
    if (!user.email_verified) return res.status(403).json({ error: "Verify your PAXORA email first." });
    const txRef = String(req.body?.tx_ref || "").trim();
    const transactionId = String(req.body?.transaction_id || "").trim();
    if (!txRef.startsWith("PAXORA_SERVICE_") || !transactionId || transactionId.length > 150) return res.status(400).json({ error: "Payment reference is invalid." });
    const db = getFirestore();
    const paymentRef = db.collection("serviceInvoicePayments").doc(txRef);
    const paymentSnap = await paymentRef.get();
    if (!paymentSnap.exists) return res.status(404).json({ error: "Payment record not found." });
    const payment = paymentSnap.data() || {};
    if (payment.userId !== user.uid) return res.status(403).json({ error: "This payment belongs to another PAXORA account." });
    if (payment.status === "verified") return res.status(200).json({ success: true, alreadyVerified: true });
    if (payment.status !== "pending") return res.status(409).json({ error: "This payment is not awaiting verification." });
    const response = await fetch("https://api.flutterwave.com/v3/transactions/" + encodeURIComponent(transactionId) + "/verify", {
      headers: { Authorization: "Bearer " + secretKey }
    });
    const gateway = await response.json();
    const data = gateway.data || {};
    const amountMatches = Math.round(Number(data.amount) * 100) === Math.round(Number(payment.amount) * 100);
    const emailMatches = !data.customer?.email || String(data.customer.email).toLowerCase() === String(payment.email).toLowerCase();
    if (!response.ok || gateway.status !== "success" || String(data.status).toLowerCase() !== "successful" ||
        String(data.tx_ref) !== txRef || String(data.currency).toUpperCase() !== "NGN" || !amountMatches || !emailMatches) {
      return res.status(400).json({ error: "Flutterwave could not confirm the correct payment. The invoice remains unpaid." });
    }
    const projectRef = db.collection("projects").doc(payment.projectId);
    const receiptNumber = "PAX-RCP-" + payment.projectId + "-" + txRef.slice(-8).toUpperCase();
    await db.runTransaction(async tx => {
      const [freshPayment, projectSnap] = await Promise.all([tx.get(paymentRef), tx.get(projectRef)]);
      if (!freshPayment.exists || freshPayment.data().userId !== user.uid) throw new Error("Payment ownership could not be confirmed.");
      if (freshPayment.data().status === "verified") return;
      if (freshPayment.data().status !== "pending") throw new Error("Payment is no longer pending.");
      if (!projectSnap.exists || projectSnap.data().customerUid !== user.uid) throw new Error("Invoice ownership could not be confirmed.");
      const project = projectSnap.data();
      if (project.invoiceStatus === "paid") {
        if (project.paymentReference === String(data.id)) {
          tx.update(paymentRef, { status: "verified", transactionId: String(data.id), verifiedAt: admin.firestore.FieldValue.serverTimestamp() });
          return;
        }
        throw new Error("This invoice has already been paid by another transaction.");
      }
      if (project.invoiceStatus !== "issued" || Number(project.invoiceAmount) !== Number(payment.amount)) throw new Error("Invoice details changed. Contact PAXORA support before retrying.");
      tx.update(projectRef, {
        invoiceStatus: "paid", paymentStatus: "flutterwave",
        paidAmount: Number(payment.amount), paidAt: admin.firestore.FieldValue.serverTimestamp(),
        paymentReference: String(data.id), receiptNumber,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      tx.update(paymentRef, { status: "verified", transactionId: String(data.id), verifiedAt: admin.firestore.FieldValue.serverTimestamp() });
    });
    try {
      const { sendReceipt } = require("../_lib/billing");
      await sendReceipt(db, {
        to: user.email, number: receiptNumber,
        customer: user.name || user.email,
        description: payment.description || "PAXORA service",
        amount: payment.amount, currency: "NGN",
        reference: String(data.id)
      });
    } catch (emailError) {
      console.error("PAXORA service payment receipt:", emailError.message);
    }
    return res.status(200).json({ success: true, message: "Payment verified. Your invoice is marked paid and a receipt has been issued." });
  } catch (error) {
    console.error("PAXORA service invoice verification:", error.message);
    return res.status(500).json({ error: "Could not confirm payment. Please contact PAXORA support if you were charged." });
  }
};
