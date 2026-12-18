const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const ADMIN_UID = "ZhH0ahUDdgTppa7l1aimdDO89nx1";
const send = (res, status, data) => res.status(status).json(data);

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET","POST","PATCH","DELETE"].includes(req.method)) return send(res,405,{error:"Method not allowed."});
  try {
    const authz=String(req.headers.authorization||"");
    const token=authz.startsWith("Bearer ")?authz.slice(7):"";
    if(!token)return send(res,401,{error:"Authentication required."});
    const admin=getFirebaseAdmin();
    const user=await admin.auth().verifyIdToken(token);
    if(user.uid!==ADMIN_UID)return send(res,403,{error:"Master Admin access required."});
    const db=getFirestore(), ref=db.collection("insightsArticles"), body=req.body||{};
    if(req.method==="GET"){
      const snap=await ref.get();
      return send(res,200,{articles:snap.docs.map(d=>({id:d.id,...d.data()}))});
    }
    if(req.method==="POST"){
      const title=String(body.title||"").trim(), category=String(body.category||"Technology").trim(), summary=String(body.summary||"").trim(), content=String(body.content||"").trim();
      if(!title||title.length>160||!summary||summary.length>500||!content||content.length>20000)return send(res,400,{error:"Title, summary (max 500 chars) and article content are required."});
      const status=body.status==="published"?"published":"draft";
      const doc=await ref.add({title,category,summary,content,status,createdAt:admin.firestore.FieldValue.serverTimestamp(),updatedAt:admin.firestore.FieldValue.serverTimestamp(),createdBy:user.uid});
      return send(res,201,{id:doc.id,message:"Article saved as draft."});
    }
    const id=String(body.id||"").trim(); if(!id)return send(res,400,{error:"Article ID is required."});
    if(req.method==="PATCH"){
      const status=String(body.status||"");if(!["draft","published"].includes(status))return send(res,400,{error:"Invalid status."});
      await ref.doc(id).update({status,updatedAt:admin.firestore.FieldValue.serverTimestamp(),updatedBy:user.uid});return send(res,200,{message:status==="published"?"Article published.":"Article moved to draft."});
    }
    await ref.doc(id).delete();return send(res,200,{message:"Article deleted."});
  }catch(error){console.error("Insights admin API:",error.message);return send(res,500,{error:error.message||"Insights request failed."});}
};