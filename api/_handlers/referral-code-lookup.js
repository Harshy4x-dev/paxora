const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const authorization = String(req.headers.authorization || "");
    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Authentication required." });
    }

    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(authorization.slice(7));
    if (!user.email_verified) {
      return res.status(403).json({ error: "Verify your email before applying a referral code." });
    }

    const code = String(req.body?.code || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{6,20}$/.test(code)) {
      return res.status(400).json({ error: "Invalid referral code." });
    }

    const db = getFirestore();
    const codeRef = db.collection("referralCodes").doc(code);
    const attributionRef = db.collection("referralAttributions").doc(user.uid);
    const codeSnapshot = await codeRef.get();
    if (!codeSnapshot.exists) return res.status(404).json({ valid: false });

    const codeData = codeSnapshot.data() || {};
    const referrerUid = String(codeData.ownerUid || "").trim();
    if (codeData.active !== true || !referrerUid || referrerUid === user.uid) {
      return res.status(404).json({ valid: false });
    }

    const result = await db.runTransaction(async transaction => {
      const existing = await transaction.get(attributionRef);
      if (existing.exists) return "already_recorded";
      transaction.create(attributionRef, {
        referredUid: user.uid,
        referrerUid,
        referralCode: code,
        referredName: String(user.name || "").slice(0, 120),
        referredEmail: String(user.email || "").trim().toLowerCase(),
        status: "pending",
        rewardStatus: "not_earned",
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });
      return "recorded";
    });

    return res.status(200).json({ valid: true, attributed: result === "recorded", existing: result === "already_recorded" });
  } catch (error) {
    console.error("Referral attribution:", error.message);
    return res.status(500).json({ error: "Could not apply referral code." });
  }
};
