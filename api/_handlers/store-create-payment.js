const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const crypto = require("crypto");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const secretKey = process.env.FLW_SECRET_KEY;
    if (!secretKey) return res.status(503).json({ error: "PAXORA payments are temporarily unavailable." });
    const auth = String(req.headers.authorization || "");
    if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "Please sign in with your PAXORA account." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(auth.slice(7));
    if (!user.email_verified || !user.email) return res.status(403).json({ error: "Please verify your PAXORA account email before payment." });
    const productId = String(req.body?.productId || "").trim();
    if (!productId || productId.length > 150 || productId.includes("/")) return res.status(400).json({ error: "Please select a valid product." });
    const db = getFirestore();
    const productRef = db.collection("storeProducts").doc(productId);
    const productSnap = await productRef.get();
    if (!productSnap.exists) return res.status(404).json({ error: "Product not found." });
    const product = productSnap.data();
    if (product.status !== "published" || product.hasPrivateFile !== true) return res.status(400).json({ error: "This product is not available for purchase yet." });
    const fileSnap = await db.collection("storeProductFiles").doc(productId).get();
    if (!fileSnap.exists || !fileSnap.data().fileRef) return res.status(409).json({ error: "The product download is not ready. Please contact PAXORA support." });
    const amount = Number(product.priceNGN);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: "This product has an invalid price." });
    const owned = await db.collection("storePurchases").doc(user.uid + "_" + productId).get();
    if (owned.exists && owned.data().status === "active") return res.status(409).json({ code: "ALREADY_OWNED", alreadyOwned: true, productId, error: "You already own this product. Your existing purchase is being opened for download." });
    const txRef = "PAXORA_STORE_" + crypto.randomUUID();
    const paymentRef = db.collection("storePayments").doc(txRef);
    const invoiceNumber = "PAX-INV-" + txRef;
    const invoiceRef = db.collection("storeInvoices").doc(txRef);
    await paymentRef.set({
      tx_ref: txRef, userId: user.uid, email: user.email, productId,
      productTitle: String(product.title || "PAXORA digital product"), amount,
      currency: "NGN", status: "pending", gateway: "flutterwave",
      invoiceNumber, invoiceStatus: "issued",
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
    await invoiceRef.set({
      userId: user.uid, email: user.email, productId,
      description: String(product.title || "PAXORA digital product"),
      amount, currency: "NGN", invoiceNumber,
      status: "issued", gateway: "flutterwave", txRef,
      paymentLink: null,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
    const returnUrl = new URL(process.env.STORE_RETURN_URL || "https://paxora.icu/store-payment.html");
    if (returnUrl.protocol !== "https:") return res.status(500).json({ error: "Store payment return URL must use HTTPS." });
    const response = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { Authorization: "Bearer " + secretKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_ref: txRef, amount: amount.toFixed(2), currency: "NGN",
        redirect_url: returnUrl.toString(),
        customer: { email: user.email, name: user.name || user.email },
        payment_options: "card, banktransfer, ussd, account, internetbanking, nqr, enaira, opay",
        meta: { userId: user.uid, productId },
        customizations: { title: "PAXORA Store", description: String(product.title || "Digital product purchase") }
      })
    });
    const gateway = await response.json();
    if (!response.ok || gateway.status !== "success" || !gateway.data?.link) {
      await paymentRef.update({ status: "gateway_error" });
      console.error("Store Flutterwave initialization failed:", gateway.message || response.status);
      return res.status(502).json({ error: gateway.message || "Flutterwave could not start checkout." });
    }
    await paymentRef.update({ paymentLink: gateway.data.link });
    await invoiceRef.update({ paymentLink: gateway.data.link });
    try {
      const { sendInvoice } = require("../_lib/billing");
      await sendInvoice(db, {
        to: user.email,
        number: invoiceNumber,
        customer: user.name || user.email,
        description: product.title || "PAXORA digital product",
        amount,
        currency: "NGN"
      });
    } catch (emailError) {
      console.error("PAXORA Store invoice email:", emailError.message);
    }
    return res.status(200).json({ paymentLink: gateway.data.link, txRef });
  } catch (error) {
    console.error("Store create payment:", error);
    return res.status(500).json({ error: "We could not prepare your payment. Please try again." });
  }
};
