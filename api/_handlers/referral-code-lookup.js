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
    if (!user.uid) return res.status(401).json({ error: "Authentication required." });

    const code = String(req.body?.code || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{6,20}$/.test(code)) {
      return res.status(400).json({ error: "Invalid referral code." });
    }

    const snapshot = await getFirestore().collection("referralCodes").doc(code).get();
    if (!snapshot.exists) return res.status(404).json({ valid: false });

    const record = snapshot.data() || {};
    const ownerUid = String(record.ownerUid || "").trim();
    if (record.active !== true || !ownerUid || ownerUid === user.uid) {
      return res.status(404).json({ valid: false });
    }

    return res.status(200).json({ valid: true, ownerUid });
  } catch (error) {
    console.error("Referral code lookup:", error.message);
    return res.status(500).json({ error: "Could not validate referral code." });
  }
};
