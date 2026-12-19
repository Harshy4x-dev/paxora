const { getFirestore } = require("../_lib/firebase-admin");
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
    "price": "SEO from ₦15,000+",
    "description": "Digital strategies that help brands reach audiences, build visibility and grow."
  },
  {
    "id": "automation-it",
    "name": "Automation & IT Solutions",
    "price": "Custom Quote",
    "description": "Practical technology solutions that simplify operations and improve the way businesses work."
  }
];
module.exports = async function handler(req,res){
  res.setHeader("Cache-Control","public, s-maxage=60, stale-while-revalidate=300");
  if(req.method==="OPTIONS"){res.setHeader("Allow","GET,OPTIONS");return res.status(204).end();}
  if(req.method!=="GET"){res.setHeader("Allow","GET,OPTIONS");return res.status(405).json({error:"Method not allowed."});}
  try{
    const db=getFirestore();
    const docs=await Promise.all(SERVICES.map(s=>db.collection("paxoraServices").doc(s.id).get()));
    const services=SERVICES.map((base,i)=>{
      const snap=docs[i];
      const saved=snap.exists?snap.data():{};
      return {...base,description:typeof saved.description==="string"?saved.description:base.description,visible:saved.visible!==false};
    }).filter(s=>s.visible);
    return res.status(200).json({services});
  }catch(error){
    console.error("Public service catalogue:",error.message);
    return res.status(200).json({services:SERVICES});
  }
};