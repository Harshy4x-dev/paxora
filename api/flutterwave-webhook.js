
const crypto = require("crypto");
const { getFirestore } = require("./_lib/firebase-admin");

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }

  const first = Buffer.from(a);
  const second = Buffer.from(b);

  return (
    first.length === second.length &&
    crypto.timingSafeEqual(first, second)
  );
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const secretHash = process.env.FLW_WEBHOOK_SECRET_HASH;
  const signature = req.headers["verif-hash"];

  if (!secretHash || !safeEqual(signature, secretHash)) {
    return res.status(401).json({
      error: "Invalid webhook signature"
    });
  }

  try {
    const payload = req.body;
    const event = payload?.event;
    const data = payload?.data;

    // Only process completed charges.
    if (event !== "charge.completed") {
      return res.status(200).json({
        message: "Event ignored"
      });
    }

    if (
      !data?.id ||
      !data?.tx_ref ||
      data.status !== "successful"
    ) {
      return res.status(200).json({
        message: "Invalid payment event"
      });
    }

    const secretKey = process.env.FLW_SECRET_KEY;

    if (!secretKey) {
      throw new Error("Flutterwave secret key is missing");
    }

    // Re-verify the transaction directly with Flutterwave.
    const verifyResponse = await fetch(
      `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(
        String(data.id)
      )}/verify`,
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
      throw new Error("Flutterwave verification failed");
    }

    const tx = verification.data;
    const txRef = String(tx.tx_ref || "");

    if (
      tx.status !== "successful" ||
      tx.currency !== "NGN" ||
      txRef !== String(data.tx_ref)
    ) {
      return res.status(200).json({
        message: "Transaction did not pass verification"
      });
    }

    const db = getFirestore();

    const paymentRef = db.collection("payments").doc(txRef);
    const paymentSnapshot = await paymentRef.get();

    if (!paymentSnapshot.exists) {
      return res.status(200).json({
        message: "Payment record not found"
      });
    }

    const payment = paymentSnapshot.data();

    // This endpoint is only for wallet funding.
    if (
      payment.type !== "wallet_funding" ||
      payment.status !== "pending" ||
      !payment.uid ||
      payment.currency !== "NGN"
    ) {
      return res.status(200).json({
        message: "Payment is not eligible for wallet credit"
      });
    }

    const expectedAmount = Number(payment.amount);
    const verifiedAmount = Number(tx.amount);

    if (
      !Number.isFinite(expectedAmount) ||
      expectedAmount <= 0 ||
      verifiedAmount !== expectedAmount
    ) {
      return res.status(200).json({
        message: "Payment amount mismatch"
      });
    }

    const uid = payment.uid;

    const walletRef = db.collection("wallets").doc(uid);
    const ledgerRef = db
      .collection("walletTransactions")
      .doc(txRef);

    await db.runTransaction(async (transaction) => {
      const freshPayment = await transaction.get(paymentRef);
      const walletSnapshot = await transaction.get(walletRef);
      const ledgerSnapshot = await transaction.get(ledgerRef);

      if (
        !freshPayment.exists ||
        freshPayment.data().status !== "pending"
      ) {
        return;
      }

      // Prevent duplicate credits.
      if (ledgerSnapshot.exists) {
        return;
      }

      const currentBalance = walletSnapshot.exists
        ? Number(walletSnapshot.data().balance || 0)
        : 0;

      transaction.set(
        walletRef,
        {
          uid,
          balance: currentBalance + expectedAmount,
          currency: "NGN",
          updatedAt: new Date()
        },
        { merge: true }
      );

      transaction.create(ledgerRef, {
        uid,
        type: "credit",
        purpose: "wallet_funding",
        amount: expectedAmount,
        currency: "NGN",
        reference: txRef,
        gateway: "flutterwave",
        status: "successful",
        createdAt: new Date()
      });

      transaction.update(paymentRef, {
        status: "successful",
        gateway: "flutterwave",
        gatewayTransactionId: String(tx.id),
        verifiedAt: new Date()
      });
    });

    return res.status(200).json({
      message: "Webhook processed"
    });
  } catch (error) {
    console.error(
      "Flutterwave webhook error:",
      error.message
    );

    return res.status(500).json({
      error: "Webhook processing failed"
    });
  }
};
