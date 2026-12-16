
(() => {
  "use strict";

  const ADMIN_UID = "ZhH0ahUDdgTppa7l1aimdDO89nx1";
  const db = firebase.firestore();
  const auth = firebase.auth();
  const $ = id => document.getElementById(id);

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

  const dateText = value => {
    if (!value) return "Date unavailable";
    const date = value.toDate ? value.toDate() : new Date(value);
    return Number.isNaN(date.getTime())
      ? "Date unavailable"
      : date.toLocaleString("en-NG");
  };

  function addStyles() {
    if ($("adminToolsStyles")) return;

    const style = document.createElement("style");
    style.id = "adminToolsStyles";
    style.textContent = `
      .admin-tools{margin-top:20px}
      .admin-tools-panel{
        background:#0e1c2a;border:1px solid rgba(255,255,255,.1);
        border-radius:15px;padding:18px;margin-bottom:15px;
      }
      .admin-tools-panel h3{font-size:15px;margin-bottom:12px}
      .admin-tools-panel p{font-size:12px;color:#91a2b2;line-height:1.6}
      .admin-tools-form{display:grid;gap:12px;margin-top:15px}
      .admin-tools-form input{
        width:100%;padding:13px;border-radius:9px;
        border:1px solid #ffffff20;background:#08121e;color:white;
        min-width:0;
      }
      .admin-tools-form label{font-size:12px;color:#c2d0dc}
      .admin-tools-form button,.admin-tools button{
        padding:10px 13px;border:1px solid #53d6c255;
        border-radius:9px;background:#53d6c218;color:#53d6c2;
        font-size:12px;font-weight:800;
      }
      .admin-tools button:disabled{opacity:.45}
      .admin-tools .danger{
        color:#ff9999;border-color:#ff999955;background:#ff777710;
      }
      .admin-tools .success{
        color:#53d6c2;border-color:#53d6c255;
      }
      .admin-tools .table-wrap{overflow-x:auto}
      .admin-tools table{width:100%;border-collapse:collapse;min-width:600px}
      .admin-tools th,.admin-tools td{
        padding:12px 10px;text-align:left;
        border-bottom:1px solid #ffffff12;font-size:11px;
        vertical-align:middle;
      }
      .admin-tools th{color:#91a2b2;font-weight:800}
      .admin-tools td{color:#e7edf2}
      .admin-tools .muted{color:#91a2b2}
      .admin-tools .actions{display:flex;gap:7px;flex-wrap:wrap}
      .admin-tools .message{
        display:none;padding:12px;border-radius:9px;
        margin:12px 0;font-size:12px;line-height:1.5;
        background:#53d6c215;color:#a8eee3;
      }
      .admin-tools .message.error{display:block;background:#ff777715;color:#ffaaaa}
      .admin-tools .message.show{display:block}
      .admin-tools .checkline{
        display:flex;align-items:flex-start;gap:9px;
        font-size:12px;line-height:1.5;color:#c2d0dc;
      }
      .admin-tools .checkline input{margin-top:3px}
      .admin-tools .toolbar{
        display:flex;justify-content:space-between;
        align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;
      }
      @media(max-width:600px){
        .admin-tools-panel{padding:14px}
        .admin-tools .toolbar{align-items:flex-start}
      }
    `;
    document.head.appendChild(style);
  }

  function showMessage(id, message, error = false) {
    const box = $(id);
    if (!box) return;
    box.textContent = message;
    box.className = "message show" + (error ? " error" : "");
  }

  function referralMarkup() {
    const section = $("module-referrals");
    if (!section) return;

    section.innerHTML = `
      <div class="module-intro">
        <h2>Referral Programme</h2>
        <p>Review and manage PAXORA referral records.</p>
      </div>
      <div class="admin-tools">
        <div class="admin-tools-panel">
          <div class="toolbar">
            <div>
              <h3>Referral signups</h3>
              <p>Review new signups attributed to member referral codes.</p>
            </div>
            <button id="refreshReferrals">Refresh records</button>
          </div>
          <div id="referralMessage" class="message"></div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Referred member</th>
                  <th>Referral code</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="referralRows">
                <tr><td colspan="5">Loading referral records...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    $("refreshReferrals").addEventListener("click", loadReferrals);
    $("referralRows").addEventListener("click", handleReferralAction);
  }

  async function loadReferrals() {
    const rows = $("referralRows");
    if (!rows) return;

    rows.innerHTML = `<tr><td colspan="5">Loading records...</td></tr>`;

    try {
      const snapshot = await db.collection("referralAttributions").get();
      const records = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      records.sort((a, b) => {
        const first = a.createdAt?.toMillis?.() || 0;
        const second = b.createdAt?.toMillis?.() || 0;
        return second - first;
      });

      if (!records.length) {
        rows.innerHTML = `<tr><td colspan="5">No referral signups found.</td></tr>`;
        return;
      }

      rows.innerHTML = records.map(record => {
        const status = record.status || "pending";
        const actions = status === "pending"
          ? `
            <button class="success" data-referral-action="successful"
              data-id="${escapeHTML(record.id)}">Approve</button>
            <button class="danger" data-referral-action="rejected"
              data-id="${escapeHTML(record.id)}">Reject</button>
          `
          : `<span class="muted">Reviewed</span>`;

        return `
          <tr>
            <td>
              <strong>${escapeHTML(record.referredName || "PAXORA member")}</strong>
              <br><span class="muted">${escapeHTML(record.referredEmail || "")}</span>
            </td>
            <td>${escapeHTML(record.referralCode || "—")}</td>
            <td>${escapeHTML(status)}</td>
            <td>${escapeHTML(dateText(record.createdAt))}</td>
            <td><div class="actions">${actions}</div></td>
          </tr>
        `;
      }).join("");

      showMessage("referralMessage", `${records.length} referral record(s) loaded.`);
    } catch (error) {
      console.error("Referral loading error:", error);
      rows.innerHTML = `<tr><td colspan="5">Unable to load referral records.</td></tr>`;
      showMessage("referralMessage", error.message || "Could not load referrals.", true);
    }
  }

  async function handleReferralAction(event) {
    const button = event.target.closest("[data-referral-action]");
    if (!button) return;

    const id = button.dataset.id;
    const status = button.dataset.referralAction;

    if (!id || !["successful", "rejected"].includes(status)) return;

    const confirmation = status === "successful"
      ? "Confirm this referral is genuine and eligible to count as successful?"
      : "Reject this referral attribution?";

    if (!confirm(confirmation)) return;

    button.disabled = true;

    try {
      await db.collection("referralAttributions").doc(id).update({
        status,
        reviewedAt: firebase.firestore.FieldValue.serverTimestamp(),
        reviewedBy: auth.currentUser.uid
      });

      showMessage("referralMessage", `Referral marked ${status}.`);
      await loadReferrals();
    } catch (error) {
      console.error("Referral update error:", error);
      showMessage("referralMessage", error.message || "Could not update referral.", true);
      button.disabled = false;
    }
  }

  function loyaltyMarkup() {
    const section = $("module-loyalty");
    if (!section) return;

    section.innerHTML = `
      <div class="module-intro">
        <h2>Loyalty Rewards</h2>
        <p>Review customer balances and award verified project points.</p>
      </div>
      <div class="admin-tools">
        <div class="admin-tools-panel">
          <h3>Award project points</h3>
          <p>
            Award exactly 100 points after independently confirming
            that the customer's project is completed and payment has cleared.
          </p>
          <div id="loyaltyMessage" class="message"></div>
          <form id="awardPointsForm" class="admin-tools-form">
            <label>
              Customer Firebase UID
              <input id="awardUserUid" required minlength="10"
                placeholder="Enter the customer's Firebase UID">
            </label>
            <label>
              Project reference
              <input id="awardProjectRef" required minlength="3" maxlength="60"
                placeholder="Enter a unique project or invoice reference">
            </label>
            <label class="checkline">
              <input id="awardVerified" type="checkbox" required>
              I confirm this project is completed and its payment has been verified.
            </label>
            <button type="submit" id="awardPointsButton">Award 100 points</button>
          </form>
        </div>

        <div class="admin-tools-panel">
          <div class="toolbar">
            <div>
              <h3>Customer loyalty accounts</h3>
              <p>Balances and lifetime points currently stored in Firestore.</p>
            </div>
            <button id="refreshLoyalty">Refresh accounts</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Customer UID</th>
                  <th>Available points</th>
                  <th>Lifetime points</th>
                  <th>Completed projects</th>
                </tr>
              </thead>
              <tbody id="loyaltyRows">
                <tr><td colspan="4">Loading loyalty accounts...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    $("awardPointsForm").addEventListener("submit", awardPoints);
    $("refreshLoyalty").addEventListener("click", loadLoyaltyAccounts);
  }

  async function awardPoints(event) {
    event.preventDefault();

    const uid = $("awardUserUid").value.trim();
    const projectRef = $("awardProjectRef").value.trim();
    const verified = $("awardVerified").checked;
    const button = $("awardPointsButton");

    if (!uid || !projectRef || !verified) {
      showMessage("loyaltyMessage", "Complete all fields and confirm verification.", true);
      return;
    }

    if (uid === ADMIN_UID) {
      showMessage("loyaltyMessage", "Use a customer account UID, not the admin UID.", true);
      return;
    }

    const safeRef = projectRef.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 60);
    const transactionId = "admin_award_" + safeRef;
    const accountRef = db.collection("loyaltyAccounts").doc(uid);
    const transactionRef = db.collection("loyaltyTransactions").doc(transactionId);

    if (!confirm(`Award 100 points to customer ${uid} for project ${projectRef}?`)) {
      return;
    }

    button.disabled = true;
    button.textContent = "Processing...";

    try {
      await db.runTransaction(async transaction => {
        const existingTransaction = await transaction.get(transactionRef);

        if (existingTransaction.exists) {
          throw new Error("This project reference has already been used for a points award.");
        }

        const accountSnapshot = await transaction.get(accountRef);
        const account = accountSnapshot.exists ? accountSnapshot.data() : {};

        const currentBalance = Math.max(0, Number(account.pointsBalance) || 0);
        const lifetime = Math.max(0, Number(account.lifetimePoints) || 0);
        const completed = Math.max(0, Number(account.completedProjects) || 0);

        transaction.set(accountRef, {
          pointsBalance: currentBalance + 100,
          lifetimePoints: lifetime + 100,
          completedProjects: completed + 1,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        transaction.set(transactionRef, {
          userUid: uid,
          points: 100,
          type: "project_completion_award",
          description: "100 points for verified completed and paid project",
          projectReference: projectRef,
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          createdBy: auth.currentUser.uid
        });
      });

      showMessage("loyaltyMessage", "100 points successfully awarded and recorded.");
      $("awardPointsForm").reset();
      await loadLoyaltyAccounts();
    } catch (error) {
      console.error("Points award error:", error);
      showMessage("loyaltyMessage", error.message || "Could not award points.", true);
    } finally {
      button.disabled = false;
      button.textContent = "Award 100 points";
    }
  }

  async function loadLoyaltyAccounts() {
    const rows = $("loyaltyRows");
    if (!rows) return;

    rows.innerHTML = `<tr><td colspan="4">Loading accounts...</td></tr>`;

    try {
      const snapshot = await db.collection("loyaltyAccounts").get();

      if (snapshot.empty) {
        rows.innerHTML = `<tr><td colspan="4">No loyalty accounts found yet.</td></tr>`;
        return;
      }

      const accounts = snapshot.docs.map(doc => ({
        uid: doc.id,
        ...doc.data()
      }));

      accounts.sort((a, b) =>
        (Number(b.pointsBalance) || 0) - (Number(a.pointsBalance) || 0)
      );

      rows.innerHTML = accounts.map(account => `
        <tr>
          <td>${escapeHTML(account.uid)}</td>
          <td>${(Number(account.pointsBalance) || 0).toLocaleString()}</td>
          <td>${(Number(account.lifetimePoints) || 0).toLocaleString()}</td>
          <td>${(Number(account.completedProjects) || 0).toLocaleString()}</td>
        </tr>
      `).join("");
    } catch (error) {
      console.error("Loyalty account loading error:", error);
      rows.innerHTML = `<tr><td colspan="4">Unable to load loyalty accounts.</td></tr>`;
    }
  }

  function initialize() {
    addStyles();
    referralMarkup();
    loyaltyMarkup();

    auth.onAuthStateChanged(user => {
      if (!user || user.uid !== ADMIN_UID) return;
      loadReferrals();
      loadLoyaltyAccounts();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize);
  } else {
    initialize();
  }
})();
