
/* PAXORA ACCOUNT STATUS */
(() => {
  const KEY = "pk_test_Ymxlc3NlZC1tb2xseS02MC5jbGVyay5hY2NvdW50cy5kZXYk";
  const HOST = "https://blessed-molly-60.clerk.accounts.dev";

  const styles = `
    .px-account{position:relative;display:flex;align-items:center;gap:9px;margin:4px;font:600 12px Arial,sans-serif}
    .px-status{display:flex;align-items:center;gap:6px;color:#a8b7c5;white-space:nowrap}
    .px-status:before{content:"";width:7px;height:7px;border-radius:50%;background:#e0a34b}
    .px-account.signed-in .px-status:before{background:#53d6a1;box-shadow:0 0 8px #53d6a1}
    .px-btn{display:flex;align-items:center;gap:9px;padding:7px 12px;border:1px solid #ffffff30;border-radius:30px;background:#ffffff0d;color:#fff;text-decoration:none;cursor:pointer}
    .px-btn:hover{border-color:#53d6c2}
    .px-avatar{width:29px;height:29px;display:grid;place-items:center;border-radius:50%;overflow:hidden;background:#17413f;color:#53d6c2;font-weight:800}
    .px-avatar img{width:100%;height:100%;object-fit:cover}
    .px-name{max-width:125px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .px-menu{position:absolute;right:0;top:45px;z-index:9999;display:none;min-width:170px;padding:10px;border:1px solid #ffffff25;border-radius:14px;background:#0d1b29;box-shadow:0 15px 40px #0008}
    .px-menu.open{display:block}
    .px-menu button{width:100%;padding:11px;border:0;border-radius:9px;background:transparent;color:white;text-align:left;cursor:pointer}
    .px-menu button:hover{background:#53d6c21c}
    .px-email{padding:10px;color:#9aabba;font-size:11px;overflow-wrap:anywhere;border-bottom:1px solid #ffffff20}
    @media(max-width:850px){.px-account{margin:8px 0}.px-btn{width:100%}.px-menu{left:0;right:auto}.px-name{max-width:180px}}
  `;

  function addStyles() {
    if (document.getElementById("px-account-styles")) return;
    const style = document.createElement("style");
    style.id = "px-account-styles";
    style.textContent = styles;
    document.head.appendChild(style);
  }

  function render(clerk) {
    const nav = document.querySelector("#navLinks, .nav-links");
    if (!nav || document.getElementById("pxAccount")) return;

    addStyles();

    nav.querySelectorAll('a[href*="auth.html"]').forEach(link => link.remove());

    const root = document.createElement("div");
    root.id = "pxAccount";
    root.className = "px-account";

    if (clerk.isSignedIn) {
      const user = clerk.user;
      const name = [user.firstName, user.lastName]
        .filter(Boolean).join(" ") || user.username || "My Account";
      const email = user.primaryEmailAddress?.emailAddress || "";
      const initial = (name[0] || "P").toUpperCase();

      const avatar = user.imageUrl
        ? `<img src="${user.imageUrl}" alt="Profile">`
        : initial;

      root.classList.add("signed-in");
      root.innerHTML = `
        <span class="px-status">Signed in</span>
        <button class="px-btn" type="button" aria-expanded="false">
          <span class="px-avatar">${avatar}</span>
          <span class="px-name"></span> ▾
        </button>
        <div class="px-menu">
          <div class="px-email"></div>
          <button type="button" id="pxSignOut">Sign Out</button>
        </div>
      `;

      root.querySelector(".px-name").textContent = name;
      root.querySelector(".px-email").textContent = email || "PAXORA account";

      const button = root.querySelector(".px-btn");
      const menu = root.querySelector(".px-menu");

      button.addEventListener("click", () => {
        const open = menu.classList.toggle("open");
        button.setAttribute("aria-expanded", String(open));
      });

      root.querySelector("#pxSignOut").addEventListener("click", async () => {
        await clerk.signOut();
        window.location.href = "/auth.html";
      });

      document.addEventListener("click", event => {
        if (!root.contains(event.target)) {
          menu.classList.remove("open");
          button.setAttribute("aria-expanded", "false");
        }
      });

    } else {
      root.innerHTML = `
        <span class="px-status">Logged out</span>
        <a class="px-btn" href="/auth.html">Sign In / Create Account</a>
      `;
    }

    nav.appendChild(root);
  }

  async function start() {
    try {
      if (!window.Clerk) {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.async = true;
          script.crossOrigin = "anonymous";
          script.setAttribute("data-clerk-publishable-key", KEY);
          script.src = HOST + "/npm/@clerk/clerk-js@6/dist/clerk.browser.js";
          script.onload = resolve;
          script.onerror = reject;
          document.head.appendChild(script);
        });
      }

      await window.Clerk.load();
      render(window.Clerk);

      window.Clerk.addListener(() => {
        document.getElementById("pxAccount")?.remove();
        render(window.Clerk);
      });

    } catch (error) {
      console.error("PAXORA account error:", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
