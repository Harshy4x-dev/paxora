const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const MOODS=new Set(["Focused","Creating","Happy","Chilling","Busy","Learning","Gaming","Offline"]);
const send=(res,status,data)=>res.status(status).json(data);
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0");
 if(!["GET","POST"].includes(req.method)){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
 try{
  const header=String(req.headers.authorization||"");if(!header.startsWith("Bearer "))return send(res,401,{error:"Sign in to access your member profile."});
  const admin=getFirebaseAdmin(),user=await admin.auth().verifyIdToken(header.slice(7));if(!user.email_verified)return send(res,403,{error:"Verify your PAXORA email first."});
  const ref=getFirestore().collection("memberProfiles").doc(user.uid);
  if(req.method==="GET"){const snap=await ref.get(),data=snap.exists?snap.data():{},authUser=await admin.auth().getUser(user.uid);const displayName=typeof data.displayName==="string"&&data.displayName?data.displayName:(authUser.displayName||"PAXORA Member");const photoURL=typeof data.photoURL==="string"&&data.photoURL?data.photoURL:(authUser.photoURL||"");await ref.set({displayName,displayNameLower:displayName.toLowerCase(),photoURL,updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});return send(res,200,{profile:{bio:typeof data.bio==="string"?data.bio:"",mood:MOODS.has(data.mood)?data.mood:"Focused",status:typeof data.status==="string"?data.status:"",displayName,photoURL,updatedAt:data.updatedAt&&typeof data.updatedAt.toDate==="function"?data.updatedAt.toDate().toISOString():null}});}
  const body=req.body||{},update={updatedAt:admin.firestore.FieldValue.serverTimestamp()};
  if(Object.prototype.hasOwnProperty.call(body,"displayName")){if(typeof body.displayName!=="string"||body.displayName.trim().length<2||body.displayName.trim().length>60)return send(res,400,{error:"Display name must be 2–60 characters."});update.displayName=body.displayName.trim();update.displayNameLower=body.displayName.trim().toLowerCase();}
  if(Object.prototype.hasOwnProperty.call(body,"photoURL")){if(typeof body.photoURL!=="string"||body.photoURL.length>2048|| (body.photoURL&&!/^https:\/\/(firebasestorage\.googleapis\.com|storage\.googleapis\.com)\//.test(body.photoURL)))return send(res,400,{error:"Profile photo URL is not valid."});update.photoURL=body.photoURL;}
  if(Object.prototype.hasOwnProperty.call(body,"bio")){if(typeof body.bio!=="string"||body.bio.length>180)return send(res,400,{error:"Bio must be 180 characters or fewer."});update.bio=body.bio.trim();}
  if(Object.prototype.hasOwnProperty.call(body,"mood")){if(!MOODS.has(body.mood))return send(res,400,{error:"Choose a valid mood."});update.mood=body.mood;}
  if(Object.prototype.hasOwnProperty.call(body,"status")){if(typeof body.status!=="string"||body.status.length>80)return send(res,400,{error:"Status must be 80 characters or fewer."});update.status=body.status.trim();}
  if(Object.prototype.hasOwnProperty.call(body,"discoverable")){if(typeof body.discoverable!=="boolean")return send(res,400,{error:"Choose a valid discovery setting."});update.discoverable=body.discoverable;}
  if(Object.keys(update).length===1)return send(res,400,{error:"No profile changes were supplied."});
  await ref.set(update,{merge:true});return send(res,200,{success:true});
 }catch(error){console.error("PAXORA member profile:",error.message);return send(res,500,{error:"Your member profile is temporarily unavailable."});}
};