const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const { emailLayout, sendPaxoraEmailOnce } = require("../_lib/email");
const ADMIN_UID = "ZhH0ahUDdgTppa7l1aimdDO89nx1";

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const authHeader = String(req.headers.authorization || "");
    if (!authHeader.startsWith("Bearer ")) return res.status(401).json({ error: "Authentication required." });
    const admin = getFirebaseAdmin();
    const token = await admin.auth().verifyIdToken(authHeader.slice(7));
    if (token.uid !== ADMIN_UID) return res.status(403).json({ error: "Master Admin access required." });

    const referralId = String(req.body?.referralId || "").trim();
    const status = String(req.body?.status || "");
    const eventId = String(req.body?.eventId || "").trim();
    if (!referralId || referralId.includes("/") || referralId.length > 150 ||
        !["successful", "rejected"].includes(status) ||
        !/^[a-zA-Z0-9-]{16,80}$/.test(eventId)) {
      return res.status(400).json({ error: "Invalid referral notification request." });
    }

    const db = getFirestore();
    const snap = await db.collection("referralAttributions").doc(referralId).get();
    if (!snap.exists) return res.status(404).json({ error: "Referral record not found." });
    const referral = snap.data() || {};
    if (referral.status !== status) return res.status(409).json({ error: "Referral status has changed. Refresh the referral list." });

    const referrerUid = String(referral.referrerUid || "").trim();
    if (!referrerUid) return res.status(400).json({ error: "Referral owner account is unavailable." });
    const referrer = await admin.auth().getUser(referrerUid);
    const referredEmail = String(referral.referredEmail || "").trim();
    const referredName = String(referral.referredName || "PAXORA member").slice(0, 120);
    const referrerName = String(referrer.displayName || "PAXORA member").slice(0, 120);
    const code = String(referral.referralCode || "").slice(0, 80);
    const approved = status === "successful";
    const statusText = approved ? "approved as a successful referral" : "reviewed and not approved";
    const title = approved ? "Your referral was successful" : "Your referral update";
    const referrerBody = approved
      ? "<p>Good news. Your referral for <b>" + require("../_lib/email").escapeHtml(referredName) + "</b> has been verified by PAXORA.</p><p>Your referral activity has been updated in your account.</p>"
      : "<p>Your referral for <b>" + require("../_lib/email").escapeHtml(referredName) + "</b> was reviewed and was not approved.</p><p>You can continue sharing your referral code with eligible new members. Duplicate, self-referred or otherwise ineligible signups do not qualify.</p>";
    const referredBody = approved
      ? "<p>Your PAXORA signup was linked to a referral code and has now been verified as a successful referral.</p>"
      : "<p>Your PAXORA signup referral was reviewed and was not approved. This does not affect your PAXORA account or access to services.</p>";
    const jobs = [];
    if (referrer.email) jobs.push(sendPaxoraEmailOnce(db, "referral:" + referralId + ":" + status + ":" + eventId + ":referrer", {
      to: referrer.email, subject: approved ? "PAXORA referral approved" : "PAXORA referral update",
      html: emailLayout(title, "<p>Hello " + require("../_lib/email").escapeHtml(referrerName) + ",</p>" + referrerBody + (code ? "<p><b>Referral code:</b> " + require("../_lib/email").escapeHtml(code) + "</p>" : ""))
    }));
    if (referredEmail) jobs.push(sendPaxoraEmailOnce(db, "referral:" + referralId + ":" + status + ":" + eventId + ":referred", {
      to: referredEmail, subject: "PAXORA referral status update",
      html: emailLayout("Your referral status has been updated", "<p>Hello " + require("../_lib/email").escapeHtml(referredName) + ",</p>" + referredBody)
    }));
    const results = await Promise.all(jobs);
    return res.status(200).json({ success: true, recipients: results.length, sent: results.filter(x => x.sent).length });
  } catch (error) {
    console.error("PAXORA referral notification:", error.message);
    return res.status(500).json({ error: "Could not send referral notifications." });
  }
};
