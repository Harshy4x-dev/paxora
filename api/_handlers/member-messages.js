const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

const send = (res, status, data) => res.status(status).json(data);
const clean = value => String(value || "").trim();
const safeTime = value => value && typeof value.toDate === "function" ? value.toDate().toISOString() : null;

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return send(res, 405, { error: "Method not allowed." });
  }

  try {
    const header = String(req.headers.authorization || "");
    if (!header.startsWith("Bearer ")) return send(res, 401, { error: "Sign in to use PAXORA messages." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(header.slice(7));
    if (!user.email_verified) return send(res, 403, { error: "Verify your PAXORA email before messaging." });

    const db = getFirestore();
    const conversations = db.collection("memberConversations");
    const uid = user.uid;

    if (req.method === "GET") {
      const conversationId = clean(req.query?.conversationId);
      if (conversationId) {
        const ref = conversations.doc(conversationId);
        const snap = await ref.get();
        if (!snap.exists) return send(res, 404, { error: "Conversation not found." });
        const data = snap.data();
        if (!Array.isArray(data.memberUids) || !data.memberUids.includes(uid)) return send(res, 403, { error: "You do not have access to this conversation." });
        const messagesSnap = await ref.collection("messages").orderBy("createdAt", "desc").limit(60).get();
        const messages = messagesSnap.docs.map(doc => {
          const item = doc.data();
          return { id: doc.id, senderUid: item.senderUid, text: item.text, createdAt: safeTime(item.createdAt) };
        }).reverse();
        return send(res, 200, { conversation: { id: snap.id, memberUids: data.memberUids, memberProfiles: data.memberProfiles || {}, lastMessage: data.lastMessage || "", updatedAt: safeTime(data.updatedAt) }, messages });
      }

      const snap = await conversations.where("memberUids", "array-contains", uid).limit(100).get();
      const items = snap.docs.map(doc => {
        const item = doc.data();
        const otherUid = (item.memberUids || []).find(id => id !== uid) || "";
        const other = item.memberProfiles && item.memberProfiles[otherUid] || {};
        return { id: doc.id, otherUid, otherName: other.name || "PAXORA Member", otherPhoto: other.photoURL || "", lastMessage: item.lastMessage || "", updatedAt: safeTime(item.updatedAt) };
      }).sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
      return send(res, 200, { conversations: items });
    }

    const body = req.body || {};
    const action = clean(body.action);

    if (action === "lookup") {
      const email = clean(body.email).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return send(res, 400, { error: "Enter a valid member email address." });
      let target;
      try { target = await admin.auth().getUserByEmail(email); }
      catch (error) { if (error.code === "auth/user-not-found") return send(res, 404, { error: "No PAXORA member was found with that email." }); throw error; }
      if (target.uid === uid) return send(res, 400, { error: "You cannot start a chat with yourself." });
      if (!target.emailVerified) return send(res, 404, { error: "That account is not yet eligible for member messaging." });
      return send(res, 200, { member: { uid: target.uid, name: target.displayName || "PAXORA Member", photoURL: target.photoURL || "" } });
    }

    if (action === "start") {
      const targetUid = clean(body.targetUid);
      if (!targetUid || targetUid === uid) return send(res, 400, { error: "Choose another PAXORA member." });
      const target = await admin.auth().getUser(targetUid);
      if (!target.emailVerified) return send(res, 403, { error: "That member has not verified their email." });
      const memberUids = [uid, targetUid].sort();
      const conversationId = memberUids.join("_");
      const ref = conversations.doc(conversationId);
      const snap = await ref.get();
      if (!snap.exists) {
        const profiles = {};
        profiles[uid] = { name: user.name || user.email || "PAXORA Member", photoURL: user.picture || "" };
        profiles[targetUid] = { name: target.displayName || "PAXORA Member", photoURL: target.photoURL || "" };
        await ref.create({ memberUids, memberProfiles: profiles, lastMessage: "", createdAt: admin.firestore.FieldValue.serverTimestamp(), updatedAt: admin.firestore.FieldValue.serverTimestamp() });
      } else if (!Array.isArray(snap.data().memberUids) || !snap.data().memberUids.includes(uid)) {
        return send(res, 403, { error: "Conversation access denied." });
      }
      return send(res, 200, { success: true, conversationId });
    }

    if (action === "send") {
      const conversationId = clean(body.conversationId);
      const text = clean(body.text);
      if (!conversationId || !text || text.length > 2000) return send(res, 400, { error: "Write a message of up to 2,000 characters." });
      const ref = conversations.doc(conversationId);
      const messageRef = ref.collection("messages").doc();
      await db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw Object.assign(new Error("Conversation not found."), { statusCode: 404 });
        const data = snap.data();
        if (!Array.isArray(data.memberUids) || !data.memberUids.includes(uid)) throw Object.assign(new Error("You do not have access to this conversation."), { statusCode: 403 });
        tx.create(messageRef, { senderUid: uid, text, createdAt: admin.firestore.FieldValue.serverTimestamp() });
        tx.update(ref, { lastMessage: text.slice(0, 160), updatedAt: admin.firestore.FieldValue.serverTimestamp() });
      });
      return send(res, 200, { success: true, messageId: messageRef.id });
    }

    return send(res, 400, { error: "Unknown messaging action." });
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 500) console.error("PAXORA member messages:", error.message);
    return send(res, status, { error: status === 500 ? "Messaging is temporarily unavailable." : error.message });
  }
};
