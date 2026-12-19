const crypto = require("crypto");
const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const ADMIN_UID = "ZhH0ahUDdgTppa7l1aimdDO89nx1";
const REWARD_NGN = 1000;
const MIN_PAYMENT_NGN = 10000;

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const header = String(req.headers.authorization || "");
    if (!header.startsWith("Bearer ")) return res.status(401).json({ error: "Authentication required." });
    const admin = getFirebaseAdmin();
    const token = await admin.auth().verifyIdToken(header.slice(7));
    if (token.uid !== ADMIN_UID) return res.status(403).json({ error: "Master Admin access required." });

    const referralId = String(req.body?.referralId || "").trim();
    const paidAmount = Number(req.body?.paidAmount);
    const paymentReference = String(req.body?.paymentReference || "").trim().slice(0, 120);
    if (!referralId || referralId.includes("/") || referralId.length > 150 ||
        !Number.isSafeInteger(paidAmount) || paidAmount < MIN_PAYMENT_NGN || !paymentReference) {
      return res.status(400).json({ error: "Provide a qualifying cleared payment amount (minimum ₦10,000) and payment reference." });
    }

    const db = getFirestore();
    const referralRef = db.collection("referralAttributions").doc(referralId);
    const referralSnap = await referralRef.get();
    if (!referralSnap.exists) return res.status(404).json({ error: "Referral record not found." });
    const referral = referralSnap.data() || {};
    if (referral.status === "rejected") return res.status(409).json({ error: "Rejected referrals cannot earn rewards." });
    if (referral.rewardStatus === "approved") return res.status(409).json({ error: "This referral reward has already been credited." });
    if (referral.status !== "pending") return res.status(409).json({ error: "This referral is not awaiting payment verification." });

    const referrerUid = String(referral.referrerUid || "").trim();
    const referredUid = String(referral.referredUid || referral.userUid || "").trim();
    if (!referrerUid || !referredUid || referrerUid === referredUid) return res.status(400).json({ error: "Referral account attribution is invalid." });

    const walletRef = db.collection("wallets").doc(referrerUid);
    const ledgerRef = db.collection("walletTransactions").doc("REFERRAL-" + referralId);
    const paymentReferenceRef = db.collection("referralRewardPaymentReferences").doc(crypto.createHash("sha256").update(paymentReference.toUpperCase()).digest("hex"));
    const now = admin.firestore.FieldValue.serverTimestamp();
    const result = await db.runTransaction(async tx => {
      const [currentReferral, walletSnap, ledgerSnap, paymentReferenceSnap] = await Promise.all([tx.get(referralRef), tx.get(walletRef), tx.get(ledgerRef), tx.get(paymentReferenceRef)]);
      if (!currentReferral.exists) throw new Error("Referral record not found.");
      const current = currentReferral.data() || {};
      if (current.status !== "pending" || current.rewardStatus === "approved" || ledgerSnap.exists) throw new Error("Referral reward has already been processed or is no longer pending.");
      if (paymentReferenceSnap.exists) throw new Error("This payment reference has already been used for a referral reward.");
      if (current.referrerUid !== referrerUid || (current.referredUid || current.userUid) !== referredUid) throw new Error("Referral attribution changed. Refresh and retry.");
      const before = Number(walletSnap.exists ? walletSnap.data().balance || 0 : 0);
      if (!Number.isFinite(before) || before < 0) throw new Error("Referrer wallet balance is invalid.");
      const after = Math.round((before + REWARD_NGN) * 100) / 100;
      tx.set(walletRef, { uid:referrerUid, currency:"NGN", balance:after, updatedAt:now }, { merge:true });
      tx.create(ledgerRef, {
        uid:referrerUid, type:"credit", itemType:"referral_reward", itemId:referralId,
        itemTitle:"Verified PAXORA referral reward", amount:REWARD_NGN, currency:"NGN",
        status:"successful", source:"referral_program", balanceBefore:before, balanceAfter:after,
        paymentReference, qualifyingPaymentAmount:paidAmount, createdAt:now
      });
      tx.update(referralRef, {
        status:"successful", rewardStatus:"approved", rewardAmount:REWARD_NGN,
        qualifyingPaymentAmount:paidAmount, qualifyingPaymentReference:paymentReference,
        paymentConfirmedBy:token.uid, paymentConfirmedAt:now,
        reviewedBy:token.uid, reviewedAt:now, walletCreditTransactionId:ledgerRef.id
      });
      return { balance:after };
    });
    return res.status(200).json({ success:true, credited:REWARD_NGN, balance:result.balance });
  } catch (error) {
    const message = String(error.message || "");
    const known = /referral|qualifying|payment reference|already|pending|attribution|wallet balance|invalid/i.test(message);
    console.error("PAXORA referral reward approval:", message);
    return res.status(known ? 400 : 500).json({ error:known ? message : "Could not credit the referral reward." });
  }
};
