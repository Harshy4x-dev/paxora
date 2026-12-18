const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const crypto = require("crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const admin = getFirebaseAdmin();
    const db = getFirestore();
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return res.status(401).json({ error: "Authentication required" });

    const decoded = await admin.auth().verifyIdToken(token);
    if (!decoded.email || !decoded.email_verified) {
      return res.status(400).json({ error: "Please verify your email address first" });
    }

    const amount = Number(req.body && req.body.amount);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10000000) {
      return res.status(400).json({ error: "Enter a valid wallet funding amount in NGN." });
    }

    const secretKey = process.env.FLW_SECRET_KEY;
    if (!secretKey) throw new Error("Flutterwave secret key is missing");

    const txRef = "PAXORA-WALLET-" + decoded.uid + "-" + crypto.randomUUID();
    const expiresInSeconds = 3600;
    const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
    const payload = {
      email: decoded.email,
      currency: "NGN",
      amount: amount,
      tx_ref: txRef,
      is_permanent: false,
      expires: String(expiresInSeconds),
      narration: "PAXORA Wallet Funding"
    };

    const response = await fetch("https://api.flutterwave.com/v3/virtual-account-numbers", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + secretKey,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(payload)
    });
    const result = await response.json();

    if (!response.ok || result.status !== "success" || !result.data || !result.data.account_number) {
      console.error("Flutterwave temporary account creation failed:", result.message || result);
      return res.status(400).json({ error: "Unable to generate transfer details. Please try again." });
    }

    const transferAmount = Number(result.data.amount);
    if (!Number.isFinite(transferAmount) || transferAmount < amount) {
      console.error("Flutterwave returned an invalid transfer amount:", result.data.amount);
      return res.status(502).json({ error: "Flutterwave returned invalid transfer details. Please try again." });
    }
    const providerExpiry = result.data.expiry_date && result.data.expiry_date !== "N/A"
      ? new Date(result.data.expiry_date)
      : expiresAt;
    const confirmedExpiry = Number.isNaN(providerExpiry.getTime()) ? expiresAt : providerExpiry;

    const account = {
      accountNumber: String(result.data.account_number),
      bankName: result.data.bank_name || "Flutterwave MFB",
      txRef: txRef,
      flutterwaveReference: result.data.flw_ref || null,
      amount: amount,
      transferAmount: transferAmount,
      currency: "NGN",
      expiresAt: confirmedExpiry.toISOString(),
      createdAt: new Date().toISOString()
    };

    await db.collection("walletFundingRequests").doc(txRef).create({
      uid: decoded.uid,
      email: decoded.email,
      amount: amount,
      transferAmount: transferAmount,
      currency: "NGN",
      txRef: txRef,
      accountNumber: account.accountNumber,
      bankName: account.bankName,
      flutterwaveReference: account.flutterwaveReference,
      providerExpiryDate: result.data.expiry_date || null,
      status: "pending",
      expiresAt: admin.firestore.Timestamp.fromDate(confirmedExpiry),
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    return res.status(201).json({ message: "Temporary transfer account created", account: account });
  } catch (error) {
    console.error("Create temporary wallet account error:", error.message);
    return res.status(500).json({ error: "An unexpected error occurred" });
  }
};