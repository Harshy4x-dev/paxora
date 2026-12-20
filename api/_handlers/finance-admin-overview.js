const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const ADMIN_UID = "SZm8BK66HDfcI9SsWyHfeLTyxvh2";

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const authorization = String(req.headers.authorization || "");
    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(authorization.slice(7));
    if (user.uid !== ADMIN_UID) {
      return res.status(403).json({ error: "Master Admin access required." });
    }

    const db = getFirestore();
    const names = ["walletTransactions", "storePayments", "academyPayments", "walletFundingRequests", "projects"];
    const snapshots = await Promise.all(names.map(name => db.collection(name).limit(500).get()));
    const records = Object.fromEntries(names.map((name, index) => [
      name, snapshots[index].docs.map(doc => ({ id: doc.id, ...doc.data() }))
    ]));

    const timeValue = value => {
      if (!value) return 0;
      if (typeof value.toMillis === "function") return value.toMillis();
      const parsed = new Date(value).getTime();
      return Number.isFinite(parsed) ? parsed : 0;
    };
    const money = value => {
      const amount = Number(value || 0);
      return Number.isFinite(amount) ? amount : 0;
    };

    const ledger = records.walletTransactions.map(item => ({
      id: item.id,
      customerUid: item.uid || "",
      type: item.type || "wallet transaction",
      category: item.itemType || item.type || "wallet",
      description: item.itemTitle || item.type || "Wallet transaction",
      amount: money(item.amount),
      currency: item.currency || "NGN",
      status: item.status || "unknown",
      reference: item.txRef || item.requestId || item.transactionId || item.id,
      source: item.source || "wallet",
      createdAt: item.createdAt || null,
      timestamp: timeValue(item.createdAt)
    }));

    const external = [];
    for (const [collection, kind] of [["storePayments", "Store purchase"], ["academyPayments", "Academy enrolment"]]) {
      for (const item of records[collection]) {
        external.push({
          id: item.id,
          customerUid: item.userId || item.studentUid || "",
          type: kind,
          category: kind,
          description: item.productTitle || item.courseTitle || kind,
          amount: money(item.amount),
          currency: item.currency || "NGN",
          status: item.status || "unknown",
          reference: item.tx_ref || item.txRef || item.id,
          source: item.gateway || "flutterwave",
          createdAt: item.createdAt || null,
          timestamp: timeValue(item.createdAt)
        });
      }
    }

    const transactions = ledger.concat(external).sort((a, b) => b.timestamp - a.timestamp).slice(0, 500);
    const successful = transactions.filter(item => item.status === "successful" || item.status === "verified");
    const pending = transactions.filter(item => item.status === "pending");
    const revenue = successful.reduce((sum, item) => sum + item.amount, 0);
    const walletFunding = records.walletFundingRequests
      .filter(item => item.status === "successful")
      .reduce((sum, item) => sum + money(item.amount), 0);

    const invoices = records.projects
      .filter(project => project.invoiceNumber || project.invoiceStatus)
      .map(project => ({
        id: project.id,
        reference: project.invoiceNumber || project.projectReference || project.id,
        customer: project.customerName || "PAXORA customer",
        customerUid: project.customerUid || "",
        description: project.invoiceDescription || project.service || "PAXORA service",
        amount: money(project.invoiceAmount),
        status: project.invoiceStatus || "not issued",
        paymentReference: project.paymentReference || "",
        createdAt: project.invoiceIssuedAt || project.invoiceDraftCreatedAt || project.createdAt || null,
        timestamp: timeValue(project.invoiceIssuedAt || project.invoiceDraftCreatedAt || project.createdAt)
      })).sort((a, b) => b.timestamp - a.timestamp).slice(0, 250);

    return res.status(200).json({
      success: true,
      summary: {
        paidRevenue: revenue,
        successfulPayments: successful.length,
        pendingPayments: pending.length,
        walletFunding,
        invoiceCount: invoices.length,
        paidInvoices: invoices.filter(item => item.status === "paid").length,
        outstandingInvoices: invoices.filter(item => item.status === "issued").length
      },
      transactions,
      invoices,
      limits: { recordsPerCollection: 500 }
    });
  } catch (error) {
    console.error("PAXORA finance admin overview:", error.message);
    return res.status(500).json({ error: "Could not load finance records." });
  }
};
