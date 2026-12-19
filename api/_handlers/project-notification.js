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
    const user = await admin.auth().verifyIdToken(authHeader.slice(7));
    if (user.uid !== ADMIN_UID) return res.status(403).json({ error: "Master Admin access required." });

    const projectId = String(req.body?.projectId || "").trim();
    const type = String(req.body?.type || "");
    const eventId = String(req.body?.eventId || "").trim();
    if (!projectId || projectId.includes("/") || projectId.length > 150 ||
        !["status", "delivery"].includes(type) || !/^[a-zA-Z0-9-]{16,80}$/.test(eventId)) {
      return res.status(400).json({ error: "Invalid project notification request." });
    }

    const db = getFirestore();
    const projectSnap = await db.collection("projects").doc(projectId).get();
    if (!projectSnap.exists) return res.status(404).json({ error: "Project not found." });
    const project = projectSnap.data() || {};
    if (!project.customerUid) return res.status(400).json({ error: "This project has no linked customer account." });
    const customer = await admin.auth().getUser(project.customerUid);
    if (!customer.email) return res.status(400).json({ error: "Customer email address is unavailable." });

    const reference = String(project.projectReference || projectId).replace(/[&<>"]/g, "");
    const service = String(project.service || "PAXORA project").replace(/[&<>"]/g, "");
    let subject, title, body;

    if (type === "status") {
      const status = String(project.status || "updated").replace(/_/g, " ").replace(/[&<>"]/g, "");
      subject = "PAXORA project update — " + reference;
      title = "Your project status has changed";
      body = "<p>There is a new update to your PAXORA project.</p><p><b>Project:</b> " + reference +
        "</p><p><b>Service:</b> " + service + "</p><p><b>Current status:</b> " + status + "</p>" +
        "<p>Sign in to your PAXORA Business Portal to view your project.</p>";
    } else {
      const link = String(project.deliveryLink || "").trim();
      const note = String(project.deliveryNote || "").slice(0, 3000).replace(/[&<>"]/g, "").replace(/\n/g, "<br>");
      subject = "PAXORA project deliverables updated — " + reference;
      title = "Your project has a new delivery update";
      body = "<p>There is a new update to your PAXORA project.</p><p><b>Project:</b> " + reference +
        "</p><p><b>Service:</b> " + service + "</p>" +
        (note ? "<p><b>Message from PAXORA:</b><br>" + note + "</p>" : "") +
        (link && /^https:\/\//i.test(link) ? "<p><a href=\"" + link.replace(/"/g, "%22") +
          "\" style=\"display:inline-block;padding:12px 18px;background:#168f91;color:#ffffff;text-decoration:none;border-radius:8px\">View deliverables</a></p>" : "") +
        "<p>Sign in to your PAXORA Business Portal if you need further assistance.</p>";
    }

    const result = await sendPaxoraEmailOnce(db, "project:" + projectId + ":" + type + ":" + eventId, {
      to: customer.email,
      subject,
      html: emailLayout(title, body)
    });
    return res.status(200).json({ success: true, sent: result.sent, reason: result.reason || null });
  } catch (error) {
    console.error("PAXORA project notification:", error.message);
    return res.status(500).json({ error: "Could not send the project notification." });
  }
};
