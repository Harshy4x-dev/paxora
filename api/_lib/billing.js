const { escapeHtml } = require("./email");

function money(amount, currency) {
  const value = Number(amount || 0);
  const code = String(currency || "NGN").toUpperCase();
  try {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency: code, currencyDisplay: "code", maximumFractionDigits: 2 }).format(value);
  } catch {
    return code + " " + value.toLocaleString("en");
  }
}

function receiptDocument({ kind, number, date, customer, description, amount, currency, reference, status, discount, originalAmount, note }) {
  const safe = value => escapeHtml(value == null || value === "" ? "—" : value);
  const code = String(currency || "NGN").toUpperCase();
  const isInvoice = kind === "invoice";
  const issuedDate = date || new Date().toISOString().slice(0, 10);
  const title = isInvoice ? "INVOICE" : "PAYMENT RECEIPT";
  const statusLine = isInvoice ? "PAYMENT DUE" : "PAYMENT CONFIRMED";
  const rows = [];
  if (originalAmount != null && Number(originalAmount) !== Number(amount)) {
    rows.push('<tr><td class="muted">Original amount</td><td class="amount">' + safe(money(originalAmount, code)) + '</td></tr>');
  }
  if (discount != null && Number(discount) > 0) {
    rows.push('<tr><td class="muted">Discount</td><td class="amount discount">−' + safe(money(discount, code)) + '</td></tr>');
  }
  const totalLabel = isInvoice ? "TOTAL AMOUNT DUE" : "TOTAL AMOUNT PAID";
  const text = [
    "PAXORA", "We Create. We Innovate. We Elevate.", title,
    "Document number: " + (number || "—"), "Issue date: " + issuedDate,
    "Customer: " + (customer || "PAXORA customer"),
    ...(isInvoice ? ["Beneficiary: PAXORA ADMIN"] : []),
    "Service / item: " + (description || "PAXORA service"),
    ...(originalAmount != null && Number(originalAmount) !== Number(amount) ? ["Original amount: " + money(originalAmount, code)] : []),
    ...(discount != null && Number(discount) > 0 ? ["Discount: -" + money(discount, code)] : []),
    totalLabel + ": " + money(amount, code),
    "Payment reference: " + (reference || "Not yet generated"),
    "Status: " + statusLine, note || ""
  ].filter(Boolean).join("\n");

  const html = `
  <div style="margin:0;padding:28px 12px;background:#eef2f5;font-family:Arial,Helvetica,sans-serif;color:#142231">
    <div style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #dce3e9">
      <div style="padding:26px 30px;background:#08121e;color:#ffffff">
        <table role="presentation" style="width:100%;border-collapse:collapse"><tr>
          <td style="vertical-align:middle">
            <div style="font-size:25px;font-weight:800;letter-spacing:3px;color:#ffffff">PAXORA</div>
            <div style="font-size:10px;letter-spacing:1.6px;color:#a8b9c7;margin-top:6px">DIGITAL SERVICES</div>
          </td>
          <td style="text-align:right;vertical-align:middle;font-size:11px;line-height:1.7;color:#c5d2dc">OFFICIAL BILLING DOCUMENT<br>paxora.icu</td>
        </tr></table>
      </div>
      <div style="height:4px;background:#53d6c2"></div>
      <div style="padding:30px">
        <table role="presentation" style="width:100%;border-collapse:collapse"><tr>
          <td style="vertical-align:top">
            <div style="font-size:11px;letter-spacing:2px;font-weight:700;color:#168f91">PAXORA ACCOUNT SERVICES</div>
            <div style="font-size:27px;font-weight:800;letter-spacing:1px;margin-top:9px;color:#08121e">${title}</div>
            <div style="font-size:12px;color:#657483;margin-top:6px">We Create. We Innovate. We Elevate.</div>
          </td>
          <td style="text-align:right;vertical-align:top">
            <div style="display:inline-block;padding:8px 11px;border:1px solid ${isInvoice ? "#e5bd69" : "#8bcfc2"};background:${isInvoice ? "#fff8e9" : "#eefaf7"};color:${isInvoice ? "#805b16" : "#126b5e"};font-size:10px;font-weight:800;letter-spacing:1px">${statusLine}</div>
          </td>
        </tr></table>

        <div style="margin-top:26px;padding:16px 18px;background:#f5f7f9;border:1px solid #e3e8ed">
          <table role="presentation" style="width:100%;border-collapse:collapse;font-size:12px;line-height:1.8">
            <tr><td style="color:#71808d;width:42%">DOCUMENT NUMBER</td><td style="text-align:right;font-weight:700;color:#142231;word-break:break-word">${safe(number)}</td></tr>
            <tr><td style="color:#71808d">ISSUE DATE</td><td style="text-align:right;font-weight:700;color:#142231">${safe(issuedDate)}</td></tr>
            ${isInvoice ? '<tr><td style="color:#71808d">BENEFICIARY</td><td style="text-align:right;font-weight:700;color:#142231">PAXORA ADMIN</td></tr>' : '<tr><td style="color:#71808d">PAYMENT REFERENCE</td><td style="text-align:right;font-weight:700;color:#142231;word-break:break-word">' + safe(reference || "—") + '</td></tr>'}
          </table>
        </div>

        <div style="margin-top:25px">
          <div style="font-size:10px;letter-spacing:1.5px;color:#168f91;font-weight:800;margin-bottom:10px">BILLED TO</div>
          <div style="font-size:17px;font-weight:700;color:#08121e">${safe(customer || "PAXORA customer")}</div>
        </div>

        <div style="margin-top:25px">
          <div style="font-size:10px;letter-spacing:1.5px;color:#168f91;font-weight:800;margin-bottom:10px">TRANSACTION DETAILS</div>
          <table role="presentation" style="width:100%;border-collapse:collapse;font-size:12px">
            <tr style="background:#08121e;color:#ffffff"><th style="padding:12px;text-align:left;font-size:10px;letter-spacing:1px">DESCRIPTION</th><th style="padding:12px;text-align:right;font-size:10px;letter-spacing:1px">AMOUNT</th></tr>
            <tr><td style="padding:16px 12px;border-bottom:1px solid #e5eaee;color:#263747">${safe(description || "PAXORA service")}</td><td style="padding:16px 12px;border-bottom:1px solid #e5eaee;text-align:right;font-weight:700;white-space:nowrap">${safe(money(originalAmount != null ? originalAmount : amount, code))}</td></tr>
            ${rows.join("")}
          </table>
        </div>

        <div style="margin-top:18px;padding:20px;background:#08121e;color:#ffffff">
          <table role="presentation" style="width:100%;border-collapse:collapse"><tr>
            <td style="font-size:10px;letter-spacing:1.2px;color:#b9c7d1;font-weight:700">${totalLabel}</td>
            <td style="text-align:right;font-size:22px;font-weight:800;color:#53d6c2;white-space:nowrap">${safe(money(amount, code))}</td>
          </tr></table>
        </div>

        ${note ? '<div style="margin-top:20px;padding:14px 16px;border-left:3px solid #53d6c2;background:#f5f8fa;font-size:12px;line-height:1.6;color:#52616e"><b style="color:#142231">IMPORTANT INFORMATION</b><br>' + safe(note) + '</div>' : ""}
        <div style="margin-top:26px;border-top:1px solid #e2e8ed;padding-top:18px;font-size:11px;line-height:1.7;color:#71808d">
          ${isInvoice ? "This invoice is a request for payment and is not proof of payment. A separate receipt will be issued only after payment has been successfully confirmed." : "This receipt confirms that the payment stated above has been successfully recorded."}
        </div>
      </div>
      <div style="padding:18px 30px;background:#f4f6f8;border-top:1px solid #e1e7ec;text-align:center">
        <div style="font-size:12px;font-weight:700;color:#08121e;letter-spacing:1px">THANK YOU FOR CHOOSING PAXORA</div>
        <div style="font-size:10px;color:#71808d;margin-top:6px">We Create. We Innovate. We Elevate. · paxora.icu</div>
      </div>
    </div>
  </div>`;
  return { html, text };
}

async function sendInvoice(db, { to, number, customer, description, amount, currency, originalAmount, discount, note }) {
  const { sendPaxoraEmailOnce } = require("./email");
  const doc = receiptDocument({ kind: "invoice", number, customer, description, amount, currency, originalAmount, discount, note });
  return sendPaxoraEmailOnce(db, "billing-invoice:" + number + ":customer", {
    to, subject: "PAXORA invoice " + number + " — payment due", html: doc.html, text: doc.text
  });
}

async function sendReceipt(db, { to, number, customer, description, amount, currency, reference, note }) {
  const { sendPaxoraEmailOnce } = require("./email");
  const doc = receiptDocument({ kind: "receipt", number, customer, description, amount, currency, reference, note });
  return sendPaxoraEmailOnce(db, "billing-receipt:" + number + ":customer", {
    to, subject: "PAXORA payment receipt " + number, html: doc.html, text: doc.text
  });
}

module.exports = { money, receiptDocument, sendInvoice, sendReceipt };
