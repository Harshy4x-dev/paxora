const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const secretKey = process.env.FLW_SECRET_KEY;
    if (!secretKey) return res.status(503).json({ error: "Payment configuration is missing." });
    const auth = String(req.headers.authorization || "");
    if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "Please sign in to confirm your purchase." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(auth.slice(7));
    if (!user.email_verified) return res.status(403).json({ error: "Please verify your email address first." });
    const txRef = String(req.body?.tx_ref || "").trim();
    const transactionId = String(req.body?.transaction_id || "").trim();
    if (!txRef.startsWith("PAXORA_STORE_") || !transactionId) return res.status(400).json({ error: "Transaction details are missing." });
    const db = getFirestore();
    const paymentRef = db.collection("storePayments").doc(txRef);
    const paymentSnap = await paymentRef.get();
    if (!paymentSnap.exists) return res.status(404).json({ error: "Purchase record not found." });
    const payment = paymentSnap.data();
    if (payment.userId !== user.uid) return res.status(403).json({ error: "This payment belongs to another PAXORA account." });
    if (payment.status === "verified") return res.status(200).json({ success: true, productId: payment.productId, productTitle: payment.productTitle });
    if (payment.status !== "pending") return res.status(400).json({ error: "This payment is not awaiting verification." });
    const verifyResponse = await fetch("https://api.flutterwave.com/v3/transactions/" + encodeURIComponent(transactionId) + "/verify", {
      headers: { Authorization: "Bearer " + secretKey }
    });
    const gateway = await verifyResponse.json();
    const data = gateway.data || {};
    const amountMatches = Math.round(Number(data.amount) * 100) === Math.round(Number(payment.amount) * 100);
    const emailMatches = !data.customer?.email || String(data.customer.email).toLowerCase() === String(payment.email).toLowerCase();
    if (!verifyResponse.ok || gateway.status !== "success" || String(data.status).toLowerCase() !== "successful" ||
      String(data.tx_ref) !== txRef || String(data.currency).toUpperCase() !== "NGN" || !amountMatches || !emailMatches) {
      return res.status(400).json({ error: "Payment could not be verified. No download access has been granted." });
    }
    const purchaseRef = db.collection("storePurchases").doc(user.uid + "_" + payment.productId);
    await db.runTransaction(async transaction => {
      const freshPayment = await transaction.get(paymentRef);
      const productSnap = await transaction.get(db.collection("storeProducts").doc(payment.productId));
      const fileSnap = await transaction.get(db.collection("storeProductFiles").doc(payment.productId));
      if (!freshPayment.exists || freshPayment.data().userId !== user.uid) throw new Error("Purchase ownership could not be confirmed.");
      if (freshPayment.data().status === "verified") return;
      if (freshPayment.data().status !== "pending") throw new Error("Payment is no longer pending.");
      if (!productSnap.exists || productSnap.data().status !== "published" || !fileSnap.exists || !fileSnap.data().fileRef) throw new Error("Product file is not available.");
      transaction.set(purchaseRef, {
        userId: user.uid, productId: payment.productId, productTitle: payment.productTitle,
        status: "active", paymentStatus: "verified", amount: payment.amount, currency: "NGN",
        txRef, transactionId: String(data.id), purchasedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      transaction.update(paymentRef, { status: "verified", transactionId: String(data.id), verifiedAt: admin.firestore.FieldValue.serverTimestamp() });
      transaction.set(db.collection("storeInvoices").doc(txRef), {
        userId: user.uid, email: user.email, productId: payment.productId,
        description: payment.productTitle || "PAXORA digital product",
        amount: payment.amount, currency: "NGN",
        invoiceNumber: payment.invoiceNumber || ("PAX-INV-" + txRef),
        status: "paid", gateway: "flutterwave", txRef,
        paymentReference: String(data.id),
        paidAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    });
    try {
      const { sendReceipt } = require("../_lib/billing");
      if (user.email) {
        await sendReceipt(db, {
          to: user.email,
          number: "PAX-RCP-" + txRef,
          customer: user.name || user.email,
          description: payment.productTitle || "PAXORA digital product",
          amount: payment.amount,
          currency: payment.currency || "NGN",
          reference: String(data.id)
        });
      }
    } catch (emailError) {
      console.error("PAXORA Store receipt email:", emailError.message);
    }
    return res.status(200).json({ success: true, productId: payment.productId, productTitle: payment.productTitle, message: "Payment verified. Your download is ready." });
  } catch (error) {
    console.error("Store payment verification:", error);
    return res.status(500).json({ error: error.message || "Unable to verify payment right now." });
  }
};
