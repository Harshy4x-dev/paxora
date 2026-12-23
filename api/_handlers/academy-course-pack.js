const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const coursePack = require("../../academy-course-pack.json");

const ADMIN_UID = "SZm8BK66HDfcI9SsWyHfeLTyxvh2";

function categoryLabel(value) {
  const labels = {
    ai: "AI & Innovation",
    marketing: "Digital Marketing",
    design: "Graphic Design",
    ux: "UI/UX Design",
    web: "Web Development"
  };
  return labels[value] || value || "General";
}

function coursePrice(source) {
  const level = String(source.level || "").toLowerCase();
  if (source.isFree === true || level === "free") return 0;
  const prices = {
    standard: 3500,
    intermediate: 3500,
    advanced: 5000,
    professional: 7500,
    masterclass: 10000
  };
  return prices[level] ?? (Number(source.price) > 0 ? Number(source.price) : 2000);
}

function levelLabel(value) {
  const labels = {
    free: "Beginner",
    standard: "Intermediate",
    advanced: "Advanced"
  };
  return labels[value] || value || "All levels";
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(204).end();
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return res.status(401).json({ error: "Authentication required." });

    const admin = getFirebaseAdmin();
    const decoded = await admin.auth().verifyIdToken(token);
    if (decoded.uid !== ADMIN_UID) {
      return res.status(403).json({ error: "Master administrator only." });
    }

    const db = getFirestore();
    const sourceCourses = Array.isArray(coursePack.courses) ? coursePack.courses : [];
    if (!sourceCourses.length) {
      return res.status(500).json({ error: "The Academy course pack contains no courses." });
    }

    const operations = [];
    let lessonCount = 0;

    for (let index = 0; index < sourceCourses.length; index += 1) {
      const source = sourceCourses[index];
      const courseId = String(source.id || "").trim();
      if (!courseId) throw new Error("A course in the pack is missing its ID.");

      const lessons = Array.isArray(source.lessons) ? source.lessons : [];
      const courseRef = db.collection("academyCourses").doc(courseId);
      const desiredLessonIds = new Set();

      const courseData = {
        id: courseId,
        title: source.title || "PAXORA Academy Course",
        category: categoryLabel(source.category),
        categoryKey: source.category || "",
        level: levelLabel(source.level),
        levelKey: source.level || "",
        isFree: coursePrice(source) === 0,
        price: coursePrice(source),
        currency: source.currency || "NGN",
        shortDescription: source.shortDescription || "",
        description: source.description || "",
        thumbnailUrl: source.thumbnailUrl || source.thumbnail || "",
        sortOrder: index + 1,
        status: "published",
        learningOutcomes: Array.isArray(source.learningOutcomes) ? source.learningOutcomes : [],
        lessonCount: lessons.length,
        finalExam: source.finalExam || null,
        practicalProject: source.practicalProject || null,
        certificateEligibility: source.certificateEligibility || null,
        importedFromPack: true,
        packSchemaVersion: coursePack.schemaVersion || 1,
        createdBy: decoded.uid,
        updatedBy: decoded.uid,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      };

      // Keep lesson material out of the publicly readable course document.
      courseData.lessons = admin.firestore.FieldValue.delete();
      operations.push({ type: "set", ref: courseRef, data: courseData, options: { merge: true } });

      lessons.forEach((lesson, lessonIndex) => {
        const lessonId = String(lesson.id || `lesson-${lessonIndex + 1}`);
        if (desiredLessonIds.has(lessonId)) {
          throw new Error(`Course ${courseId} contains duplicate lesson ID: ${lessonId}`);
        }
        desiredLessonIds.add(lessonId);
        operations.push({
          type: "set",
          ref: courseRef.collection("lessons").doc(lessonId),
          data: { ...lesson, id: lessonId, sortOrder: lessonIndex + 1 },
          options: { merge: true }
        });
      });

      // Remove obsolete lesson documents so re-imports cannot leave old content accessible.
      const existingLessons = await courseRef.collection("lessons").get();
      existingLessons.docs.forEach((lessonDoc) => {
        if (!desiredLessonIds.has(lessonDoc.id)) {
          operations.push({ type: "delete", ref: lessonDoc.ref });
        }
      });

      lessonCount += lessons.length;
    }

    // Migrate legacy courses not included in the current pack as well.
    const packCourseIds = new Set(sourceCourses.map((course) => String(course.id || "").trim()));
    const existingCourses = await db.collection("academyCourses").get();
    let legacyCoursesMigrated = 0;

    for (const existingCourseDoc of existingCourses.docs) {
      if (packCourseIds.has(existingCourseDoc.id)) continue;

      const existingCourse = existingCourseDoc.data();
      if (!Array.isArray(existingCourse.lessons)) continue;

      const legacyLessons = existingCourse.lessons;
      const desiredLessonIds = new Set();

      operations.push({
        type: "set",
        ref: existingCourseDoc.ref,
        data: {
          lessonCount: legacyLessons.length,
          lessons: admin.firestore.FieldValue.delete(),
          updatedBy: decoded.uid,
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        },
        options: { merge: true }
      });

      legacyLessons.forEach((lesson, lessonIndex) => {
        const lessonId = String(lesson?.id || `lesson-${lessonIndex + 1}`);
        if (desiredLessonIds.has(lessonId)) {
          throw new Error(`Legacy course ${existingCourseDoc.id} contains duplicate lesson ID: ${lessonId}`);
        }
        desiredLessonIds.add(lessonId);
        operations.push({
          type: "set",
          ref: existingCourseDoc.ref.collection("lessons").doc(lessonId),
          data: { ...lesson, id: lessonId, sortOrder: lessonIndex + 1 },
          options: { merge: true }
        });
      });

      const oldLessonSnapshot = await existingCourseDoc.ref.collection("lessons").get();
      oldLessonSnapshot.docs.forEach((lessonDoc) => {
        if (!desiredLessonIds.has(lessonDoc.id)) {
          operations.push({ type: "delete", ref: lessonDoc.ref });
        }
      });

      legacyCoursesMigrated += 1;
    }

    // Firestore batches are limited to 500 writes. Chunk conservatively.
    for (let offset = 0; offset < operations.length; offset += 450) {
      const batch = db.batch();
      const chunk = operations.slice(offset, offset + 450);
      chunk.forEach((operation) => {
        if (operation.type === "delete") {
          batch.delete(operation.ref);
        } else {
          batch.set(operation.ref, operation.data, operation.options);
        }
      });
      await batch.commit();
    }

    return res.status(200).json({
      success: true,
      courses: sourceCourses.length,
      lessons: lessonCount,
      legacyCoursesMigrated,
      message: "PAXORA's current practice-based course pack was imported successfully."
    });
  } catch (error) {
    console.error("Academy course pack import error:", error);
    return res.status(500).json({ error: error.message || "Could not import courses." });
  }
};
