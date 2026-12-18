const handlers = {
  coupons: require("../lib/apiHandlers/coupons"),
  "support-ticket": require("../lib/apiHandlers/support-ticket"),
  insights: require("../lib/apiHandlers/insights"),
  "store-catalogue": require("../lib/apiHandlers/store-catalogue")
};
module.exports = async function handler(req,res) {
  let route=req.query?.route;
  if(Array.isArray(route)) route=route.join("/");
  if(!route && req.url) route=String(req.url).split("?")[0].replace(/^\\/api\\/?/,"");
  route=String(route||"").replace(/^\\/+|\\/+$/g,"");
  const fn=handlers[route];
  if(!fn){res.setHeader("Cache-Control","no-store");return res.status(404).json({error:"API route not found."});}
  return fn(req,res);
};