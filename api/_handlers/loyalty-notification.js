const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const { emailLayout, sendPaxoraEmailOnce } = require("../_lib/email");
const ADMIN_UID = "SZm8BK66HDfcI9SsWyHfeLTyxvh2";

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const header = String(req.headers.authorization || "");
    if (!header.startsWith("Bearer ")) return res.status(401).json({ error: "Authentication required." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(header.slice(7));
    if (user.uid !== ADMIN_UID) return res.status(403).json({ error: "Master Admin access required." });

    const transactionId = String(req.body?.transactionId || "").trim();
    if (!/^[a-zA-Z0-9_-]{10,150}$/.test(transactionId)) {
      return res.status(400).json({ error: "Invalid loyalty transaction reference." });
    }
    const db = getFirestore();
    const transactionSnap = await db.collection("loyaltyTransactions").doc(transactionId).get();
    if (!transactionSnap.exists) return res.status(404).json({ error: "Loyalty award record not found." });
    const award = transactionSnap.data() || {};
    if (award.type !== "project_completion_award" || Number(award.points) !== 100 || !award.userUid) {
      return res.status(400).json({ error: "This is not a verified project-points award." });
    }
    const customer = await admin.auth().getUser(String(award.userUid));
    if (!customer.email) return res.status(400).json({ error: "Customer email address is unavailable." });

    const reference = String(award.projectReference || transactionId).replace(/[&<>"']/g, "");
    const accountSnap = await db.collection("loyaltyAccounts").doc(String(award.userUid)).get();
    const balance = Math.max(0, Number((accountSnap.data() || {}).pointsBalance) || 0);
    const result = await sendPaxoraEmailOnce(db, "loyalty-award:" + transactionId, {
      to: customer.email,
      subject: "You earned 100 PAXORA loyalty points",
      html: emailLayout("Your PAXORA loyalty points have been added",
        "<p>Congratulations! You have received <b>100 loyalty points</b> for your completed and paid project.</p>" +
        "<p><b>Project reference:</b> " + reference + "</p>" +
        "<p><b>Available points:</b> " + balance.toLocaleString("en-NG") + "</p>" +
        "<p>Remember: 1,000 points can be redeemed for one eligible PAXORA service. Loyalty points are not cash and cannot be withdrawn.</p>" +
        "<p>Sign in to your PAXORA account to view your rewards.</p>")
    });
    return res.status(200).json({ success: true, sent: result.sent, reason: result.reason || null });
  } catch (error) {
    console.error("PAXORA loyalty notification:", error.message);
    return res.status(500).json({ error: "Could not send the loyalty notification." });
  }
};
