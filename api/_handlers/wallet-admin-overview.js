const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const ADMIN_UID = "SZm8BK66HDfcI9SsWyHfeLTyxvh2";
const PAGE_SIZE = 100;

function decodeCursor(value) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.id !== "string" || !Number.isFinite(parsed.millis)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function encodeCursor(millis, id) {
  return Buffer.from(JSON.stringify({ millis, id })).toString("base64url");
}

module.exports = async function (req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const authorization = String(req.headers.authorization || "");
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return res.status(401).json({ error: "Authentication required" });

    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(token);
    if (user.uid !== ADMIN_UID) return res.status(403).json({ error: "Master Admin access required" });

    const db = getFirestore();
    const walletCursor = String(req.query?.walletCursor || "").trim();
    const transactionCursor = decodeCursor(String(req.query?.transactionCursor || ""));
    if (walletCursor.includes("/") || walletCursor.length > 150) {
      return res.status(400).json({ error: "Invalid wallet page cursor." });
    }
    if (req.query?.transactionCursor && !transactionCursor) {
      return res.status(400).json({ error: "Invalid transaction page cursor." });
    }

    let walletQuery = db.collection("wallets")
      .orderBy(admin.firestore.FieldPath.documentId())
      .limit(PAGE_SIZE);
    if (walletCursor) walletQuery = walletQuery.startAfter(walletCursor);

    let ledgerQuery = db.collection("walletTransactions")
      .orderBy("createdAt", "desc")
      .orderBy(admin.firestore.FieldPath.documentId(), "desc")
      .limit(PAGE_SIZE);
    if (transactionCursor) {
      ledgerQuery = ledgerQuery.startAfter(
        admin.firestore.Timestamp.fromMillis(transactionCursor.millis),
        transactionCursor.id
      );
    }

    const [wallets, ledger] = await Promise.all([walletQuery.get(), ledgerQuery.get()]);
    const balances = wallets.docs.map(doc => ({
      uid: doc.id,
      balance: Number(doc.data().balance || 0),
      currency: doc.data().currency || "NGN",
      updatedAt: doc.data().updatedAt || null
    }));
    const transactions = ledger.docs.map(doc => {
      const data = doc.data() || {};
      return {
        id: doc.id,
        uid: data.uid || "",
        type: data.type || "",
        amount: Number(data.amount || 0),
        chargedAmount: Number(data.chargedAmount || 0),
        currency: data.currency || "NGN",
        status: data.status || "unknown",
        txRef: data.txRef || "",
        createdAt: data.createdAt || null
      };
    });

    const lastWallet = wallets.docs[wallets.docs.length - 1];
    const lastTransaction = ledger.docs[ledger.docs.length - 1];
    const lastCreatedAt = lastTransaction?.get("createdAt");
    return res.status(200).json({
      balances,
      transactions,
      nextWalletCursor: wallets.docs.length === PAGE_SIZE && lastWallet ? lastWallet.id : null,
      nextTransactionCursor: ledger.docs.length === PAGE_SIZE && lastTransaction && lastCreatedAt
        ? encodeCursor(lastCreatedAt.toMillis(), lastTransaction.id)
        : null
    });
  } catch (error) {
    console.error("Admin wallet overview:", error.message);
    return res.status(500).json({ error: "Could not load wallet records." });
  }
};
