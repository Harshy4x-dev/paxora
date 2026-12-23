const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

const MOODS = new Set(["Focused", "Creating", "Happy", "Chilling", "Busy", "Learning", "Gaming", "Offline"]);
const send = (res, status, data) => res.status(status).json(data);

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return send(res, 405, { error: "Method not allowed." });
  }

  try {
    const header = String(req.headers.authorization || "");
    if (!header.startsWith("Bearer ")) return send(res, 401, { error: "Sign in to access your member profile." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(header.slice(7));
    if (!user.email_verified) return send(res, 403, { error: "Verify your PAXORA email first." });

    const ref = getFirestore().collection("memberProfiles").doc(user.uid);
    if (req.method === "GET") {
      const snap = await ref.get();
      const data = snap.exists ? snap.data() : {};
      return send(res, 200, {
        profile: {
          bio: typeof data.bio === "string" ? data.bio : "",
          mood: MOODS.has(data.mood) ? data.mood : "Focused",
          status: typeof data.status === "string" ? data.status : "",
          updatedAt: data.updatedAt && typeof data.updatedAt.toDate === "function" ? data.updatedAt.toDate().toISOString() : null
        }
      });
    }

    const body = req.body || {};
    const update = { updatedAt: admin.firestore.FieldValue.serverTimestamp() };
    if (Object.prototype.hasOwnProperty.call(body, "bio")) {
      if (typeof body.bio !== "string" || body.bio.length > 180) return send(res, 400, { error: "Bio must be 180 characters or fewer." });
      update.bio = body.bio.trim();
    }
    if (Object.prototype.hasOwnProperty.call(body, "mood")) {
      if (!MOODS.has(body.mood)) return send(res, 400, { error: "Choose a valid mood." });
      update.mood = body.mood;
    }
    if (Object.prototype.hasOwnProperty.call(body, "status")) {
      if (typeof body.status !== "string" || body.status.length > 80) return send(res, 400, { error: "Status must be 80 characters or fewer." });
      update.status = body.status.trim();
    }
    if (Object.keys(update).length === 1) return send(res, 400, { error: "No profile changes were supplied." });

    await ref.set(update, { merge: true });
    return send(res, 200, { success: true });
  } catch (error) {
    console.error("PAXORA member profile:", error.message);
    return send(res, 500, { error: "Your member profile is temporarily unavailable." });
  }
};
