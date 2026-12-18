
const {
  getFirebaseAdmin,
  getFirestore
} = require("../_lib/firebase-admin");

const crypto = require("crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const webhookSecret =
      process.env.FLW_WEBHOOK_SECRET_HASH;

    const secretKey =
      process.env.FLW_SECRET_KEY;

    if (!webhookSecret || !secretKey) {
      console.error("Flutterwave webhook environment variables are missing.");

      return res.status(500).json({
        error: "Webhook configuration is incomplete"
      });
    }

    const receivedHash =
      req.headers["verif-hash"];

    if (
      typeof receivedHash !== "string" ||
      receivedHash.length !== webhookSecret.length
    ) {
      return res.status(401).json({
        error: "Invalid webhook signature"
      });
    }

    const signatureIsValid =
      crypto.timingSafeEqual(
        Buffer.from(receivedHash),
        Buffer.from(webhookSecret)
      );

    if (!signatureIsValid) {
      return res.status(401).json({
        error: "Invalid webhook signature"
      });
    }

    const event = req.body || {};

    if (event.event !== "charge.completed") {
      return res.status(200).json({
        message: "Event ignored"
      });
    }

    const data = event.data || {};

    if (
      String(data.status || "").toLowerCase() !==
      "successful"
    ) {
      return res.status(200).json({
        message: "Unsuccessful payment ignored"
      });
    }

    if (
      !data.id ||
      typeof data.tx_ref !== "string" ||
      !data.tx_ref.trim()
    ) {
      return res.status(400).json({
        error: "Missing transaction details"
      });
    }

    const paymentId = String(data.id);
    const txRef = data.tx_ref.trim();

    // Verify the transaction directly with Flutterwave.
    const verifyResponse = await fetch(
      `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(paymentId)}/verify`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json"
        }
      }
    );

    const verification = await verifyResponse.json();

    if (
      !verifyResponse.ok ||
      verification.status !== "success" ||
      !verification.data
    ) {
      console.error("Flutterwave transaction verification failed.");

      return res.status(400).json({
        error: "Transaction verification failed"
      });
    }

    const verified = verification.data;

    if (
      String(verified.id) !== paymentId ||
      String(verified.tx_ref) !== txRef ||
      String(verified.status || "").toLowerCase() !==
        "successful" ||
      String(verified.currency || "").toUpperCase() !==
        "NGN"
    ) {
      return res.status(400).json({
        error: "Transaction details do not match"
      });
    }

    if (
      String(verified.payment_type || "").toLowerCase() !==
      "bank_transfer"
    ) {
      return res.status(200).json({
        message: "Non-bank-transfer payment ignored"
      });
    }

    const amount = Number(verified.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({
        error: "Invalid transaction amount"
      });
    }

    const admin = getFirebaseAdmin();
    const db = getFirestore();

    // Find the wallet linked to this permanent account reference.
    const walletQuery = await db
      .collection("wallets")
      .where("virtualAccount.txRef", "==", txRef)
      .limit(1)
      .get();

    if (walletQuery.empty) {
      console.error("No wallet found for virtual account reference.");

      return res.status(404).json({
        error: "Wallet not found"
      });
    }

    const walletDoc = walletQuery.docs[0];
    const walletRef = walletDoc.ref;

    // A unique Flutterwave transaction ID prevents duplicate credits.
    const ledgerRef = db
      .collection("walletTransactions")
      .doc(`FLW-${paymentId}`);

    const result = await db.runTransaction(
      async (transaction) => {
        const ledgerSnapshot =
          await transaction.get(ledgerRef);

        if (ledgerSnapshot.exists) {
          return {
            duplicate: true
          };
        }

        const currentWalletSnapshot =
          await transaction.get(walletRef);

        if (!currentWalletSnapshot.exists) {
          throw new Error("Wallet no longer exists");
        }

        const wallet =
          currentWalletSnapshot.data();

        if (
          wallet.virtualAccount?.txRef !== txRef
        ) {
          throw new Error(
            "Virtual account reference mismatch"
          );
        }

        const currentBalance =
          Number(wallet.balance || 0);

        if (
          !Number.isFinite(currentBalance) ||
          currentBalance < 0
        ) {
          throw new Error("Invalid wallet balance");
        }

        const newBalance =
          currentBalance + amount;

        transaction.update(walletRef, {
          balance: newBalance,
          updatedAt:
            admin.firestore.FieldValue.serverTimestamp()
        });

        transaction.create(ledgerRef, {
          uid: wallet.uid,
          type: "wallet_funding",
          source: "flutterwave_virtual_account",
          amount,
          currency: "NGN",
          transactionId: paymentId,
          txRef,
          status: "successful",
          balanceBefore: currentBalance,
          balanceAfter: newBalance,
          createdAt:
            admin.firestore.FieldValue.serverTimestamp()
        });

        return {
          duplicate: false,
          newBalance
        };
      }
    );

    return res.status(200).json({
      message: result.duplicate
        ? "Transaction already processed"
        : "Wallet successfully credited"
    });
  } catch (error) {
    console.error(
      "Flutterwave webhook error:",
      error.message
    );

    return res.status(500).json({
      error: "Unable to process webhook"
    });
  }
};
