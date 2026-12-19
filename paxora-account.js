
/* PAXORA FIREBASE ACCOUNT STATUS */
(() => {
  "use strict";

  const FIREBASE_VERSION = "10.14.1";

  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyBy1VdnQJpO6jCYBiw1oznv0VrzEvQNHqo",
    authDomain: "paxora-1.firebaseapp.com",
    databaseURL: "https://paxora-1-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "paxora-1",
    storageBucket: "paxora-1.firebasestorage.app",
    messagingSenderId: "830462568125",
    appId: "1:830462568125:web:607adb12a531b51157b9d4",
    measurementId: "G-8VJ9B49G2G"
  };

  const styles = `
    .px-account {
      position: relative;
      display: flex;
      align-items: center;
      gap: 9px;
      margin: 4px;
      font: 600 12px Arial, sans-serif;
    }

    .px-wallet-pinned{position:fixed;left:16px;right:auto;bottom:22px;z-index:10000;display:inline-flex;align-items:center;justify-content:center;padding:13px 18px;border:1px solid #53d6c2;border-radius:30px;background:#0b1c2b;color:#53d6c2;text-decoration:none;font:800 13px Arial,sans-serif;box-shadow:0 8px 24px #0005;white-space:nowrap}\n    .px-wallet-pinned:hover{background:#123a40}\n    @media(max-width:600px){.px-wallet-pinned{left:12px;right:auto;bottom:16px;padding:12px 15px}}\n    .px-wallet-shortcut {
      display:inline-flex;align-items:center;justify-content:center;
      padding:8px 13px;border:1px solid rgba(83,214,194,.45);border-radius:30px;
      background:rgba(83,214,194,.10);color:#53d6c2;text-decoration:none;
      font:700 12px Arial,sans-serif;white-space:nowrap;
    }
    .px-wallet-shortcut:hover{background:rgba(83,214,194,.18);border-color:#53d6c2}

    .px-status {
      display: flex;
      align-items: center;
      gap: 6px;
      color: #a8b7c5;
      white-space: nowrap;
    }

    .px-status:before {
      content: "";
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #e0a34b;
    }

    .px-account.signed-in .px-status:before {
      background: #53d6a1;
      box-shadow: 0 0 8px #53d6a1;
    }

    .px-btn {
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 7px 12px;
      border: 1px solid #ffffff30;
      border-radius: 30px;
      background: #ffffff0d;
      color: #fff;
      text-decoration: none;
      cursor: pointer;
    }

    .px-btn:hover {
      border-color: #53d6c2;
    }

    .px-avatar {
      width: 29px;
      height: 29px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      overflow: hidden;
      background: #17413f;
      color: #53d6c2;
      font-weight: 800;
      flex-shrink: 0;
    }

    .px-avatar img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .px-name {
      max-width: 125px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .px-menu {
      position: absolute;
      right: 0;
      top: 45px;
      z-index: 9999;
      display: none;
      min-width: 170px;
      padding: 10px;
      border: 1px solid #ffffff25;
      border-radius: 14px;
      background: #0d1b29;
      box-shadow: 0 15px 40px #0008;
    }

    .px-menu.open {
      display: block;
    }

    .px-menu button {
      width: 100%;
      padding: 11px;
      border: 0;
      border-radius: 9px;
      background: transparent;
      color: white;
      text-align: left;
      cursor: pointer;
    }

    .px-menu button:hover {
      background: #53d6c21c;
    }

    .px-email {
      padding: 10px;
      color: #9aabba;
      font-size: 11px;
      overflow-wrap: anywhere;
      border-bottom: 1px solid #ffffff20;
    }

    @media(max-width:850px) {
      .px-account {
        margin: 8px 0;
      }

      .px-btn {
        width: 100%;
      }

      .px-menu {
        left: 0;
        right: auto;
      }

      .px-name {
        max-width: 180px;
      }
    }
  `;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = [...document.scripts].find(
        script => script.src === src
      );

      if (existing) {
        if (window.firebase) {
          resolve();
        } else {
          existing.addEventListener("load", resolve, { once: true });
          existing.addEventListener("error", reject, { once: true });
        }
        return;
      }

      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  async function initializeFirebase() {
    if (!window.firebase) {
      await loadScript(
        `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app-compat.js`
      );
    }

    if (!window.firebase.auth) {
      await loadScript(
        `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth-compat.js`
      );
    }

    if (!window.firebase.firestore) {
      await loadScript(
        `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore-compat.js`
      );
    }

    if (!firebase.apps.length) {
      firebase.initializeApp(FIREBASE_CONFIG);
    }

    return firebase.auth();
  }

  function addStyles() {
    if (document.getElementById("px-account-styles")) return;

    const style = document.createElement("style");
    style.id = "px-account-styles";
    style.textContent = styles;
    document.head.appendChild(style);
  }

  function findNavigation() {
    return document.querySelector("#navLinks, .nav-links, .navlinks, .links");
  }

  function render(user) {
    const nav = findNavigation();

    if (!nav) return;

    addStyles();

    nav.querySelectorAll('a[href*="auth.html"]').forEach(link => {
      link.remove();
    });

    document.getElementById("pxAccount")?.remove();

    const root = document.createElement("div");
    root.id = "pxAccount";
    root.className = "px-account";

    if (user && user.emailVerified) {
      const name =
        user.displayName ||
        (user.email ? user.email.split("@")[0] : "My Account");

      const email = user.email || "";
      const initial = (name[0] || "P").toUpperCase();

      root.classList.add("signed-in");

      const avatar = user.photoURL
        ? `<img src="${user.photoURL}" alt="Profile">`
        : initial;

      const isHomepage = window.location.pathname === "/" || window.location.pathname.endsWith("/index.html");
      const walletShortcut = '<a class="px-wallet-shortcut" href="/wallet.html">◈ Wallet</a>';
      const walletMenuLink = '<a href="/wallet.html" style="display:block;padding:11px;color:white;text-decoration:none;border-radius:9px">My Wallet · Fund Account</a>';
      const pinnedWallet = '<a class="px-wallet-pinned" href="/wallet.html" aria-label="Open PAXORA Wallet">◈ Wallet · Fund Account</a>'; 

      root.innerHTML = `
        ${walletShortcut}
        ${pinnedWallet}
        <span class="px-status">Signed in</span>

        <button class="px-btn" type="button" aria-expanded="false">
          <span class="px-avatar">${avatar}</span>
          <span class="px-name"></span>
          ▾
        </button>

        <div class="px-menu">
          <div class="px-email"></div>
          ${walletMenuLink}
          <button type="button" id="pxSignOut">
            Sign Out
          </button>
        </div>
      `;

      root.querySelector(".px-name").textContent = name;
      root.querySelector(".px-email").textContent =
        email || "PAXORA account";

      const button = root.querySelector(".px-btn");
      const menu = root.querySelector(".px-menu");

      button.addEventListener("click", () => {
        const open = menu.classList.toggle("open");
        button.setAttribute("aria-expanded", String(open));
      });

      root.querySelector("#pxSignOut").addEventListener(
        "click",
        async () => {
          try {
            await firebase.auth().signOut();
            window.location.href = "/auth.html";
          } catch (error) {
            console.error("PAXORA sign out error:", error);
            alert("Unable to sign out. Please try again.");
          }
        }
      );

      document.addEventListener("click", event => {
        if (!root.contains(event.target)) {
          menu.classList.remove("open");
          button.setAttribute("aria-expanded", "false");
        }
      });

    } else {
      root.innerHTML = `
        <span class="px-status">Logged out</span>
        <a class="px-btn" href="/auth.html">
          Sign In / Create Account
        </a>
      `;
    }

    nav.appendChild(root);
  }

  async function updateHomepageWallet(user) {
    const cash = document.getElementById("px-home-cash");
    const points = document.getElementById("px-home-points");
    const hint = document.getElementById("px-home-wallet-hint");
    if (!cash || !points || !hint) return;

    if (!user || !user.emailVerified) {
      cash.textContent = "—";
      points.textContent = "—";
      hint.textContent = "Sign in to view your wallet balance";
      return;
    }

    hint.textContent = "Your PAXORA account balances";
    cash.textContent = "…";
    points.textContent = "…";

    try {
      const db = firebase.firestore();
      const [walletSnap, loyaltySnap] = await Promise.all([
        db.collection("wallets").doc(user.uid).get(),
        db.collection("loyaltyAccounts").doc(user.uid).get()
      ]);
      const balance = Number(walletSnap.exists ? walletSnap.data().balance || 0 : 0);
      const loyalty = Number(loyaltySnap.exists ? loyaltySnap.data().pointsBalance || 0 : 0);
      cash.textContent = Number.isFinite(balance)
        ? balance.toLocaleString("en-NG", {minimumFractionDigits:2, maximumFractionDigits:2})
        : "—";
      points.textContent = Number.isFinite(loyalty)
        ? Math.max(0, loyalty).toLocaleString("en-NG")
        : "—";
    } catch (error) {
      console.error("Homepage wallet balance could not load:", error);
      cash.textContent = "—";
      points.textContent = "—";
      hint.textContent = "Tap to open your wallet";
    }
  }

  async function start() {
    try {
      const auth = await initializeFirebase();

      auth.onAuthStateChanged(user => {
        render(user);
        updateHomepageWallet(user);
      });

      // Wait for navigation if the page creates it later.
      const observer = new MutationObserver(() => {
        if (findNavigation() && !document.getElementById("pxAccount")) {
          render(auth.currentUser);
        }
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true
      });

    } catch (error) {
      console.error("PAXORA Firebase account error:", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
