const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });

  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return res.status(401).json({ error: "Please sign in." });

    const admin = getFirebaseAdmin();
    const db = getFirestore();
    const decoded = await admin.auth().verifyIdToken(token);
    if (!decoded.email_verified) return res.status(403).json({ error: "Please verify your email first." });

    const { courseId, lessonId, progressType } = req.body || {};
    if (!courseId || !lessonId || !["lesson", "practice"].includes(progressType)) {
      return res.status(400).json({ error: "Course, lesson and progress type are required." });
    }

    const enrollmentRef = db.collection("academyEnrollments").doc(`${decoded.uid}_${courseId}`);
    const courseRef = db.collection("academyCourses").doc(courseId);
    const progressRef = db.collection("academyProgress").doc(`${decoded.uid}_${courseId}`);

    const [enrollmentSnap, courseSnap] = await Promise.all([enrollmentRef.get(), courseRef.get()]);
    if (!enrollmentSnap.exists || enrollmentSnap.data().studentUid !== decoded.uid || enrollmentSnap.data().status !== "active") {
      return res.status(403).json({ error: "An active enrollment is required." });
    }
    if (!courseSnap.exists || courseSnap.data().status !== "published") {
      return res.status(404).json({ error: "Published course not found." });
    }

    const course = courseSnap.data();
    let lessons = Array.isArray(course.lessons) ? course.lessons : [];
    if (lessons.length) {
      const valid = lessons.some((lesson, index) => String(lesson.id || index) === String(lessonId));
      if (!valid) return res.status(400).json({ error: "Lesson does not belong to this course." });
    } else {
      const legacyLesson = await db.collection("academyCourses").doc(courseId).collection("lessons").doc(String(lessonId)).get();
      if (!legacyLesson.exists) return res.status(400).json({ error: "Lesson does not belong to this course." });
    }

    const field = progressType === "lesson" ? "completedLessonIds" : "completedPracticeLessonIds";
    await progressRef.set({
      studentUid: decoded.uid,
      courseId,
      [field]: admin.firestore.FieldValue.arrayUnion(String(lessonId)),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    return res.status(200).json({ success: true, progressType, lessonId: String(lessonId) });
  } catch (error) {
    console.error("Academy progress save error:", error);
    return res.status(500).json({ error: "Unable to save progress right now." });
  }
};
