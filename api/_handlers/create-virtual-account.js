
const {
  getFirebaseAdmin,
  getFirestore
} = require("../_lib/firebase-admin");

const crypto = require("crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const admin = getFirebaseAdmin();
    const db = getFirestore();

    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : "";

    if (!token) {
      return res.status(401).json({
        error: "Authentication required"
      });
    }

    const decoded = await admin.auth().verifyIdToken(token);
    const uid = decoded.uid;
    const email = decoded.email;

    if (!email || !decoded.email_verified) {
      return res.status(400).json({
        error: "Please verify your email address first"
      });
    }

    const {
      firstname,
      lastname,
      phonenumber,
      nin,
      bvn
    } = req.body || {};

    if (
      typeof firstname !== "string" ||
      typeof lastname !== "string" ||
      typeof phonenumber !== "string" ||
      !firstname.trim() ||
      !lastname.trim() ||
      !phonenumber.trim()
    ) {
      return res.status(400).json({
        error: "First name, last name, and phone number are required"
      });
    }

    const validNin =
      typeof nin === "string" &&
      /^[0-9]{11}$/.test(nin);

    const validBvn =
      typeof bvn === "string" &&
      /^[0-9]{11}$/.test(bvn);

    if (!validNin && !validBvn) {
      return res.status(400).json({
        error: "A valid 11-digit NIN or BVN is required"
      });
    }

    const walletRef = db.collection("wallets").doc(uid);
    const walletSnapshot = await walletRef.get();

    if (walletSnapshot.exists) {
      const existing = walletSnapshot.data();

      if (existing.virtualAccount?.accountNumber) {
        return res.status(200).json({
          message: "Virtual account already exists",
          account: existing.virtualAccount
        });
      }
    }

    const secretKey = process.env.FLW_SECRET_KEY;

    if (!secretKey) {
      throw new Error("Flutterwave secret key is missing");
    }

    const txRef = `PAXORA-${uid}-${crypto.randomUUID()}`;

    const payload = {
      email,
      currency: "NGN",
      amount: 0,
      firstname: firstname.trim(),
      lastname: lastname.trim(),
      phonenumber: phonenumber.trim(),
      tx_ref: txRef,
      is_permanent: true,
      narration: "PAXORA Wallet"
    };

    if (validBvn) {
      payload.bvn = bvn;
    } else {
      payload.nin = nin;
    }

    const response = await fetch(
      "https://api.flutterwave.com/v3/virtual-account-numbers",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      }
    );

    const result = await response.json();

    if (!response.ok || result.status !== "success") {
      console.error(
        "Flutterwave account creation failed:",
        result.message
      );

      return res.status(400).json({
        error: "Unable to create your virtual account. Please try again."
      });
    }

    const account = {
      accountNumber: result.data.account_number,
      bankName: result.data.bank_name,
      txRef,
      reference: result.data.flw_ref || null,
      createdAt: new Date().toISOString()
    };

    const currentWallet = await walletRef.get();
    const currentBalance = currentWallet.exists
      ? Number(currentWallet.data().balance || 0)
      : 0;

    await walletRef.set(
      {
        uid,
        currency: "NGN",
        balance: currentBalance,
        virtualAccount: account,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      },
      { merge: true }
    );

    return res.status(201).json({
      message: "Virtual account created",
      account
    });
  } catch (error) {
    console.error(
      "Create virtual account error:",
      error.message
    );

    return res.status(500).json({
      error: "An unexpected error occurred"
    });
  }
};
