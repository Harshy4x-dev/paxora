const admin = require("firebase-admin");

function getFirebaseAdmin() {
  if (admin.apps.length) return admin;

  // Accept either supported Vercel variable name. Keep credentials server-side.
  const serviceAccountJson =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    process.env.FIREBASE_SERVICE_ACCOUNT;

  if (!serviceAccountJson) {
    throw new Error("Firebase service account credentials are missing.");
  }

  let serviceAccount;
  try {
    serviceAccount = typeof serviceAccountJson === "string"
      ? JSON.parse(serviceAccountJson)
      : serviceAccountJson;
  } catch {
    throw new Error("Firebase service account JSON is invalid.");
  }

  if (typeof serviceAccount.private_key === "string") {
    serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, "\n");
  }

  if (!serviceAccount.project_id) serviceAccount.project_id = "paxora-1";

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: "paxora-1"
  });

  return admin;
}

function getFirestore() {
  return getFirebaseAdmin().firestore();
}

module.exports = { getFirebaseAdmin, getFirestore };
