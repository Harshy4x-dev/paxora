const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

const ACCESS_CODE = "PAXORA-Net";

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });

  try {
    const authorization = req.headers.authorization || "";
    if (!authorization.startsWith("Bearer ")) return res.status(401).json({ error: "Sign in with your PAXORA account first." });

    const admin = getFirebaseAdmin();
    const db = getFirestore();
    const decoded = await admin.auth().verifyIdToken(authorization.slice(7));
    if (!decoded.email_verified) return res.status(403).json({ error: "Verify your PAXORA account email before redeeming this code." });

    const suppliedCode = String((req.body || {}).code || "").trim();
    if (suppliedCode.toLowerCase() !== ACCESS_CODE.toLowerCase()) {
      return res.status(400).json({ error: "That Academy access code is not valid." });
    }

    const uid = decoded.uid;
    const accessRef = db.collection("academyAccess").doc(uid);
    const coursesSnap = await db.collection("academyCourses").where("status", "==", "published").get();
    const now = admin.firestore.FieldValue.serverTimestamp();

    await accessRef.set({
      active: true,
      accessType: "full_academy",
      code: ACCESS_CODE,
      userId: uid,
      email: decoded.email || "",
      redeemedAt: now,
      updatedAt: now
    }, { merge: true });

    let batch = db.batch();
    let writes = 0;
    for (const courseDoc of coursesSnap.docs) {
      const course = courseDoc.data();
      const enrollmentRef = db.collection("academyEnrollments").doc(uid + "_" + courseDoc.id);
      const existingEnrollment = await enrollmentRef.get();
      if (existingEnrollment.exists && existingEnrollment.data().status === "active") continue;
      batch.set(enrollmentRef, {
        studentUid: uid,
        studentEmail: decoded.email || "",
        studentName: decoded.name || "",
        courseId: courseDoc.id,
        courseTitle: course.title || "PAXORA Academy Course",
        status: "active",
        paymentStatus: "promo_access",
        accessCode: ACCESS_CODE,
        amount: 0,
        enrolledAt: now,
        updatedAt: now
      }, { merge: true });
      writes++;
      if (writes === 450) {
        await batch.commit();
        batch = db.batch();
        writes = 0;
      }
    }
    if (writes) await batch.commit();

    return res.status(200).json({
      success: true,
      message: "PAXORA-Net redeemed. Full Academy access is now active on this account.",
      enrolledCourses: coursesSnap.size
    });
  } catch (error) {
    console.error("Academy access code redemption failed:", error);
    return res.status(500).json({ error: "We could not activate Academy access right now. Please try again." });
  }
};
