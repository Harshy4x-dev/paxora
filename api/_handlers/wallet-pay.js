const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });

  try {
    const auth = String(req.headers.authorization || "");
    if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "Sign in with your PAXORA account." });

    const admin = getFirebaseAdmin();
    const user = await admin.auth().verifyIdToken(auth.slice(7));
    if (!user.email_verified || !user.email) return res.status(403).json({ error: "Verify your PAXORA account email before paying." });

    const body = req.body || {};
    const type = String(body.type || "");
    const itemId = String(body.itemId || "").trim();
    const requestId = String(body.requestId || "").trim();
    if (!["academy", "store"].includes(type) || !itemId || itemId.length > 150 || itemId.includes("/") ||
        !/^[a-zA-Z0-9-]{16,80}$/.test(requestId)) {
      return res.status(400).json({ error: "Invalid wallet checkout request." });
    }

    const db = getFirestore();
    const walletRef = db.collection("wallets").doc(user.uid);
    const ledgerRef = db.collection("walletTransactions").doc("WALLET-" + user.uid + "-" + requestId);
    const itemRef = type === "academy"
      ? db.collection("academyCourses").doc(itemId)
      : db.collection("storeProducts").doc(itemId);
    const entitlementRef = type === "academy"
      ? db.collection("academyEnrollments").doc(user.uid + "_" + itemId)
      : db.collection("storePurchases").doc(user.uid + "_" + itemId);
    const accessRef = db.collection("academyAccess").doc(user.uid);
    const fileRef = db.collection("storeProductFiles").doc(itemId);
    const storeInvoiceRef = type === "store" ? db.collection("storeInvoices").doc("WALLET-" + user.uid + "-" + requestId) : null;

    // Issue the Store invoice before wallet funds are deducted.
    if (type === "store") {
      const priorLedger = await ledgerRef.get();
      if (!priorLedger.exists) {
        const [walletPreflight, itemPreflight] = await Promise.all([walletRef.get(), itemRef.get()]);
        if (!itemPreflight.exists || itemPreflight.data().status !== "published") {
          return res.status(404).json({ error: "This product is not currently available." });
        }
        const preflightAmount = Number(itemPreflight.data().priceNGN);
        const preflightBalance = Number(walletPreflight.exists ? walletPreflight.data().balance || 0 : 0);
        if (!Number.isFinite(preflightAmount) || preflightAmount <= 0) return res.status(400).json({ error: "This product has an invalid payment amount." });
        if (preflightBalance + 0.000001 < preflightAmount) return res.status(400).json({ error: "Insufficient wallet balance. Please fund your PAXORA wallet first." });
        const invoiceNumber = "PAX-INV-WALLET-" + requestId;
        await storeInvoiceRef.set({
          userId: user.uid, email: user.email, productId: itemId,
          description: itemPreflight.data().title || "PAXORA digital product",
          amount: preflightAmount, currency: "NGN", invoiceNumber,
          status: "issued", gateway: "paxora_wallet", txRef: "WALLET-" + requestId,
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        try {
          const { sendInvoice } = require("../_lib/billing");
          await sendInvoice(db, {
            to: user.email,
            number: invoiceNumber,
            customer: user.name || user.email,
            description: itemPreflight.data().title || "PAXORA digital product",
            amount: preflightAmount,
            currency: "NGN",
            note: "This invoice is issued before your PAXORA Wallet payment. A separate receipt will be available after successful payment."
          });
        } catch (invoiceError) {
          console.error("PAXORA Store wallet invoice email:", invoiceError.message);
        }
      }
    }

    const result = await db.runTransaction(async transaction => {
      const ledgerSnap = await transaction.get(ledgerRef);
      if (ledgerSnap.exists) {
        const prior = ledgerSnap.data();
        if (prior.uid !== user.uid || prior.itemId !== itemId || prior.itemType !== type) {
          throw new Error("This checkout reference has already been used.");
        }
        const walletSnap = await transaction.get(walletRef);
        return { alreadyProcessed: true, balance: Number(walletSnap.exists ? walletSnap.data().balance || 0 : 0) };
      }

      const walletSnap = await transaction.get(walletRef);
      const itemSnap = await transaction.get(itemRef);
      const entitlementSnap = await transaction.get(entitlementRef);
      const accessSnap = type === "academy" ? await transaction.get(accessRef) : null;
      const fileSnap = type === "store" ? await transaction.get(fileRef) : null;

      if (!itemSnap.exists) throw new Error(type === "academy" ? "Course not found." : "Product not found.");
      const item = itemSnap.data();
      if (item.status !== "published") throw new Error("This item is not currently available.");

      if (type === "academy") {
        if (accessSnap.exists && accessSnap.data().active === true) {
          throw new Error("PAXORA-Net Academy access is already active on your account.");
        }
        if (item.isFree === true) throw new Error("This course is free. Enroll without payment.");
        if (entitlementSnap.exists && entitlementSnap.data().status === "active") {
          throw new Error("You are already enrolled in this course.");
        }
      } else {
        if (item.hasPrivateFile !== true || !fileSnap.exists || !fileSnap.data().fileRef) {
          throw new Error("This product is not ready for purchase yet.");
        }
        if (entitlementSnap.exists && entitlementSnap.data().status === "active") {
          throw new Error("You already own this product.");
        }
      }

      const amount = Number(type === "academy" ? item.price : item.priceNGN);
      if (!Number.isFinite(amount) || amount <= 0) throw new Error("This item has an invalid payment amount.");
      const before = Number(walletSnap.exists ? walletSnap.data().balance || 0 : 0);
      if (!Number.isFinite(before) || before < 0) throw new Error("Your wallet balance needs attention. Please contact support.");
      if (before + 0.000001 < amount) {
        throw new Error("Insufficient wallet balance. Please fund your PAXORA wallet first.");
      }

      const after = Math.round((before - amount) * 100) / 100;
      transaction.set(walletRef, {
        uid: user.uid,
        currency: "NGN",
        balance: after,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      if (type === "academy") {
        transaction.set(entitlementRef, {
          studentUid: user.uid,
          studentEmail: user.email,
          studentName: user.name || "",
          courseId: itemId,
          courseTitle: item.title || "PAXORA Academy Course",
          status: "active",
          paymentStatus: "wallet",
          amount,
          currency: "NGN",
          paymentId: "WALLET-" + requestId,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
      } else {
        transaction.set(entitlementRef, {
          userId: user.uid,
          productId: itemId,
          productTitle: item.title || "PAXORA digital product",
          status: "active",
          paymentStatus: "wallet",
          amount,
          currency: "NGN",
          txRef: "WALLET-" + requestId,
          purchasedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        transaction.set(storeInvoiceRef, {
          status: "paid",
          paymentReference: "WALLET-" + requestId,
          paidAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
      }

      transaction.create(ledgerRef, {
        uid: user.uid,
        type: "purchase",
        itemType: type,
        itemId,
        itemTitle: String(item.title || (type === "academy" ? "Academy course" : "Store product")),
        amount,
        currency: "NGN",
        status: "successful",
        source: "paxora_wallet",
        balanceBefore: before,
        balanceAfter: after,
        requestId,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });

      return { alreadyProcessed: false, balance: after, amount };
    });

    if (!result.alreadyProcessed) {
      try {
        const { sendReceipt } = require("../_lib/billing");
        const purchasedItem = await itemRef.get();
        const item = purchasedItem.exists ? purchasedItem.data() : {};
        await sendReceipt(db, {
          to: user.email,
          number: "PAX-RCP-WALLET-" + requestId,
          customer: user.name || user.email,
          description: item.title || (type === "academy" ? "Academy course" : "Store product"),
          amount: result.amount || 0,
          currency: "NGN",
          reference: "WALLET-" + requestId
        });
      } catch (emailError) {
        console.error("PAXORA wallet purchase receipt email:", emailError.message);
      }
    }

    return res.status(200).json({
      success: true,
      alreadyProcessed: result.alreadyProcessed,
      balance: result.balance,
      message: result.alreadyProcessed ? "This wallet payment was already processed." : "Payment successful."
    });
  } catch (error) {
    const message = String(error.message || "");
    const clientError = /not found|not currently|already|free\.|insufficient|invalid|needs attention|not ready|already active|invalid payment/i.test(message);
    console.error("PAXORA wallet checkout:", message);
    return res.status(clientError ? 400 : 500).json({
      error: clientError ? message : "We could not complete this wallet payment. Please try again."
    });
  }
};
