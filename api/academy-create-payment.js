
const {
  getFirebaseAdmin,
  getFirestore
} = require("./_lib/firebase-admin");

const crypto = require("crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const secretKey = process.env.FLW_SECRET_KEY;
    const siteUrl = process.env.PAXORA_SITE_URL;

    if (!secretKey || !siteUrl) {
      return res.status(500).json({
        error: "Payment configuration is incomplete."
      });
    }

    const authorization = req.headers.authorization || "";

    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Please sign in to your PAXORA account."
      });
    }

    const idToken = authorization.substring(7);

    const admin = getFirebaseAdmin();
    const db = getFirestore();

    // Verify the Firebase account on the server.
    const decodedToken = await admin.auth().verifyIdToken(idToken);

    if (!decodedToken.email || decodedToken.email_verified !== true) {
      return res.status(403).json({
        error: "Please verify your email before purchasing."
      });
    }

    const { courseId } = req.body || {};

    if (
      typeof courseId !== "string" ||
      !courseId.trim() ||
      courseId.length > 200
    ) {
      return res.status(400).json({
        error: "A valid course ID is required."
      });
    }

    // Course details and price come from trusted Firestore data.
    const courseRef = db
      .collection("academyCourses")
      .doc(courseId.trim());

    const courseSnapshot = await courseRef.get();

    if (!courseSnapshot.exists) {
      return res.status(404).json({
        error: "Course not found."
      });
    }

    const course = courseSnapshot.data();

    if (course.status !== "published") {
      return res.status(400).json({
        error: "This course is not currently available."
      });
    }

    const amount = Number(course.price);

    if (
      course.isFree === true ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      return res.status(400).json({
        error: "This course does not require a paid checkout."
      });
    }

    // Do not create another checkout if the student already has access.
    const enrollmentQuery = await db
      .collection("academyEnrollments")
      .where("studentUid", "==", decodedToken.uid)
      .where("courseId", "==", courseRef.id)
      .limit(1)
      .get();

    if (!enrollmentQuery.empty) {
      const enrollment = enrollmentQuery.docs[0].data();

      if (
        enrollment.status === "active" &&
        enrollment.paymentStatus === "verified"
      ) {
        return res.status(409).json({
          error: "You already have access to this course.",
          alreadyEnrolled: true
        });
      }
    }

    const txRef = "PAXORA-ACADEMY-" +
      crypto.randomBytes(16).toString("hex");

    const studentName =
      decodedToken.name ||
      decodedToken.email.split("@")[0];

    // Save pending payment before contacting Flutterwave.
    await db.collection("academyPayments").doc(txRef).set({
      txRef,
      studentUid: decodedToken.uid,
      studentEmail: decodedToken.email,
      studentName,
      courseId: courseRef.id,
      courseTitle: String(course.title || "PAXORA Academy Course"),
      amount,
      currency: "NGN",
      status: "pending",
      gateway: "flutterwave",
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    const paymentResponse = await fetch(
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
          redirect_url:
            `${siteUrl.replace(/\/+$/, "")}/academy-payment.html`,
          customer: {
            email: decodedToken.email,
            name: studentName
          },
          customizations: {
            title: "PAXORA Academy",
            description: `Course payment: ${course.title || "Academy course"}`,
            logo: `${siteUrl.replace(/\/+$/, "")}/icon.svg`
          },
          meta: {
            student_uid: decodedToken.uid,
            course_id: courseRef.id,
            payment_type: "academy_course"
          }
        })
      }
    );

    const result = await paymentResponse.json();

    if (
      !paymentResponse.ok ||
      result.status !== "success" ||
      !result.data ||
      !result.data.link
    ) {
      console.error(
        "Flutterwave checkout initialization failed:",
        result.message || "Unknown error"
      );

      await db.collection("academyPayments").doc(txRef).update({
        status: "initialization_failed",
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return res.status(502).json({
        error: "Unable to initialize payment. Please try again."
      });
    }

    await db.collection("academyPayments").doc(txRef).update({
      checkoutUrl: result.data.link,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    return res.status(200).json({
      checkoutUrl: result.data.link,
      txRef
    });

  } catch (error) {
    console.error(
      "PAXORA Academy checkout error:",
      error.message
    );

    if (error.code === "auth/id-token-expired") {
      return res.status(401).json({
        error: "Your session expired. Please sign in again."
      });
    }

    return res.status(500).json({
      error: "Unable to start checkout."
    });
  }
};
