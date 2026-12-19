const { getFirebaseAdmin, getFirestore } = require("../../api/_lib/firebase-admin");
const ADMIN_UID = "ZhH0ahUDdgTppa7l1aimdDO89nx1";
const { emailLayout, sendPaxoraEmailOnce } = require("../../api/_lib/email");
const send = (res, status, data) => res.status(status).json(data);
const iso = value => value && typeof value.toDate === "function" ? value.toDate().toISOString() : null;

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!["POST", "GET", "PATCH"].includes(req.method)) {
    res.setHeader("Allow", "POST, GET, PATCH");
    return send(res, 405, { error: "Method not allowed." });
  }

  try {
    const authz = String(req.headers.authorization || "");
    const token = authz.startsWith("Bearer ") ? authz.slice(7) : "";
    if (!token) return send(res, 401, { error: "Authentication required." });

    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(token);
    const db = getFirestore();

    if (req.method === "POST") {
      const body = req.body || {};
      const subject = String(body.subject || "").trim();
      const category = String(body.category || "General").trim();
      const message = String(body.message || "").trim();
      if (!subject || subject.length > 160 || !message || message.length > 5000 || category.length > 80) {
        return send(res, 400, { error: "Provide a subject and message (up to 5,000 characters)." });
      }
      const ref = await db.collection("supportTickets").add({
        subject, category, message, userId: user.uid,
        email: String(user.email || ""), status: "open",
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      try {
        const adminEmail = "Paxora@zohomail.com";
        const safeSubject = subject.replace(/[&<>"]/g, "");
        const safeCategory = category.replace(/[&<>"]/g, "");
        const safeMessage = message.replace(/[&<>"]/g, "").replace(/\n/g, "<br>");
        if (user.email) {
          await sendPaxoraEmailOnce(db, "support-ticket:" + ref.id + ":customer-created", {
            to: user.email,
            subject: "PAXORA support ticket received",
            html: emailLayout("We’ve received your support request",
              "<p>Your support ticket has been created successfully.</p><p><b>Reference:</b> " + ref.id +
              "</p><p><b>Subject:</b> " + safeSubject + "</p><p>Our team will review your request and respond through your PAXORA account.</p>")
          });
        }
        await sendPaxoraEmailOnce(db, "support-ticket:" + ref.id + ":admin-created", {
          to: adminEmail,
          subject: "New PAXORA support ticket — " + safeSubject,
          html: emailLayout("New support ticket",
            "<p><b>Ticket:</b> " + ref.id + "</p><p><b>Customer email:</b> " + String(user.email || "Unavailable").replace(/[&<>"]/g, "") +
            "</p><p><b>Category:</b> " + safeCategory + "</p><p><b>Subject:</b> " + safeSubject +
            "</p><p>" + safeMessage + "</p><p><a href='https://www.paxora.icu/admin.html'>Open PAXORA Admin</a></p>")
        });
      } catch (emailError) {
        console.error("PAXORA support ticket email:", emailError.message);
      }
      return send(res, 201, { ticketId: ref.id, message: "Support request submitted. Keep your ticket reference." });
    }

    if (user.uid !== ADMIN_UID) return send(res, 403, { error: "Master Admin access required." });

    const ticketsRef = db.collection("supportTickets");
    if (req.method === "GET") {
      const snapshot = await ticketsRef.get();
      const tickets = snapshot.docs.map(doc => {
        const item = doc.data() || {};
        return {
          id: doc.id,
          subject: String(item.subject || ""),
          category: String(item.category || "General"),
          message: String(item.message || ""),
          email: String(item.email || ""),
          userId: String(item.userId || ""),
          status: String(item.status || "open"),
          adminReply: String(item.adminReply || ""),
          createdAt: iso(item.createdAt),
          updatedAt: iso(item.updatedAt)
        };
      });
      tickets.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      return send(res, 200, { tickets: tickets.slice(0, 150) });
    }

    const body = req.body || {};
    const id = String(body.id || "").trim();
    const status = String(body.status || "").trim();
    const reply = body.adminReply === undefined ? undefined : String(body.adminReply).trim();
    if (!id) return send(res, 400, { error: "Ticket ID is required." });
    if (status && !["open", "in_progress", "resolved", "closed"].includes(status)) {
      return send(res, 400, { error: "Invalid support ticket status." });
    }
    if (reply !== undefined && reply.length > 3000) return send(res, 400, { error: "Reply must be 3,000 characters or fewer." });
    if (!status && reply === undefined) return send(res, 400, { error: "Provide a status or admin reply." });

    const ticketRef = ticketsRef.doc(id);
    const existingTicket = await ticketRef.get();
    if (!existingTicket.exists) return send(res, 404, { error: "Support ticket not found." });
    const previous = existingTicket.data() || {};
    const updates = { updatedAt: admin.firestore.FieldValue.serverTimestamp(), updatedBy: user.uid };
    if (status) updates.status = status;
    if (reply !== undefined) updates.adminReply = reply;
    await ticketRef.update(updates);

    try {
      const customerEmail = String(previous.email || "").trim();
      if (customerEmail && reply !== undefined && reply && reply !== String(previous.adminReply || "")) {
        const safeReply = reply.replace(/[&<>"]/g, "").replace(/\n/g, "<br>");
        await sendPaxoraEmailOnce(db, "support-ticket:" + id + ":reply:" + require("crypto").createHash("sha256").update(reply).digest("hex"), {
          to: customerEmail,
          subject: "PAXORA support has replied to your ticket",
          html: emailLayout("A reply has been added to your support ticket",
            "<p><b>Ticket reference:</b> " + id + "</p><p><b>Subject:</b> " +
            String(previous.subject || "").replace(/[&<>"]/g, "") + "</p><p>" + safeReply +
            "</p><p>Sign in to your PAXORA account if you need further assistance.</p>")
        });
      }
      if (customerEmail && status && status !== String(previous.status || "open")) {
        await sendPaxoraEmailOnce(db, "support-ticket:" + id + ":status:" + status + ":" + Date.now(), {
          to: customerEmail,
          subject: "Your PAXORA support ticket was updated",
          html: emailLayout("Your support ticket status has changed",
            "<p>Your ticket <b>" + id + "</b> is now <b>" + status.replace(/_/g, " ") + "</b>.</p>" +
            "<p>Thank you for contacting PAXORA Support.</p>")
        });
      }
    } catch (emailError) {
      console.error("PAXORA support update email:", emailError.message);
    }
    return send(res, 200, { message: "Support ticket updated." });
  } catch (error) {
    console.error("Support ticket API:", error.message);
    return send(res, 500, { error: "Could not process the support request." });
  }
};