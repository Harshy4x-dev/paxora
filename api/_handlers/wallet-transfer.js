const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const authHeader = String(req.headers.authorization || "");
    if (!authHeader.startsWith("Bearer ")) return res.status(401).json({ error: "Sign in to your PAXORA account." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(authHeader.slice(7));
    if (!user.email_verified || !user.email) return res.status(403).json({ error: "Verify your email first." });
    const body = req.body || {};
    const action = String(body.action || "send");
    const recipientUid = String(body.recipientUid || "").trim();
    if (!recipientUid || recipientUid.length > 128 || recipientUid.includes("/")) return res.status(400).json({ error: "Enter a valid Wallet ID." });
    if (action === "lookup") {
      if (recipientUid === user.uid) return res.status(400).json({ error: "You cannot send money to yourself." });
      const recipient = await admin.auth().getUser(recipientUid).catch(() => null);
      if (!recipient || recipient.disabled || !recipient.emailVerified) return res.status(404).json({ error: "No verified PAXORA account was found for that Wallet ID." });
      return res.status(200).json({ success: true, recipient: { uid: recipient.uid, displayName: recipient.displayName || "PAXORA Member" } });
    }
    if (action !== "send") return res.status(400).json({ error: "Invalid transfer action." });
    if (recipientUid === user.uid) return res.status(400).json({ error: "You cannot send money to yourself." });
    const amount = Number(body.amount);
    const requestId = String(body.requestId || "").trim();
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10000000 || !/^[a-zA-Z0-9-]{16,80}$/.test(requestId)) {
      return res.status(400).json({ error: "Enter a valid amount and transfer reference." });
    }
    const recipient = await admin.auth().getUser(recipientUid).catch(() => null);
    if (!recipient || recipient.disabled || !recipient.emailVerified) return res.status(404).json({ error: "Recipient account is not eligible to receive transfers." });
    const db = getFirestore();
    const senderRef = db.collection("wallets").doc(user.uid);
    const receiverRef = db.collection("wallets").doc(recipientUid);
    const outRef = db.collection("walletTransactions").doc("TRANSFER-" + requestId + "-OUT");
    const inRef = db.collection("walletTransactions").doc("TRANSFER-" + requestId + "-IN");
    const result = await db.runTransaction(async tx => {
      const priorOut = await tx.get(outRef);
      const priorIn = await tx.get(inRef);
      const senderSnap = await tx.get(senderRef);
      if (priorOut.exists && priorIn.exists) {
        if (priorOut.data().uid !== user.uid || priorOut.data().recipientUid !== recipientUid) throw new Error("Transfer reference already used.");
        return { alreadyProcessed: true, balance: Number(senderSnap.exists ? senderSnap.data().balance || 0 : 0) };
      }
      if (priorOut.exists || priorIn.exists) throw new Error("Transfer could not be verified. Contact support.");
      const receiverSnap = await tx.get(receiverRef);
      const senderBefore = Number(senderSnap.exists ? senderSnap.data().balance || 0 : 0);
      const receiverBefore = Number(receiverSnap.exists ? receiverSnap.data().balance || 0 : 0);
      if (!Number.isFinite(senderBefore) || senderBefore < 0 || !Number.isFinite(receiverBefore) || receiverBefore < 0) throw new Error("Wallet balance needs attention. Contact support.");
      if (senderBefore < amount) throw new Error("Insufficient wallet balance.");
      const senderAfter = Math.round((senderBefore - amount) * 100) / 100;
      const receiverAfter = Math.round((receiverBefore + amount) * 100) / 100;
      const now = admin.firestore.FieldValue.serverTimestamp();
      tx.set(senderRef, { uid: user.uid, currency: "NGN", balance: senderAfter, updatedAt: now }, { merge: true });
      tx.set(receiverRef, { uid: recipientUid, currency: "NGN", balance: receiverAfter, updatedAt: now }, { merge: true });
      tx.create(outRef, { uid: user.uid, type: "transfer_sent", recipientUid, recipientName: recipient.displayName || "PAXORA Member", transferId: requestId, amount, currency: "NGN", status: "successful", source: "paxora_wallet_transfer", balanceBefore: senderBefore, balanceAfter: senderAfter, createdAt: now });
      tx.create(inRef, { uid: recipientUid, senderUid: user.uid, senderName: user.name || "PAXORA Member", transferId: requestId, amount, currency: "NGN", type: "transfer_received", status: "successful", source: "paxora_wallet_transfer", balanceBefore: receiverBefore, balanceAfter: receiverAfter, createdAt: now });
      return { alreadyProcessed: false, balance: senderAfter };
    });
    return res.status(200).json({ success: true, ...result, message: result.alreadyProcessed ? "Transfer was already processed." : "Transfer sent successfully." });
  } catch (error) {
    const msg = String(error.message || "");
    const client = /insufficient|invalid|already used|yourself|not found|not eligible|needs attention/i.test(msg);
    console.error("PAXORA wallet transfer:", msg);
    return res.status(client ? 400 : 500).json({ error: client ? msg : "Transfer failed. Please try again." });
  }
};