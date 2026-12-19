const {getFirebaseAdmin,getFirestore}=require("../_lib/firebase-admin");
const ADMIN_UID="ZhH0ahUDdgTppa7l1aimdDO89nx1";
module.exports=async function(req,res){
res.setHeader("Cache-Control","no-store");
if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({error:"Method not allowed"});}
try{
const authorization=String(req.headers.authorization||"");
const token=authorization.startsWith("Bearer ")?authorization.slice(7):"";
if(!token)return res.status(401).json({error:"Authentication required"});
const admin=getFirebaseAdmin(),user=await admin.auth().verifyIdToken(token);
if(user.uid!==ADMIN_UID)return res.status(403).json({error:"Master Admin access required"});
const db=getFirestore();
const [wallets,ledger]=await Promise.all([
db.collection("wallets").limit(300).get(),
db.collection("walletTransactions").orderBy("createdAt","desc").limit(300).get()
]);
const balances=wallets.docs.map(d=>({uid:d.id,balance:Number(d.data().balance||0),currency:d.data().currency||"NGN",updatedAt:d.data().updatedAt||null}));
const transactions=ledger.docs.map(d=>({id:d.id,...d.data()})).map(t=>({id:t.id,uid:t.uid||"",type:t.type||"",amount:Number(t.amount||0),chargedAmount:Number(t.chargedAmount||0),currency:t.currency||"NGN",status:t.status||"unknown",txRef:t.txRef||"",createdAt:t.createdAt||null}));
return res.status(200).json({balances,transactions});
}catch(e){console.error("Admin wallet overview:",e.message);return res.status(500).json({error:"Could not load wallet records."});}
};