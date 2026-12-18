const { getFirebaseAdmin, getFirestore } = require("../../api/_lib/firebase-admin");
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed."});}
 try{
  const authz=String(req.headers.authorization||"");const token=authz.startsWith("Bearer ")?authz.slice(7):"";
  if(!token)return res.status(401).json({error:"Sign in to your PAXORA account to submit a support ticket."});
  const admin=getFirebaseAdmin();const user=await admin.auth().verifyIdToken(token);
  const body=req.body||{};const subject=String(body.subject||"").trim();const category=String(body.category||"General").trim();const message=String(body.message||"").trim();
  if(!subject||subject.length>160||!message||message.length>5000)return res.status(400).json({error:"Provide a subject and message (up to 5,000 characters)."});
  const ref=await getFirestore().collection("supportTickets").add({subject,category,message,userId:user.uid,email:String(user.email||""),status:"open",createdAt:admin.firestore.FieldValue.serverTimestamp(),updatedAt:admin.firestore.FieldValue.serverTimestamp()});
  return res.status(201).json({ticketId:ref.id,message:"Support request submitted. Keep your ticket reference."});
 }catch(e){console.error("Support ticket API:",e.message);return res.status(500).json({error:"Could not submit your support request."});}
};