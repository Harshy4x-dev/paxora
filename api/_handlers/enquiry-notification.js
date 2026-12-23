const { getFirestore } = require("../_lib/firebase-admin");
const { ADMIN_EMAIL, escapeHtml, emailLayout, sendPaxoraEmailOnce } = require("../_lib/email");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const enquiryId = String(req.body?.enquiryId || "").trim();
    if (!enquiryId || enquiryId.length > 128 || enquiryId.includes("/")) {
      return res.status(400).json({ error: "A valid enquiry ID is required." });
    }
    const db = getFirestore();
    const snap = await db.collection("projectEnquiries").doc(enquiryId).get();
    if (!snap.exists) return res.status(404).json({ error: "Enquiry not found." });
    const item = snap.data() || {};
    const name = String(item.customerName || "Customer").slice(0, 100);
    const email = String(item.customerEmail || "").trim();
    const whatsapp = String(item.customerWhatsApp || "").trim();
    const service = String(item.service || "Not specified").slice(0, 160);
    const country = String(item.customerCountry || "").slice(0, 100);
    const company = String(item.customerCompany || "").slice(0, 120);
    const budgetCurrency = String(item.budgetCurrency || "").slice(0, 12);
    const details = String(item.details || "").slice(0, 5000);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "The enquiry email address is invalid." });
    }

    const adminBody = '<p><b>Customer:</b> ' + escapeHtml(name) + '</p>' +
      '<p><b>Email:</b> ' + escapeHtml(email) + '</p><p><b>WhatsApp:</b> ' + escapeHtml(whatsapp) + '</p>' +
      '<p><b>Company:</b> ' + escapeHtml(company || "Not provided") + '</p>' +
      '<p><b>Country / region:</b> ' + escapeHtml(country || "Not provided") + '</p>' +
      '<p><b>Service:</b> ' + escapeHtml(service) + '</p>' +
      '<p><b>Budget:</b> ' + escapeHtml(item.budget || "Not specified") + (budgetCurrency ? ' ' + escapeHtml(budgetCurrency) : '') + '</p>' +
      '<p><b>Timeline:</b> ' + escapeHtml(item.timeline || "Not specified") + '</p>' +
      '<p><b>Details:</b><br>' + escapeHtml(details).replace(/\n/g, "<br>") + '</p>' +
      '<p><a href="https://www.paxora.icu/admin.html" style="color:#168f91">Open PAXORA Admin</a></p>';

    const adminResult = await sendPaxoraEmailOnce(db, "enquiry:" + enquiryId + ":admin", {
      to: ADMIN_EMAIL,
      subject: "New PAXORA enquiry — " + name,
      html: emailLayout("New project enquiry", adminBody),
      replyTo: email
    });
    const customerResult = await sendPaxoraEmailOnce(db, "enquiry:" + enquiryId + ":customer", {
      to: email,
      subject: "We’ve received your PAXORA enquiry",
      html: emailLayout("Thank you for contacting PAXORA, " + name,
        '<p>Your enquiry has been received successfully. Our team will review your project details and get back to you.</p>' +
        '<p><b>Service:</b> ' + escapeHtml(service) + '</p><p>We appreciate your interest in PAXORA.</p>')
    });

    await snap.ref.set({
      emailNotifications: {
        sent: adminResult.sent || customerResult.sent || item.emailNotifications?.sent === true,
        checkedAt: new Date(),
        adminStatus: adminResult.sent ? "sent" : adminResult.reason || "sent",
        customerStatus: customerResult.sent ? "sent" : customerResult.reason || "sent"
      }
    }, { merge: true });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("PAXORA enquiry email error:", error.message);
    return res.status(500).json({ error: "The enquiry was saved, but email notifications could not be sent." });
  }
};
