const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const crypto = require("crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const secretKey = process.env.FLW_SECRET_KEY;
    if (!secretKey) {
      console.error("Academy payment: FLW_SECRET_KEY is not configured.");
      return res.status(503).json({ error: "PAXORA payments are temporarily unavailable. Please contact support." });
    }

    const authorization = req.headers.authorization || "";
    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Please sign in with your PAXORA account." });
    }

    const admin = getFirebaseAdmin();
    const db = getFirestore();
    const decoded = await admin.auth().verifyIdToken(authorization.slice(7));

    if (!decoded.email_verified) {
      return res.status(403).json({ error: "Please verify your PAXORA account email before payment." });
    }
    if (!decoded.email) {
      return res.status(400).json({ error: "Your PAXORA account needs a valid email address." });
    }

    const courseId = req.body && req.body.courseId;
    if (typeof courseId !== "string" || !courseId.trim() || courseId.length > 150 || courseId.includes("/")) {
      return res.status(400).json({ error: "Please select a valid course." });
    }

    const accessSnap = await db.collection("academyAccess").doc(decoded.uid).get();
    if (accessSnap.exists && accessSnap.data().active === true) {
      return res.status(409).json({
        error: "PAXORA-Net full Academy access is already active on your account. You do not need to pay for courses."
      });
    }

    const courseSnap = await db.collection("academyCourses").doc(courseId).get();
    if (!courseSnap.exists) {
      return res.status(404).json({ error: "Course not found." });
    }
    const course = courseSnap.data();
    if (course.status !== "published") {
      return res.status(400).json({ error: "This course is not currently available." });
    }

    const amount = Number(course.price);
    if (!Number.isFinite(amount) || amount <= 0 || course.isFree === true) {
      return res.status(400).json({ error: "This course does not require payment." });
    }

    const enrollmentRef = db.collection("academyEnrollments").doc(decoded.uid + "_" + courseId);
    const enrollmentSnap = await enrollmentRef.get();
    if (enrollmentSnap.exists && enrollmentSnap.data().status === "active") {
      return res.status(409).json({ error: "You are already enrolled in this course." });
    }

    let returnUrl;
    try {
      returnUrl = new URL(
        process.env.ACADEMY_RETURN_URL ||
        "https://www.paxora.icu/academy-payment.html"
      );
    } catch {
      return res.status(500).json({ error: "PAXORA payment return address is incorrectly configured." });
    }
    if (returnUrl.protocol !== "https:") {
      return res.status(500).json({ error: "PAXORA payment return address must use HTTPS." });
    }

    const txRef = "PAXORA_ACADEMY_" + crypto.randomUUID();
    const paymentRef = db.collection("academyPayments").doc(txRef);

    await paymentRef.set({
      tx_ref: txRef,
      txRef,
      userId: decoded.uid,
      studentUid: decoded.uid,
      email: decoded.email,
      studentEmail: decoded.email,
      courseId,
      courseTitle: course.title || "PAXORA Academy Course",
      amount,
      currency: "NGN",
      status: "pending",
      gateway: "flutterwave",
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    let gatewayResponse;
    try {
      const response = await fetch("https://api.flutterwave.com/v3/payments", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + secretKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          tx_ref: txRef,
          amount: amount.toFixed(2),
          currency: "NGN",
          redirect_url: returnUrl.toString(),
          customer: {
            email: decoded.email,
            name: decoded.name || decoded.email
          },
          meta: { userId: decoded.uid, courseId },
          customizations: {
            title: "PAXORA Academy",
            description: course.title || "Course enrollment"
          }
        })
      });
      gatewayResponse = await response.json();
      if (!response.ok || gatewayResponse.status !== "success" || !gatewayResponse.data?.link) {
        console.error("Flutterwave initialization rejected:", {
          httpStatus: response.status,
          gatewayStatus: gatewayResponse?.status,
          gatewayMessage: gatewayResponse?.message,
          gatewayCode: gatewayResponse?.data?.code
        });
        await paymentRef.update({
          status: "gateway_error",
          gatewayHttpStatus: response.status,
          gatewayMessage: String(gatewayResponse?.message || "Flutterwave rejected the request").slice(0, 300)
        });
        return res.status(502).json({
          error: gatewayResponse?.message
            ? "Flutterwave could not start checkout: " + String(gatewayResponse.message).slice(0, 180)
            : "Flutterwave could not start checkout. Please try again or contact PAXORA support."
        });
      }
    } catch (gatewayError) {
      console.error("Flutterwave network/response error:", gatewayError.message);
      await paymentRef.update({ status: "gateway_error", gatewayMessage: "Gateway request failed" });
      return res.status(502).json({ error: "Could not connect to Flutterwave. Please try again." });
    }

    await paymentRef.update({ paymentLink: gatewayResponse.data.link });

    try {
      const { sendInvoice } = require("../_lib/billing");
      await sendInvoice(db, {
        to: decoded.email,
        number: "PAX-INV-" + txRef,
        customer: decoded.name || decoded.email,
        description: course.title || "PAXORA Academy course",
        amount,
        currency: "NGN"
      });
    } catch (emailError) {
      console.error("PAXORA Academy invoice email:", emailError.message);
    }

    return res.status(200).json({
      status: "success",
      paymentLink: gatewayResponse.data.link,
      txRef
    });
  } catch (error) {
    console.error("Academy payment creation error:", error);
    if (error.code === "auth/id-token-expired" || error.code === "auth/argument-error") {
      return res.status(401).json({ error: "Your sign-in session expired. Please sign in again." });
    }
    return res.status(500).json({
      error: "We could not prepare your payment. Please try again shortly."
    });
  }
};
