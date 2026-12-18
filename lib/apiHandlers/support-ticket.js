const { getFirebaseAdmin, getFirestore } = require("../../api/_lib/firebase-admin");
const ADMIN_UID = "ZhH0ahUDdgTppa7l1aimdDO89nx1";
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

    const updates = { updatedAt: admin.firestore.FieldValue.serverTimestamp(), updatedBy: user.uid };
    if (status) updates.status = status;
    if (reply !== undefined) updates.adminReply = reply;
    await ticketsRef.doc(id).update(updates);
    return send(res, 200, { message: "Support ticket updated." });
  } catch (error) {
    console.error("Support ticket API:", error.message);
    return send(res, 500, { error: "Could not process the support request." });
  }
};