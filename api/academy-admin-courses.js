const { getFirebaseAdmin, getFirestore } = require("./_lib/firebase-admin");

const ALLOWED_FIELDS = [
  "title",
  "description",
  "price",
  "status",
  "thumbnail",
  "lessons",
];

function send(res, status, data) {
  return res.status(status).json(data);
}

function cleanCourse(input = {}) {
  const course = {};

  for (const field of ALLOWED_FIELDS) {
    if (input[field] !== undefined) {
      course[field] = input[field];
    }
  }

  if (course.title !== undefined) {
    course.title = String(course.title).trim();
  }

  if (course.description !== undefined) {
    course.description = String(course.description).trim();
  }

  if (course.thumbnail !== undefined) {
    course.thumbnail = String(course.thumbnail).trim();
  }

  if (course.status !== undefined) {
    course.status = String(course.status).toLowerCase();
  }

  if (course.price !== undefined) {
    course.price = Number(course.price);
  }

  if (course.lessons !== undefined && !Array.isArray(course.lessons)) {
    throw new Error("Lessons must be an array.");
  }

  if (course.title !== undefined && !course.title) {
    throw new Error("Course title is required.");
  }

  if (
    course.price !== undefined &&
    (!Number.isFinite(course.price) || course.price < 0)
  ) {
    throw new Error("Course price must be a valid non-negative number.");
  }

  if (
    course.status !== undefined &&
    !["draft", "published"].includes(course.status)
  ) {
    throw new Error("Status must be draft or published.");
  }

  if (course.lessons !== undefined) {
    course.lessons = course.lessons.map((lesson, index) => {
      if (!lesson || typeof lesson !== "object") {
        throw new Error(`Lesson ${index + 1} is invalid.`);
      }

      return {
        id: String(lesson.id || `lesson-${index + 1}`),
        title: String(lesson.title || "").trim(),
        content: String(lesson.content || ""),
        videoUrl: String(lesson.videoUrl || "").trim(),
        duration: String(lesson.duration || "").trim(),
      };
    });
  }

  return course;
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "GET, POST, PATCH, DELETE, OPTIONS");
    return res.status(204).end();
  }

  if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST, PATCH, DELETE, OPTIONS");
    return send(res, 405, { error: "Method not allowed." });
  }

  try {
    const authorization = req.headers.authorization || "";
    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : "";

    if (!token) {
      return send(res, 401, { error: "Authentication required." });
    }

    const admin = getFirebaseAdmin();
    const decoded = await admin.auth().verifyIdToken(token);

    if (decoded.admin !== true) {
      return send(res, 403, {
        error: "You do not have permission to manage Academy courses.",
      });
    }

    const db = getFirestore();
    const coursesRef = db.collection("academyCourses");

    // GET: List courses
    if (req.method === "GET") {
      const snapshot = await coursesRef.get();

      const courses = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      return send(res, 200, { courses });
    }

    // POST: Create course
    if (req.method === "POST") {
      const course = cleanCourse(req.body);

      if (!course.title) {
        return send(res, 400, { error: "Course title is required." });
      }

      const newCourse = {
        title: course.title,
        description: course.description || "",
        price: course.price ?? 0,
        status: course.status || "draft",
        thumbnail: course.thumbnail || "",
        lessons: course.lessons || [],
        createdBy: decoded.uid,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };

      const docRef = await coursesRef.add(newCourse);

      return send(res, 201, {
        message: "Course created successfully.",
        courseId: docRef.id,
      });
    }

    // PATCH: Update course
    if (req.method === "PATCH") {
      const courseId = String(req.body?.courseId || "").trim();

      if (!courseId) {
        return send(res, 400, { error: "Course ID is required." });
      }

      const course = cleanCourse(req.body);

      if (Object.keys(course).length === 0) {
        return send(res, 400, { error: "No course fields provided." });
      }

      const docRef = coursesRef.doc(courseId);
      const existing = await docRef.get();

      if (!existing.exists) {
        return send(res, 404, { error: "Course not found." });
      }

      await docRef.update({
        ...course,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      return send(res, 200, {
        message: "Course updated successfully.",
        courseId,
      });
    }

    // DELETE: Delete course
    if (req.method === "DELETE") {
      const courseId = String(req.body?.courseId || "").trim();

      if (!courseId) {
        return send(res, 400, { error: "Course ID is required." });
      }

      const docRef = coursesRef.doc(courseId);
      const existing = await docRef.get();

      if (!existing.exists) {
        return send(res, 404, { error: "Course not found." });
      }

      await docRef.delete();

      return send(res, 200, {
        message: "Course deleted successfully.",
        courseId,
      });
    }
  } catch (error) {
    console.error("Academy admin API error:", error);

    if (
      error.code === "auth/id-token-expired" ||
      error.code === "auth/invalid-id-token" ||
      error.code === "auth/argument-error"
    ) {
      return send(res, 401, { error: "Your session is invalid or expired." });
    }

    if (error.message) {
      return send(res, 400, { error: error.message });
    }

    return send(res, 500, { error: "Internal server error." });
  }
};
