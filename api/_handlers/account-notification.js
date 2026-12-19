const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const { ADMIN_EMAIL, emailLayout, sendPaxoraEmailOnce } = require("../_lib/email");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const authHeader = String(req.headers.authorization || "");
    if (!authHeader.startsWith("Bearer ")) return res.status(401).json({ error: "Authentication required." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(authHeader.slice(7));
    if (!user.uid || !user.email) return res.status(401).json({ error: "Account identity could not be verified." });

    const db = getFirestore();
    const displayName = String(user.name || "").slice(0, 100);
    const customerResult = await sendPaxoraEmailOnce(db, "account-welcome:" + user.uid, {
      to: user.email,
      subject: "Welcome to PAXORA — verify your email",
      html: emailLayout("Welcome to PAXORA" + (displayName ? ", " + displayName : ""),
        "<p>Your PAXORA account has been created successfully.</p>" +
        "<p>To activate your account, open the separate verification email from Firebase and tap its verification link.</p>" +
        "<p>Once your email is verified, you can access your PAXORA account, Business Portal, wallet, Academy and Store.</p>")
    });
    const adminResult = await sendPaxoraEmailOnce(db, "account-created-admin:" + user.uid, {
      to: ADMIN_EMAIL,
      subject: "New PAXORA account created",
      html: emailLayout("A new PAXORA member joined",
        "<p><b>Name:</b> " + displayName.replace(/[&<>"]/g, "") + "</p>" +
        "<p><b>Email:</b> " + String(user.email).replace(/[&<>"]/g, "") + "</p>" +
        "<p><b>Firebase UID:</b> " + user.uid + "</p>")
    });
    return res.status(200).json({ success: true, customerEmail: customerResult.sent || customerResult.reason, adminEmail: adminResult.sent || adminResult.reason });
  } catch (error) {
    console.error("PAXORA account notification:", error.message);
    return res.status(500).json({ error: "Account created, but the welcome email could not be sent." });
  }
};
