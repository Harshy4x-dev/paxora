const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const header = String(req.headers.authorization || "");
    if (!header.startsWith("Bearer ")) return res.status(401).json({ error: "Sign in to pay this invoice." });
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(header.slice(7));
    if (!user.email_verified) return res.status(403).json({ error: "Verify your PAXORA email before paying." });
    const projectId = String(req.body?.projectId || "").trim();
    const requestId = String(req.body?.requestId || "").trim();
    if (!projectId || projectId.includes("/") || !/^[a-zA-Z0-9-]{16,80}$/.test(requestId)) return res.status(400).json({ error: "Invalid invoice payment request." });

    const db = getFirestore();
    const projectRef = db.collection("projects").doc(projectId);
    const walletRef = db.collection("wallets").doc(user.uid);
    const ledgerRef = db.collection("walletTransactions").doc("SERVICE-" + user.uid + "-" + requestId);
    const result = await db.runTransaction(async tx => {
      const [projectSnap, walletSnap, ledgerSnap] = await Promise.all([tx.get(projectRef), tx.get(walletRef), tx.get(ledgerRef)]);
      if (!projectSnap.exists) throw new Error("Invoice not found.");
      const project = projectSnap.data();
      if (project.customerUid !== user.uid) throw new Error("This invoice does not belong to your account.");
      if (ledgerSnap.exists) {
        const wallet = walletSnap.exists ? Number(walletSnap.data().balance || 0) : 0;
        return { duplicate: true, balance: wallet };
      }
      if (project.invoiceStatus !== "issued") throw new Error("This invoice is not awaiting payment.");
      const amount = Number(project.invoiceAmount);
      if (!Number.isSafeInteger(amount) || amount < 1) throw new Error("Invoice amount is invalid.");
      const before = Number(walletSnap.exists ? walletSnap.data().balance || 0 : 0);
      if (!Number.isFinite(before) || before < amount) throw new Error("Insufficient wallet balance. Please fund your PAXORA wallet first.");
      const after = before - amount;
      tx.set(walletRef, { uid:user.uid, currency:"NGN", balance:after, updatedAt:admin.firestore.FieldValue.serverTimestamp() }, {merge:true});
      tx.update(projectRef, {
        invoiceStatus:"paid",
        paymentStatus:"wallet",
        paidAmount:amount,
        paidAt:admin.firestore.FieldValue.serverTimestamp(),
        paymentReference:"WALLET-" + requestId,
        updatedAt:admin.firestore.FieldValue.serverTimestamp()
      });
      tx.create(ledgerRef, {
        uid:user.uid, type:"purchase", itemType:"service_invoice", itemId:projectId,
        itemTitle:project.invoiceDescription || project.service || "PAXORA service invoice",
        amount, currency:"NGN", status:"successful", source:"paxora_wallet",
        balanceBefore:before, balanceAfter:after, requestId,
        createdAt:admin.firestore.FieldValue.serverTimestamp()
      });
      return { duplicate:false, balance:after };
    });
    if (!result.duplicate) {
      try {
        const { emailLayout, sendPaxoraEmailOnce } = require("../_lib/email");
        if (user.email) {
          const paidLedger = await ledgerRef.get();
          const paidDetails = paidLedger.exists ? paidLedger.data() : {};
          await sendPaxoraEmailOnce(db, "service-invoice:" + projectId + ":" + requestId + ":customer", {
            to: user.email,
            subject: "PAXORA service invoice paid",
            html: emailLayout("Invoice payment confirmed", "<p>Your PAXORA service invoice has been paid successfully from your wallet.</p><p><b>Service:</b> " + String(paidDetails.itemTitle || "PAXORA service invoice").replace(/[&<>"]/g, "") + "</p><p><b>Amount:</b> ₦" + Number(paidDetails.amount || 0).toLocaleString("en-NG") + "</p>")
          });
        }
      } catch (emailError) {
        console.error("PAXORA invoice receipt email:", emailError.message);
      }
    }
    return res.status(200).json({ success:true, ...result, message:result.duplicate ? "Payment already processed." : "Invoice paid successfully." });
  } catch (error) {
    const message = String(error.message || "");
    const known = /invoice|belong|insufficient|invalid|awaiting|not found/i.test(message);
    console.error("PAXORA service invoice payment:", message);
    return res.status(known ? 400 : 500).json({ error:known ? message : "Could not complete invoice payment." });
  }
};
