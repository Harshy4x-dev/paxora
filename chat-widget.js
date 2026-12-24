
(() => {
  if (document.getElementById("paxora-ai")) return;

  const style = document.createElement("style");

  style.textContent = `
    #paxora-ai {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 9998;
      font-family: "DM Sans", Arial, sans-serif;
    }

    #paxora-ai * {
      box-sizing: border-box;
    }

    #paxora-chat-toggle {
      width: 62px;
      height: 62px;
      border-radius: 50%;
      border: 1px solid rgba(190,198,235,.35);
      background: linear-gradient(135deg, #8E9FFF, #2F4BD6);
      color: #0E1322;
      font-size: 25px;
      cursor: pointer;
      box-shadow: 0 10px 35px rgba(0,0,0,.35);
      transition: .25s ease;
    }

    #paxora-chat-toggle:hover {
      transform: translateY(-4px);
    }

    #paxora-chat-window {
      position: absolute;
      right: 0;
      bottom: 78px;
      width: min(370px, calc(100vw - 30px));
      height: min(540px, calc(100dvh - 120px));
      display: none;
      flex-direction: column;
      overflow: hidden;
      border: 1px solid rgba(190,198,235,.15);
      border-radius: 22px;
      background: #0E1322;
      box-shadow: 0 20px 65px rgba(0,0,0,.48);
    }

    #paxora-chat-window.open {
      display: flex;
      animation: paxoraChatIn .2s ease;
    }

    @keyframes paxoraChatIn {
      from { opacity: 0; transform: translateY(12px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .paxora-chat-header {
      padding: 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      background: linear-gradient(120deg, #20294A, #171E31);
      border-bottom: 1px solid rgba(190,198,235,.1);
    }

    .paxora-chat-brand {
      color: #E4E7F5;
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 1px;
    }

    .paxora-chat-brand span {
      color: #8E9FFF;
    }

    .paxora-chat-status {
      color: #AEB7CF;
      font-size: 11px;
      margin-top: 3px;
    }

    #paxora-chat-close {
      border: 0;
      background: transparent;
      color: #E4E7F5;
      font-size: 25px;
      cursor: pointer;
      padding: 3px 8px;
    }

    #paxora-chat-messages {
      flex: 1;
      overflow-y: auto;
      padding: 17px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      scroll-behavior: smooth;
    }

    .paxora-message {
      max-width: 87%;
      padding: 11px 13px;
      border-radius: 15px;
      font-size: 13px;
      line-height: 1.65;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    .paxora-message.bot {
      align-self: flex-start;
      background: #202944;
      color: #E4E7F5;
      border-bottom-left-radius: 4px;
    }

    .paxora-message.user {
      align-self: flex-end;
      background: rgba(142,159,255,.17);
      border: 1px solid rgba(142,159,255,.22);
      color: #E4E7F5;
      border-bottom-right-radius: 4px;
    }

    .paxora-chat-suggestions {
      padding: 0 15px 12px;
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
    }

    .paxora-chat-suggestions button {
      border: 1px solid rgba(142,159,255,.3);
      background: rgba(142,159,255,.07);
      color: #B9C4FF;
      border-radius: 20px;
      padding: 7px 10px;
      font-size: 11px;
      cursor: pointer;
    }

    .paxora-chat-form {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px;
      border-top: 1px solid rgba(190,198,235,.1);
      background: #121A30;
    }

    #paxora-chat-input {
      flex: 1;
      min-width: 0;
      padding: 12px;
      border-radius: 12px;
      border: 1px solid rgba(190,198,235,.13);
      outline: none;
      background: #171E31;
      color: #E4E7F5;
      font: inherit;
      font-size: 13px;
    }

    #paxora-chat-input:focus {
      border-color: #8E9FFF;
    }

    #paxora-chat-send {
      width: 43px;
      height: 43px;
      flex-shrink: 0;
      border: 0;
      border-radius: 12px;
      background: #8E9FFF;
      color: #0E1322;
      font-size: 19px;
      font-weight: 800;
      cursor: pointer;
    }

    #paxora-chat-send:disabled {
      opacity: .5;
      cursor: not-allowed;
    }

    .paxora-chat-footer {
      padding: 0 12px 10px;
      background: #121A30;
      text-align: center;
      color: #8E9AB8;
      font-size: 10px;
    }

    @media (max-width: 480px) {
      #paxora-ai {
        right: 14px;
        bottom: 14px;
      }

      #paxora-chat-window {
        position: fixed;
        right: 10px;
        bottom: 86px;
        width: calc(100vw - 20px);
        height: min(570px, calc(100dvh - 110px));
      }
    }

    /* Expanded Black Ember AI conversation workspace */
    #paxora-ai{right:24px;bottom:22px}
    #paxora-chat-toggle{width:64px;height:64px;display:grid;place-items:center;border:1px solid rgba(231,198,110,.65);background:linear-gradient(135deg,#FF5E00,#B94300 58%,#E7C66E);color:#050505;font-size:24px;box-shadow:0 12px 38px rgba(255,94,0,.24),inset 0 1px rgba(255,255,255,.35)}
    #paxora-chat-toggle svg{width:27px;height:27px;display:block}#paxora-chat-send svg{width:21px;height:21px;display:block;margin:auto}
    #paxora-chat-window{width:min(570px,calc(100vw - 36px));height:min(760px,calc(100dvh - 112px));bottom:86px;right:0;border:1px solid rgba(231,198,110,.3);border-radius:24px;background:linear-gradient(150deg,#15110d,#070707 70%);box-shadow:0 28px 90px rgba(0,0,0,.65),0 0 34px rgba(255,94,0,.09)}
    .paxora-chat-header{min-height:78px;padding:20px 22px;background:linear-gradient(115deg,rgba(255,94,0,.19),rgba(231,198,110,.07),rgba(12,10,8,.94));border-bottom:1px solid rgba(231,198,110,.2)}
    .paxora-chat-brand{color:#F5F1EC;font:800 17px Manrope,"DM Sans",sans-serif;letter-spacing:1.3px}
    .paxora-chat-brand span{color:#FF5E00}.paxora-chat-status{color:#AAA39A;font-size:11px}#paxora-chat-close{color:#E7C66E}
    #paxora-chat-messages{padding:22px;gap:15px;overscroll-behavior:contain}
    .paxora-message{max-width:88%;padding:14px 16px;border-radius:17px;font-size:14px;line-height:1.7}
    .paxora-message.bot{background:rgba(255,255,255,.055);border:1px solid rgba(231,198,110,.14);color:#F5F1EC;border-bottom-left-radius:5px}
    .paxora-message.user{background:linear-gradient(130deg,rgba(255,94,0,.24),rgba(231,198,110,.13));border:1px solid rgba(255,94,0,.3);color:#FFF8F1;border-bottom-right-radius:5px}
    .paxora-chat-suggestions{padding:0 18px 14px;gap:8px}
    .paxora-chat-suggestions button{border:1px solid rgba(231,198,110,.24);background:rgba(231,198,110,.06);color:#E7C66E;padding:9px 12px;font-size:11px}
    .paxora-chat-form{padding:15px 16px;background:rgba(15,12,10,.98);border-top:1px solid rgba(231,198,110,.18);align-items:center}
    #paxora-chat-input{min-height:48px;padding:14px 15px;background:#090807;border:1px solid rgba(231,198,110,.2);border-radius:14px;color:#F5F1EC;font-size:14px}
    #paxora-chat-input:focus{border-color:#FF5E00;box-shadow:0 0 0 3px rgba(255,94,0,.11)}
    #paxora-chat-send{width:48px;height:48px;border-radius:14px;background:linear-gradient(135deg,#FF5E00,#D94D00);color:#fff}
    .paxora-chat-footer{padding:0 14px 12px;background:#0F0C0A;color:#8F8378}
    #paxora-chat-window.has-conversation .paxora-chat-suggestions{display:none}
    @media(max-width:600px){#paxora-ai{right:14px;bottom:14px}#paxora-chat-window{position:fixed;right:10px;bottom:86px;width:calc(100vw - 20px);height:calc(100dvh - 112px);max-height:none;border-radius:21px}#paxora-chat-messages{padding:16px;gap:12px}.paxora-message{max-width:92%;font-size:13px}.paxora-chat-header{min-height:68px;padding:16px}.paxora-chat-suggestions{flex-wrap:nowrap;overflow-x:auto}.paxora-chat-suggestions button{white-space:nowrap;flex-shrink:0}}

  `;

  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "paxora-ai";

  root.innerHTML = `
    <section id="paxora-chat-window" aria-label="PAXORA AI Assistant">
      <header class="paxora-chat-header">
        <div>
          <div class="paxora-chat-brand">PAX<span>ORA</span> AI</div>
          <div class="paxora-chat-status">Your digital assistant</div>
        </div>
        <button id="paxora-chat-close" aria-label="Close chat">×</button>
      </header>

      <div id="paxora-chat-messages" aria-live="polite"></div>

      <div class="paxora-chat-suggestions">
        <button type="button">What services do you offer?</button>
        <button type="button">How much do websites cost?</button>
        <button type="button">I have a project idea</button>
      </div>

      <form class="paxora-chat-form" id="paxora-chat-form">
        <input
          id="paxora-chat-input"
          type="text"
          placeholder="Ask PAXORA anything..."
          maxlength="1500"
          autocomplete="off"
          aria-label="Your message"
          required
        >
        <button id="paxora-chat-send" type="submit" aria-label="Send message"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12 20 4l-5.5 16-3-6.5L4 12Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m11.5 13.5 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
      </form>

      <div class="paxora-chat-footer">
        Powered by PAXORA AI
      </div>
    </section>

    <button id="paxora-chat-toggle" aria-label="Open PAXORA AI Assistant">
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.8 14.5 9.5 21.2 12l-6.7 2.5L12 21.2l-2.5-6.7L2.8 12l6.7-2.5L12 2.8Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.1" fill="currentColor"/></svg>
    </button>
  `;

  document.body.appendChild(root);

  const chatWindow = document.getElementById("paxora-chat-window");
  const toggle = document.getElementById("paxora-chat-toggle");
  const close = document.getElementById("paxora-chat-close");
  const messagesBox = document.getElementById("paxora-chat-messages");
  const form = document.getElementById("paxora-chat-form");
  const input = document.getElementById("paxora-chat-input");
  const send = document.getElementById("paxora-chat-send");
  const suggestions = root.querySelectorAll(".paxora-chat-suggestions button");

  const conversation = [];

  function addMessage(text, sender) {
    const message = document.createElement("div");
    message.className = "paxora-message " + sender;
    message.textContent = text;
    messagesBox.appendChild(message);
    messagesBox.scrollTop = messagesBox.scrollHeight;
    return message;
  }

  function openChat() {
    chatWindow.classList.add("open");
    toggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    toggle.setAttribute("aria-label", "Close PAXORA AI Assistant");
    input.focus();
  }

  function closeChat() {
    chatWindow.classList.remove("open");
    toggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.8 14.5 9.5 21.2 12l-6.7 2.5L12 21.2l-2.5-6.7L2.8 12l6.7-2.5L12 2.8Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.1" fill="currentColor"/></svg>';
    toggle.setAttribute("aria-label", "Open PAXORA AI Assistant");
  }

  toggle.addEventListener("click", () => {
    chatWindow.classList.contains("open") ? closeChat() : openChat();
  });

  close.addEventListener("click", closeChat);

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeChat();
  });

  addMessage(
    "Hello! Welcome to PAXORA. I'm your AI assistant. Ask me about our services, pricing, or your next project. How can I help?",
    "bot"
  );

  suggestions.forEach(button => {
    button.addEventListener("click", () => {
      chatWindow.classList.add("has-conversation");
      input.value = button.textContent;
      form.requestSubmit();
    });
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const message = input.value.trim();

    if (!message || send.disabled) return;

    chatWindow.classList.add("has-conversation");
    addMessage(message, "user");
    conversation.push({ role: "user", content: message });

    input.value = "";
    send.disabled = true;

    const loading = addMessage("PAXORA AI is thinking...", "bot");

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          messages: conversation
        })
      });

      const data = await response.json();

      loading.remove();

      if (!response.ok) {
        throw new Error(data.error || "Unable to connect.");
      }

      if (typeof data.reply !== "string" || !data.reply.trim()) {
        throw new Error("The assistant returned an empty response.");
      }

      addMessage(data.reply, "bot");

      conversation.push({
        role: "assistant",
        content: data.reply
      });

    } catch (error) {
      loading.remove();

      conversation.pop();

      addMessage(
        error.message || "Something went wrong. Please try again.",
        "bot"
      );

    } finally {
      send.disabled = false;
      input.focus();
    }
  });
})();
