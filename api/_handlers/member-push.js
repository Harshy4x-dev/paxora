const crypto=require("crypto");
const {getFirebaseAdmin,getFirestore}=require("../_lib/firebase-admin");
const send=(res,status,data)=>res.status(status).json(data);
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0");
 if(!["POST","DELETE"].includes(req.method)){res.setHeader("Allow","POST, DELETE");return send(res,405,{error:"Method not allowed."});}
 try{
  const header=String(req.headers.authorization||"");
  if(!header.startsWith("Bearer "))return send(res,401,{error:"Sign in to manage message notifications."});
  const admin=getFirebaseAdmin(),user=await admin.auth().verifyIdToken(header.slice(7));
  if(!user.email_verified)return send(res,403,{error:"Verify your PAXORA email first."});
  const token=String((req.body||{}).token||"").trim();
  if(token.length<40||token.length>4096)return send(res,400,{error:"A valid notification token is required."});
  const id=crypto.createHash("sha256").update(token).digest("hex");
  const ref=getFirestore().collection("memberPushTokens").doc(user.uid).collection("tokens").doc(id);
  if(req.method==="POST")await ref.set({token,updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
  else await ref.delete();
  return send(res,200,{success:true});
 }catch(error){console.error("PAXORA member push:",error.message);return send(res,500,{error:"Notification settings are temporarily unavailable."});}
};