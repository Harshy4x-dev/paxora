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
 if(!["GET","POST"].includes(req.method)){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."});}
 try{
  const header=String(req.headers.authorization||"");
  if(!header.startsWith("Bearer "))return send(res,401,{error:"Sign in to use PAXORA messages."});
  const admin=getFirebaseAdmin(),user=await admin.auth().verifyIdToken(header.slice(7));
  if(!user.email_verified)return send(res,403,{error:"Verify your PAXORA email before messaging."});
  const db=getFirestore(),conversations=db.collection("memberConversations"),uid=user.uid;
  if(req.method==="GET"){
   const conversationId=clean(req.query?.conversationId);
   if(conversationId){
    const ref=conversations.doc(conversationId),snap=await ref.get();
    if(!snap.exists)return send(res,404,{error:"Conversation not found."});
    const data=snap.data();
    if(!Array.isArray(data.memberUids)||data.memberUids.length!==2||!data.memberUids.includes(uid))return send(res,403,{error:"You do not have access to this conversation."});
    const otherUid=data.memberUids.find(id=>id!==uid)||"",state=await blockState(db,uid,otherUid);
    await ref.update({["unreadCounts."+uid]:0});
    const messagesSnap=await ref.collection("messages").orderBy("createdAt","desc").limit(60).get();
    const messages=messagesSnap.docs.map(doc=>{const item=doc.data();return{id:doc.id,senderUid:item.senderUid,text:item.text,createdAt:safeTime(item.createdAt)};}).reverse();
    return send(res,200,{conversation:{id:snap.id,memberUids:data.memberUids,memberProfiles:data.memberProfiles||{},lastMessage:data.lastMessage||"",updatedAt:safeTime(data.updatedAt),...state},messages});
   }
   const snap=await conversations.where("memberUids","array-contains",uid).limit(100).get();
   const items=await Promise.all(snap.docs.map(async doc=>{
    const item=doc.data(),otherUid=(item.memberUids||[]).find(id=>id!==uid)||"",other=item.memberProfiles&&item.memberProfiles[otherUid]||{},state=await blockState(db,uid,otherUid);
    return{id:doc.id,otherUid,otherName:other.name||"PAXORA Member",otherPhoto:other.photoURL||"",lastMessage:item.lastMessage||"",updatedAt:safeTime(item.updatedAt),unreadCount:Number(item.unreadCounts&&item.unreadCounts[uid]||0),...state};
   }));
   items.sort((a,b)=>String(b.updatedAt||"").localeCompare(String(a.updatedAt||"")));
   return send(res,200,{conversations:items});
  }
  const body=req.body||{},action=clean(body.action);
  if(action==="search-members"){
   const term=clean(body.query).toLowerCase();
   if(term.length<2||term.length>50)return send(res,400,{error:"Enter at least two characters to find a member."});
   const found=await db.collection("memberProfiles").orderBy("displayNameLower").startAt(term).endAt(term+"\\uf8ff").limit(12).get();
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
  if(action==="lookup"){
   const email=clean(body.email).toLowerCase();
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return send(res,400,{error:"Enter a valid member email address."});
   let target;try{target=await admin.auth().getUserByEmail(email);}catch(error){if(error.code==="auth/user-not-found")return send(res,404,{error:"No discoverable PAXORA member was found with that email."});throw error;}
   if(target.uid===uid)return send(res,400,{error:"You cannot start a chat with yourself."});
   if(!target.emailVerified)return send(res,404,{error:"That account is not eligible for member messaging."});
   const profile=await db.collection("memberProfiles").doc(target.uid).get();
   if(profile.exists&&profile.data().discoverable===false)return send(res,404,{error:"That member has turned off email discovery."});
   const state=await blockState(db,uid,target.uid);
   if(state.blocked)return send(res,403,{error:"Messaging is unavailable between these accounts."});
   return send(res,200,{member:{uid:target.uid,name:target.displayName||"PAXORA Member",photoURL:target.photoURL||""}});
  }
  if(action==="start"){
   const targetUid=clean(body.targetUid);
   if(!targetUid||targetUid===uid)return send(res,400,{error:"Choose another PAXORA member."});
   const target=await admin.auth().getUser(targetUid);
   if(!target.emailVerified)return send(res,403,{error:"That member has not verified their email."});
   const targetProfile=await db.collection("memberProfiles").doc(targetUid).get();
   if(targetProfile.exists&&targetProfile.data().discoverable===false)return send(res,404,{error:"That member has turned off email discovery."});
   if((await blockState(db,uid,targetUid)).blocked)return send(res,403,{error:"Messaging is unavailable between these accounts."});
   const memberUids=[uid,targetUid].sort(),conversationId=memberUids.join("_"),ref=conversations.doc(conversationId),snap=await ref.get();
   if(!snap.exists){const profiles={};profiles[uid]={name:user.name||user.email||"PAXORA Member",photoURL:user.picture||""};profiles[targetUid]={name:target.displayName||"PAXORA Member",photoURL:target.photoURL||""};try{await ref.create({memberUids,memberProfiles:profiles,lastMessage:"",unreadCounts:{[uid]:0,[targetUid]:0},createdAt:admin.firestore.FieldValue.serverTimestamp(),updatedAt:admin.firestore.FieldValue.serverTimestamp()});}catch(error){if(error.code!=="already-exists")throw error;}}
   else if(!Array.isArray(snap.data().memberUids)||snap.data().memberUids.length!==2||!snap.data().memberUids.includes(uid)||!snap.data().memberUids.includes(targetUid))return send(res,403,{error:"Conversation access denied."});
   return send(res,200,{success:true,conversationId});
  }
  if(action==="block"||action==="unblock"){
   const targetUid=clean(body.targetUid);
   if(!targetUid||targetUid===uid)return send(res,400,{error:"Choose a valid member."});
   const ref=db.collection("memberBlocks").doc(blockId(uid,targetUid));
   if(action==="block")await ref.set({blockerUid:uid,blockedUid:targetUid,createdAt:admin.firestore.FieldValue.serverTimestamp()});
   else await ref.delete();
   return send(res,200,{success:true,blocked:action==="block"});
  }
  if(action==="report"){
   const targetUid=clean(body.targetUid),conversationId=clean(body.conversationId),reason=clean(body.reason),details=clean(body.details);
   if(!targetUid||targetUid===uid||!conversationId||!["spam","harassment","impersonation","other"].includes(reason)||details.length>1000)return send(res,400,{error:"Choose a report reason and keep details under 1,000 characters."});
   if(conversationId){const snap=await conversations.doc(conversationId).get();if(!snap.exists||!Array.isArray(snap.data().memberUids)||!snap.data().memberUids.includes(uid)||!snap.data().memberUids.includes(targetUid))return send(res,403,{error:"This report is not linked to a conversation you can access."});}
   const report=await db.collection("memberReports").add({reporterUid:uid,reportedUid:targetUid,conversationId:conversationId||null,reason,details,createdAt:admin.firestore.FieldValue.serverTimestamp(),status:"open"});
   return send(res,200,{success:true,reportId:report.id});
  }
  if(action==="send"){
   const conversationId=clean(body.conversationId),text=clean(body.text);
   if(!conversationId||!text||text.length>2000)return send(res,400,{error:"Write a message of up to 2,000 characters."});
   const ref=conversations.doc(conversationId),messageRef=ref.collection("messages").doc();
   let recipientUid="";
   await db.runTransaction(async tx=>{
    const snap=await tx.get(ref);if(!snap.exists)throw Object.assign(new Error("Conversation not found."),{statusCode:404});
    const data=snap.data();if(!Array.isArray(data.memberUids)||data.memberUids.length!==2||!data.memberUids.includes(uid))throw Object.assign(new Error("You do not have access to this conversation."),{statusCode:403});
    const otherUid=data.memberUids.find(id=>id!==uid);recipientUid=otherUid;
    const [ab,ba]=await Promise.all([tx.get(db.collection("memberBlocks").doc(blockId(uid,otherUid))),tx.get(db.collection("memberBlocks").doc(blockId(otherUid,uid)))]);
    if(ab.exists||ba.exists)throw Object.assign(new Error("Messaging is paused because one member has blocked the other."),{statusCode:403});
    tx.create(messageRef,{senderUid:uid,text,createdAt:admin.firestore.FieldValue.serverTimestamp()});
    tx.update(ref,{lastMessage:text.slice(0,160),updatedAt:admin.firestore.FieldValue.serverTimestamp(),["unreadCounts."+otherUid]:admin.firestore.FieldValue.increment(1)});
   });
   // PAXORA push delivery: notification failures must never block message delivery.
   try{
    const tokenSnap=await db.collection("memberPushTokens").doc(recipientUid).collection("tokens").get();
    const tokens=tokenSnap.docs.map(doc=>({id:doc.id,token:doc.data().token})).filter(item=>item.token);
    if(tokens.length){
     const result=await admin.messaging().sendEachForMulticast({tokens:tokens.map(item=>item.token),data:{title:"New PAXORA message",body:text.slice(0,120),url:"/chat.html",conversationId,senderUid:uid}});
     const stale=[];
     result.responses.forEach((response,index)=>{if(!response.success&&["messaging/registration-token-not-registered","messaging/invalid-registration-token"].includes(response.error&&response.error.code))stale.push(tokenSnap.docs.find(doc=>doc.id===tokens[index].id).ref.delete());});
     if(stale.length)await Promise.all(stale);
    }
   }catch(pushError){console.error("PAXORA push delivery:",pushError.message);}
   return send(res,200,{success:true,messageId:messageRef.id});
  }
  return send(res,400,{error:"Unknown messaging action."});
 }catch(error){const status=error.statusCode||500;if(status===500)console.error("PAXORA member messages:",error.message);return send(res,status,{error:status===500?"Messaging is temporarily unavailable.":error.message});}
};