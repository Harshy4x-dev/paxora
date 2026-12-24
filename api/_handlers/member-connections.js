const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const send=(res,status,data)=>res.status(status).json(data);
const clean=value=>String(value||"").trim();
const safeTime=value=>value&&typeof value.toDate==="function"?value.toDate().toISOString():null;
const blockId=(a,b)=>a+"_"+b;
async function blockState(db,a,b){
 const [ab,ba]=await Promise.all([db.collection("memberBlocks").doc(blockId(a,b)).get(),db.collection("memberBlocks").doc(blockId(b,a)).get()]);
 return {isBlockedByMe:ab.exists,blockedMe:ba.exists,blocked:ab.exists||ba.exists};
}
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0");
 if(req.method!=="POST"){res.setHeader("Allow","POST");return send(res,405,{error:"Method not allowed."});}
 try{
  const header=String(req.headers.authorization||"");
  if(!header.startsWith("Bearer "))return send(res,401,{error:"Sign in to manage PAXORA connections."});
  const admin=getFirebaseAdmin(),user=await admin.auth().verifyIdToken(header.slice(7));
  if(!user.email_verified)return send(res,403,{error:"Verify your PAXORA email before managing connections."});
  const db=getFirestore(),conversations=db.collection("memberConversations"),uid=user.uid;
  const body=req.body||{},action=clean(body.action);
  if(action==="search-members"){
   const term=clean(body.query).toLowerCase();
   if(term.length<2||term.length>50)return send(res,400,{error:"Enter at least two characters to find a member."});
   const found=await db.collection("memberProfiles").orderBy("displayNameLower").startAt(term).endAt(term+"\uf8ff").limit(12).get();
   const members=found.docs.filter(doc=>doc.id!==uid).map(doc=>{const p=doc.data();return{uid:doc.id,name:p.displayName||"PAXORA Member",photoURL:p.photoURL||"",tag:doc.id.slice(-6).toUpperCase()};});
   const [friendsSnap,sentSnap,receivedSnap]=await Promise.all([
    db.collection("memberFriends").where("memberUids","array-contains",uid).get(),
    db.collection("memberFriendRequests").where("senderUid","==",uid).get(),
    db.collection("memberFriendRequests").where("receiverUid","==",uid).get()
   ]);
   const friendIds=new Set(friendsSnap.docs.map(d=>(d.data().memberUids||[]).find(x=>x!==uid)));
   const sentIds=new Set(sentSnap.docs.filter(d=>d.data().status==="pending").map(d=>d.data().receiverUid));
   const receivedIds=new Set(receivedSnap.docs.filter(d=>d.data().status==="pending").map(d=>d.data().senderUid));
   return send(res,200,{members:members.map(item=>({...item,isFriend:friendIds.has(item.uid),requestSent:sentIds.has(item.uid),requestReceived:receivedIds.has(item.uid)}))});
  }
  if(action==="friend-request"){
   const targetUid=clean(body.targetUid);
   if(!targetUid||targetUid===uid)return send(res,400,{error:"Choose another PAXORA member."});
   const target=await admin.auth().getUser(targetUid);
   if(!target.emailVerified)return send(res,403,{error:"That member is not eligible for PAXORA community features."});
   const state=await blockState(db,uid,targetUid);
   if(state.blocked)return send(res,403,{error:"A friend request cannot be sent between these accounts."});
   const pair=[uid,targetUid].sort(),friendId=pair.join("__");
   if((await db.collection("memberFriends").doc(friendId).get()).exists)return send(res,409,{error:"You are already friends."});
   const requestRef=db.collection("memberFriendRequests").doc(uid+"__"+targetUid);
   const existing=await requestRef.get();
   if(existing.exists&&existing.data().status==="pending")return send(res,409,{error:"Your friend request is already pending."});
   const reverse=await db.collection("memberFriendRequests").doc(targetUid+"__"+uid).get();
   if(reverse.exists&&reverse.data().status==="pending")return send(res,409,{error:"This member has already sent you a request. Accept it from Friend requests."});
   await requestRef.set({senderUid:uid,receiverUid:targetUid,status:"pending",createdAt:admin.firestore.FieldValue.serverTimestamp(),updatedAt:admin.firestore.FieldValue.serverTimestamp()});
   return send(res,200,{success:true});
  }
  if(action==="friend-respond"){
   const requestId=clean(body.requestId),accept=body.accept===true;
   if(!requestId)return send(res,400,{error:"Friend request not found."});
   const ref=db.collection("memberFriendRequests").doc(requestId),snap=await ref.get();
   if(!snap.exists||snap.data().receiverUid!==uid||snap.data().status!=="pending")return send(res,404,{error:"This friend request is no longer available."});
   const request=snap.data(),senderUid=request.senderUid;
   if(accept){
    if((await blockState(db,uid,senderUid)).blocked)return send(res,403,{error:"Unblock this member before accepting the request."});
    const pair=[uid,senderUid].sort(),friendId=pair.join("__");
    const [me,them]=await Promise.all([admin.auth().getUser(uid),admin.auth().getUser(senderUid)]);
    const profiles={};profiles[uid]={name:me.displayName||"PAXORA Member",photoURL:me.photoURL||""};profiles[senderUid]={name:them.displayName||"PAXORA Member",photoURL:them.photoURL||""};
    await db.collection("memberFriends").doc(friendId).set({memberUids:pair,memberProfiles:profiles,createdAt:admin.firestore.FieldValue.serverTimestamp()});
   }
   await ref.update({status:accept?"accepted":"declined",updatedAt:admin.firestore.FieldValue.serverTimestamp()});
   return send(res,200,{success:true,accepted:accept});
  }
  if(action==="friend-cancel"){
   const targetUid=clean(body.targetUid);
   if(!targetUid||targetUid===uid)return send(res,400,{error:"Choose a valid member."});
   const ref=db.collection("memberFriendRequests").doc(uid+"__"+targetUid),snap=await ref.get();
   if(!snap.exists||snap.data().senderUid!==uid||snap.data().status!=="pending")return send(res,404,{error:"This pending request could not be found."});
   await ref.delete();return send(res,200,{success:true});
  }
  if(action==="friends"){
   const [friendsSnap,incomingSnap]=await Promise.all([
    db.collection("memberFriends").where("memberUids","array-contains",uid).get(),
    db.collection("memberFriendRequests").where("receiverUid","==",uid).where("status","==","pending").get()
   ]);
   const friendIds=friendsSnap.docs.map(doc=>(doc.data().memberUids||[]).find(id=>id!==uid)).filter(Boolean);
   const incoming=incomingSnap.docs.filter(doc=>doc.data().status==="pending").map(doc=>({id:doc.id,senderUid:doc.data().senderUid,createdAt:safeTime(doc.data().createdAt)}));
   const [friendProfiles,requestProfiles]=await Promise.all([
    Promise.all(friendIds.map(async id=>{const p=await db.collection("memberProfiles").doc(id).get();const d=p.exists?p.data():{};return{uid:id,name:d.displayName||"PAXORA Member",photoURL:d.photoURL||"",tag:id.slice(-6).toUpperCase()};})),
    Promise.all(incoming.map(async item=>{const p=await db.collection("memberProfiles").doc(item.senderUid).get();const d=p.exists?p.data():{};return{...item,name:d.displayName||"PAXORA Member",photoURL:d.photoURL||"",tag:item.senderUid.slice(-6).toUpperCase()};}))
   ]);
   const outgoingSnap=await db.collection("memberFriendRequests").where("senderUid","==",uid).where("status","==","pending").get();
   const outgoing=await Promise.all(outgoingSnap.docs.filter(doc=>doc.data().status==="pending").map(async doc=>{const id=doc.data().receiverUid,p=await db.collection("memberProfiles").doc(id).get(),d=p.exists?p.data():{};return{uid:id,name:d.displayName||"PAXORA Member",photoURL:d.photoURL||"",tag:id.slice(-6).toUpperCase()};}));
   return send(res,200,{friends:friendProfiles,requests:requestProfiles,outgoing});
  }
  return send(res,400,{error:"Unknown connections action."});
 }catch(error){const status=error.statusCode||500;if(status===500)console.error("PAXORA member connections:",error.message);return send(res,status,{error:status===500?"Connections are temporarily unavailable.":error.message});}
};