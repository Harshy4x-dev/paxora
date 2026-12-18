
const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const authorization = req.headers.authorization || "";

    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Please sign in first." });
    }

    const admin = getFirebaseAdmin();
    const db = getFirestore();

    const token = authorization.substring(7);
    const decodedToken = await admin.auth().verifyIdToken(token);

    if (!decodedToken.email_verified) {
      return res.status(403).json({
        error: "Please verify your email address before enrolling.",
      });
    }

    const { courseId } = req.body || {};

    if (
      typeof courseId !== "string" ||
      !courseId.trim() ||
      courseId.includes("/")
    ) {
      return res.status(400).json({ error: "Invalid course ID." });
    }

    const courseRef = db.collection("academyCourses").doc(courseId);
    const courseSnap = await courseRef.get();

    if (!courseSnap.exists) {
      return res.status(404).json({ error: "Course not found." });
    }

    const course = courseSnap.data();

    if (course.status !== "published") {
      return res.status(400).json({
        error: "This course is not available for enrollment.",
      });
    }

    const price = Number(course.price || 0);
    const isFree = course.isFree === true || price === 0;
    const accessSnapshot = await db.collection("academyAccess").doc(decodedToken.uid).get();
    const hasFullAcademyAccess = accessSnapshot.exists && accessSnapshot.data().active === true;

    if ((!isFree && !hasFullAcademyAccess) || price < 0) {
      return res.status(400).json({
        error: "This course requires payment.",
      });
    }

    const uid = decodedToken.uid;
    const enrollmentId = `${uid}_${courseId}`;
    const enrollmentRef = db
      .collection("academyEnrollments")
      .doc(enrollmentId);

    const result = await db.runTransaction(async (transaction) => {
      const enrollmentSnap = await transaction.get(enrollmentRef);

      if (enrollmentSnap.exists) {
        const existing = enrollmentSnap.data();

        if (
          existing.status === "active" &&
          existing.paymentStatus === "free"
        ) {
          return { alreadyEnrolled: true };
        }

        if (
          existing.status === "active" &&
          (existing.paymentStatus === "verified" ||
           existing.paymentStatus === "promo_access")
        ) {
          return { alreadyEnrolled: true };
        }

        throw new Error(
          "An existing enrollment requires attention."
        );
      }

      transaction.set(enrollmentRef, {
        studentUid: uid,
        studentEmail: decodedToken.email || "",
        studentName: decodedToken.name || "",
        courseId,
        courseTitle: course.title || "Academy Course",
        status: "active",
        paymentStatus: hasFullAcademyAccess ? "promo_access" : "free",
        accessCode: hasFullAcademyAccess ? "PAXORA-Net" : null,
        amount: 0,
        enrolledAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      return { alreadyEnrolled: false };
    });

    return res.status(200).json({
      success: true,
      message: result.alreadyEnrolled
        ? "You are already enrolled in this course."
        : "Free course enrollment successful!",
      enrollmentId,
      alreadyEnrolled: result.alreadyEnrolled,
    });
  } catch (error) {
    console.error("Free course enrollment error:", error);

    return res.status(500).json({
      error:
        error.message ||
        "Unable to enroll in this course right now.",
    });
  }
};
