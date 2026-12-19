const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const crypto = require("crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const webhookSecret = process.env.FLW_WEBHOOK_SECRET_HASH;
    const secretKey = process.env.FLW_SECRET_KEY;
    if (!webhookSecret || !secretKey) {
      console.error("Flutterwave webhook environment variables are missing.");
      return res.status(500).json({ error: "Webhook configuration is incomplete" });
    }

    const receivedHash = req.headers["verif-hash"];
    if (
      typeof receivedHash !== "string" ||
      receivedHash.length !== webhookSecret.length ||
      !crypto.timingSafeEqual(Buffer.from(receivedHash), Buffer.from(webhookSecret))
    ) {
      return res.status(401).json({ error: "Invalid webhook signature" });
    }

    const event = req.body || {};
    if (event.event !== "charge.completed") {
      return res.status(200).json({ message: "Event ignored" });
    }

    const data = event.data || {};
    if (
      String(data.status || "").toLowerCase() !== "successful" ||
      !data.id ||
      typeof data.tx_ref !== "string" ||
      !data.tx_ref.trim()
    ) {
      return res.status(200).json({ message: "Unsuccessful or incomplete payment ignored" });
    }

    const paymentId = String(data.id);
    const txRef = data.tx_ref.trim();
    const verifyResponse = await fetch(
      "https://api.flutterwave.com/v3/transactions/" + encodeURIComponent(paymentId) + "/verify",
      {
        method: "GET",
        headers: {
          Authorization: "Bearer " + secretKey,
          "Content-Type": "application/json"
        }
      }
    );
    const verification = await verifyResponse.json();

    if (!verifyResponse.ok || verification.status !== "success" || !verification.data) {
      console.error("Flutterwave transaction verification failed.");
      return res.status(400).json({ error: "Transaction verification failed" });
    }

    const verified = verification.data;
    if (
      String(verified.id) !== paymentId ||
      String(verified.tx_ref) !== txRef ||
      String(verified.status || "").toLowerCase() !== "successful" ||
      String(verified.currency || "").toUpperCase() !== "NGN"
    ) {
      return res.status(400).json({ error: "Transaction details do not match" });
    }

    if (String(verified.payment_type || "").toLowerCase() !== "bank_transfer") {
      return res.status(200).json({ message: "Non-bank-transfer payment ignored" });
    }

    const amount = Number(verified.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: "Invalid transaction amount" });
    }

    const admin = getFirebaseAdmin();
    const db = getFirestore();
    const fundingRef = db.collection("walletFundingRequests").doc(txRef);
    const fundingSnapshot = await fundingRef.get();

    if (!fundingSnapshot.exists) {
      console.error("No wallet funding request found for transfer reference.");
      return res.status(404).json({ error: "Wallet funding request not found" });
    }

    const funding = fundingSnapshot.data();
    if (Number(funding.amount) !== amount) {
      console.error("Wallet funding amount mismatch.");
      return res.status(400).json({ error: "Transferred amount does not match the funding request" });
    }
    const chargedAmount = Number(verified.charged_amount || verified.amount);
    if (!Number.isFinite(chargedAmount) || chargedAmount < amount ||
        (funding.transferAmount && chargedAmount !== Number(funding.transferAmount))) {
      console.error("Wallet funding charged amount mismatch.");
      return res.status(400).json({ error: "Transfer total does not match the funding request" });
    }

    const walletRef = db.collection("wallets").doc(funding.uid);
    const ledgerRef = db.collection("walletTransactions").doc("FLW-" + paymentId);

    const result = await db.runTransaction(async (transaction) => {
      const ledgerSnapshot = await transaction.get(ledgerRef);
      if (ledgerSnapshot.exists) return { duplicate: true };

      const currentFundingSnapshot = await transaction.get(fundingRef);
      if (!currentFundingSnapshot.exists) throw new Error("Funding request no longer exists");
      const currentFunding = currentFundingSnapshot.data();

      if (currentFunding.status !== "pending" || currentFunding.txRef !== txRef) {
        throw new Error("Funding request is not pending");
      }

      const walletSnapshot = await transaction.get(walletRef);
      const currentBalance = walletSnapshot.exists
        ? Number(walletSnapshot.data().balance || 0)
        : 0;

      if (!Number.isFinite(currentBalance) || currentBalance < 0) {
        throw new Error("Invalid wallet balance");
      }

      const newBalance = currentBalance + amount;
      transaction.set(walletRef, {
        uid: funding.uid,
        currency: "NGN",
        balance: newBalance,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      transaction.create(ledgerRef, {
        uid: funding.uid,
        type: "wallet_funding",
        source: "flutterwave_temporary_virtual_account",
        amount: amount,
        chargedAmount: chargedAmount,
        currency: "NGN",
        transactionId: paymentId,
        txRef: txRef,
        flutterwaveReference: verified.flw_ref || data.flw_ref || null,
        status: "successful",
        balanceBefore: currentBalance,
        balanceAfter: newBalance,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });

      transaction.update(fundingRef, {
        status: "successful",
        transactionId: paymentId,
        flutterwaveReference: verified.flw_ref || data.flw_ref || null,
        chargedAmount: chargedAmount,
        paidAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return { duplicate: false, newBalance: newBalance };
    });

    if (!result.duplicate) {
      try {
        const account = await admin.auth().getUser(funding.uid);
        const { emailLayout, sendPaxoraEmailOnce } = require("../_lib/email");
        if (account.email) {
          await sendPaxoraEmailOnce(db, "wallet-funding:" + paymentId + ":customer", {
            to: account.email,
            subject: "PAXORA wallet funded successfully",
            html: emailLayout("Your wallet has been funded", "<p>Your PAXORA wallet has been credited successfully.</p><p><b>Amount:</b> ₦" + amount.toLocaleString("en-NG") + "</p><p><b>New balance:</b> ₦" + Number(result.newBalance).toLocaleString("en-NG") + "</p>")
          });
        }
      } catch (emailError) {
        console.error("PAXORA wallet funding email:", emailError.message);
      }
    }

    return res.status(200).json({
      message: result.duplicate ? "Transaction already processed" : "Wallet successfully credited"
    });
  } catch (error) {
    console.error("Flutterwave webhook error:", error.message);
    return res.status(500).json({ error: "Unable to process webhook" });
  }
};