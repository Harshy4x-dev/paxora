const { escapeHtml } = require("./email");

function money(amount, currency) {
  const value = Number(amount || 0);
  const code = String(currency || "NGN").toUpperCase();
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "code" }).format(value);
  } catch {
    return code + " " + value.toLocaleString("en");
  }
}

function receiptDocument({ kind, number, date, customer, description, amount, currency, reference, status, discount, originalAmount, note }) {
  const safe = escapeHtml;
  const code = String(currency || "NGN").toUpperCase();
  const rows = [];
  if (originalAmount != null && Number(originalAmount) !== Number(amount)) {
    rows.push("<tr><td>Original price</td><td style=\"text-align:right\">" + safe(money(originalAmount, code)) + "</td></tr>");
  }
  if (discount != null && Number(discount) > 0) {
    rows.push("<tr><td>Discount</td><td style=\"text-align:right\">-" + safe(money(discount, code)) + "</td></tr>");
  }
  rows.push("<tr><td><b>" + (kind === "invoice" ? "Amount due" : "Amount paid") + "</b></td><td style=\"text-align:right\"><b>" + safe(money(amount, code)) + "</b></td></tr>");
  const title = kind === "invoice" ? "INVOICE" : "PAYMENT RECEIPT";
  const statusLine = kind === "invoice" ? "PAYMENT DUE" : "PAYMENT CONFIRMED";
  const text = [
    "PAXORA DIGITAL",
    "We Create. We Innovate. We Elevate.",
    title,
    "Number: " + (number || "—"),
    "Date: " + (date || new Date().toISOString().slice(0, 10)),
    "Customer: " + (customer || "PAXORA customer"),
    "Description: " + (description || "PAXORA service"),
    "Amount: " + money(amount, code),
    "Reference: " + (reference || "—"),
    "Status: " + statusLine,
    note || ""
  ].filter(Boolean).join("\n");
  const html = '<div style="background:#fff;color:#111;font-family:Arial,Helvetica,sans-serif;max-width:620px;margin:0 auto;padding:24px;border:1px solid #ddd">' +
    '<div style="text-align:center"><div style="font-size:24px;font-weight:700;letter-spacing:1px">PAXORA DIGITAL</div><div style="font-size:12px;margin-top:4px">We Create. We Innovate. We Elevate.</div></div>' +
    '<hr style="border:0;border-top:1px dashed #555;margin:20px 0"><h2 style="text-align:center;font-size:20px;margin:0 0 18px">' + title + '</h2>' +
    '<table style="width:100%;border-collapse:collapse;line-height:1.7"><tr><td>Number</td><td style="text-align:right"><b>' + safe(number || "—") + '</b></td></tr><tr><td>Date</td><td style="text-align:right">' + safe(date || new Date().toISOString().slice(0,10)) + '</td></tr><tr><td>Customer</td><td style="text-align:right">' + safe(customer || "PAXORA customer") + '</td></tr><tr><td>Service / Item</td><td style="text-align:right">' + safe(description || "PAXORA service") + '</td></tr></table>' +
    '<hr style="border:0;border-top:1px dashed #555;margin:16px 0"><table style="width:100%;border-collapse:collapse;line-height:1.9">' + rows.join("") + '</table>' +
    '<hr style="border:0;border-top:1px dashed #555;margin:16px 0"><div>Payment reference: <b>' + safe(reference || "—") + '</b></div><div style="margin-top:8px"><b>Status: ' + statusLine + '</b></div>' +
    (note ? '<p style="font-size:12px;color:#444">' + safe(note) + '</p>' : '') +
    '<hr style="border:0;border-top:1px dashed #555;margin:18px 0"><div style="text-align:center;font-size:13px">Thank you for choosing PAXORA Digital.<br>https://paxora.icu</div></div>';
  return { html, text };
}

async function sendInvoice(db, { to, number, customer, description, amount, currency, originalAmount, discount, note }) {
  const { emailLayout, sendPaxoraEmailOnce } = require("./email");
  const doc = receiptDocument({ kind:"invoice", number, customer, description, amount, currency, originalAmount, discount, note });
  return sendPaxoraEmailOnce(db, "billing-invoice:" + number + ":customer", {
    to, subject: "PAXORA invoice " + number + " — payment due", html: doc.html, text: doc.text
  });
}

async function sendReceipt(db, { to, number, customer, description, amount, currency, reference, note }) {
  const doc = receiptDocument({ kind:"receipt", number, customer, description, amount, currency, reference, note });
  return sendPaxoraEmailOnce(db, "billing-receipt:" + number + ":customer", {
    to, subject: "PAXORA payment receipt " + number, html: doc.html, text: doc.text
  });
}

module.exports = { money, receiptDocument, sendInvoice, sendReceipt };
