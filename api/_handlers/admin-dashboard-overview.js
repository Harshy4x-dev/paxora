const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const ADMIN_UID = "SZm8BK66HDfcI9SsWyHfeLTyxvh2");
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
  try {
    const header = String(req.headers.authorization || "");
    if (!header.startsWith("Bearer ")) return res.status(401).json({ error: "Authentication required." });
    const admin = getFirebaseAdmin();
    const decoded = await admin.auth().verifyIdToken(header.slice(7));
    if (decoded.uid !== ADMIN_UID) return res.status(403).json({ error: "Master Admin access required." });
    const db = getFirestore();
    const count = async (name, field, value) => {
      let query = db.collection(name);
      if (field) query = query.where(field, "==", value);
      const snap = await query.count().get();
      return Number(snap.data().count || 0);
    };
    const safe = async (...args) => { try { return await count(...args); } catch (e) { console.error("Dashboard count:", e.message); return null; } };
    let totalUsers = 0, pageToken;
    do {
      const page = await admin.auth().listUsers(1000, pageToken);
      totalUsers += page.users.length;
      pageToken = page.pageToken;
    } while (pageToken);
    const keys = [
      ["enquiries","projectEnquiries"],["projects","projects"],["wallets","wallets"],
      ["walletTransactions","walletTransactions"],["storePayments","storePayments"],
      ["academyPayments","academyPayments"],["products","storeProducts"],
      ["publishedProducts","storeProducts","status","published"],["courses","academyCourses"],
      ["publishedCourses","academyCourses","status","published"],["enrollments","academyEnrollments"],
      ["supportTickets","supportTickets"],["openSupportTickets","supportTickets","status","open"]
    ];
    const values = await Promise.all(keys.map(k => safe(k[1],k[2],k[3])));
    const stats = { totalUsers };
    keys.forEach((k,i) => stats[k[0]] = values[i]);
    stats.paymentRecords = [stats.walletTransactions,stats.storePayments,stats.academyPayments].every(v => v !== null)
      ? stats.walletTransactions + stats.storePayments + stats.academyPayments : null;
    return res.status(200).json({ success:true, stats, tracking:{ pageViews:false, uniqueVisitors:false }, generatedAt:new Date().toISOString() });
  } catch (error) {
    console.error("Admin dashboard overview:", error.message);
    return res.status(500).json({ error:"Could not load website statistics." });
  }
};
