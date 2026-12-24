const handlers = {
  coupons: require("../lib/apiHandlers/coupons"),
  "support-ticket": require("../lib/apiHandlers/support-ticket"),
  insights: require("../lib/apiHandlers/insights"),
  "store-catalogue": require("../lib/apiHandlers/store-catalogue"),
  "academy-admin-courses": require("./_handlers/academy-admin-courses"),
  "academy-progress": require("./_handlers/academy-progress"),
  "academy-course-pack": require("./_handlers/academy-course-pack"),
  "academy-create-payment": require("./_handlers/academy-create-payment"),
  "academy-enroll-free": require("./_handlers/academy-enroll-free"),
  "academy-redeem-access": require("./_handlers/academy-redeem-access"),
  "academy-verify-payment": require("./_handlers/academy-verify-payment"),
  chat: require("./_handlers/chat"),
  "create-virtual-account": require("./_handlers/create-virtual-account"),
  "flutterwave-webhook": require("./_handlers/flutterwave-webhook"),
  "insights-admin": require("./_handlers/insights-admin"),
  "store-products": require("./_handlers/store-products"),
  "store-upload": require("./_handlers/store-upload"),
  "store-create-payment": require("./_handlers/store-create-payment"),
  "store-verify-payment": require("./_handlers/store-verify-payment"),
  "store-download": require("./_handlers/store-download"),
  "store-my-purchases": require("./_handlers/store-my-purchases"),
  "store-my-invoices": require("./_handlers/store-my-invoices"),
  "wallet-pay": require("./_handlers/wallet-pay"),
  "wallet-transfer": require("./_handlers/wallet-transfer"),
  "service-catalogue-admin": require("./_handlers/service-catalogue-admin"),
  "service-catalogue-public": require("./_handlers/service-catalogue-public"),
  "admin-dashboard-overview": require("./_handlers/admin-dashboard-overview"),
  "wallet-admin-overview": require("./_handlers/wallet-admin-overview"),
  "finance-admin-overview": require("./_handlers/finance-admin-overview"),
  "service-invoice-issue": require("./_handlers/service-invoice-issue"),
  "service-invoice-pay": require("./_handlers/service-invoice-pay"),
  "service-invoice-create-payment": require("./_handlers/service-invoice-create-payment"),
  "service-invoice-verify-payment": require("./_handlers/service-invoice-verify-payment"),
  "service-invoice-email": require("./_handlers/service-invoice-email"),
  "business-portal": require("./_handlers/business-portal"),
  "member-profile": require("./_handlers/member-profile"),
  "member-connections": require("./_handlers/member-connections"),
  "member-push": require("./_handlers/member-push"),
  "enquiry-notification": require("./_handlers/enquiry-notification"),
  "project-notification": require("./_handlers/project-notification"),
  "account-notification": require("./_handlers/account-notification"),
  "loyalty-notification": require("./_handlers/loyalty-notification"),
  "referral-notification": require("./_handlers/referral-notification"),
  "referral-reward-approve": require("./_handlers/referral-reward-approve"),
  "referral-code-lookup": require("./_handlers/referral-code-lookup")
};

module.exports = async function handler(req, res) {
  let route = req.query?.route;
  if (Array.isArray(route)) route = route.join("/");
  if (!route && req.url) {
    route = String(req.url).split("?")[0].replace(/^\/api\/?/, "");
  }
  route = String(route || "").replace(/^\/+|\/+$/g, "");

  const fn = handlers[route];
  if (!fn) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(404).json({ error: "API route not found." });
  }
  return fn(req, res);
};
