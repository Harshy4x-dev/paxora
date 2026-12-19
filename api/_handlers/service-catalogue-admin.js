const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const ADMIN_UID = "ZhH0ahUDdgTppa7l1aimdDO89nx1";
const send = (res, status, data) => res.status(status).json(data);
const SERVICES = [
  {
    "id": "web-software",
    "name": "Web & Software Development",
    "price": "₦30,000 – ₦250,000+",
    "description": "Functional, responsive and scalable digital platforms designed around your business needs."
  },
  {
    "id": "mobile-app",
    "name": "Mobile App Development",
    "price": "Custom Quote",
    "description": "Mobile experiences that make your products and services accessible wherever your customers are."
  },
  {
    "id": "ui-ux",
    "name": "UI/UX & Product Design",
    "price": "₦20,000+",
    "description": "User-focused digital experiences that make products intuitive, accessible and enjoyable."
  },
  {
    "id": "branding",
    "name": "Branding & Creative Design",
    "price": "₦10,000 – ₦25,000+",
    "description": "Visual communication that gives your business a distinctive and consistent identity."
  },
  {
    "id": "digital-marketing",
    "name": "Digital Marketing & Growth",
    "price": "Digital strategies that help brands reach audiences, build visibility and grow.",
    "description": "Social media management and campaigns receive custom quotes."
  },
  {
    "id": "automation-it",
    "name": "Automation & IT Solutions",
    "price": "Custom Quote",
    "description": "Practical technology solutions that simplify operations and improve the way businesses work."
  }
];

module.exports = async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  if(req.method==="OPTIONS"){res.setHeader("Allow","GET,PATCH,OPTIONS");return res.status(204).end();}
  if(!["GET","PATCH"].includes(req.method)){res.setHeader("Allow","GET,PATCH,OPTIONS");return send(res,405,{error:"Method not allowed."});}
  try{
    const authz=String(req.headers.authorization||"");
    const token=authz.startsWith("Bearer ")?authz.slice(7):"";
    if(!token)return send(res,401,{error:"Authentication required."});
    const admin=getFirebaseAdmin(), user=await admin.auth().verifyIdToken(token);
    if(user.uid!==ADMIN_UID)return send(res,403,{error:"Master Admin access required."});
    const db=getFirestore(), ref=db.collection("paxoraServices");
    if(req.method==="GET"){
      const batch=db.batch();
      const refs=SERVICES.map(s=>ref.doc(s.id));
      const snaps=await db.getAll(...refs);
      snaps.forEach((snap,i)=>{if(!snap.exists)batch.set(refs[i],{...SERVICES[i],visible:true,updatedAt:admin.firestore.FieldValue.serverTimestamp()});});
      if(snaps.some(s=>!s.exists))await batch.commit();
      const final=await Promise.all(refs.map(r=>r.get()));
      return send(res,200,{services:final.map(s=>({id:s.id,...s.data()}))});
    }
    const id=String(req.body?.id||"").trim(), description=String(req.body?.description??"").trim(), visible=req.body?.visible;
    if(!SERVICES.some(s=>s.id===id))return send(res,400,{error:"Unknown service."});
    if(description.length>1500)return send(res,400,{error:"Description must be 1,500 characters or fewer."});
    if(typeof visible!=="boolean")return send(res,400,{error:"Visibility must be true or false."});
    await ref.doc(id).set({description,visible,updatedBy:user.uid,updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
    return send(res,200,{message:"Service catalogue settings saved."});
  }catch(error){console.error("Service catalogue admin API:",error.message);return send(res,500,{error:error.message||"Service catalogue request failed."});}
};