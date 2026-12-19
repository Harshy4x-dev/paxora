const crypto = require("crypto");

const ADMIN_EMAIL = "Paxora@zohomail.com";

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

function emailLayout(title, body) {
  return '<div style="margin:0;padding:32px 16px;background:#f3f6f8;font-family:Arial,sans-serif;color:#17212b">' +
    '<div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden">' +
    '<div style="padding:24px 28px;background:#08121e;color:#ffffff"><div style="font-size:22px;font-weight:700;letter-spacing:2px;color:#53d6c2">PAXORA</div>' +
    '<div style="font-size:12px;color:#c7d4dc;margin-top:5px">We Create. We Innovate. We Elevate.</div></div>' +
    '<div style="padding:28px;line-height:1.7"><h2 style="margin:0 0 16px;color:#168f91">' + escapeHtml(title) + '</h2>' + body + '</div>' +
    '<div style="padding:18px 28px;background:#f7f9fa;color:#64727d;font-size:12px">PAXORA Digital · <a href="https://www.paxora.icu" style="color:#168f91">paxora.icu</a></div>' +
    '</div></div>';
}

async function sendPaxoraEmail({ to, subject, html, text, replyTo, headers }) {
  if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is not configured.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.PAXORA_EMAIL_FROM || "PAXORA <support@paxora.icu>",
      to: Array.isArray(to) ? to : [to],
      subject: String(subject || "PAXORA notification").slice(0, 180),
      html,
      ...(text ? { text } : {}),
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(headers ? { headers } : {})
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || "Resend could not send the email.");
  return payload.id || null;
}

async function sendPaxoraEmailOnce(db, eventKey, message) {
  if (!db || !eventKey) throw new Error("Email event details are required.");
  const digest = crypto.createHash("sha256").update(String(eventKey)).digest("hex");
  const eventRef = db.collection("emailNotificationEvents").doc(digest);
  const now = Date.now();
  const claim = await db.runTransaction(async tx => {
    const snap = await tx.get(eventRef);
    const prior = snap.exists ? snap.data() : {};
    if (prior.status === "sent") return { send: false, reason: "already_sent" };
    const updatedAt = prior.updatedAt && typeof prior.updatedAt.toMillis === "function" ? prior.updatedAt.toMillis() : 0;
    if (prior.status === "sending" && now - updatedAt < 5 * 60 * 1000) return { send: false, reason: "in_progress" };
    tx.set(eventRef, {
      eventKey: String(eventKey).slice(0, 240),
      status: "sending",
      updatedAt: new Date(now),
      attempts: Number(prior.attempts || 0) + 1
    }, { merge: true });
    return { send: true };
  });
  if (!claim.send) return { sent: false, reason: claim.reason };
  try {
    const resendId = await sendPaxoraEmail(message);
    await eventRef.set({ status: "sent", resendId, sentAt: new Date(), updatedAt: new Date(), lastError: null }, { merge: true });
    return { sent: true, resendId };
  } catch (error) {
    await eventRef.set({ status: "failed", lastError: String(error.message || "Email failed").slice(0, 500), updatedAt: new Date() }, { merge: true });
    throw error;
  }
}

module.exports = { ADMIN_EMAIL, escapeHtml, emailLayout, sendPaxoraEmail, sendPaxoraEmailOnce };
