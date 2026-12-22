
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
      #E4E7F5-space: pre-wrap;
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
        <button id="paxora-chat-send" type="submit" aria-label="Send message">➤</button>
      </form>

      <div class="paxora-chat-footer">
        Powered by PAXORA AI
      </div>
    </section>

    <button id="paxora-chat-toggle" aria-label="Open PAXORA AI Assistant">
      ✦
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
    toggle.textContent = "×";
    toggle.setAttribute("aria-label", "Close PAXORA AI Assistant");
    input.focus();
  }

  function closeChat() {
    chatWindow.classList.remove("open");
    toggle.textContent = "✦";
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
    "Hello! 👋 Welcome to PAXORA. I'm your AI assistant. Ask me about our services, pricing, or your next project. How can I help?",
    "bot"
  );

  suggestions.forEach(button => {
    button.addEventListener("click", () => {
      input.value = button.textContent;
      form.requestSubmit();
    });
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const message = input.value.trim();

    if (!message || send.disabled) return;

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
