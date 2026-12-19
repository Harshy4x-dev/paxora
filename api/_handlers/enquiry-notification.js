const { getFirestore } = require("../_lib/firebase-admin");

const ADMIN_EMAIL = "Paxora@zohomail.com";

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  if (!process.env.RESEND_API_KEY) return res.status(503).json({ error: "Email notifications are not configured yet." });

  try {
    const enquiryId = String(req.body?.enquiryId || "").trim();
    if (!enquiryId || enquiryId.length > 128) return res.status(400).json({ error: "A valid enquiry ID is required." });

    const db = getFirestore();
    const snap = await db.collection("projectEnquiries").doc(enquiryId).get();
    if (!snap.exists) return res.status(404).json({ error: "Enquiry not found." });
    const item = snap.data() || {};

    const name = String(item.customerName || "Customer").slice(0, 100);
    const email = String(item.customerEmail || "").trim();
    const whatsapp = String(item.customerWhatsApp || "").trim();
    const service = String(item.service || "Not specified").slice(0, 160);
    const details = String(item.details || "").slice(0, 5000);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "The enquiry email address is invalid." });
    }

    const from = process.env.PAXORA_EMAIL_FROM || "PAXORA <onboarding@resend.dev>";
    const apiKey = process.env.RESEND_API_KEY;
    const headers = { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" };

    const adminHtml = "<h2>New PAXORA enquiry</h2><p><b>Customer:</b> " + escapeHtml(name) +
      "</p><p><b>Email:</b> " + escapeHtml(email) + "</p><p><b>WhatsApp:</b> " + escapeHtml(whatsapp) +
      "</p><p><b>Service:</b> " + escapeHtml(service) + "</p><p><b>Budget:</b> " +
      escapeHtml(item.budget || "Not specified") + "</p><p><b>Timeline:</b> " +
      escapeHtml(item.timeline || "Not specified") + "</p><p><b>Details:</b><br>" +
      escapeHtml(details).replace(/\n/g, "<br>") + "</p><p><a href=\"https://www.paxora.icu/admin.html\">Open PAXORA Admin</a></p>";

    const messages = [
      {
        from, to: [ADMIN_EMAIL], subject: "New PAXORA enquiry — " + name,
        html: adminHtml, reply_to: email,
        headers: { "X-Entity-Ref-ID": "paxora-enquiry-admin-" + enquiryId }
      },
      {
        from, to: [email], subject: "We’ve received your PAXORA enquiry",
        html: "<div style=\"font-family:Arial,sans-serif;line-height:1.7;color:#17212b\"><h2 style=\"color:#168f91\">Thank you for contacting PAXORA, " +
          escapeHtml(name) + ".</h2><p>Your enquiry has been received successfully. Our team will review your project details and get back to you.</p><p><b>Service:</b> " +
          escapeHtml(service) + "</p><p>We appreciate your interest in PAXORA.</p><p><b>We Create. We Innovate. We Elevate.</b></p><p>— PAXORA Team</p></div>",
        headers: { "X-Entity-Ref-ID": "paxora-enquiry-customer-" + enquiryId }
      }
    ];

    const results = await Promise.all(messages.map(async (message) => {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST", headers, body: JSON.stringify(message)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.message || "Resend rejected an email request.");
      return payload.id;
    }));

    await snap.ref.set({
      emailNotifications: { sent: true, sentAt: new Date(), resendIds: results }
    }, { merge: true });

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("PAXORA enquiry email error:", error.message);
    return res.status(500).json({ error: "The enquiry was saved, but email notifications could not be sent." });
  }
};
