
(() => {
  "use strict";

  const ADMIN_UID = "SZm8BK66HDfcI9SsWyHfeLTyxvh2";
  const db = firebase.firestore();
  const auth = firebase.auth();
  const $ = id => document.getElementById(id);
  const timestamp = () => firebase.firestore.FieldValue.serverTimestamp();

  async function notifyProjectCustomer(projectId, type) {
    const token = await auth.currentUser.getIdToken();
    const eventId = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 14);
    const response = await fetch("/api/project-notification", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ projectId, type, eventId })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) throw new Error(result.error || "Email notification could not be sent.");
    return result;
  }

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[char]);

  const dateText = value => {
    if (!value) return "Date unavailable";
    const date = value.toDate ? value.toDate() : new Date(value);
    return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString("en-NG");
  };

  function showMessage(id, message, error = false) {
    const box = $(id);
    if (!box) return;
    box.textContent = message;
    box.className = "message show" + (error ? " error" : "");
  }

  function addStyles() {
    if ($("adminToolsStyles")) return;
    const style = document.createElement("style");
    style.id = "adminToolsStyles";
    style.textContent = `
      .admin-tools{margin-top:20px}
      .admin-tools-panel{background:#0e1c2a;border:1px solid rgba(255,255,255,.1);border-radius:15px;padding:18px;margin-bottom:15px}
      .admin-tools-panel h3{font-size:15px;margin-bottom:12px}
      .admin-tools-panel p{font-size:12px;color:#91a2b2;line-height:1.6}
      .admin-tools-form{display:grid;gap:12px;margin-top:15px}
      .admin-tools-form input,.admin-tools-form select,.admin-tools-form textarea{width:100%;padding:13px;border-radius:9px;border:1px solid #ffffff20;background:#08121e;color:white;min-width:0}
      .admin-tools-form textarea{min-height:100px;resize:vertical}
      .admin-tools-form label{font-size:12px;color:#c2d0dc}
      .admin-tools button{padding:10px 13px;border:1px solid #53d6c255;border-radius:9px;background:#53d6c218;color:#53d6c2;font-size:12px;font-weight:800;cursor:pointer}
      .admin-tools button:disabled{opacity:.45;cursor:not-allowed}
      .admin-tools .danger{color:#ff9999;border-color:#ff999955;background:#ff777710}
      .admin-tools .success{color:#53d6c2;border-color:#53d6c255}
      .admin-tools .table-wrap{overflow-x:auto}
      .admin-tools table{width:100%;border-collapse:collapse;min-width:700px}
      .admin-tools th,.admin-tools td{padding:12px 10px;text-align:left;border-bottom:1px solid #ffffff12;font-size:11px;vertical-align:top}
      .admin-tools th{color:#91a2b2;font-weight:800}
      .admin-tools td{color:#e7edf2}
      .admin-tools .muted{color:#91a2b2}
      .admin-tools .actions{display:flex;gap:7px;flex-wrap:wrap}
      .admin-tools .message{display:none;padding:12px;border-radius:9px;margin:12px 0;font-size:12px;line-height:1.5;background:#53d6c215;color:#a8eee3}
      .admin-tools .message.error{display:block;background:#ff777715;color:#ffaaaa}
      .admin-tools .message.show{display:block}
      .admin-tools .checkline{display:flex;align-items:flex-start;gap:9px;font-size:12px;line-height:1.5;color:#c2d0dc}
      .admin-tools .checkline input{margin-top:3px}
      .admin-tools .toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}
      .admin-tools .detail-cell{max-width:300px;white-space:normal;overflow-wrap:anywhere}
      .admin-tools .status-pill{display:inline-block;padding:4px 8px;border-radius:20px;background:#ffffff12;color:#cbd8e2;font-size:10px}
      .admin-tools .project-status{min-width:125px;padding:8px;border-radius:8px;background:#08121e;color:white;border:1px solid #ffffff25}
      .admin-tools .store-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
      .admin-tools .store-form-grid .full{grid-column:1/-1}
      @media(max-width:600px){.admin-tools-panel{padding:14px}.admin-tools .toolbar{align-items:flex-start}.admin-tools .store-form-grid{grid-template-columns:1fr}.admin-tools .store-form-grid .full{grid-column:auto}}
    `;
    document.head.appendChild(style);
  }

  // PROJECTS & ORDERS

  function projectsMarkup() {
    const section = $("module-projects");
    if (!section) return;

    section.innerHTML = `
      <div class="module-intro"><h2>Projects & Orders</h2><p>Review incoming enquiries, approve projects and track delivery.</p></div>
      <div class="admin-tools">
        <div class="admin-tools-panel">
          <div class="toolbar"><div><h3>International client pipeline</h3><p>Manage global leads from PAXORA Global. Update stages, follow-ups, proposal values and internal notes.</p></div><button id="refreshGlobalLeads">Refresh global leads</button></div>
          <div class="stats-grid" id="globalLeadStats" style="margin:12px 0">
            <article class="stat-card"><span>All global leads</span><strong id="globalLeadTotal">—</strong></article>
            <article class="stat-card"><span>Needs follow-up</span><strong id="globalLeadFollowups">—</strong></article>
            <article class="stat-card"><span>Proposals sent</span><strong id="globalLeadProposals">—</strong></article>
            <article class="stat-card"><span>Won</span><strong id="globalLeadWon">—</strong></article>
          </div>
          <div id="globalLeadMessage" class="message"></div>
          <div class="table-wrap"><table><thead><tr><th>Lead / location</th><th>Service / budget</th><th>Pipeline stage</th><th>Follow-up</th><th>Proposal</th><th>Internal notes</th></tr></thead><tbody id="globalLeadRows"><tr><td colspan="6">Loading international leads...</td></tr></tbody></table></div>
        </div>
        <div class="admin-tools-panel">
          <div class="toolbar"><div><h3>Incoming project enquiries</h3><p>Submissions from the PAXORA contact form.</p></div><button id="refreshEnquiries">Refresh enquiries</button></div>
          <div id="enquiryNotice" style="display:none;padding:12px 14px;margin:0 0 12px;border:1px solid #53d6c266;border-radius:10px;background:#53d6c211;color:#53d6c2;font-size:12px;font-weight:800"></div>
          <div id="enquiryMessage" class="message"></div>
          <div class="table-wrap"><table><thead><tr><th>Customer</th><th>Service</th><th>Budget / Timeline</th><th>Details</th><th>Promo code</th><th>Status</th><th>Actions</th></tr></thead><tbody id="enquiryRows"><tr><td colspan="7">Loading enquiries...</td></tr></tbody></table></div>
        </div>
        <div class="admin-tools-panel">
          <div class="toolbar"><div><h3>Active projects</h3><p>Projects created after an enquiry is accepted.</p></div><button id="refreshProjects">Refresh projects</button></div>
          <div id="projectMessage" class="message"></div>
          <div class="table-wrap"><table><thead><tr><th>Reference</th><th>Customer</th><th>Service</th><th>Created</th><th>Status</th><th>Update status</th></tr></thead><tbody id="projectRows"><tr><td colspan="6">Loading projects...</td></tr></tbody></table></div>
        </div>
      </div>`;

    $("refreshEnquiries").addEventListener("click", loadEnquiries);
    $("refreshProjects").addEventListener("click", loadProjects);
    $("refreshGlobalLeads").addEventListener("click", loadGlobalLeads);
    $("globalLeadRows").addEventListener("change", handleGlobalLeadChange);
    $("globalLeadRows").addEventListener("click", handleGlobalLeadAction);
    $("enquiryRows").addEventListener("click", handleEnquiryAction);
    $("projectRows").addEventListener("change", handleProjectStatusChange);
    $("projectRows").addEventListener("click", handleProjectInvoiceAction);
    $("projectRows").addEventListener("click", handleProjectDeliveryAction);

    loadEnquiries();
    loadProjects();
    loadGlobalLeads();
  }

  const GLOBAL_LEAD_STAGES = [
    ["new","New lead"],["qualified","Qualified"],["contacted","Contacted"],
    ["discovery","Discovery call"],["proposal","Proposal"],["negotiation","Negotiation"],
    ["won","Won"],["lost","Lost"]
  ];

  async function loadGlobalLeads() {
    const rows=$("globalLeadRows");
    if(!rows)return;
    rows.innerHTML='<tr><td colspan="6">Loading international leads...</td></tr>';
    try {
      const snapshot=await db.collection("projectEnquiries").where("market","==","international").get();
      const leads=snapshot.docs.map(doc=>({id:doc.id,...doc.data()}));
      leads.sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));
      const today=new Date().toISOString().slice(0,10);
      const needsFollowup=leads.filter(x=>x.followUpAt&&x.followUpAt<=today&&!["won","lost"].includes(x.pipelineStage||"new")).length;
      $("globalLeadTotal").textContent=String(leads.length);
      $("globalLeadFollowups").textContent=String(needsFollowup);
      $("globalLeadProposals").textContent=String(leads.filter(x=>["proposal","negotiation"].includes(x.pipelineStage)).length);
      $("globalLeadWon").textContent=String(leads.filter(x=>x.pipelineStage==="won").length);
      if(!leads.length){rows.innerHTML='<tr><td colspan="6">No international enquiries yet. New submissions from /global.html will appear here.</td></tr>';showMessage("globalLeadMessage","International pipeline is ready. No leads received yet.");return;}
      rows.innerHTML=leads.map(lead=>{
        const stage=lead.pipelineStage||"new";
        const stageOptions=GLOBAL_LEAD_STAGES.map(([value,label])=>'<option value="'+value+'" '+(stage===value?"selected":"")+'>'+label+'</option>').join("");
        const budget=[lead.budget||"Not specified",lead.budgetCurrency||""].filter(Boolean).join(" ");
        const proposal=lead.proposalValue?String(lead.proposalCurrency||"USD")+" "+Number(lead.proposalValue).toLocaleString("en-US"):"Not prepared";
        const follow=lead.followUpAt||"";
        return '<tr data-global-lead="'+escapeHTML(lead.id)+'">'+
          '<td><strong>'+escapeHTML(lead.customerName||"Prospect")+'</strong><br><span class="muted">'+escapeHTML(lead.customerEmail||"")+'</span><br><span class="muted">'+escapeHTML([lead.customerCompany,lead.customerCountry].filter(Boolean).join(" · ")||"Country not supplied")+'</span></td>'+
          '<td>'+escapeHTML(lead.service||"—")+'<br><span class="muted">Budget: '+escapeHTML(budget)+'</span><br><span class="muted">Timeline: '+escapeHTML(lead.timeline||"Not specified")+'</span></td>'+
          '<td><select class="project-status" data-global-stage="'+escapeHTML(lead.id)+'">'+stageOptions+'</select></td>'+
          '<td><input type="date" value="'+escapeHTML(follow)+'" data-global-followup="'+escapeHTML(lead.id)+'" style="min-width:135px;padding:8px;border:1px solid #ffffff25;border-radius:8px"></td>'+
          '<td>'+escapeHTML(proposal)+'<br><button data-global-proposal="'+escapeHTML(lead.id)+'" style="margin-top:7px">Set proposal</button></td>'+
          '<td><span class="muted">'+escapeHTML(lead.internalNotes||"No notes yet")+'</span><br><button data-global-note="'+escapeHTML(lead.id)+'" style="margin-top:7px">Edit notes</button></td>'+
          '</tr>';
      }).join("");
      showMessage("globalLeadMessage",leads.length+" international lead(s) loaded · "+needsFollowup+" follow-up(s) due.");
    } catch(error) {
      console.error(error);
      rows.innerHTML='<tr><td colspan="6">Unable to load international leads.</td></tr>';
      showMessage("globalLeadMessage",error.message||"Could not load global leads. Check Firestore read permissions.",true);
    }
  }

  async function handleGlobalLeadChange(event) {
    const stage=event.target.closest("[data-global-stage]");
    const follow=event.target.closest("[data-global-followup]");
    if(!stage&&!follow)return;
    const id=stage?stage.dataset.globalStage:follow.dataset.globalFollowup;
    const value=stage?stage.value:follow.value;
    try {
      const update={updatedAt:timestamp(),pipelineUpdatedBy:auth.currentUser.uid};
      if(stage){if(!GLOBAL_LEAD_STAGES.some(item=>item[0]===value))throw new Error("Invalid pipeline stage.");update.pipelineStage=value;}
      else {if(value&&!/^\\d{4}-\\d{2}-\\d{2}$/.test(value))throw new Error("Choose a valid follow-up date.");update.followUpAt:value||null;}
      await db.collection("projectEnquiries").doc(id).update(update);
      showMessage("globalLeadMessage",stage?"Lead stage updated.":"Follow-up date saved.");
      await loadGlobalLeads();
    } catch(error) {
      showMessage("globalLeadMessage",error.message||"Could not update lead.",true);
      await loadGlobalLeads();
    }
  }

  async function handleGlobalLeadAction(event) {
    const proposal=event.target.closest("[data-global-proposal]");
    const note=event.target.closest("[data-global-note]");
    if(!proposal&&!note)return;
    const id=proposal?proposal.dataset.globalProposal:note.dataset.globalNote;
    const ref=db.collection("projectEnquiries").doc(id);
    try {
      const snap=await ref.get();
      if(!snap.exists)throw new Error("Lead record not found.");
      const lead=snap.data()||{};
      if(proposal){
        const valueText=prompt("Proposal value (numbers only):",lead.proposalValue||"");
        if(valueText===null)return;
        const value=Number(valueText.trim());
        if(!Number.isFinite(value)||value<0||value>1000000000)throw new Error("Enter a valid proposal value.");
        const currency=(prompt("Proposal currency (USD, GBP, EUR, CAD, AUD, NGN):",lead.proposalCurrency||lead.budgetCurrency||"USD")||"").trim().toUpperCase();
        if(!["USD","GBP","EUR","CAD","AUD","NGN"].includes(currency))throw new Error("Choose a supported currency code.");
        const proposalStatus=(prompt("Proposal status: draft, sent, accepted, declined",lead.proposalStatus||"draft")||"").trim().toLowerCase();
        if(!["draft","sent","accepted","declined"].includes(proposalStatus))throw new Error("Choose draft, sent, accepted or declined.");
        await ref.update({proposalValue:value,proposalCurrency:currency,proposalStatus,updatedAt:timestamp(),pipelineUpdatedBy:auth.currentUser.uid});
        showMessage("globalLeadMessage","Proposal details saved. This records proposal tracking only; it does not send a proposal or create an invoice.");
      }else{
        const value=prompt("Internal lead notes (visible only in this admin pipeline):",lead.internalNotes||"");
        if(value===null)return;
        await ref.update({internalNotes:value.trim().slice(0,4000),updatedAt:timestamp(),pipelineUpdatedBy:auth.currentUser.uid});
        showMessage("globalLeadMessage","Internal notes saved.");
      }
      await loadGlobalLeads();
    } catch(error) {
      showMessage("globalLeadMessage",error.message||"Could not update lead details.",true);
    }
  }

  async function loadEnquiries() {
    const rows = $("enquiryRows");
    if (!rows) return;

    rows.innerHTML = `<tr><td colspan="7">Loading enquiries...</td></tr>`;

    try {
      const snapshot = await db.collection("projectEnquiries").get();
      const records = snapshot.docs.map(doc => ({id:doc.id,...doc.data()}));

      records.sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));

      if (!records.length) {
        rows.innerHTML = `<tr><td colspan="7">No enquiries received yet.</td></tr>`;
        showMessage("enquiryMessage","No enquiries have been submitted yet.");
        return;
      }

      rows.innerHTML = records.map(record => {
        const status = record.status || "new";

        const actions = ["new","reviewing"].includes(status) ? `
          <button class="success" data-enquiry-action="accept" data-id="${escapeHTML(record.id)}">Accept & create project</button>
          ${status==="new" ? `<button data-enquiry-action="reviewing" data-id="${escapeHTML(record.id)}">Mark reviewing</button>` : ""}
          <button class="danger" data-enquiry-action="rejected" data-id="${escapeHTML(record.id)}">Reject</button>
        ` : `<span class="muted">No actions</span>`;

        return `<tr>
          <td><strong>${escapeHTML(record.customerName||"Customer")}</strong><br><span class="muted">${escapeHTML(record.customerEmail||"")}</span><br>${record.customerWhatsApp ? '<a href="https://wa.me/'+escapeHTML(String(record.customerWhatsApp).replace(/\\D/g,''))+'" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;color:#53d6c2;font-weight:800">WhatsApp customer ↗</a>' : '<span class="muted">No WhatsApp number on this enquiry</span>'}</td>
          <td>${escapeHTML(record.service||"—")}</td>
          <td>${escapeHTML(record.budget||"Not specified")}<br><span class="muted">${escapeHTML(record.timeline||"Not specified")}</span></td>
          <td class="detail-cell">${escapeHTML(record.details||"")}</td>
          <td>${escapeHTML(record.promoCode||"—")}</td>
          <td><span class="status-pill">${escapeHTML(status)}</span></td>
          <td><div class="actions">${actions}</div></td>
        </tr>`;
      }).join("");

      const unreadCount = records.filter(record => (record.status || "new") === "new").length;
      const notice = $("enquiryNotice");
      if (notice) {
        notice.style.display = unreadCount ? "block" : "none";
        notice.textContent = unreadCount === 1 ? "1 new enquiry needs your attention." : unreadCount + " new enquiries need your attention.";
      }
      showMessage("enquiryMessage",`${records.length} enquiry record(s) loaded · ${unreadCount} new.`);
    } catch(error) {
      console.error(error);
      rows.innerHTML=`<tr><td colspan="7">Unable to load enquiries.</td></tr>`;
      showMessage("enquiryMessage",error.message||"Could not load enquiries.",true);
    }
  }

  async function handleEnquiryAction(event) {
    const button=event.target.closest("[data-enquiry-action]");
    if(!button)return;

    const id=button.dataset.id;
    const action=button.dataset.enquiryAction;

    if(!id||!["accept","reviewing","rejected"].includes(action))return;

    if(action!=="accept"){
      if(!confirm(action==="reviewing"?"Mark this enquiry as reviewing?":"Reject this enquiry?"))return;

      button.disabled=true;

      try {
        await db.collection("projectEnquiries").doc(id).update({
          status:action,
          updatedAt:timestamp(),
          reviewedBy:auth.currentUser.uid,
          reviewedAt:timestamp()
        });

        await loadEnquiries();
      } catch(error) {
        showMessage("enquiryMessage",error.message||"Could not update enquiry.",true);
        button.disabled=false;
      }

      return;
    }

    const amountText=prompt("Enter the agreed quotation amount in NGN. This will create an invoice draft for your review; it will NOT be sent yet.");
    if(amountText===null)return;
    const quoteAmount=Number(amountText.trim());
    if(!Number.isSafeInteger(quoteAmount)||quoteAmount<1||quoteAmount>100000000){
      showMessage("enquiryMessage","Enter a valid whole-number quotation amount in NGN.",true);
      return;
    }
    const quoteDescription=(prompt("Invoice description:", "PAXORA "+(button.closest("tr")?.querySelector("td:nth-child(2)")?.textContent||"project service").trim())||"").trim();
    if(!confirm("Accept this enquiry, create the project and prepare an invoice draft for ₦"+quoteAmount.toLocaleString("en-NG")+"? You will review it before sending."))return;

    button.disabled=true;
    button.textContent="Creating...";

    try {
      const enquiryRef=db.collection("projectEnquiries").doc(id);
      const projectRef=db.collection("projects").doc();
      const projectCode="PX-"+new Date().toISOString().slice(0,10).replace(/-/g,"")+"-"+projectRef.id.slice(0,6).toUpperCase();
      const invoiceNumber="PAX-"+new Date().toISOString().slice(0,10).replace(/-/g,"")+"-"+projectRef.id.slice(0,6).toUpperCase();

      await db.runTransaction(async transaction=>{
        const snapshot=await transaction.get(enquiryRef);
        if(!snapshot.exists)throw new Error("Enquiry no longer exists.");
        const enquiry=snapshot.data();
        if(enquiry.status==="accepted"||enquiry.projectId)throw new Error("This enquiry has already been converted.");
        if(!["new","reviewing"].includes(enquiry.status))throw new Error("Only new or reviewing enquiries can be accepted.");

        transaction.set(projectRef,{
          projectReference:projectCode,
          enquiryId:id,
          customerUid:enquiry.customerUid||null,
          customerName:enquiry.customerName||"",
          customerEmail:enquiry.customerEmail||"",
          service:enquiry.service||"",
          budget:enquiry.budget||"",
          timeline:enquiry.timeline||"",
          promoCode:enquiry.promoCode||"",
          details:enquiry.details||"",
          status:"pending",
          invoiceNumber,
          invoiceAmount:quoteAmount,
          invoiceCurrency:"NGN",
          invoiceDescription:quoteDescription||(enquiry.service||"PAXORA project service"),
          invoiceStatus:"draft",
          invoiceDraftCreatedAt:timestamp(),
          invoiceDraftCreatedBy:auth.currentUser.uid,
          createdAt:timestamp(),
          updatedAt:timestamp(),
          createdBy:auth.currentUser.uid
        });

        transaction.update(enquiryRef,{
          status:"accepted",
          projectId:projectRef.id,
          projectReference:projectCode,
          updatedAt:timestamp(),
          reviewedBy:auth.currentUser.uid,
          reviewedAt:timestamp()
        });
      });

      showMessage("enquiryMessage",`Project ${projectCode} created and invoice draft prepared for your review.`);
      await Promise.all([loadEnquiries(),loadProjects()]);
    } catch(error) {
      showMessage("enquiryMessage",error.message||"Could not create project.",true);
      button.disabled=false;
      button.textContent="Accept & create project";
    }
  }

  async function loadProjects() {
    const rows=$("projectRows");
    if(!rows)return;

    rows.innerHTML=`<tr><td colspan="6">Loading projects...</td></tr>`;

    try {
      const snapshot=await db.collection("projects").get();
      const projects=snapshot.docs.map(doc=>({id:doc.id,...doc.data()}));

      projects.sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));

      if(!projects.length){
        rows.innerHTML=`<tr><td colspan="6">No projects created yet.</td></tr>`;
        showMessage("projectMessage","Projects appear here after enquiries are accepted.");
        return;
      }

      const statuses=[
        ["pending","Pending"],
        ["in_progress","In progress"],
        ["review","Under review"],
        ["completed","Completed"],
        ["cancelled","Cancelled"]
      ];

      rows.innerHTML=projects.map(project=>`<tr>
        <td><strong>${escapeHTML(project.projectReference||project.id)}</strong><br><span class="muted">${escapeHTML(project.id)}</span></td>
        <td>${escapeHTML(project.customerName||"Customer")}<br><span class="muted">${escapeHTML(project.customerEmail||"")}</span></td>
        <td>${escapeHTML(project.service||"—")}</td>
        <td>${escapeHTML(dateText(project.createdAt))}</td>
        <td><span class="status-pill">${escapeHTML(project.status||"pending")}</span></td>
        <td><select class="project-status" data-project-status="${escapeHTML(project.id)}">${statuses.map(([value,label])=>`<option value="${value}" ${(project.status||"pending")===value?"selected":""}>${label}</option>`).join("")}</select><div style="margin-top:8px"><span class="muted">Invoice: ${escapeHTML(project.invoiceStatus||"not prepared")}${project.invoiceAmount? " · ₦"+Number(project.invoiceAmount).toLocaleString("en-NG"):""}</span>${project.invoiceNumber?'<br><span class="muted">'+escapeHTML(project.invoiceNumber)+'</span>':""}<br><button class="success" data-project-invoice="${escapeHTML(project.id)}" style="margin-top:6px">${project.invoiceStatus==="paid"?"Paid":project.invoiceStatus==="issued"?"View issued invoice":project.invoiceStatus==="draft"?"Review & send invoice":"Prepare invoice"}</button><br><button data-project-delivery="${escapeHTML(project.id)}" style="margin-top:6px">Update client deliverables</button></div></td>
      </tr>`).join("");

      showMessage("projectMessage",`${projects.length} project(s) loaded.`);
    } catch(error) {
      console.error(error);
      rows.innerHTML=`<tr><td colspan="6">Unable to load projects.</td></tr>`;
      showMessage("projectMessage",error.message||"Could not load projects.",true);
    }
  }

  async function handleProjectInvoiceAction(event) {
    const button=event.target.closest("[data-project-invoice]");
    if(!button)return;
    const projectId=button.dataset.projectInvoice;
    const projectSnap=await db.collection("projects").doc(projectId).get().catch(()=>null);
    if(!projectSnap||!projectSnap.exists){showMessage("projectMessage","Project not found.",true);return;}
    const project=projectSnap.data()||{};
    if(project.invoiceStatus==="paid"){showMessage("projectMessage","This invoice is already paid.");return;}
    if(project.invoiceStatus==="issued"){showMessage("projectMessage","This invoice has already been issued. Check its payment status in the customer wallet.");return;}
    const amountText=prompt("Review or edit the agreed invoice amount in NGN:",String(project.invoiceAmount||""));
    if(amountText===null)return;
    const amount=Number(amountText.trim());
    if(!Number.isSafeInteger(amount)||amount<1||amount>100000000){
      showMessage("projectMessage","Enter a valid whole-number invoice amount in NGN.",true);
      return;
    }
    const description=prompt("Review or edit the invoice description:",project.invoiceDescription||project.service||"PAXORA project service");
    if(description===null)return;
    if(!description.trim()){showMessage("projectMessage","Invoice description cannot be empty.",true);return;}
    if(!confirm("Send invoice "+(project.invoiceNumber||"")+" for ₦"+amount.toLocaleString("en-NG")+" to the customer? This action issues the invoice and sends the notification."))return;
    button.disabled=true;
    button.textContent="Issuing…";
    try{
      const token=await auth.currentUser.getIdToken();
      const response=await fetch("/api/service-invoice-issue",{
        method:"POST",
        headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},
        body:JSON.stringify({projectId,amount,description:description.trim()}),
        cache:"no-store"
      });
      const result=await response.json();
      if(!response.ok||!result.success)throw new Error(result.error||"Could not issue invoice.");
      showMessage("projectMessage",result.message||"Invoice issued.");
      await loadProjects();
    }catch(error){
      showMessage("projectMessage",error.message||"Could not issue invoice.",true);
      button.disabled=false;
      button.textContent="Issue invoice";
    }
  }

  async function handleProjectDeliveryAction(event) {
    const button=event.target.closest("[data-project-delivery]");
    if(!button)return;
    const id=button.dataset.projectDelivery;
    const ref=db.collection("projects").doc(id);
    try {
      const snap=await ref.get();
      if(!snap.exists)throw new Error("Project not found.");
      const current=snap.data()||{};
      const link=prompt("Client deliverables URL (leave blank to remove):",current.deliveryLink||"");
      if(link===null)return;
      if(link.trim()&&!/^https:\/\//i.test(link.trim()))throw new Error("Use a secure https:// link for deliverables.");
      const note=prompt("Message or delivery note for the client:",current.deliveryNote||"");
      if(note===null)return;
      button.disabled=true;
      await ref.update({deliveryLink:link.trim(),deliveryNote:note.trim(),updatedAt:timestamp(),deliveryUpdatedAt:timestamp(),deliveryUpdatedBy:auth.currentUser.uid});
      let notice = "Client deliverables and update saved.";
      try { await notifyProjectCustomer(id, "delivery"); }
      catch (emailError) { notice += " Email notice could not be sent: " + emailError.message; }
      showMessage("projectMessage",notice);
      await loadProjects();
    } catch(error) {
      showMessage("projectMessage",error.message||"Could not update deliverables.",true);
      button.disabled=false;
    }
  }

  async function handleProjectStatusChange(event) {
    const select=event.target.closest("[data-project-status]");
    if(!select)return;

    const id=select.dataset.projectStatus;
    const status=select.value;
    const allowed=["pending","in_progress","review","completed","cancelled"];

    if(!id||!allowed.includes(status))return;

    if(!confirm(`Update project status to "${status}"?`)){
      await loadProjects();
      return;
    }

    select.disabled=true;

    try {
      await db.collection("projects").doc(id).update({
        status,
        updatedAt:timestamp(),
        lastUpdatedBy:auth.currentUser.uid
      });

      let notice = "Project status updated. Completion status alone does not verify payment or award loyalty points.";
      try { await notifyProjectCustomer(id, "status"); }
      catch (emailError) { notice += " Customer email could not be sent: " + emailError.message; }
      showMessage("projectMessage",notice);
      await loadProjects();
    } catch(error) {
      showMessage("projectMessage",error.message||"Could not update project.",true);
      select.disabled=false;
    }
  }

  // REFERRALS

  function referralMarkup() {
    const section=$("module-referrals");
    if(!section)return;

    section.innerHTML=`
      <div class="module-intro"><h2>Referral Programme</h2><p>Review and manage PAXORA referral records.</p></div>
      <div class="admin-tools"><div class="admin-tools-panel">
        <div class="toolbar"><div><h3>Referral signups</h3><p>Review signups attributed to member referral codes.</p></div><button id="refreshReferrals">Refresh records</button></div>
        <div id="referralMessage" class="message"></div>
        <div class="table-wrap"><table><thead><tr><th>Referred member</th><th>Referral code</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead><tbody id="referralRows"><tr><td colspan="5">Loading referrals...</td></tr></tbody></table></div>
      </div></div>`;

    $("refreshReferrals").addEventListener("click",loadReferrals);
    $("referralRows").addEventListener("click",handleReferralAction);

    loadReferrals();
  }

  async function loadReferrals() {
    const rows=$("referralRows");
    if(!rows)return;

    rows.innerHTML=`<tr><td colspan="5">Loading records...</td></tr>`;

    try {
      const snapshot=await db.collection("referralAttributions").get();
      const records=snapshot.docs.map(doc=>({id:doc.id,...doc.data()}));

      records.sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));

      if(!records.length){
        rows.innerHTML=`<tr><td colspan="5">No referral signups found.</td></tr>`;
        return;
      }

      rows.innerHTML=records.map(record=>{
        const status=record.status||"pending";

        const actions=status==="pending"
          ? `<button class="success" data-referral-action="award" data-id="${escapeHTML(record.id)}">Confirm payment & award ₦1,000</button><button class="danger" data-referral-action="rejected" data-id="${escapeHTML(record.id)}">Reject</button>`
          : `<span class="muted">${escapeHTML(record.rewardStatus==="approved"?"Reward credited: ₦"+Number(record.rewardAmount||1000).toLocaleString("en-NG"):status==="successful"?"Successful — reward pending":"Reviewed")}</span>`;

        return `<tr>
          <td><strong>${escapeHTML(record.referredName||"PAXORA member")}</strong><br><span class="muted">${escapeHTML(record.referredEmail||"")}</span></td>
          <td>${escapeHTML(record.referralCode||"—")}</td>
          <td>${escapeHTML(status)}<br><span class="muted">Payment: ₦${Number(record.qualifyingPaymentAmount||0).toLocaleString("en-NG")}</span></td>
          <td>${escapeHTML(dateText(record.createdAt))}</td>
          <td><div class="actions">${actions}</div></td>
        </tr>`;
      }).join("");

      showMessage("referralMessage",`${records.length} referral record(s) loaded.`);
    } catch(error) {
      console.error(error);
      rows.innerHTML=`<tr><td colspan="5">Unable to load referrals.</td></tr>`;
      showMessage("referralMessage",error.message||"Could not load referrals.",true);
    }
  }

  async function handleReferralAction(event) {
    const button=event.target.closest("[data-referral-action]");
    if(!button)return;

    const id=button.dataset.id;
    const action=button.dataset.referralAction;

    if(!id||!["award","rejected"].includes(action))return;

    if(action==="rejected"){
      if(!confirm("Reject this referral as ineligible? No wallet reward will be issued."))return;
      button.disabled=true;
      try{
        await db.collection("referralAttributions").doc(id).update({status:"rejected",rewardStatus:"rejected",reviewedAt:timestamp(),reviewedBy:auth.currentUser.uid});
        await loadReferrals();
      }catch(error){showMessage("referralMessage",error.message||"Could not reject referral.",true);button.disabled=false;}
      return;
    }

    const amountText=prompt("Enter the amount the referred customer paid (NGN). Minimum qualifying payment is ₦10,000. Confirm only after payment has cleared.");
    if(amountText===null)return;
    const paidAmount=Number(amountText.trim());
    if(!Number.isSafeInteger(paidAmount)||paidAmount<10000){
      showMessage("referralMessage","Referral requires a verified cleared payment of at least ₦10,000.",true);
      return;
    }
    const paymentReference=prompt("Enter the verified payment/invoice reference:");
    if(paymentReference===null||!paymentReference.trim()){
      showMessage("referralMessage","A payment reference is required to record the verified payment.",true);
      return;
    }
    if(!confirm("I confirm ₦"+paidAmount.toLocaleString("en-NG")+" has cleared, is not refunded, and belongs to this referred customer. Award ₦1,000 to the referrer's wallet?"))return;

    button.disabled=true;
    button.textContent="Crediting reward...";
    try{
      const token=await auth.currentUser.getIdToken();
      const response=await fetch("/api/referral-reward-approve",{
        method:"POST",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
        body:JSON.stringify({referralId:id,paidAmount,paymentReference:paymentReference.trim()})
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.success)throw new Error(result.error||"Referral reward could not be credited.");
      showMessage("referralMessage","Verified referral approved. ₦1,000 credited to referrer's wallet.");
      await loadReferrals();
      try{
        const eventId=crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);
        const notice=await fetch("/api/referral-notification",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({referralId:id,status:"successful",eventId})});
        if(!notice.ok)console.warn("PAXORA referral email notification:",await notice.text());
      }catch(noticeError){console.warn("PAXORA referral notification:",noticeError);}
    }catch(error){
      showMessage("referralMessage",error.message||"Could not credit referral reward.",true);
      button.disabled=false;
      button.textContent="Confirm payment & award ₦1,000";
    }
  }

  // LOYALTY

  function loyaltyMarkup() {
    const section=$("module-loyalty");
    if(!section)return;

    section.innerHTML=`
      <div class="module-intro"><h2>Loyalty Rewards</h2><p>Review customer balances and award verified project points.</p></div>
      <div class="admin-tools">
        <div class="admin-tools-panel"><h3>Award project points</h3>
          <p>Award exactly 100 points after independently confirming that the customer's project is completed and payment has cleared.</p>
          <div id="loyaltyMessage" class="message"></div>
          <form id="awardPointsForm" class="admin-tools-form">
            <label>Customer Firebase UID<input id="awardUserUid" required minlength="10" placeholder="Customer Firebase UID"></label>
            <label>Project reference<input id="awardProjectRef" required minlength="3" maxlength="60" placeholder="Unique project or invoice reference"></label>
            <label class="checkline"><input id="awardVerified" type="checkbox" required>I confirm the project is completed and payment has been verified.</label>
            <button type="submit" id="awardPointsButton">Award 100 points</button>
          </form>
        </div>
        <div class="admin-tools-panel"><div class="toolbar"><div><h3>Customer loyalty accounts</h3><p>Balances and lifetime points in Firestore.</p></div><button id="refreshLoyalty">Refresh accounts</button></div>
          <div class="table-wrap"><table><thead><tr><th>Customer UID</th><th>Available points</th><th>Lifetime points</th><th>Completed projects</th></tr></thead><tbody id="loyaltyRows"><tr><td colspan="4">Loading accounts...</td></tr></tbody></table></div>
        </div>
      </div>`;

    $("awardPointsForm").addEventListener("submit",awardPoints);
    $("refreshLoyalty").addEventListener("click",loadLoyaltyAccounts);

    loadLoyaltyAccounts();
  }

  async function awardPoints(event) {
    event.preventDefault();

    const uid=$("awardUserUid").value.trim();
    const projectRef=$("awardProjectRef").value.trim();
    const verified=$("awardVerified").checked;
    const button=$("awardPointsButton");

    if(!uid||!projectRef||!verified){
      showMessage("loyaltyMessage","Complete all fields and confirm verification.",true);
      return;
    }

    if(uid===ADMIN_UID){
      showMessage("loyaltyMessage","Use a customer UID, not the admin UID.",true);
      return;
    }

    const safeUid=uid.replace(/[^a-zA-Z0-9_-]/g,"-").slice(0,70);
    const safeRef=projectRef.replace(/[^a-zA-Z0-9_-]/g,"-").slice(0,60);
    const transactionId="admin_award_"+safeUid+"_"+safeRef;

    const accountRef=db.collection("loyaltyAccounts").doc(uid);
    const transactionRef=db.collection("loyaltyTransactions").doc(transactionId);

    if(!confirm(`Award 100 points to ${uid} for project ${projectRef}?`))return;

    button.disabled=true;
    button.textContent="Processing...";

    try {
      await db.runTransaction(async transaction=>{
        const existing=await transaction.get(transactionRef);

        if(existing.exists)throw new Error("This project has already received a points award.");

        const accountSnapshot=await transaction.get(accountRef);
        const account=accountSnapshot.exists?accountSnapshot.data():{};

        transaction.set(accountRef,{
          pointsBalance:Math.max(0,Number(account.pointsBalance)||0)+100,
          lifetimePoints:Math.max(0,Number(account.lifetimePoints)||0)+100,
          completedProjects:Math.max(0,Number(account.completedProjects)||0)+1,
          updatedAt:timestamp()
        },{merge:true});

        transaction.set(transactionRef,{
          userUid:uid,
          points:100,
          type:"project_completion_award",
          description:"100 points for verified completed and paid project",
          projectReference:projectRef,
          createdAt:timestamp(),
          createdBy:auth.currentUser.uid
        });
      });

      let awardNotice = "100 points awarded and recorded.";
      try {
        const token = await auth.currentUser.getIdToken();
        const noticeResponse = await fetch("/api/loyalty-notification", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ transactionId })
        });
        const noticeData = await noticeResponse.json().catch(() => ({}));
        if (!noticeResponse.ok || !noticeData.success) {
          awardNotice += " Customer email notice could not be sent.";
        }
      } catch (noticeError) {
        console.warn("PAXORA loyalty email:", noticeError);
        awardNotice += " Customer email notice could not be sent.";
      }
      showMessage("loyaltyMessage",awardNotice);
      $("awardPointsForm").reset();
      await loadLoyaltyAccounts();
    } catch(error) {
      console.error(error);
      showMessage("loyaltyMessage",error.message||"Could not award points.",true);
    } finally {
      button.disabled=false;
      button.textContent="Award 100 points";
    }
  }

  async function loadLoyaltyAccounts() {
    const rows=$("loyaltyRows");
    if(!rows)return;

    rows.innerHTML=`<tr><td colspan="4">Loading accounts...</td></tr>`;

    try {
      const snapshot=await db.collection("loyaltyAccounts").get();

      if(snapshot.empty){
        rows.innerHTML=`<tr><td colspan="4">No loyalty accounts found.</td></tr>`;
        return;
      }

      const accounts=snapshot.docs.map(doc=>({uid:doc.id,...doc.data()}));

      accounts.sort((a,b)=>(Number(b.pointsBalance)||0)-(Number(a.pointsBalance)||0));

      rows.innerHTML=accounts.map(account=>`<tr>
        <td>${escapeHTML(account.uid)}</td>
        <td>${(Number(account.pointsBalance)||0).toLocaleString()}</td>
        <td>${(Number(account.lifetimePoints)||0).toLocaleString()}</td>
        <td>${(Number(account.completedProjects)||0).toLocaleString()}</td>
      </tr>`).join("");
    } catch(error) {
      console.error(error);
      rows.innerHTML=`<tr><td colspan="4">Unable to load accounts.</td></tr>`;
    }
  }

  // PAXORA STORE
  // Public product details and private download references are saved separately.

  function storeMarkup() {
    const section=$("module-store");
    if(!section)return;

    section.innerHTML=`
      <div class="module-intro"><h2>PAXORA Store</h2><p>Create and manage the digital products sold through PAXORA.</p></div>
      <div class="admin-tools">
        <div class="admin-tools-panel">
          <h3>Add a digital product</h3>
          <p>Product details are stored separately from private download references. Do not paste a public download URL here.</p>
          <div id="storeMessage" class="message"></div>
          <form id="storeProductForm" class="admin-tools-form">
            <div class="store-form-grid">
              <label>Product name<input id="storeTitle" required maxlength="120" placeholder="e.g. Business Starter Blueprint"></label>
              <label>Category<select id="storeCategory" required><option value="">Choose category</option><option value="Business Resources">Business Resources</option><option value="Marketing Resources">Marketing Resources</option><option value="Productivity Tools">Productivity Tools</option><option value="Design Resources">Design Resources</option></select></label>
              <label>Price in NGN<input id="storePrice" type="number" required min="1" step="1" placeholder="2500"></label>
              <label>Price in USD (optional)<input id="storeUsdPrice" type="number" min="0" step="0.01" placeholder="3.99"></label>
              <label class="full">Product description<textarea id="storeDescription" required maxlength="2000" placeholder="Describe what the customer receives..."></textarea></label>
              <label class="full">Digital product file (PDF, ZIP, DOCX, PPTX, XLSX, TXT, PNG or JPG)<input id="storeProductFile" type="file" accept=".pdf,.zip,.txt,.png,.jpg,.jpeg,.docx,.pptx,.xlsx"></label>
              <p class="full muted" id="storeUploadProgress" aria-live="polite">Files are uploaded to private Vercel Blob storage.</p>
            </div>
            <button type="submit" id="saveStoreProduct">Save product as draft</button>
          </form>
        </div>
        <div class="admin-tools-panel">
          <div class="toolbar"><div><h3>Store catalogue</h3><p>Review, publish, unpublish or delete products.</p></div><button id="refreshStore">Refresh products</button></div>
          <div class="table-wrap"><table><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody id="storeProductRows"><tr><td colspan="6">Loading products...</td></tr></tbody></table></div>
        </div>
      </div>`;

    $("storeProductForm").addEventListener("submit",saveStoreProduct);
    $("refreshStore").addEventListener("click",loadStoreProducts);
    $("storeProductRows").addEventListener("click",handleStoreAction);

    loadStoreProducts();
  }

  async function storeApi(method, payload = {}) {
    const user = auth.currentUser;
    if (!user || user.uid !== ADMIN_UID) throw new Error("Master Admin access required.");
    const token = await user.getIdToken();
    const response = await fetch("/api/store-products", {
      method,
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
      body: method === "GET" ? undefined : JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Store request failed.");
    return result;
  }

  async function uploadStorePrivateFile(file) {
    if (!file) return "";
    const user = auth.currentUser;
    if (!user || user.uid !== ADMIN_UID) throw new Error("Master Admin access required to upload.");
    const allowed = new Set([
      "application/pdf","application/zip","text/plain","image/png","image/jpeg",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    ]);
    if (!allowed.has(file.type)) throw new Error("Unsupported file type. Choose PDF, ZIP, TXT, PNG, JPG, DOCX, PPTX or XLSX.");
    if (file.size > 50 * 1024 * 1024) throw new Error("The product file must be 50 MB or smaller.");
    const blobClient = await Promise.race([
      import("https://cdn.jsdelivr.net/npm/@vercel/blob@2.3.1/dist/client.js/+esm"),
      new Promise((_, reject) => setTimeout(
        () => reject(new Error("Secure upload library timed out. Refresh the admin page and try again.")),
        15000
      ))
    ]);
    const token = await user.getIdToken();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const pathname = "paxora-store/" + user.uid + "/" + Date.now() + "-" + safeName;
    const uploaded = await blobClient.upload(pathname, file, {
      access: "private",
      handleUploadUrl: "/api/store-upload",
      clientPayload: JSON.stringify({ firebaseIdToken: token }),
      onUploadProgress: progress => {
        const el = $("storeUploadProgress");
        if (el) el.textContent = "Uploading private file: " + Math.round(progress.percentage || 0) + "%";
      }
    });
    return uploaded.pathname;
  }

  async function saveStoreProduct(event) {
    event.preventDefault();
    const button = $("saveStoreProduct");
    const title = $("storeTitle").value.trim();
    const category = $("storeCategory").value;
    const description = $("storeDescription").value.trim();
    const priceNGN = Number($("storePrice").value);
    const usdValue = $("storeUsdPrice").value.trim();
    const file = $("storeProductFile").files[0] || null;

    if (!title || !category || !description || !Number.isFinite(priceNGN) || priceNGN <= 0) {
      showMessage("storeMessage", "Enter a valid name, category, description and NGN price.", true);
      return;
    }
    if (usdValue && (!Number.isFinite(Number(usdValue)) || Number(usdValue) < 0)) {
      showMessage("storeMessage", "Enter a valid USD price or leave it empty.", true);
      return;
    }

    button.disabled = true;
    button.textContent = "Saving securely...";
    try {
      let fileRef = "";
      if (file) {
        $("storeUploadProgress").textContent = "Preparing secure upload...";
        fileRef = await uploadStorePrivateFile(file);
      }
      const result = await storeApi("POST", { title, category, description, priceNGN, priceUSD: usdValue ? Number(usdValue) : null, fileRef });
      $("storeProductForm").reset();
      $("storeUploadProgress").textContent = "Private product file uploaded successfully.";
      showMessage("storeMessage", result.message || "Product saved as draft.");
      await loadStoreProducts();
    } catch (error) {
      console.error(error);
      showMessage("storeMessage", error.message || "Could not save product.", true);
    } finally {
      button.disabled = false;
      button.textContent = "Save product as draft";
    }
  }

  async function loadStoreProducts() {
    const rows = $("storeProductRows");
    if (!rows) return;
    rows.innerHTML = '<tr><td colspan="6">Loading products...</td></tr>';
    try {
      const result = await storeApi("GET");
      const products = result.products || [];
      if (!products.length) {
        rows.innerHTML = '<tr><td colspan="6">No products added yet.</td></tr>';
        showMessage("storeMessage", "No products yet. Add your first product above.");
        return;
      }
      rows.innerHTML = products.map(product => {
        const status = product.status || "draft";
        const toggleAction = status === "published" ? "draft" : "published";
        const toggleLabel = status === "published" ? "Unpublish" : "Publish";
        return `<tr>
          <td><strong>${escapeHTML(product.title || "Untitled product")}</strong><br><span class="muted">${escapeHTML(product.id)}</span>${product.hasPrivateFile ? '<br><span class="muted">Private file attached</span>' : ""}</td>
          <td>${escapeHTML(product.category || "—")}</td>
          <td>₦${(Number(product.priceNGN) || 0).toLocaleString("en-NG")}</td>
          <td><span class="status-pill">${escapeHTML(status)}</span></td>
          <td>${escapeHTML(dateText(product.createdAt))}</td>
          <td><div class="actions">
            <button class="success" data-store-action="${toggleAction}" data-id="${escapeHTML(product.id)}">${toggleLabel}</button>
            <button class="danger" data-store-action="delete" data-id="${escapeHTML(product.id)}">Delete</button>
          </div></td>
        </tr>`;
      }).join("");
      showMessage("storeMessage", `${products.length} product(s) loaded.`);
    } catch (error) {
      console.error(error);
      rows.innerHTML = '<tr><td colspan="6">Unable to load products.</td></tr>';
      showMessage("storeMessage", error.message || "Could not load products.", true);
    }
  }

  async function handleStoreAction(event) {
    const button = event.target.closest("[data-store-action]");
    if (!button) return;
    const id = button.dataset.id;
    const action = button.dataset.storeAction;
    if (!id || !["published", "draft", "delete"].includes(action)) return;

    const verb = action === "delete" ? "permanently delete" : action === "published" ? "publish" : "unpublish";
    if (!confirm(`Are you sure you want to ${verb} this product?`)) return;
    button.disabled = true;
    try {
      if (action === "delete") {
        const result = await storeApi("DELETE", { id });
        showMessage("storeMessage", result.message || "Product deleted.");
      } else {
        const result = await storeApi("PATCH", { id, status: action });
        showMessage("storeMessage", result.message || "Product status updated.");
      }
      await loadStoreProducts();
    } catch (error) {
      console.error(error);
      showMessage("storeMessage", error.message || "Could not update product.", true);
      button.disabled = false;
    }
  }

  // ACADEMY ADMIN INTEGRATION

  function loadAcademyAdmin() {
    if (!auth.currentUser || auth.currentUser.uid !== ADMIN_UID) return;

    if (document.getElementById("academyAdminScript")) return;

    const script = document.createElement("script");
    script.id = "academyAdminScript";
    script.src = "academy-admin.js";

    script.onload = () => {
      console.log("PAXORA Academy admin tools loaded.");
    };

    script.onerror = () => {
      console.error("Could not load academy-admin.js");
      const section = $("module-academy");

      if (section) {
        section.insertAdjacentHTML(
          "beforeend",
          '<p style="color:#ffaaaa;margin-top:15px">Academy tools could not load. Check that academy-admin.js exists in your repository root.</p>'
        );
      }
    };

    document.body.appendChild(script);
  }

  // INSIGHTS CMS
  async function insightsApi(method, payload = {}) {
    const user = auth.currentUser;
    if (!user || user.uid !== ADMIN_UID) throw new Error("Master Admin access required.");
    const token = await user.getIdToken(true);
    const response = await fetch("/api/insights-admin", {
      method, headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
      body: method === "GET" ? undefined : JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Insights request failed.");
    return data;
  }

  function insightsMarkup() {
    const section = $("module-insights");
    if (!section) return;
    section.innerHTML = `
      <div class="module-intro"><h2>PAXORA Insights</h2><p>Create articles and publish them on the public Insights page.</p></div>
      <div class="admin-tools">
        <div class="admin-tools-panel"><h3>Write an article</h3><div id="insightsMessage" class="message"></div>
          <form id="insightsForm" class="admin-tools-form">
            <label>Article title<input id="insightsTitle" maxlength="160" required></label>
            <label>Category<select id="insightsCategory"><option>Technology</option><option>Business Growth</option><option>Digital Strategy</option><option>Creative Design</option><option>AI & Innovation</option></select></label>
            <label>Short summary<textarea id="insightsSummary" maxlength="500" required></textarea></label>
            <label>Article content<textarea id="insightsContent" maxlength="20000" required style="min-height:220px"></textarea></label>
            <button type="submit" id="insightsSave">Save article as draft</button>
          </form>
        </div>
        <div class="admin-tools-panel"><div class="toolbar"><h3>Articles</h3><button id="insightsRefresh" type="button">Refresh</button></div>
          <div class="table-wrap"><table><thead><tr><th>Title</th><th>Category</th><th>Status</th><th>Actions</th></tr></thead><tbody id="insightsRows"><tr><td colspan="4">Loading...</td></tr></tbody></table></div>
        </div>
      </div>`;
    $("insightsForm").addEventListener("submit", saveInsight);
    $("insightsRefresh").addEventListener("click", loadInsights);
    $("insightsRows").addEventListener("click", handleInsightAction);
    loadInsights();
  }

  async function saveInsight(event) {
    event.preventDefault();
    const button=$("insightsSave"); button.disabled=true; button.textContent="Saving...";
    try {
      const result=await insightsApi("POST",{title:$("insightsTitle").value.trim(),category:$("insightsCategory").value,summary:$("insightsSummary").value.trim(),content:$("insightsContent").value.trim(),status:"draft"});
      $("insightsForm").reset(); showMessage("insightsMessage",result.message||"Saved.");
      await loadInsights();
    } catch(error) { showMessage("insightsMessage",error.message||"Could not save article.",true); }
    finally { button.disabled=false; button.textContent="Save article as draft"; }
  }

  async function loadInsights() {
    const rows=$("insightsRows"); if(!rows)return;
    rows.innerHTML='<tr><td colspan="4">Loading...</td></tr>';
    try {
      const data=await insightsApi("GET"); const articles=data.articles||[];
      if(!articles.length){rows.innerHTML='<tr><td colspan="4">No articles yet.</td></tr>';return;}
      rows.innerHTML=articles.map(a=>`<tr><td><strong>${escapeHTML(a.title||"Untitled")}</strong><br><span class="muted">${escapeHTML(a.id)}</span></td><td>${escapeHTML(a.category||"—")}</td><td><span class="status-pill">${escapeHTML(a.status||"draft")}</span></td><td><div class="actions"><button class="success" data-insight-action="${a.status==="published"?"draft":"published"}" data-id="${escapeHTML(a.id)}">${a.status==="published"?"Unpublish":"Publish"}</button><button class="danger" data-insight-action="delete" data-id="${escapeHTML(a.id)}">Delete</button></div></td></tr>`).join("");
    } catch(error){rows.innerHTML='<tr><td colspan="4">Could not load articles.</td></tr>';showMessage("insightsMessage",error.message||"Could not load.",true);}
  }

  async function handleInsightAction(event) {
    const button=event.target.closest("[data-insight-action]");if(!button)return;
    const id=button.dataset.id, action=button.dataset.insightAction;
    if(!id||!["draft","published","delete"].includes(action))return;
    if(!confirm(action==="delete"?"Delete this article permanently?":action==="published"?"Publish this article?":"Unpublish this article?"))return;
    button.disabled=true;
    try {
      const result=await insightsApi(action==="delete"?"DELETE":"PATCH",{id,status:action});
      showMessage("insightsMessage",result.message||"Updated.");await loadInsights();
    } catch(error){showMessage("insightsMessage",error.message||"Action failed.",true);button.disabled=false;}
  }


  // SUPPORT CENTRE ADMIN
  async function supportAdminApi(method, payload = {}) {
    const user = auth.currentUser;
    if (!user || user.uid !== ADMIN_UID) throw new Error("Master Admin access required.");
    const token = await user.getIdToken(true);
    const response = await fetch("/api/support-ticket", {
      method,
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
      body: method === "GET" ? undefined : JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Support request failed.");
    return data;
  }

  function supportMarkup() {
    const section = $("module-support");
    if (!section) return;
    section.innerHTML = `
      <div class="module-intro"><h2>Support Centre</h2><p>Review customer requests, update ticket progress and send replies.</p></div>
      <div class="admin-tools"><div class="admin-tools-panel">
        <div class="toolbar"><div><h3>Customer support tickets</h3><p>Latest 150 requests are shown.</p></div><button type="button" id="supportRefresh">Refresh tickets</button></div>
        <div id="supportAdminMessage" class="message"></div>
        <div class="table-wrap"><table><thead><tr><th>Customer</th><th>Request</th><th>Message</th><th>Status</th><th>Actions</th></tr></thead><tbody id="supportTicketRows"><tr><td colspan="5">Loading tickets...</td></tr></tbody></table></div>
      </div></div>`;
    $("supportRefresh").addEventListener("click", loadSupportTickets);
    $("supportTicketRows").addEventListener("click", handleSupportTicketAction);
    loadSupportTickets();
  }

  async function loadSupportTickets() {
    const rows = $("supportTicketRows");
    if (!rows) return;
    rows.innerHTML = '<tr><td colspan="5">Loading tickets...</td></tr>';
    try {
      const data = await supportAdminApi("GET");
      const tickets = data.tickets || [];
      if (!tickets.length) {
        rows.innerHTML = '<tr><td colspan="5">No support tickets received yet.</td></tr>';
        return;
      }
      rows.innerHTML = tickets.map(ticket => `<tr>
        <td><strong>${escapeHTML(ticket.email || "PAXORA member")}</strong><br><span class="muted">${escapeHTML(dateText(ticket.createdAt))}</span></td>
        <td><strong>${escapeHTML(ticket.subject)}</strong><br><span class="muted">${escapeHTML(ticket.category)}</span></td>
        <td class="detail-cell">${escapeHTML(ticket.message)}${ticket.adminReply ? '<br><br><strong>Previous reply:</strong> ' + escapeHTML(ticket.adminReply) : ""}</td>
        <td><span class="status-pill">${escapeHTML(ticket.status.replace(/_/g, " "))}</span></td>
        <td><div class="actions">
          <button data-support-action="in_progress" data-id="${escapeHTML(ticket.id)}">In progress</button>
          <button class="success" data-support-action="resolved" data-id="${escapeHTML(ticket.id)}">Resolve</button>
          <button data-support-action="reply" data-id="${escapeHTML(ticket.id)}">Reply</button>
          <button class="danger" data-support-action="closed" data-id="${escapeHTML(ticket.id)}">Close</button>
        </div></td>
      </tr>`).join("");
    } catch (error) {
      rows.innerHTML = '<tr><td colspan="5">Could not load support tickets.</td></tr>';
      showMessage("supportAdminMessage", error.message || "Could not load tickets.", true);
    }
  }

  async function handleSupportTicketAction(event) {
    const button = event.target.closest("[data-support-action]");
    if (!button) return;
    const id = button.dataset.id;
    const action = button.dataset.supportAction;
    let payload = { id };
    if (action === "reply") {
      const reply = prompt("Write a reply for this customer:");
      if (reply === null) return;
      payload.adminReply = reply.trim();
    } else {
      payload.status = action;
    }
    button.disabled = true;
    try {
      const result = await supportAdminApi("PATCH", payload);
      showMessage("supportAdminMessage", result.message || "Ticket updated.");
      await loadSupportTickets();
    } catch (error) {
      showMessage("supportAdminMessage", error.message || "Could not update ticket.", true);
      button.disabled = false;
    }
  }

  // CORE SERVICES CATALOGUE ADMIN
  async function serviceCatalogueApi(method="GET",payload={}) {
    const user=auth.currentUser;
    if(!user||user.uid!==ADMIN_UID)throw new Error("Master Admin access required.");
    const token=await user.getIdToken(true);
    const response=await fetch("/api/service-catalogue-admin",{method,headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:method==="GET"?undefined:JSON.stringify(payload),cache:"no-store"});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||"Service catalogue request failed.");
    return data;
  }
  function servicesMarkup(){
    const section=$("module-services");if(!section)return;
    section.innerHTML=`<div class="module-intro"><h2>Core Services Management</h2><p>Manage service descriptions and whether each service is visible. PAXORA's agreed prices are locked and cannot be edited here.</p></div>
      <div class="admin-tools"><div class="admin-tools-panel">
      <div class="toolbar"><div><h3>Service catalogue</h3><p>Six core PAXORA service offerings.</p></div><button type="button" id="servicesRefresh">Refresh</button></div>
      <div id="servicesAdminMessage" class="message"></div><div id="servicesAdminRows" class="module-grid"><p>Loading service catalogue…</p></div></div></div>`;
    $("servicesRefresh").addEventListener("click",loadServicesCatalogue);
    $("servicesAdminRows").addEventListener("click",saveServiceCatalogueItem);
    loadServicesCatalogue();
  }
  async function loadServicesCatalogue(){
    const target=$("servicesAdminRows");if(!target)return;
    target.innerHTML="<p>Loading service catalogue…</p>";
    try{
      const data=await serviceCatalogueApi("GET");
      target.innerHTML=(data.services||[]).map(item=>`<article class="module-card" data-service-card="${escapeHTML(item.id)}">
        <h3>${escapeHTML(item.name)}</h3><p><strong style="color:#53d6c2">${escapeHTML(item.price)}</strong></p>
        <label style="display:block;margin:12px 0 6px;font-size:12px;color:#c2d0dc">Service description</label>
        <textarea data-service-description style="width:100%;min-height:100px;padding:11px;border-radius:9px;border:1px solid #ffffff20;background:#08121e;color:white">${escapeHTML(item.description||"")}</textarea>
        <label class="checkline" style="margin:12px 0"><input type="checkbox" data-service-visible ${item.visible!==false?"checked":""}> Published on catalogue</label>
        <button type="button" data-service-save="${escapeHTML(item.id)}">Save service settings</button></article>`).join("")||"<p>No services found.</p>";
    }catch(error){target.innerHTML="<p>Could not load service catalogue.</p>";showMessage("servicesAdminMessage",error.message||"Could not load services.",true);}
  }
  async function saveServiceCatalogueItem(event){
    const button=event.target.closest("[data-service-save]");if(!button)return;
    const id=button.dataset.serviceSave,card=button.closest("[data-service-card]");
    const description=card.querySelector("[data-service-description]").value.trim();
    const visible=card.querySelector("[data-service-visible]").checked;
    button.disabled=true;button.textContent="Saving…";
    try{const result=await serviceCatalogueApi("PATCH",{id,description,visible});showMessage("servicesAdminMessage",result.message||"Service settings saved.");await loadServicesCatalogue();}
    catch(error){showMessage("servicesAdminMessage",error.message||"Save failed.",true);button.disabled=false;button.textContent="Save service settings";}
  }

  let walletAdminWalletCursor = null;
  let walletAdminTransactionCursor = null;

  async function walletAdminLoad(){
    const section=$("module-wallet-admin");if(!section)return;
    section.innerHTML=`<div class="module-intro"><h2>Wallet Management</h2><p>View customer balances and recent ledger activity. Funding is credited only after provider-confirmed payment; this dashboard does not manually alter balances.</p></div>
    <div class="admin-tools"><div class="admin-tools-panel"><div class="toolbar"><h3>Customer wallet balances</h3><button id="walletAdminRefresh" type="button">Refresh</button></div><div id="walletAdminMessage" class="message"></div><div id="walletAdminBalances"></div><button id="walletAdminMoreBalances" type="button" style="margin-top:12px;display:none">Load more balances</button></div>
    <div class="admin-tools-panel"><h3>Recent wallet transactions</h3><div id="walletAdminTransactions"></div><button id="walletAdminMoreTransactions" type="button" style="margin-top:12px;display:none">Load more transactions</button></div></div>`;
    $("walletAdminRefresh").addEventListener("click",()=>loadWalletAdminData(false));
    $("walletAdminMoreBalances").addEventListener("click",()=>loadWalletAdminData(true,"balances"));
    $("walletAdminMoreTransactions").addEventListener("click",()=>loadWalletAdminData(true,"transactions"));
    loadWalletAdminData(false);
  }

  async function loadWalletAdminData(append=false,only=null){
    const balances=$("walletAdminBalances"),ledger=$("walletAdminTransactions");if(!balances||!ledger)return;
    if(!append){
      walletAdminWalletCursor=null;walletAdminTransactionCursor=null;
      balances.innerHTML="<p>Loading balances…</p>";ledger.innerHTML="<p>Loading transactions…</p>";
    }else if(only==="balances"){
      $("walletAdminMoreBalances").disabled=true;$("walletAdminMoreBalances").textContent="Loading…";
    }else if(only==="transactions"){
      $("walletAdminMoreTransactions").disabled=true;$("walletAdminMoreTransactions").textContent="Loading…";
    }
    try{
      const user=auth.currentUser;if(!user||user.uid!==ADMIN_UID)throw new Error("Master Admin access required.");
      const params=new URLSearchParams();
      if(append&&only!=="transactions"&&walletAdminWalletCursor)params.set("walletCursor",walletAdminWalletCursor);
      if(append&&only!=="balances"&&walletAdminTransactionCursor)params.set("transactionCursor",walletAdminTransactionCursor);
      const response=await fetch("/api/wallet-admin-overview?"+params.toString(),{headers:{Authorization:"Bearer "+await user.getIdToken(true)},cache:"no-store"});
      const data=await response.json();if(!response.ok)throw new Error(data.error||"Wallet data unavailable.");
      const money=v=>"₦"+Number(v||0).toLocaleString("en-NG",{minimumFractionDigits:2,maximumFractionDigits:2});
      const balanceMarkup=(data.balances||[]).map(w=>`<div style="padding:12px;border-bottom:1px solid #ffffff16;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><span>${escapeHTML(w.uid)}</span><strong style="color:#53d6c2">${money(w.balance)}</strong></div>`).join("");
      const transactionMarkup=(data.transactions||[]).map(t=>`<div style="padding:12px;border-bottom:1px solid #ffffff16"><strong>${escapeHTML(t.type)} · ${money(t.amount)}</strong><p>Member UID: ${escapeHTML(t.uid)} | Status: ${escapeHTML(t.status)} | Ref: ${escapeHTML(t.txRef||t.id)}</p></div>`).join("");
      if(!append||only!=="transactions")balances.insertAdjacentHTML(append?"beforeend":"afterbegin",balanceMarkup);
      if(!append||only!=="balances")ledger.insertAdjacentHTML(append?"beforeend":"afterbegin",transactionMarkup);
      if(!append||only!=="transactions")walletAdminWalletCursor=data.nextWalletCursor||null;
      if(!append||only!=="balances")walletAdminTransactionCursor=data.nextTransactionCursor||null;
      const moreBalances=$("walletAdminMoreBalances"),moreTransactions=$("walletAdminMoreTransactions");
      moreBalances.style.display=walletAdminWalletCursor?"inline-flex":"none";
      moreTransactions.style.display=walletAdminTransactionCursor?"inline-flex":"none";
      moreBalances.disabled=false;moreBalances.textContent="Load more balances";
      moreTransactions.disabled=false;moreTransactions.textContent="Load more transactions";
      if(!append&&!data.balances?.length)balances.innerHTML="<p>No wallet accounts yet.</p>";
      if(!append&&!data.transactions?.length)ledger.innerHTML="<p>No transactions recorded yet.</p>";
      showMessage("walletAdminMessage","Wallet records loaded.");
    }catch(error){
      if(!append){balances.innerHTML="<p>Could not load wallet balances.</p>";ledger.innerHTML="<p>Could not load transactions.</p>";}
      $("walletAdminMoreBalances").disabled=false;$("walletAdminMoreBalances").textContent="Load more balances";
      $("walletAdminMoreTransactions").disabled=false;$("walletAdminMoreTransactions").textContent="Load more transactions";
      showMessage("walletAdminMessage",error.message||"Wallet data unavailable.",true);
    }
  }

  // PAXORA BUSINESS WALLET — verified collections only; customer wallet deposits are excluded.
  function businessWalletMarkup() {
    const section = $("module-business-wallet");
    if (!section) return;
    section.innerHTML = `
      <div class="module-intro"><h2>PAXORA Admin Wallet</h2><p>Business-side collection overview. Only provider-confirmed Store and Academy payments are counted here. Customer wallet deposits are held as customer balances and are not treated as PAXORA revenue.</p></div>
      <div class="admin-tools">
        <div class="admin-tools-panel">
          <div class="toolbar"><div><h3>Business collections</h3><p>Read-only figures reconciled from verified Flutterwave payment records.</p></div><button type="button" id="businessWalletRefresh">Refresh wallet</button></div>
          <div id="businessWalletMessage" class="message"></div>
          <div id="businessWalletSummary" class="store-form-grid"><p>Loading verified collections…</p></div>
        </div>
        <div class="admin-tools-panel"><h3>Confirmed collection history</h3><p>Direct Store and Academy payments only. Internal wallet movements are excluded to prevent double-counting.</p><div class="table-wrap"><table><thead><tr><th>Date</th><th>Source</th><th>Description</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead><tbody id="businessWalletRows"><tr><td colspan="6">Loading…</td></tr></tbody></table></div></div>
        <div class="admin-tools-panel"><h3>Settlements and withdrawals</h3><p id="businessWalletSettlementNote">Settlement balances and withdrawals have not yet been connected to Flutterwave's settlement records. No available cash balance or withdrawal status will be estimated here.</p></div>
      </div>`;
    $("businessWalletRefresh").addEventListener("click", loadBusinessWallet);
    loadBusinessWallet();
  }

  async function loadBusinessWallet() {
    const summary = $("businessWalletSummary"), rows = $("businessWalletRows");
    if (!summary || !rows) return;
    summary.innerHTML = "<p>Loading…</p>";
    rows.innerHTML = '<tr><td colspan="6">Loading…</td></tr>';
    try {
      const user = auth.currentUser;
      if (!user || user.uid !== ADMIN_UID) throw new Error("Master Admin access required.");
      const response = await fetch("/api/finance-admin-overview", {
        headers: { Authorization: "Bearer " + await user.getIdToken(true) },
        cache: "no-store"
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.error || "Business collection records are unavailable.");
      const all = Array.isArray(data.transactions) ? data.transactions : [];
      const direct = all.filter(item =>
        (item.type === "Store purchase" || item.type === "Academy enrolment") &&
        (item.status === "successful" || item.status === "verified")
      );
      const pending = all.filter(item =>
        (item.type === "Store purchase" || item.type === "Academy enrolment") &&
        item.status === "pending"
      );
      const total = direct.reduce((sum, item) => sum + Number(item.amount || 0), 0);
      const storeTotal = direct.filter(item => item.type === "Store purchase").reduce((sum, item) => sum + Number(item.amount || 0), 0);
      const academyTotal = direct.filter(item => item.type === "Academy enrolment").reduce((sum, item) => sum + Number(item.amount || 0), 0);
      const money = value => "₦" + Number(value || 0).toLocaleString("en-NG", {minimumFractionDigits:2, maximumFractionDigits:2});
      const tiles = [
        ["Confirmed Store + Academy collections", money(total)],
        ["Store collections", money(storeTotal)],
        ["Academy collections", money(academyTotal)],
        ["Pending direct payments", pending.length.toLocaleString("en-NG")]
      ];
      summary.innerHTML = tiles.map(([label,value]) =>
        '<div style="padding:15px;border:1px solid #ffffff18;border-radius:12px;background:#08121e"><p style="margin:0 0 7px;color:#91a2b2;font-size:11px">' + escapeHTML(label) + '</p><strong style="font-size:19px;color:#53d6c2">' + escapeHTML(value) + '</strong></div>'
      ).join("");
      const date = value => value ? dateText(value) : "—";
      rows.innerHTML = direct.sort((x,y) => {
        const tx = x.timestamp || (x.createdAt && typeof x.createdAt.toMillis === "function" ? x.createdAt.toMillis() : new Date(x.createdAt || 0).getTime());
        const ty = y.timestamp || (y.createdAt && typeof y.createdAt.toMillis === "function" ? y.createdAt.toMillis() : new Date(y.createdAt || 0).getTime());
        return ty - tx;
      }).map(item =>
        '<tr><td>' + escapeHTML(date(item.createdAt)) + '</td><td>' + escapeHTML(item.type) + '</td><td>' + escapeHTML(item.description || "—") + '</td><td>' + escapeHTML(money(item.amount)) + '</td><td><span class="status-pill">' + escapeHTML(item.status) + '</span></td><td>' + escapeHTML(item.reference || item.id) + '</td></tr>'
      ).join("") || '<tr><td colspan="6">No confirmed direct Store or Academy collections found.</td></tr>';
      showMessage("businessWalletMessage", "Verified collection records refreshed. Customer wallet deposits are excluded.");
    } catch (error) {
      summary.innerHTML = "<p>Could not load verified collections.</p>";
      rows.innerHTML = '<tr><td colspan="6">Unable to load collection records.</td></tr>';
      showMessage("businessWalletMessage", error.message || "Business wallet data unavailable.", true);
    }
  }

  // LIVE WEBSITE STATISTICS — read-only and master-admin authorized
  async function loadDashboardStats() {
    const ids = ["statUsers","statEnquiries","statProjects","statWallets","statPayments","statProducts","statCourses","statSupport"];
    const format = value => value === null || value === undefined ? "—" : Number(value).toLocaleString("en-NG");
    const note = $("statVisits");
    ids.forEach(id => { if ($(id)) $(id).textContent = "…"; });
    try {
      const user = auth.currentUser;
      if (!user || user.uid !== ADMIN_UID) throw new Error("Master Admin access required.");
      const response = await fetch("/api/admin-dashboard-overview", { headers: { Authorization: "Bearer " + await user.getIdToken(true) }, cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.error || "Statistics are unavailable.");
      const s = data.stats || {};
      const values = { statUsers:s.totalUsers, statEnquiries:s.enquiries, statProjects:s.projects, statWallets:s.wallets, statPayments:s.paymentRecords, statProducts:s.publishedProducts == null || s.products == null ? null : s.publishedProducts + " / " + s.products, statCourses:s.publishedCourses == null || s.courses == null ? null : s.publishedCourses + " / " + s.courses, statSupport:s.openSupportTickets == null || s.supportTickets == null ? null : s.openSupportTickets + " / " + s.supportTickets };
      Object.entries(values).forEach(([id,value]) => { if ($(id)) $(id).textContent = typeof value === "string" && value.includes(" / ") ? value.split(" / ").map(format).join(" / ") : format(value); });
      if (note) note.textContent = "Page views and unique visitors are not currently being collected. These will appear after visitor analytics is installed."; 
    } catch (error) {
      ids.forEach(id => { if ($(id)) $(id).textContent = "—"; });
      if (note) note.textContent = "Website statistics could not be loaded: " + (error.message || "Please refresh.");
      console.error("Admin dashboard statistics:", error);
    } finally {
      // Release the startup loader only after the authenticated dashboard data request settles.
      window.dispatchEvent(new Event("paxora-admin-data-ready"));
    }
  }
  // INITIALIZE ALL CONNECTED ADMIN TOOLS

  function portalMarkup() {
    const section=$("module-portal");
    if(!section)return;
    section.innerHTML=`
      <div class="module-intro"><h2>PAXORA Business Portal</h2><p>Client workspace for project progress, invoices, payment and deliverables.</p></div>
      <div class="admin-tools">
        <div class="admin-tools-panel">
          <h3>Client workspace is connected</h3>
          <p>Clients sign in with their existing verified PAXORA account. The portal displays only projects linked to that customer's Firebase UID.</p>
          <p style="margin-top:10px">Use <strong>Projects & Orders</strong> to update project status and issue invoices. Use the <strong>Update client deliverables</strong> action on a project to publish a secure delivery link and a message that the customer can see in their portal.</p>
          <div class="actions" style="margin-top:16px"><a href="/business-portal.html" target="_blank" rel="noopener noreferrer" style="display:inline-flex;padding:10px 14px;border-radius:9px;background:#53d6c2;color:#08121e;font-size:12px;font-weight:800">Open client portal ↗</a><button type="button" id="portalGoProjects">Manage projects</button></div>
        </div>
      </div>`;
    $("portalGoProjects").addEventListener("click",()=>document.querySelector('.nav-item[data-module="projects"]')?.click());
  }


  // FINANCE & PAYMENTS — read-only, server-authorized reporting
  function financeMarkup() {
    const section = $("module-finance");
    if (!section) return;
    section.innerHTML = `
      <div class="module-intro"><h2>Finance & Payments</h2><p>Verified payment activity, revenue, wallet funding and service invoices. Customer wallet balances cannot be edited here.</p></div>
      <div class="admin-tools">
        <div class="admin-tools-panel">
          <div class="toolbar"><div><h3>Financial overview</h3><p>Figures are calculated from verified payment and wallet ledger records.</p></div><button type="button" id="financeRefresh">Refresh records</button></div>
          <div id="financeMessage" class="message"></div>
          <div id="financeSummary" class="store-form-grid"><p>Loading financial summary…</p></div>
        </div>
        <div class="admin-tools-panel"><h3>Payment records</h3><p>Successful, pending and failed transactions across wallet purchases, Academy and Store.</p><div class="table-wrap"><table><thead><tr><th>Date</th><th>Customer UID</th><th>Type</th><th>Description</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead><tbody id="financeRows"><tr><td colspan="7">Loading…</td></tr></tbody></table></div></div>
        <div class="admin-tools-panel"><h3>Service invoices</h3><p>Invoices issued through PAXORA Projects & Orders.</p><div class="table-wrap"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Description</th><th>Amount</th><th>Status</th><th>Payment reference</th></tr></thead><tbody id="financeInvoiceRows"><tr><td colspan="6">Loading…</td></tr></tbody></table></div></div>
      </div>`;
    $("financeRefresh").addEventListener("click", loadFinanceOverview);
    loadFinanceOverview();
  }

  async function loadFinanceOverview() {
    const summary = $("financeSummary"), rows = $("financeRows"), invoices = $("financeInvoiceRows");
    if (!summary || !rows || !invoices) return;
    summary.innerHTML = "<p>Loading…</p>";
    rows.innerHTML = '<tr><td colspan="7">Loading…</td></tr>';
    invoices.innerHTML = '<tr><td colspan="6">Loading…</td></tr>';
    try {
      const user = auth.currentUser;
      if (!user || user.uid !== ADMIN_UID) throw new Error("Master Admin access required.");
      const response = await fetch("/api/finance-admin-overview", {
        headers: { Authorization: "Bearer " + await user.getIdToken(true) },
        cache: "no-store"
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.error || "Finance records are unavailable.");
      const s = data.summary || {};
      const money = value => "₦" + Number(value || 0).toLocaleString("en-NG", {minimumFractionDigits:2, maximumFractionDigits:2});
      const tiles = [
        ["Verified sales revenue", money(s.paidRevenue)],
        ["Successful payments", Number(s.successfulPayments || 0).toLocaleString("en-NG")],
        ["Pending payments", Number(s.pendingPayments || 0).toLocaleString("en-NG")],
        ["Wallet funding received", money(s.walletFunding)],
        ["Invoices paid", Number(s.paidInvoices || 0).toLocaleString("en-NG")],
        ["Outstanding invoices", Number(s.outstandingInvoices || 0).toLocaleString("en-NG")]
      ];
      summary.innerHTML = tiles.map(([label,value]) => '<div style="padding:15px;border:1px solid #ffffff18;border-radius:12px;background:#08121e"><p style="margin:0 0 7px;color:#91a2b2;font-size:11px">' + escapeHTML(label) + '</p><strong style="font-size:19px;color:#53d6c2">' + escapeHTML(value) + '</strong></div>').join("");
      const date = value => value ? dateText(value) : "—";
      rows.innerHTML = (data.transactions || []).map(item => '<tr><td>' + escapeHTML(date(item.createdAt)) + '</td><td>' + escapeHTML(item.customerUid || "—") + '</td><td>' + escapeHTML(item.type) + '</td><td>' + escapeHTML(item.description) + '</td><td>' + escapeHTML(money(item.amount)) + '</td><td><span class="status-pill">' + escapeHTML(item.status) + '</span></td><td>' + escapeHTML(item.reference || item.id) + '</td></tr>').join("") || '<tr><td colspan="7">No payment records found.</td></tr>';
      invoices.innerHTML = (data.invoices || []).map(item => '<tr><td>' + escapeHTML(item.reference) + '</td><td>' + escapeHTML(item.customer) + '<br><span class="muted">' + escapeHTML(item.customerUid) + '</span></td><td>' + escapeHTML(item.description) + '</td><td>' + escapeHTML(money(item.amount)) + '</td><td><span class="status-pill">' + escapeHTML(item.status) + '</span></td><td>' + escapeHTML(item.paymentReference || "—") + '</td></tr>').join("") || '<tr><td colspan="6">No service invoices found.</td></tr>';
      showMessage("financeMessage", "Finance records refreshed. Showing up to 500 records per payment collection.");
    } catch (error) {
      summary.innerHTML = "<p>Financial summary could not be loaded.</p>";
      rows.innerHTML = '<tr><td colspan="7">Unable to load payment records.</td></tr>';
      invoices.innerHTML = '<tr><td colspan="6">Unable to load invoices.</td></tr>';
      showMessage("financeMessage", error.message || "Finance records unavailable.", true);
    }
  }

  function initialize() {
    if(!auth.currentUser||auth.currentUser.uid!==ADMIN_UID)return;

    addStyles();
    loadDashboardStats();
    const statsRefresh = $("dashboardStatsRefresh");
    if (statsRefresh && !statsRefresh.dataset.bound) { statsRefresh.dataset.bound = "true"; statsRefresh.addEventListener("click", loadDashboardStats); }
    projectsMarkup();
    servicesMarkup();
    walletAdminLoad();
    businessWalletMarkup();
    financeMarkup();
    referralMarkup();
    loyaltyMarkup();
    storeMarkup();
    insightsMarkup();
    portalMarkup();
    supportMarkup();
    loadAcademyAdmin();
  }

  auth.onAuthStateChanged(user=>{
    if(!user||user.uid!==ADMIN_UID)return;
    initialize();
  });

})();
