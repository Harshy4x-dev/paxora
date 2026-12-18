
const admin = require("firebase-admin");
const crypto = require("crypto");

if (!admin.apps.length) {
  const serviceAccount = JSON.parse(
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  );

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const secretKey = process.env.FLW_SECRET_KEY;
    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

    if (!secretKey) {
      console.error("Academy checkout: FLW_SECRET_KEY is missing.");
      return res.status(500).json({ error: "Payment service is not configured. Please contact PAXORA support." });
    }

    if (!serviceAccountJson) {
      console.error("Academy checkout: FIREBASE_SERVICE_ACCOUNT_JSON is missing.");
      return res.status(500).json({ error: "Enrollment service is temporarily unavailable." });
    }

    const configuredReturnUrl =
      process.env.ACADEMY_RETURN_URL ||
      process.env.PAXORA_SITE_URL ||
      "https://www.paxora.icu";

    const returnUrl = new URL(configuredReturnUrl);
    if (returnUrl.protocol !== "https:") {
      throw new Error("Academy payment return URL must use HTTPS.");
    }
    if (!process.env.ACADEMY_RETURN_URL) {
      returnUrl.pathname = "/academy-payment.html";
      returnUrl.search = "";
      returnUrl.hash = "";
    }

    const authHeader = req.headers.authorization || "";

    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Login required" });
    }

    const idToken = authHeader.substring(7);
    const decoded = await admin.auth().verifyIdToken(idToken);
    const uid = decoded.uid;
    const email = decoded.email;

    if (!email) {
      return res.status(401).json({ error: "Account email required" });
    }

    const { courseId } = req.body || {};

    if (
      typeof courseId !== "string" ||
      !courseId.trim() ||
      courseId.length > 150
    ) {
      return res.status(400).json({ error: "Invalid course ID" });
    }

    const courseRef = db.collection("academyCourses").doc(courseId);
    const courseSnap = await courseRef.get();

    if (!courseSnap.exists) {
      return res.status(404).json({ error: "Course not found" });
    }

    const course = courseSnap.data();

    if (course.status !== "published") {
      return res.status(400).json({ error: "Course is not available" });
    }

    const amount = Number(course.price);

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: "Invalid course price" });
    }

    const enrollmentQuery = await db
      .collection("academyEnrollments")
      .where("userId", "==", uid)
      .where("courseId", "==", courseId)
      .where("status", "==", "active")
      .limit(1)
      .get();

    if (!enrollmentQuery.empty) {
      return res.status(409).json({
        error: "You are already enrolled in this course"
      });
    }

    const txRef = "PAXORA_ACADEMY_" + crypto.randomUUID();

    await db.collection("academyPayments").doc(txRef).set({
      txRef,
      userId: uid,
      studentUid: uid,
      email,
      studentEmail: email,
      courseId,
      courseTitle: course.title || "PAXORA Academy Course",
      amount,
      currency: "NGN",
      status: "pending",
      gateway: "flutterwave",
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    const flutterwaveResponse = await fetch(
      "https://api.flutterwave.com/v3/payments",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          tx_ref: txRef,
          amount,
          currency: "NGN",
          redirect_url: returnUrl.toString(),
          customer: {
            email,
            name: decoded.name || email
          },
          meta: {
            userId: uid,
            courseId
          },
          customizations: {
            title: "PAXORA Academy",
            description: course.title || "Course enrollment",
            logo: process.env.PAXORA_LOGO_URL || ""
          }
        })
      }
    );

    const result = await flutterwaveResponse.json();

    if (
      !flutterwaveResponse.ok ||
      result.status !== "success" ||
      !result.data ||
      !result.data.link
    ) {
      console.error("Flutterwave checkout initialization failed:", {
        httpStatus: flutterwaveResponse.status,
        gatewayStatus: result?.status,
        gatewayMessage: result?.message,
        gatewayCode: result?.data?.code
      });

      await db.collection("academyPayments").doc(txRef).update({
        status: "gateway_error",
        gatewayResponse: {
          status: result?.status || null,
          message: result?.message || null,
          code: result?.data?.code || null,
          httpStatus: flutterwaveResponse.status
        }
      });

      return res.status(502).json({
        error: "Unable to initialize payment"
      });
    }

    await db.collection("academyPayments").doc(txRef).update({
      paymentLink: result.data.link
    });

    return res.status(200).json({
      status: "success",
      paymentLink: result.data.link,
      txRef
    });

  } catch (error) {
    console.error("Academy payment creation error:", error);

    return res.status(500).json({
      error: "Payment initialization failed"
    });
  }
};
