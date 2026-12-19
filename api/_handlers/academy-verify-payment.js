
const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const secretKey = process.env.FLW_SECRET_KEY;

    if (!secretKey) {
      return res.status(500).json({ error: "Payment configuration is missing." });
    }

    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : "";

    if (!token) {
      return res.status(401).json({ error: "Please sign in." });
    }

    const admin = getFirebaseAdmin();
    const db = getFirestore();

    const decoded = await admin.auth().verifyIdToken(token);

    if (!decoded.email_verified) {
      return res.status(403).json({
        error: "Please verify your email address first.",
      });
    }

    const { tx_ref, transaction_id } = req.body || {};

    if (typeof tx_ref !== "string" || !tx_ref.trim() || tx_ref.length > 150 || tx_ref.includes("/") ||
        !(typeof transaction_id === "string" || typeof transaction_id === "number") ||
        !String(transaction_id).trim() || String(transaction_id).length > 150) {
      return res.status(400).json({
        error: "Transaction reference and transaction ID are required.",
      });
    }

    const paymentRef = db.collection("academyPayments").doc(tx_ref);
    const paymentSnapshot = await paymentRef.get();

    if (!paymentSnapshot.exists) {
      return res.status(404).json({ error: "Payment record not found." });
    }

    const payment = paymentSnapshot.data();

    if (payment.studentUid !== decoded.uid) {
      return res.status(403).json({
        error: "This payment does not belong to your account.",
      });
    }

    // Idempotent response for an already verified payment.
    if (payment.status === "verified") {
      return res.status(200).json({
        success: true,
        alreadyVerified: true,
        courseId: payment.courseId,
      });
    }

    if (payment.status !== "pending") {
      return res.status(400).json({
        error: "This payment cannot be verified.",
      });
    }

    // Verify the transaction directly with Flutterwave.
    const flutterwaveResponse = await fetch(
      `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(
        transaction_id
      )}/verify`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
      }
    );

    const flutterwaveResult = await flutterwaveResponse.json();

    if (!flutterwaveResponse.ok || flutterwaveResult.status !== "success") {
      return res.status(400).json({
        error: "Flutterwave could not verify this transaction.",
      });
    }

    const verified = flutterwaveResult.data;

    const amountMatches =
      Math.round(Number(verified.amount) * 100) ===
      Math.round(Number(payment.amount) * 100);

    const emailMatches =
      !verified.customer?.email ||
      verified.customer.email.toLowerCase() ===
        String(payment.studentEmail).toLowerCase();

    const transactionMatches =
      String(verified.tx_ref) === String(tx_ref);

    const currencyMatches = verified.currency === "NGN";

    if (
      verified.status !== "successful" ||
      !amountMatches ||
      !emailMatches ||
      !transactionMatches ||
      !currencyMatches
    ) {
      return res.status(400).json({
        error: "Payment details do not match. Course access was not granted.",
      });
    }

    const enrollmentRef = db
      .collection("academyEnrollments")
      .doc(`${decoded.uid}_${payment.courseId}`);

    await db.runTransaction(async (transaction) => {
      const freshPaymentSnapshot = await transaction.get(paymentRef);
      const enrollmentSnapshot = await transaction.get(enrollmentRef);

      if (!freshPaymentSnapshot.exists) {
        throw new Error("Payment record no longer exists.");
      }

      const freshPayment = freshPaymentSnapshot.data();

      if (freshPayment.studentUid !== decoded.uid) {
        throw new Error("Payment ownership could not be confirmed.");
      }

      if (freshPayment.status === "verified") {
        return;
      }

      if (freshPayment.status !== "pending") {
        throw new Error("Payment is no longer pending.");
      }

      if (
        enrollmentSnapshot.exists &&
        enrollmentSnapshot.data().status === "active" &&
        enrollmentSnapshot.data().paymentStatus === "verified"
      ) {
        transaction.update(paymentRef, {
          status: "verified",
          transactionId: String(verified.id),
          verifiedAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        return;
      }

      transaction.set(enrollmentRef, {
        studentUid: decoded.uid,
        courseId: payment.courseId,
        courseTitle: payment.courseTitle,
        status: "active",
        paymentStatus: "verified",
        amount: payment.amount,
        currency: "NGN",
        paymentId: tx_ref,
        transactionId: String(verified.id),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      transaction.update(paymentRef, {
        status: "verified",
        transactionId: String(verified.id),
        verifiedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    });

    try {
      const { emailLayout, sendPaxoraEmailOnce } = require("../_lib/email");
      if (decoded.email) {
        await sendPaxoraEmailOnce(db, "academy-payment:" + tx_ref + ":customer", {
          to: decoded.email,
          subject: "PAXORA Academy enrolment confirmed",
          html: emailLayout("Your course is unlocked", "<p>Your payment was verified and your Academy enrolment is active.</p><p><b>Course:</b> " + String(payment.courseTitle || "PAXORA Academy course").replace(/[&<>"]/g, "") + "</p><p>You can continue learning from your PAXORA account.</p>")
        });
      }
    } catch (emailError) {
      console.error("PAXORA Academy receipt email:", emailError.message);
    }

    return res.status(200).json({
      success: true,
      message: "Payment verified. Your course is now unlocked.",
      courseId: payment.courseId,
    });
  } catch (error) {
    console.error("Academy payment verification error:", error);

    return res.status(500).json({
      error: "Unable to verify payment right now. Please try again.",
    });
  }
};
