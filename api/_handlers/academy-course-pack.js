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

    const batch = db.batch();
    let lessonCount = 0;

    sourceCourses.forEach((source, index) => {
      const courseId = String(source.id || "").trim();
      if (!courseId) throw new Error("A course in the pack is missing its ID.");
      const lessons = Array.isArray(source.lessons) ? source.lessons : [];
      const courseRef = db.collection("academyCourses").doc(courseId);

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
      batch.set(courseRef, courseData, { merge: true });
      lessons.forEach((lesson, lessonIndex) => {
        const lessonId = String(lesson.id || `lesson-${lessonIndex + 1}`);
        batch.set(courseRef.collection("lessons").doc(lessonId), {
          ...lesson,
          id: lessonId,
          sortOrder: lessonIndex + 1
        }, { merge: true });
      });
      lessonCount += lessons.length;
    });

    await batch.commit();
    return res.status(200).json({
      success: true,
      courses: sourceCourses.length,
      lessons: lessonCount,
      message: "PAXORA's current practice-based course pack was imported successfully."
    });
  } catch (error) {
    console.error("Academy course pack import error:", error);
    return res.status(500).json({ error: error.message || "Could not import courses." });
  }
};
