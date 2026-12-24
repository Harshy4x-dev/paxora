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

    const { courseId, lessonId, progressType, practiceSubmission, codeSubmission } = req.body || {};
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
    const embeddedLessons = Array.isArray(course.lessons) ? course.lessons : [];
    let lessonData = null;

    if (embeddedLessons.length) {
      lessonData = embeddedLessons.find((lesson, index) =>
        String(lesson.id || index) === String(lessonId)
      ) || null;
    } else {
      const lessonSnap = await courseRef.collection("lessons").doc(String(lessonId)).get();
      if (lessonSnap.exists) lessonData = lessonSnap.data();
    }

    if (!lessonData) {
      return res.status(400).json({ error: "Lesson does not belong to this course." });
    }

    if (!lessonData.practice || typeof lessonData.practice !== "object" || Array.isArray(lessonData.practice)) {
      return res.status(400).json({ error: "This lesson does not have a valid practice task." });
    }

    const lessons = embeddedLessons;

    // Practice completion requires actual written evidence, saved server-side.
    if (progressType === "practice") {
      const evidence = typeof practiceSubmission === "string" ? practiceSubmission.trim() : "";
      const code = typeof codeSubmission === "string" ? codeSubmission : "";
      if (evidence.length < 30) {
        return res.status(400).json({ error: "Please describe what you completed (at least 30 characters) before submitting your practice." });
      }
      if (evidence.length > 12000 || code.length > 30000) {
        return res.status(400).json({ error: "Your practice submission is too large. Please shorten it and try again." });
      }
      await progressRef.collection("practiceSubmissions").doc(String(lessonId)).set({
        studentUid: decoded.uid,
        courseId,
        lessonId: String(lessonId),
        writtenEvidence: evidence,
        codeSubmission: code,
        submittedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    }

    // Enforce the practice-first rule on the server, not just in the browser UI.
    if (progressType === "lesson") {
      const existingProgressSnap = await progressRef.get();
      const existingProgress = existingProgressSnap.exists ? existingProgressSnap.data() : {};
      const practiceIds = Array.isArray(existingProgress.completedPracticeLessonIds)
        ? existingProgress.completedPracticeLessonIds.map(String)
        : [];
      const submissionSnap = await progressRef.collection("practiceSubmissions").doc(String(lessonId)).get();
      if (!practiceIds.includes(String(lessonId)) || !submissionSnap.exists ||
          submissionSnap.data().studentUid !== decoded.uid) {
        return res.status(400).json({ error: "Submit and save this lesson's practice evidence before marking the lesson complete." });
      }
    }

    const field = progressType === "lesson" ? "completedLessonIds" : "completedPracticeLessonIds";
    await progressRef.set({
      studentUid: decoded.uid,
      courseId,
      [field]: admin.firestore.FieldValue.arrayUnion(String(lessonId)),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    // Award course completion only after every lesson has been saved as complete.
    let courseCompleted = false;
    if (progressType === "lesson") {
      let expectedLessonIds;
      if (lessons.length) {
        expectedLessonIds = lessons.map((lesson, index) => String(lesson.id || index));
      } else {
        const legacyLessonsSnap = await db.collection("academyCourses").doc(courseId).collection("lessons").get();
        expectedLessonIds = legacyLessonsSnap.docs.map(lesson => String(lesson.id));
      }

      if (expectedLessonIds.length) {
        const latestProgressSnap = await progressRef.get();
        const latestProgress = latestProgressSnap.exists ? latestProgressSnap.data() : {};
        const completedIds = Array.isArray(latestProgress.completedLessonIds)
          ? latestProgress.completedLessonIds.map(String)
          : [];
        courseCompleted = expectedLessonIds.every(id => completedIds.includes(id));

        if (courseCompleted && latestProgress.completed !== true) {
          await progressRef.set({
            completed: true,
            completedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
          }, { merge: true });
        }
      }
    }

    return res.status(200).json({ success: true, progressType, lessonId: String(lessonId), courseCompleted });
  } catch (error) {
    console.error("Academy progress save error:", error);
    return res.status(500).json({ error: "Unable to save progress right now." });
  }
};
