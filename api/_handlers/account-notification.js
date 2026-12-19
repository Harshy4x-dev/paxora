const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const { ADMIN_EMAIL, emailLayout, escapeHtml, sendPaxoraEmailOnce } = require("../_lib/email");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const authHeader = String(req.headers.authorization || "");
    if (!authHeader.startsWith("Bearer ")) return res.status(401).json({ error: "Authentication required." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(authHeader.slice(7));
    if (!user.uid || !user.email || user.email_verified) {
      return res.status(400).json({ error: "A valid, unverified email account is required." });
    }

    const isResend = !!(req.body && req.body.resend);
    const actionCodeSettings = {
      url: "https://paxora.icu/auth.html?verified=1",
      handleCodeInApp: false
    };
    const verificationLink = await admin.auth().generateEmailVerificationLink(user.email, actionCodeSettings);
    const displayName = String(user.name || "").slice(0, 100);
    const button = '<div style="margin:28px 0;text-align:center"><a href="' + escapeHtml(verificationLink) + '" style="display:inline-block;padding:15px 28px;border-radius:12px;background:linear-gradient(135deg,#67e2cf,#43c9b5);color:#07151e;text-decoration:none;font-weight:800">Verify My Email</a></div>';
    const customerMessage = {
      to: user.email,
      subject: isResend ? "Your PAXORA email verification link" : "Welcome to PAXORA — verify your email",
      html: emailLayout(
        isResend ? "Verify your PAXORA email" : "Welcome to PAXORA" + (displayName ? ", " + escapeHtml(displayName) : ""),
        "<p>" + (isResend ? "Here is your new email verification link." : "Your PAXORA account has been created successfully. One quick step remains: verify your email address.") + "</p>" +
        button +
        "<p>Once your email is verified, you can access your PAXORA account, Business Portal, wallet, Academy and Store.</p>" +
        "<p style='font-size:12px;color:#64727d'>If the button does not work, copy and paste this link into your browser:<br><a href='" + escapeHtml(verificationLink) + "'>" + escapeHtml(verificationLink) + "</a></p>" +
        "<p style='font-size:12px;color:#64727d'>If you did not create this account, you can ignore this email.</p>"
      )
    };

    const db = getFirestore();
    const eventKey = isResend
      ? "account-verification-resend:" + user.uid + ":" + Math.floor(Date.now() / 60000)
      : "account-welcome:" + user.uid;
    const customerResult = await sendPaxoraEmailOnce(db, eventKey, customerMessage);

    let adminResult = { sent: false, reason: "resend_skipped" };
    if (!isResend) {
      adminResult = await sendPaxoraEmailOnce(db, "account-created-admin:" + user.uid, {
        to: ADMIN_EMAIL,
        subject: "New PAXORA account created",
        html: emailLayout("A new PAXORA member joined",
          "<p><b>Name:</b> " + escapeHtml(displayName) + "</p>" +
          "<p><b>Email:</b> " + escapeHtml(user.email) + "</p>" +
          "<p><b>Firebase UID:</b> " + escapeHtml(user.uid) + "</p>")
      });
    }
    if (!customerResult.sent && customerResult.reason !== "already_sent") {
      return res.status(429).json({ error: "A verification email is already being prepared. Please wait a moment and try again." });
    }
    return res.status(200).json({ success: true, customerEmail: customerResult.sent ? "sent" : customerResult.reason, adminEmail: adminResult.sent || adminResult.reason });
  } catch (error) {
    console.error("PAXORA account verification email:", error.message);
    return res.status(500).json({ error: "The PAXORA verification email could not be sent. Please try again." });
  }
};
