const { getFirestore } = require("../../api/_lib/firebase-admin");
module.exports = async function handler(req,res){
  res.setHeader("Cache-Control","s-maxage=60, stale-while-revalidate=300");
  if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({error:"Method not allowed."});}
  try{
    const snap=await getFirestore().collection("insightsArticles").where("status","==","published").get();
    const articles=snap.docs.map(d=>{const a=d.data();return{id:d.id,title:String(a.title||""),category:String(a.category||""),summary:String(a.summary||""),content:String(a.content||""),createdAt:a.createdAt?.toDate?.().toISOString()||null};});
    articles.sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")));
    return res.status(200).json({articles});
  }catch(e){console.error("Insights catalogue:",e.message);return res.status(500).json({error:"Insights are temporarily unavailable."});}
};