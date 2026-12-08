(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const paths = ["overview","users","gateways","monitoring","alerts","volunteers","dispatch","reports"];
  const pageIds = {overview:"overviewPage",users:"usersPage",gateways:"gatewaysPage",monitoring:"monitoringPage",alerts:"alertsPage",volunteers:"volunteersPage",dispatch:"dispatchPage",reports:"reportsPage"};
  const titles = {overview:"Overview",users:"Users & Wristbands",gateways:"Gateway Management",monitoring:"Live Monitoring",alerts:"Emergency Alerts",volunteers:"Volunteer Management",dispatch:"Rescue & Dispatch",reports:"Reports & System"};
  const cache = {users:{},devices:{},gateways:{},locations:{},alerts:{},volunteers:{},dispatch:{},events:{},packet_logs:{},system_health:{}};
  let started = false, modalSubmit = null, toastTimer = null;
  const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const val = (v, fallback="—") => v === null || v === undefined || v === "" ? fallback : String(v);
  const count = o => Object.keys(o || {}).length;
  const activeAlerts = () => Object.entries(cache.alerts).filter(([,a])=>a && !["RESOLVED","CANCELLED"].includes(a.alert_status));
  const notify = (msg, error=false) => { const t=$("toast"); t.textContent=msg; t.classList.toggle("error",error); t.classList.remove("hidden"); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.add("hidden"),3500); };
  const setStatus = (s) => { $("firebaseState").textContent=s; document.querySelector(".system-pill")?.classList.toggle("connected",s==="Firebase connected"); };
  const statusClass = s => s==="ONLINE"||s==="AVAILABLE"||s==="ACTIVE"||s==="RESOLVED" ? "" : (s==="OFFLINE"||s==="UNAVAILABLE"||s==="INACTIVE"||s==="NEW" ? "bad" : "warn");
  const badge = s => `<span class="table-status ${statusClass(String(s||"").toUpperCase())}">${esc(val(s,"UNKNOWN").replaceAll("_"," "))}</span>`;
  function go(page){
    if(!pageIds[page]) page="overview";
    paths.forEach(p=>$(pageIds[p])?.classList.toggle("hidden",p!==page));
    $("placeholderPage")?.classList.add("hidden");
    $("pageTitle").textContent=titles[page];
    document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
    if(page==="users") renderUsers();
    if(page==="gateways") renderGateways();
    if(page==="monitoring") renderMonitoring();
    if(page==="alerts") renderAlerts();
    if(page==="volunteers") renderVolunteers();
    if(page==="dispatch") renderDispatch();
    if(page==="reports") renderReports();
  }
  document.getElementById("sideNav").addEventListener("click",e=>{const b=e.target.closest("[data-page]");if(b)go(b.dataset.page)});
  document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.goto)));
  function modal(title, eyebrow, fields, submitLabel, note, onSubmit){
    $("modalTitle").textContent=title;$("modalEyebrow").textContent=eyebrow;$("modalNote").textContent=note||"";
    $("recordForm").innerHTML=fields+`<div class="modal-actions full-field"><button type="button" class="secondary-btn" id="cancelModal">Cancel</button><button type="submit" class="primary-btn">${submitLabel}</button></div>`;
    modalSubmit=onSubmit;$("recordModal").classList.remove("hidden");
    $("modalClose").onclick=closeModal;$("cancelModal").onclick=closeModal;
    $("recordModal").onclick=e=>{if(e.target===$("recordModal"))closeModal()};
    $("recordForm").onsubmit=async e=>{e.preventDefault();try{await modalSubmit(new FormData(e.currentTarget));closeModal()}catch(err){notify(err.message||"Could not save record.",true)}};
  }
  function closeModal(){$("recordModal").classList.add("hidden");$("recordForm").onsubmit=null;modalSubmit=null}
  function field(label,name,value="",type="text",required=false,opts=null){
    const id="f_"+name;let control="";
    if(opts){control=`<select id="${id}" name="${name}" ${required?"required":""}>${opts.map(o=>`<option value="${esc(o[0])}" ${String(o[0])===String(value)?"selected":""}>${esc(o[1])}</option>`).join("")}</select>`}
    else control=`<input id="${id}" name="${name}" type="${type}" value="${esc(value??"")}" ${required?"required":""} ${type==="tel"?'inputmode="tel" pattern="[0-9+() -]{7,18}"':""}>`;
    return `<label>${label}${control}</label>`;
  }
  function zoneOptions(selected){return [["ZONE_A","Location A"],["ZONE_B","Location B"],["CENTRAL","Central"]]}
  function renderOverview(){
    $("totalUsers").textContent=count(cache.users);$("totalDevices").textContent=count(cache.devices);
    $("onlineDevices").textContent=Object.values(cache.devices).filter(d=>d?.telemetry?.connection_status==="ONLINE").length;
    $("totalGateways").textContent=count(cache.gateways);$("onlineGateways").textContent=Object.values(cache.gateways).filter(g=>g?.connection_status==="ONLINE").length;
    $("availableVolunteers").textContent=Object.values(cache.volunteers).filter(v=>v?.profile_status==="ACTIVE"&&v?.availability==="AVAILABLE").length;
    $("activeAlerts").textContent=activeAlerts().length;$("alertNavCount").textContent=activeAlerts().length;
    $("gatewaySummary").innerHTML=Object.entries(cache.gateways).map(([id,g])=>`<div class="gateway-row"><div class="gateway-name"><strong>${esc(id)} · ${esc(val(g.gateway_type,"Gateway"))}</strong><small>${esc(val(g.assigned_zone_id))} · ${Number(g.packets_received||0)} packets received</small></div>${badge(g.connection_status||"NOT_SEEN")}</div>`).join("")||'<div class="empty-state">No gateway records.</div>';
    $("alertSummary").innerHTML=activeAlerts().slice(0,4).map(([id,a])=>`<div class="activity-row"><div><strong>${esc(id)} · ${esc(val(a.alert_type,"SOS"))}</strong><small>${esc(val(a.user_id))} · ${esc(val(a.zone_id))}</small></div>${badge(a.alert_status||"NEW")}</div>`).join("")||'<div class="empty-state">No active emergencies.</div>';
    $("recentEvents").innerHTML=Object.entries(cache.events).slice(-5).reverse().map(([id,e])=>`<div class="activity-row"><div><strong>${esc(e.event_type==="SIMULATED_EMERGENCY_CREATED"?"Emergency alert created":val(e.event_type,id))}</strong><small>${esc(e.event_type==="SIMULATED_EMERGENCY_CREATED"?`SOS alert record created for ${val("USER_001")} / ${val("W1")} in ${val("ZONE_A")}.`:val(e.description,"Event record"))}</small></div><small>${esc(val(e.timestamp,""))}</small></div>`).join("")||'<div class="empty-state">No event records yet.</div>';
  }
  function renderUsers(){
    const q=($("userSearch")?.value||"").toLowerCase().trim();const entries=Object.entries(cache.users).filter(([id,u])=>[id,u.name,u.email,u.contact,u.wristband_id].some(x=>String(x||"").toLowerCase().includes(q)));
    $("usersTotal").textContent=count(cache.users);
    const assigned=Object.values(cache.devices).filter(d=>d?.assignment?.assigned_user_id).length;
    $("bandsAssigned").textContent=assigned;$("bandsAvailable").textContent=Math.max(0,count(cache.devices)-assigned);
    $("usersBody").innerHTML=entries.map(([id,u])=>`<tr><td><div class="user-cell"><strong>${esc(val(u.name,"Unnamed"))}</strong><small>${esc(id)} · ${esc(val(u.email,"No email"))}</small></div></td><td>${esc(val(u.contact))}</td><td>${esc(val(u.wristband_id,"Not assigned"))}</td><td>${esc(val(u.assigned_zone_id))}</td><td>${badge(u.account_status||"active")}</td><td><button class="table-action" data-edit-user="${esc(id)}">Edit</button><button class="table-action danger" data-toggle-user="${esc(id)}">${u.account_status==="inactive"?"Activate":"Deactivate"}</button></td></tr>`).join("")||'<tr><td colspan="6" class="table-empty">No users found.</td></tr>';
    $("bandsBody").innerHTML=Object.entries(cache.devices).map(([id,d])=>{const uid=d?.assignment?.assigned_user_id;const u=cache.users[uid];return `<tr><td><strong>${esc(id)}</strong></td><td>${esc(val(u?.name||uid,"Available"))}</td><td>${esc(val(d?.assignment?.assigned_zone_id))}</td><td>${badge(d?.telemetry?.connection_status||"NOT_SEEN")}</td><td>${d?.telemetry?.battery_percent==null?"—":esc(d.telemetry.battery_percent+"%")}</td><td>${uid?`<button class="table-action danger" data-unassign="${esc(id)}">Unassign</button>`:"—"}</td></tr>`}).join("")||'<tr><td colspan="6" class="table-empty">No wristbands registered.</td></tr>';
  }
  function userForm(id=null){
    const u=id?cache.users[id]:{};
    const bandOpts=[["","No wristband"],...Object.entries(cache.devices).filter(([bid,d])=>!d?.assignment?.assigned_user_id||d.assignment.assigned_user_id===id||bid===u?.wristband_id).map(([bid])=>[bid,bid])];
    modal(id?"Edit user":"Add user","USER MANAGEMENT",
      field("Full name","name",u.name||"", "text",true)+field("Email","email",u.email||"","email",true)+field("Contact","contact",u.contact||"","tel",true)+field("Emergency contact","emergency_contact",u.emergency_contact||"","tel",false)+field("Wristband","wristband_id",u.wristband_id||"", "text",false,bandOpts)+field("Assigned zone","assigned_zone_id",u.assigned_zone_id||"ZONE_A","text",true,zoneOptions(u.assigned_zone_id))+field("Account status","account_status",u.account_status||"active","text",true,[["active","Active"],["inactive","Inactive"]]),
      "Save user","Creates or updates the Realtime Database record. It does not create a login account.",
      async fd=>{
        const band=fd.get("wristband_id")||null;const prev=u.wristband_id||null;const record={name:fd.get("name").trim(),email:fd.get("email").trim(),contact:fd.get("contact").trim(),emergency_contact:fd.get("emergency_contact").trim()||null,role:"user",wristband_id:band,assigned_zone_id:fd.get("assigned_zone_id"),account_status:fd.get("account_status"),firebase_auth_uid:u.firebase_auth_uid||null,registered_at:u.registered_at||new Date().toISOString()};
        const uid=id||"USER_"+Date.now();const updates={};updates["users/"+uid]=record;
        if(band){const d=cache.devices[band];if(!d)throw Error("Selected wristband does not exist.");const owner=d.assignment?.assigned_user_id;if(owner&&owner!==uid)throw Error("That wristband is already assigned.");}
        if(prev&&prev!==band){updates["devices/"+prev+"/assignment/assigned_user_id"]=null;updates["devices/"+prev+"/assignment/assigned_zone_id"]=null;}
        if(band){updates["devices/"+band+"/assignment/assigned_user_id"]=uid;updates["devices/"+band+"/assignment/assigned_zone_id"]=record.assigned_zone_id;updates["devices/"+band+"/assignment/assigned_at"]=new Date().toISOString();}
        await meshGuardianDB.ref().update(updates);notify("User record saved.");
      });
  }
  function renderGateways(){
    $("gatewayCards").innerHTML=Object.entries(cache.gateways).map(([id,g])=>`<article class="gateway-card"><h3>${esc(id)} · ${esc(val(g.gateway_type,"Gateway"))}</h3>${badge(g.connection_status||"NOT_SEEN")}<div class="big">${Number(g.packets_received||0).toLocaleString("en-IN")}</div><p>Packets received</p><p>Zone: ${esc(val(g.assigned_zone_id))}</p><p>Last seen: ${esc(val(g.last_seen))}</p></article>`).join("")||'<div class="empty-state">No gateways registered.</div>';
    $("gatewayBody").innerHTML=Object.entries(cache.gateways).map(([id,g])=>`<tr><td><strong>${esc(id)}</strong></td><td>${esc(val(g.gateway_type))}</td><td>${esc(val(g.assigned_zone_id))}</td><td>${badge(g.connection_status||"NOT_SEEN")}</td><td>${esc(val(g.last_seen))}</td><td>${Number(g.packets_received||0)}</td><td>${Number(g.packets_forwarded||0)}</td></tr>`).join("")||'<tr><td colspan="7" class="table-empty">No gateway records.</td></tr>';
  }
  function renderMonitoring(){
    const zones=Object.entries(cache.locations);$("zoneCards").innerHTML=zones.map(([id,z])=>{const users=Object.values(cache.users).filter(u=>u.assigned_zone_id===id).length;const detected=Object.values(cache.devices).filter(d=>(d.telemetry?.last_known_zone_id||d.assignment?.assigned_zone_id)===id&&d.telemetry?.connection_status==="ONLINE").length;return `<article class="zone-card"><h3>${esc(val(z.name,id))}</h3><div class="big">${users}</div><p>Registered users</p><p>${detected} wristbands currently reporting online</p><p>Gateway: ${esc(val(z.gateway_id))}</p></article>`}).join("")||'<div class="empty-state">No location zones configured.</div>';
    $("monitorBody").innerHTML=Object.entries(cache.devices).map(([id,d])=>{const t=d.telemetry||{};const uid=d.assignment?.assigned_user_id;return `<tr><td>${esc(id)}</td><td>${esc(val(cache.users[uid]?.name||uid))}</td><td>${esc(val(t.last_known_zone_id||d.assignment?.assigned_zone_id))}</td><td>${esc(val(t.last_gateway_id))}</td><td>${esc(val(t.last_seen))}</td><td>${badge(t.safety_status||"UNKNOWN")}</td></tr>`}).join("")||'<tr><td colspan="6" class="table-empty">No wristband records.</td></tr>';
  }
  function renderAlerts(){
    $("alertsBody").innerHTML=Object.entries(cache.alerts).map(([id,a])=>`<tr><td><strong>${esc(String(id).replace(/^SIM_ALERT_/,"ALERT_"))}</strong></td><td>${a.source==="SIMULATION"?'<span class="table-status warn">SYSTEM</span>': '<span class="table-status">HARDWARE / BACKEND</span>'}</td><td>${esc(val(a.user_id))} / ${esc(val(a.wristband_id))}</td><td>${esc(val(a.zone_id))}</td><td>${esc(val(a.received_at))}</td><td>${badge(a.alert_status||"NEW")}</td><td><select class="inline-select" data-alert-status="${esc(id)}"><option ${a.alert_status==="NEW"?"selected":""}>NEW</option><option ${a.alert_status==="ACKNOWLEDGED"?"selected":""}>ACKNOWLEDGED</option><option ${a.alert_status==="ASSIGNED"?"selected":""}>ASSIGNED</option><option ${a.alert_status==="IN_PROGRESS"?"selected":""}>IN_PROGRESS</option><option ${a.alert_status==="RESOLVED"?"selected":""}>RESOLVED</option><option ${a.alert_status==="CANCELLED"?"selected":""}>CANCELLED</option></select></td></tr>`).join("")||'<tr><td colspan="7" class="table-empty">No emergency records have been received.</td></tr>';
  }
  function renderVolunteers(){
    const q=($("volSearch")?.value||"").toLowerCase().trim();const entries=Object.entries(cache.volunteers).filter(([id,v])=>[id,v.name,v.contact,v.assigned_zone_id].some(x=>String(x||"").toLowerCase().includes(q)));
    $("volTotal").textContent=count(cache.volunteers);$("volAvailable").textContent=Object.values(cache.volunteers).filter(v=>v.profile_status==="ACTIVE"&&v.availability==="AVAILABLE").length;$("volAssigned").textContent=Object.values(cache.volunteers).filter(v=>v.availability==="ASSIGNED").length;
    $("volunteersBody").innerHTML=entries.map(([id,v])=>`<tr><td><div class="user-cell"><strong>${esc(val(v.name,"Pending details"))}</strong><small>${esc(id)}</small></div></td><td>${esc(val(v.contact))}</td><td>${esc(val(v.assigned_zone_id))}</td><td>${badge(v.availability||"UNAVAILABLE")}</td><td>${badge(v.profile_status||"PENDING_DETAILS")}</td><td>${esc(val(v.current_assignment_id))}</td><td><button class="table-action" data-edit-vol="${esc(id)}">Edit</button></td></tr>`).join("")||'<tr><td colspan="7" class="table-empty">No volunteers registered.</td></tr>';
  }
  function volunteerForm(id=null){
    const v=id?cache.volunteers[id]:{};
    modal(id?"Edit volunteer":"Add volunteer","VOLUNTEER MANAGEMENT",
      field("Full name","name",v.name||"","text",true)+field("Contact number","contact",v.contact||"","tel",true)+field("Emergency contact","emergency_contact",v.emergency_contact||"","tel")+field("Email (optional)","email",v.email||"","email")+field("Assigned zone","assigned_zone_id",v.assigned_zone_id||"ZONE_A","text",true,zoneOptions(v.assigned_zone_id))+field("Skills (comma separated)","skills",(v.skills||[]).join(", "))+field("Availability","availability",v.availability||"UNAVAILABLE","text",true,[["AVAILABLE","Available"],["UNAVAILABLE","Unavailable"],["OFF_DUTY","Off duty"],["ASSIGNED","Assigned"]])+field("Profile status","profile_status",v.profile_status||"ACTIVE","text",true,[["ACTIVE","Active"],["INACTIVE","Inactive"],["PENDING_DETAILS","Pending details"]]),
      "Save volunteer","A volunteer portal/login is not created in this phase.",
      async fd=>{
        const record={name:fd.get("name").trim(),contact:fd.get("contact").trim(),emergency_contact:fd.get("emergency_contact").trim()||null,email:fd.get("email").trim()||null,assigned_zone_id:fd.get("assigned_zone_id"),skills:fd.get("skills").split(",").map(x=>x.trim()).filter(Boolean),availability:fd.get("availability"),profile_status:fd.get("profile_status"),current_assignment_id:v.current_assignment_id||null,registered_at:v.registered_at||new Date().toISOString(),last_updated:new Date().toISOString(),notes:v.notes||""};
        if(record.profile_status!=="ACTIVE")record.availability="UNAVAILABLE";
        if(record.availability==="ASSIGNED"&&!record.current_assignment_id)throw Error("A volunteer cannot be marked ASSIGNED without an active dispatch.");
        const vid=id||"VOL_"+String(Date.now());await meshGuardianDB.ref("volunteers/"+vid).set(record);notify("Volunteer saved.");
      });
  }
  function renderDispatch(){
    const candidates=activeAlerts().filter(([,a])=>!a.dispatch_id&&!a.assigned_volunteer_id);
    $("dispatchCandidates").innerHTML=candidates.map(([id,a])=>{
      const zone=a.zone_id||"";
      const available=Object.entries(cache.volunteers).filter(([,v])=>v.profile_status==="ACTIVE"&&v.availability==="AVAILABLE"&&!v.current_assignment_id);
      const same=available.filter(([,v])=>v.assigned_zone_id===zone);
      const recommended=same.length?same:available;
      const options=recommended.map(([vid,v])=>`<option value="${esc(vid)}">${esc(v.name||vid)} · ${esc(v.assigned_zone_id||"No zone")}</option>`).join("");
      return `<div class="dispatch-card"><div><strong>${esc(id)} · ${esc(val(a.user_id))}</strong><small>${esc(val(a.wristband_id))} · ${esc(val(zone))} · ${same.length?"Same-zone volunteers available":"No same-zone volunteer; showing other available volunteers"}</small></div><div><select class="inline-select" id="candidate_${esc(id)}">${options||'<option value="">No available volunteers</option>'}</select> <button class="table-action" data-assign-alert="${esc(id)}" ${recommended.length?"":"disabled"}>Confirm assignment</button></div></div>`;
    }).join("")||'<div class="empty-state">No unassigned active emergencies.</div>';
    $("dispatchBody").innerHTML=Object.entries(cache.dispatch).map(([id,d])=>`<tr><td>${esc(id)}</td><td>${esc(val(d.alert_id))}</td><td>${esc(val(cache.volunteers[d.volunteer_id]?.name||d.volunteer_id))}</td><td>${esc(val(d.zone_id))}</td><td>${badge(d.dispatch_status)}</td><td><select class="inline-select" data-dispatch-status="${esc(id)}"><option ${d.dispatch_status==="ASSIGNED"?"selected":""}>ASSIGNED</option><option ${d.dispatch_status==="ACCEPTED"?"selected":""}>ACCEPTED</option><option ${d.dispatch_status==="EN_ROUTE"?"selected":""}>EN_ROUTE</option><option ${d.dispatch_status==="REACHED"?"selected":""}>REACHED</option><option ${d.dispatch_status==="RESOLVED"?"selected":""}>RESOLVED</option><option ${d.dispatch_status==="CANCELLED"?"selected":""}>CANCELLED</option></select></td></tr>`).join("")||'<tr><td colspan="6" class="table-empty">No dispatch history.</td></tr>';
  }
  function renderReports(){
    $("reportPackets").textContent=count(cache.packet_logs);$("reportAlerts").textContent=count(cache.alerts);$("reportDispatch").textContent=count(cache.dispatch);
    $("healthSummary").innerHTML=Object.entries(cache.system_health).map(([k,v])=>`<div class="system-line"><strong>${esc(k.replaceAll("_"," "))}</strong><span>${esc(typeof v==="object"?val(v.status,"Not reported"):val(v))}</span></div>`).join("")||'<div class="empty-state">No system health records.</div>';
    const branches=["users","devices","gateways","alerts","volunteers","dispatch","events","packet_logs"];
    $("recordSummary").innerHTML=branches.map(k=>`<div class="system-line"><strong>${esc(k.replaceAll("_"," "))}</strong><span>${count(cache[k])} records</span></div>`).join("");
  }
  async function createSimulatedEmergency(){
    const now=new Date().toISOString();
    const id="SIM_ALERT_"+Date.now();
    const packetId="SIM_PKT_"+Date.now();
    const alert={alert_type:"SOS",alert_status:"NEW",user_id:"USER_001",wristband_id:"W1",zone_id:"ZONE_A",received_at:now,description:"Simulated SOS from W1 for classroom workflow testing.",source:"SIMULATION",is_simulated:true,simulation_label:"NOT A REAL HARDWARE PACKET",gateway_id:"G2",main_gateway_id:"G1",sequence_number:9001};
    const packet={packet_id:packetId,source_device_id:"W1",packet_type:"EMERGENCY",gateway_id:"G2",main_gateway_id:"G1",zone_id:"ZONE_A",received_at:now,source:"SIMULATION",is_simulated:true,payload_note:"Generated by Admin Portal demo control; no LoRa radio packet was received."};
    const event={event_type:"SIMULATED_EMERGENCY_CREATED",description:`Simulated SOS created for USER_001 / W1 in ZONE_A (${id}).`,timestamp:now,source:"SIMULATION",is_simulated:true,related_alert_id:id};
    const updates={};updates["alerts/"+id]=alert;updates["packet_logs/"+packetId]=packet;updates["events/"+("SIM_EVENT_"+Date.now())]=event;
    await meshGuardianDB.ref().update(updates);
    notify("Emergency alert record created. Assign a volunteer in Rescue & Dispatch.");
    go("alerts");
  }
  async function addBand(){
    const id=prompt("Enter a new wristband ID, for example W3:");if(!id)return;
    const clean=id.trim().toUpperCase();if(!/^[A-Z0-9_-]{2,30}$/.test(clean)){notify("Use 2–30 letters, numbers, _ or -.",true);return}
    if(cache.devices[clean]){notify("That wristband ID already exists.",true);return}
    await meshGuardianDB.ref("devices/"+clean).set({device_type:"wristband",device_status:"registered",assignment:{assigned_user_id:null,assigned_gateway_id:null,assigned_zone_id:null,assigned_at:null},telemetry:{battery_percent:null,safety_status:"UNKNOWN",last_known_zone_id:null,connection_status:"NOT_SEEN",last_seen:null,last_gateway_id:null,rssi_dbm:null,snr_db:null}});
    notify("Wristband registered.");
  }
  async function setAlertStatus(id,status){const updates={};updates["alerts/"+id+"/alert_status"]=status;if(status==="RESOLVED")updates["alerts/"+id+"/resolved_at"]=new Date().toISOString();await meshGuardianDB.ref().update(updates);notify("Alert status updated.");}
  async function assignVolunteer(alertId){
    const select=$("candidate_"+CSS.escape(alertId));const volunteerId=select?.value;if(!volunteerId)throw Error("No volunteer selected.");
    const v=cache.volunteers[volunteerId];const a=cache.alerts[alertId];if(!v||v.profile_status!=="ACTIVE"||v.availability!=="AVAILABLE"||v.current_assignment_id)throw Error("This volunteer is no longer available.");
    const dispatchId="DISPATCH_"+Date.now();const now=new Date().toISOString();
    const record={alert_id:alertId,user_id:a.user_id||null,volunteer_id:volunteerId,zone_id:a.zone_id||null,assignment_method:"ADMIN_CONFIRMED_RECOMMENDATION",dispatch_status:"ASSIGNED",assigned_at:now,accepted_at:null,en_route_at:null,reached_at:null,resolved_at:null,assigned_by:"ADMIN_001",remarks:""};
    const updates={};updates["dispatch/"+dispatchId]=record;updates["alerts/"+alertId+"/assigned_volunteer_id"]=volunteerId;updates["alerts/"+alertId+"/dispatch_id"]=dispatchId;updates["alerts/"+alertId+"/alert_status"]="ASSIGNED";updates["volunteers/"+volunteerId+"/availability"]="ASSIGNED";updates["volunteers/"+volunteerId+"/current_assignment_id"]=dispatchId;
    await meshGuardianDB.ref().update(updates);notify("Volunteer assignment confirmed.");
  }
  async function updateDispatch(id,status){
    const d=cache.dispatch[id];if(!d) return;const updates={};updates["dispatch/"+id+"/dispatch_status"]=status;
    const timestampField={ACCEPTED:"accepted_at",EN_ROUTE:"en_route_at",REACHED:"reached_at",RESOLVED:"resolved_at"}[status];if(timestampField)updates["dispatch/"+id+"/"+timestampField]=new Date().toISOString();
    if(["RESOLVED","CANCELLED"].includes(status)){
      updates["volunteers/"+d.volunteer_id+"/availability"]="AVAILABLE";updates["volunteers/"+d.volunteer_id+"/current_assignment_id"]=null;
      if(status==="RESOLVED"){updates["alerts/"+d.alert_id+"/alert_status"]="RESOLVED";updates["alerts/"+d.alert_id+"/resolved_at"]=new Date().toISOString()}
      else updates["alerts/"+d.alert_id+"/alert_status"]="ACKNOWLEDGED";
    }else if(status==="EN_ROUTE"||status==="REACHED")updates["alerts/"+d.alert_id+"/alert_status"]="IN_PROGRESS";
    await meshGuardianDB.ref().update(updates);notify("Dispatch progress updated.");
  }
  function exportCSV(){
    const rows=[["Branch","ID","Name or type","Status","Zone"]];
    for(const [id,u] of Object.entries(cache.users))rows.push(["users",id,u.name||"",u.account_status||"",u.assigned_zone_id||""]);
    for(const [id,v] of Object.entries(cache.volunteers))rows.push(["volunteers",id,v.name||"",v.availability||"",v.assigned_zone_id||""]);
    for(const [id,a] of Object.entries(cache.alerts))rows.push(["alerts",id,a.alert_type||"",a.alert_status||"",a.zone_id||""]);
    const csv=rows.map(r=>r.map(x=>'"'+String(x??"").replaceAll('"','""')+'"').join(",")).join("\r\n");
    const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="meshguardian_admin_report.csv";a.click();URL.revokeObjectURL(url);
  }
  function init(){
    if(started)return;started=true;setStatus("Connecting…");
    meshGuardianDB.ref("/").once("value").then(()=>setStatus("Firebase connected")).catch(err=>{setStatus("Firebase unavailable");notify("Firebase connection failed: "+err.message,true)});
    Object.keys(cache).forEach(k=>meshGuardianDB.ref(k).on("value",s=>{cache[k]=s.val()||{};renderOverview();if(!document.getElementById(pageIds[k==="gateways"?"gateways":k==="alerts"?"alerts":k==="volunteers"?"volunteers":k==="dispatch"?"dispatch":k==="users"||k==="devices"?"users":k==="locations"?"monitoring":k==="events"?"overview":k==="packet_logs"||k==="system_health"?"reports":"overview"])?.classList.contains("hidden")){};renderCurrentIfNeeded(k)}));
    $("runDemoBtn").onclick=()=>createSimulatedEmergency().catch(e=>notify("Could not create emergency alert: "+e.message,true));
    $("addUserBtn").onclick=()=>userForm();$("addBandBtn").onclick=()=>addBand().catch(e=>notify(e.message,true));$("userSearch").oninput=renderUsers;
    $("usersBody").onclick=async e=>{const edit=e.target.closest("[data-edit-user]"),toggle=e.target.closest("[data-toggle-user]");try{if(edit)userForm(edit.dataset.editUser);if(toggle){const id=toggle.dataset.toggleUser,u=cache.users[id];if(u.wristband_id&&u.account_status!=="inactive"){if(!confirm("Deactivate this user and release their wristband?"))return;const up={};up["users/"+id+"/account_status"]="inactive";up["users/"+id+"/wristband_id"]=null;up["devices/"+u.wristband_id+"/assignment/assigned_user_id"]=null;up["devices/"+u.wristband_id+"/assignment/assigned_zone_id"]=null;await meshGuardianDB.ref().update(up)}else await meshGuardianDB.ref("users/"+id+"/account_status").set(u.account_status==="inactive"?"active":"inactive");notify("User status updated.")}}catch(err){notify(err.message,true)}};
    $("bandsBody").onclick=async e=>{const b=e.target.closest("[data-unassign]");if(!b)return;const id=b.dataset.unassign,uid=cache.devices[id]?.assignment?.assigned_user_id;if(!uid)return;if(!confirm("Unassign this wristband?"))return;const up={};up["devices/"+id+"/assignment/assigned_user_id"]=null;up["devices/"+id+"/assignment/assigned_zone_id"]=null;up["users/"+uid+"/wristband_id"]=null;await meshGuardianDB.ref().update(up);notify("Wristband unassigned.")};
    $("addVolunteerBtn").onclick=()=>volunteerForm();$("volSearch").oninput=renderVolunteers;$("volunteersBody").onclick=e=>{const b=e.target.closest("[data-edit-vol]");if(b)volunteerForm(b.dataset.editVol)};
    $("alertsBody").onchange=e=>{const s=e.target.closest("[data-alert-status]");if(s)setAlertStatus(s.dataset.alertStatus,s.value).catch(err=>notify(err.message,true))};
    $("dispatchCandidates").onclick=e=>{const b=e.target.closest("[data-assign-alert]");if(b)assignVolunteer(b.dataset.assignAlert).catch(err=>notify(err.message,true))};
    $("dispatchBody").onchange=e=>{const s=e.target.closest("[data-dispatch-status]");if(s)updateDispatch(s.dataset.dispatchStatus,s.value).catch(err=>notify(err.message,true))};
    $("refreshGatewayBtn").onclick=()=>renderGateways();$("refreshAlertsBtn").onclick=renderAlerts;$("refreshDispatchBtn").onclick=renderDispatch;$("exportReportBtn").onclick=exportCSV;
    go("overview");
  }
  function renderCurrentIfNeeded(branch){
    const current=paths.find(p=>!$(pageIds[p]).classList.contains("hidden"))||"overview";
    if(current==="overview")renderOverview();
    if(current==="users"&&(branch==="users"||branch==="devices"))renderUsers();
    if(current==="gateways"&&branch==="gateways")renderGateways();
    if(current==="monitoring"&&["locations","devices","users"].includes(branch))renderMonitoring();
    if(current==="alerts"&&branch==="alerts")renderAlerts();
    if(current==="volunteers"&&branch==="volunteers")renderVolunteers();
    if(current==="dispatch"&&["alerts","dispatch","volunteers"].includes(branch))renderDispatch();
    if(current==="reports"&&["packet_logs","alerts","dispatch","system_health","users","devices","gateways","volunteers","events"].includes(branch))renderReports();
  }
  window.loadAdminDashboard=init;
})();
