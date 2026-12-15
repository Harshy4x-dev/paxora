
(() => {
  const pricing = {
    "Web & Software Development": {
      price: "₦30,000 – ₦250,000+",
      details: "Landing pages ₦30,000 · Business websites ₦65,000 · Premium websites ₦120,000 · E-commerce ₦160,000 · Custom applications ₦250,000+."
    },
    "Mobile App Development": {
      price: "Custom Quote",
      details: "Pricing depends on features, platforms, integrations and complexity."
    },
    "UI/UX & Product Design": {
      price: "₦20,000+",
      details: "Final pricing depends on screens, design complexity and requirements."
    },
    "Branding & Creative Design": {
      price: "₦10,000 – ₦25,000+",
      details: "Logo design ₦10,000+ · Complete brand identity ₦25,000+."
    },
    "Branding & Graphic Design": {
      price: "₦10,000 – ₦25,000+",
      details: "Logo design ₦10,000+ · Complete brand identity ₦25,000+."
    },
    "Digital Marketing & Growth": {
      price: "SEO from ₦15,000+",
      details: "Social media management and campaigns receive custom quotes."
    },
    "Automation & IT Solutions": {
      price: "Custom Quote",
      details: "Pricing depends on workflows, integrations and technical requirements."
    },
    "Automation & IT Consultancy": {
      price: "Custom Quote",
      details: "Pricing depends on workflows, integrations and technical requirements."
    }
  };

  const style = document.createElement("style");
  style.textContent = `
    .service-price-reveal {
      display: none;
      margin-top: 18px;
      padding: 17px;
      border: 1px solid rgba(83,214,194,.25);
      border-radius: 14px;
      background: rgba(83,214,194,.06);
    }
    .service-card.price-open .service-price-reveal {
      display: block;
      animation: priceReveal .25s ease;
    }
    .service-price-reveal strong {
      display: block;
      color: #53d6c2;
      font-size: 19px;
      margin-bottom: 7px;
    }
    .service-price-reveal p {
      color: #9aaab8;
      font-size: 12px;
      line-height: 1.8;
    }
    .service-price-toggle {
      display: inline-flex;
      margin-top: 18px;
      padding: 10px 16px;
      border: 1px solid rgba(83,214,194,.4);
      border-radius: 30px;
      color: #53d6c2;
      background: rgba(83,214,194,.07);
      cursor: pointer;
      font-size: 12px;
      font-weight: 700;
    }
    @keyframes priceReveal {
      from { opacity: 0; transform: translateY(-7px); }
      to { opacity: 1; transform: translateY(0); }
    }
  `;
  document.head.appendChild(style);

  document.querySelectorAll(".service-card").forEach(card => {
    const heading = card.querySelector("h3");
    if (!heading) return;

    const name = heading.textContent.trim();
    const item = pricing[name];
    if (!item) return;

    const reveal = document.createElement("div");
    reveal.className = "service-price-reveal";
    reveal.innerHTML = `
      <strong>${item.price}</strong>
      <p>${item.details}</p>
    `;

    const existingPrice = card.querySelector(".service-price");
    if (existingPrice) {
      existingPrice.hidden = true;
    }

    const button = document.createElement("button");
    button.type = "button";
    button.className = "service-price-toggle";
    button.textContent = "View Price +";
    button.setAttribute("aria-expanded", "false");

    button.addEventListener("click", () => {
      const open = card.classList.toggle("price-open");
      button.textContent = open ? "Hide Price −" : "View Price +";
      button.setAttribute("aria-expanded", String(open));

      if (existingPrice) {
        existingPrice.hidden = open;
      }
    });

    card.appendChild(button);
    card.appendChild(reveal);
  });
})();
