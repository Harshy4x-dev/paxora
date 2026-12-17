
const admin = require("firebase-admin");

function getFirebaseAdmin() {
  if (admin.apps.length) {
    return admin;
  }

  const serviceAccountJson =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (!serviceAccountJson) {
    throw new Error(
      "Firebase service account credentials are missing."
    );
  }

  let serviceAccount;

  try {
    serviceAccount = JSON.parse(serviceAccountJson);
  } catch {
    throw new Error(
      "Firebase service account JSON is invalid."
    );
  }

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: "paxora-1"
  });

  return admin;
}

function getFirestore() {
  return getFirebaseAdmin().firestore();
}

module.exports = {
  getFirebaseAdmin,
  getFirestore
};
