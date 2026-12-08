(() => {
  "use strict";
  // TEMPORARY CLASSROOM DEMO GATE ONLY. Replace with Firebase Authentication before production.
  const DEMO_VOLUNTEER_PIN = "Volunteer@123";
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let volunteerId = null, volunteer = null, dispatches = {}, alerts = {}, toastTimer = null, listeners = [];
  const notify = (message,error=false) => { const t=$("toast");t.textContent=message;t.classList.toggle("error",error);t.classList.remove("hidden");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.add("hidden"),3200); };
  const statusText = s => String(s||"UNKNOWN").replaceAll("_"," ");
  const activeDispatch = () => Object.entries(dispatches).find(([,d])=>d && d.volunteer_id===volunteerId && !["RESOLVED","CANCELLED"].includes(d.dispatch_status));
  function stopListeners(){listeners.forEach(r=>r.off());listeners=[];}
  function setConnected(text){$("firebaseState").textContent=text;}
  function render(){
    if(!volunteer)return;
    $("welcomeName").textContent=`Welcome, ${volunteer.name||volunteerId}`;
    $("volunteerMeta").textContent=`${volunteer.contact||"Contact not provided"} · ${volunteer.assigned_zone_id||"Zone not assigned"}`;
    $("profileId").textContent=volunteerId;$("profileZone").textContent=volunteer.assigned_zone_id||"—";
    const available=volunteer.availability==="AVAILABLE";
    $("availabilityBadge").textContent=statusText(volunteer.availability||"UNAVAILABLE");
    $("availabilityText").textContent=statusText(volunteer.availability||"UNAVAILABLE");
    const assignment=activeDispatch();
    $("taskStatus").textContent=assignment?statusText(assignment[1].dispatch_status):"No task";
    $("availabilityBtn").disabled=!!assignment||volunteer.profile_status!=="ACTIVE";
    $("availabilityBtn").textContent=available?"Mark unavailable":"Mark available";
    if(!assignment){$("taskBadge").textContent="No active task";$("taskContent").innerHTML='<div class="empty-state">You currently have no assigned emergency. Keep your availability updated.</div>';$ ("taskActions").classList.add("hidden");}
    else{
      const [dispatchId,d]=assignment;const a=alerts[d.alert_id]||{};
      $("taskBadge").textContent=statusText(d.dispatch_status);
      $("taskContent").innerHTML=`<div class="task-details"><div class="detail"><small>Dispatch ID</small><strong>${esc(dispatchId)}</strong></div><div class="detail"><small>Emergency / Alert ID</small><strong>${esc(d.alert_id)}</strong></div><div class="detail"><small>Zone</small><strong>${esc(d.zone_id||a.zone_id||"Not provided")}</strong></div><div class="detail"><small>Person / User ID</small><strong>${esc(d.user_id||a.user_id||"Not provided")}</strong></div><div class="detail"><small>Wristband</small><strong>${esc(a.wristband_id||"Not provided")}</strong></div><div class="detail"><small>Alert type</small><strong>${esc(a.alert_type||"Emergency")}</strong></div></div><p class="task-description">${esc(a.description||a.message||"Please coordinate with the event response team and follow the venue's emergency procedure. The portal only displays the information recorded by the admin/backend.")}</p>`;
      const steps=["ASSIGNED","ACCEPTED","EN_ROUTE","REACHED"];const next={ASSIGNED:"ACCEPTED",ACCEPTED:"EN_ROUTE",EN_ROUTE:"REACHED"}[d.dispatch_status];
      $("taskActions").innerHTML=next?`<button data-next="${next}">${next==="ACCEPTED"?"Accept task":next==="EN_ROUTE"?"Start travelling":"Mark reached"}</button>`:`<span class="muted">You have reached the current final volunteer update. The admin will close the emergency.</span>`;
      $("taskActions").classList.remove("hidden");
    }
    const mine=Object.entries(dispatches).filter(([,d])=>d?.volunteer_id===volunteerId).sort((a,b)=>String(b[1].assigned_at||"").localeCompare(String(a[1].assigned_at||"")));
    $("activityList").innerHTML=mine.map(([id,d])=>`<div class="activity-row"><span><strong>${esc(id)}</strong><br><small>${esc(d.alert_id||"Alert")} · ${esc(d.zone_id||"Zone not set")}</small></span><span>${esc(statusText(d.dispatch_status))}<br><small>${esc(d.assigned_at||"")}</small></span></div>`).join("")||'<div class="empty-state">No task activity yet.</div>';
  }
  async function changeDispatchStatus(status){
    const assignment=activeDispatch();if(!assignment)throw Error("There is no active task assigned to you.");
    const [id,d]=assignment;const allowed={ASSIGNED:["ACCEPTED"],ACCEPTED:["EN_ROUTE"],EN_ROUTE:["REACHED"]};
    if(!(allowed[d.dispatch_status]||[]).includes(status))throw Error("That task update is not allowed from the current status.");
    const now=new Date().toISOString();const field={ACCEPTED:"accepted_at",EN_ROUTE:"en_route_at",REACHED:"reached_at"}[status];const updates={};
    updates[`dispatch/${id}/dispatch_status`]=status;updates[`dispatch/${id}/${field}`]=now;
    if(status==="EN_ROUTE"||status==="REACHED")updates[`alerts/${d.alert_id}/alert_status`]="IN_PROGRESS";
    await meshGuardianDB.ref().update(updates);notify(`Task updated: ${statusText(status)}.`);
  }
  async function toggleAvailability(){
    if(!volunteer||activeDispatch())throw Error("You cannot change availability while assigned to a task.");
    if(volunteer.profile_status!=="ACTIVE")throw Error("Ask the administrator to activate your volunteer profile first.");
    const next=volunteer.availability==="AVAILABLE"?"UNAVAILABLE":"AVAILABLE";
    await meshGuardianDB.ref(`volunteers/${volunteerId}`).update({availability:next,last_updated:new Date().toISOString()});notify(`Availability changed to ${statusText(next)}.`);
  }
  function startSession(id){
    volunteerId=id;volunteer=null;dispatches={};alerts={};$("loginView").classList.add("hidden");$("appView").classList.remove("hidden");setConnected("Connecting…");
    const vref=meshGuardianDB.ref(`volunteers/${id}`);listeners.push(vref);
    vref.on("value",s=>{if(!s.exists()){notify("Volunteer record was removed.",true);return}volunteer=s.val();render();if(volunteer.profile_status!=="ACTIVE")notify("Your profile is not active. Contact the administrator.",true);});
    const dref=meshGuardianDB.ref("dispatch");listeners.push(dref);dref.on("value",s=>{dispatches=s.val()||{};render()});
    const aref=meshGuardianDB.ref("alerts");listeners.push(aref);aref.on("value",s=>{alerts=s.val()||{};render()});
    meshGuardianDB.ref("/").once("value").then(()=>setConnected("Firebase connected")).catch(e=>{setConnected("Firebase unavailable");notify(e.message,true)});
  }
  $("loginForm").addEventListener("submit",async e=>{e.preventDefault();const id=$("volunteerId").value.trim().toUpperCase();const pin=$("volunteerPin").value;
    if(pin!==DEMO_VOLUNTEER_PIN){$("loginError").textContent="Incorrect access PIN.";return}
    try{const s=await meshGuardianDB.ref(`volunteers/${id}`).once("value");if(!s.exists())throw Error("Volunteer ID was not found. Ask the admin to register you.");if(s.val().profile_status!=="ACTIVE")throw Error("Your profile is not active. Contact the administrator.");$("loginError").textContent="";sessionStorage.setItem("mg_volunteer_id",id);startSession(id)}catch(err){$("loginError").textContent=err.message}
  });
  $("taskActions").addEventListener("click",e=>{const b=e.target.closest("[data-next]");if(b)changeDispatchStatus(b.dataset.next).catch(err=>notify(err.message,true))});
  $("availabilityBtn").addEventListener("click",()=>toggleAvailability().catch(err=>notify(err.message,true)));
  $("logoutBtn").addEventListener("click",()=>{stopListeners();sessionStorage.removeItem("mg_volunteer_id");volunteerId=null;volunteer=null;$("appView").classList.add("hidden");$("loginView").classList.remove("hidden");$("loginForm").reset()});
  const remembered=sessionStorage.getItem("mg_volunteer_id");if(remembered)startSession(remembered);
})();
