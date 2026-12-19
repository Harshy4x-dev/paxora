const { getFirebaseAdmin, getFirestore } = require("../_lib/firebase-admin");
const ADMIN_UID = "SZm8BK66HDfcI9SsWyHfeLTyxvh2";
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
      let snap=await ref.get();
      // Seed a starter collection on first admin visit, only when Insights is empty.
      if(snap.empty){
        const starter=[
          {title:"A Practical Guide to Building a Website for Your Business",category:"Technology",summary:"The essential pages, features, and decisions that help a business website build trust and turn visitors into customers.",content:"A website is more than an online brochure. It is often the first place customers go to understand your business and decide whether to trust it. Begin with a clear goal: generate enquiries, sell products, explain services, or provide support.\n\nYour homepage should explain what you do, who you serve, and what visitors should do next. A services page should describe benefits in plain language. An About page can introduce your values, and a contact page should make reaching you easy.\n\nMake the experience mobile-friendly. Use readable text, simple navigation, fast-loading images, and forms that are easy to complete on a phone. Keep your business details consistent and use HTTPS. If you collect information or accept payments, explain relevant policies clearly.\n\nBefore launch, test every button, link, form, and checkout flow. Keep content updated and review performance regularly. A well-maintained website can become a dependable business asset."},
          {title:"Digital Marketing That Works for Small Businesses",category:"Business Growth",summary:"A budget-conscious approach to finding the right audience, sharing useful content, and measuring marketing results.",content:"Effective digital marketing is a focused system, not random posting. Define your audience by their needs, questions, and online habits. Choose a few channels you can manage consistently instead of trying to be everywhere.\n\nCreate content that helps: explain your products, answer common questions, demonstrate your service, and share practical lessons. Give each campaign one clear next step, such as requesting a quote or visiting a product page.\n\nYour website should support your marketing. Landing pages should match campaign messages, load quickly, and make enquiries or purchases straightforward. Keep business information consistent across platforms.\n\nMeasure meaningful outcomes. Likes and reach can show awareness, but qualified enquiries, sales, repeat customers, and cost per result reveal more about business performance. Test ideas, learn from feedback, and avoid misleading claims or spam. Trust is built through useful, consistent communication."},
          {title:"AI for Everyday Business: Opportunities and Limits",category:"AI & Innovation",summary:"Practical AI use cases for writing, research, and workflows—with human review and data protection in mind.",content:"AI tools can assist with repetitive or information-heavy tasks such as drafting content, summarising documents, brainstorming, sorting support requests, and preparing internal procedures. Start with a small, well-defined task.\n\nFor example, AI may draft an answer to a common customer question, while a staff member verifies it before sending. It may summarise meeting notes into action items that a team reviews.\n\nAI can make mistakes, invent details, or misunderstand context. Verify important claims, especially those involving finances, legal matters, security, or customer promises. Keep a person accountable for final decisions.\n\nProtect confidential information. Review privacy and data settings before entering customer records, passwords, financial information, or sensitive documents. Use access controls and share only what is necessary.\n\nA sound adoption plan defines the goal, approved tools, review steps, and success measures. AI should strengthen good workflows—not replace accountability or customer care."},
          {title:"Good UI/UX Design Makes Digital Products Easier to Use",category:"Creative Design",summary:"How clear navigation, accessibility, feedback, and visual hierarchy improve digital experiences.",content:"UI design concerns the visual and interactive elements people use; UX design considers the wider journey and how effectively a product helps people achieve their goals. A beautiful interface can still fail if users cannot find information or complete a task.\n\nOrganise content around user needs. Keep navigation predictable, use familiar patterns, and label actions clearly. Visual hierarchy—headings, spacing, typography, and restrained colour—helps people scan and understand pages.\n\nForms should request only necessary information and explain errors helpfully. Buttons should communicate their action. Accessibility matters: provide sufficient contrast, keyboard support, meaningful labels, and alternative text for informative images. Do not rely on colour alone to communicate status.\n\nTest the design with real tasks. Observe where people hesitate or make mistakes, then improve those areas. Strong design is not decoration alone; it makes digital experiences understandable, inclusive, and dependable."},
          {title:"Choosing the Right Website or Software for Your Business",category:"Digital Strategy",summary:"Define scope, budget, and future needs before investing in a website, online store, or custom application.",content:"The right digital solution depends on the problem you need to solve. A landing page can serve a focused campaign. A business website can explain services and collect enquiries. An online store needs product management, cart and checkout, order handling, and secure payment integration.\n\nA custom web application may fit workflows that off-the-shelf tools cannot reasonably support, such as dashboards, portals, booking systems, or specialised internal tools. Custom software also brings ongoing responsibilities for maintenance, security, hosting, and support.\n\nList essential features before requesting a quote. Separate must-haves from nice-to-haves, decide who will manage content, and consider how the solution may grow. Ask about mobile responsiveness, data ownership, backups, security, milestones, and post-launch support.\n\nCompare proposals by scope and quality, not only price. A low initial quote may exclude important features or ongoing costs. The goal is not to buy the biggest solution; it is to choose a dependable tool that addresses current needs and can evolve with your business."}
        ];
        const batch=db.batch();
        starter.forEach(article=>{const doc=ref.doc();batch.set(doc,{...article,status:"published",createdAt:admin.firestore.FieldValue.serverTimestamp(),updatedAt:admin.firestore.FieldValue.serverTimestamp(),createdBy:user.uid,seededBy:"PAXORA Insights starter collection"});});
        await batch.commit();
        snap=await ref.get();
      }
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