
window.onerror=m=>toast('Error: '+m);
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const TABS={dashboard:'▦ Dashboard',dailyAlert:'🌙 Daily Alert',team:'👥 Team',leave:'🏖️ Leave',shift:'🔁 Shift Change',cal:'📅 Calendar',chat:'💬 Chat',work:'📝 Work Info',att:'📋 Attendance',reports:'📊 HR Reports',admin:'⚙️ Admin'};
const C=['employees','leaves','attendance','approvals','shift_requests'];
let db,authUser=null,profile=null,own=false,role='',subd=false,cm=new Date(),am=new Date(),calEmp='all',myName='',mgr=false,supervisor=false,workMgr=false,tab='team',D={employees:[],leaves:[],attendance:[],approvals:[],shift_requests:[]};
let chatRooms=[],chatRoomId=null,chatMessages=[],chatReads={},chatChannel=null,chatLoading=false,chatUnread={},chatLastError='',chatNotifiedIds=new Set(),chatFirstLoad=true,chatManagerNames=[];
let chatSearchTerm='',chatReplyTo=null,chatPinnedIds=new Set(),chatMessageReadCounts={},chatOnlineUsers={},chatTypingUsers={},chatPresenceReady=false;
let chatTypingTimer=null,chatTypingClearTimer=null;
let dmPeople=[],dmRecipient=null,dmMessages=[],dmUnread=0,dmUnreadBySender={},dmLastActivityByPerson={},dmLoading=false,dmSearch='';
const val=id=>($('#'+id)||{}).value||'';
const nm=id=>{const key=String(id??'');const e=D.employees.find(x=>String(x.id||x.record_id||'')===key);if(e&&e.name)return e.name;if(supervisor&&key===String(profile&&profile.employee_id||''))return String(profile&&profile.full_name||myName||'Supervisor');return 'Former member'};
const eo=()=>D.employees
 .filter(e=>e && (e.id || e.record_id) && String(e.name||'').trim())
 .map(e=>[String(e.id||e.record_id),String(e.name).trim()]);
// Resolve the employee record linked to this individual login. Employee accounts are created with the employee's full name.
const loggedInEmployee=()=>{
 if(mgr)return null;
 // Prefer the explicit profile.employee_id link; this remains stable when a team member becomes a supervisor.
 const linkedId=String(profile&&profile.employee_id||'').trim();
 if(linkedId){
   const linked=D.employees.find(e=>String(e.id||e.record_id||'')===linkedId);
   if(linked)return linked;
 }
 // Compatibility fallback for older profiles without employee_id.
 const target=String(profile&&profile.full_name||myName||'').trim().toLocaleLowerCase();
 const found=D.employees.find(e=>String(e.name||'').trim().toLocaleLowerCase()===target);
 if(found)return found;
 if(supervisor&&linkedId)return {id:linkedId,record_id:linkedId,name:String(profile&&profile.full_name||myName||'Supervisor'),_profileOnly:true};
 return null;
};
const employeeRequestField=(id,label)=>{
 if(mgr)return inp(id,label,0,eo());
 const e=loggedInEmployee();
 return `<label>${esc(label)}<input id="${id}" type="hidden" value="${esc(e?String(e.id||e.record_id):'')}"><input type="text" value="${esc(e?e.name:(profile&&profile.full_name||myName||'Employee'))}" readonly></label>`;
};
const requestEmployeeId=id=>mgr?val(id):String((loggedInEmployee()||{}).id||(loggedInEmployee()||{}).record_id||'');
const isBalltrackingEmployee=id=>{const e=D.employees.find(x=>String(x.id||x.record_id||'')===String(id));return !!e&&String(e.role||'').toLowerCase().replace(/[\s_-]+/g,'')==='balltracking'};
const canReviewLeave=l=>mgr||(supervisor&&isBalltrackingEmployee(l.emp));
const visibleLeavesForViewer=()=>{const ownEmp=loggedInEmployee();return mgr?[...D.leaves]:supervisor?D.leaves.filter(l=>isBalltrackingEmployee(l.emp)):D.leaves.filter(l=>ownEmp&&String(l.emp)===String(ownEmp.id||ownEmp.record_id));};
function leaveActions(l){if(canReviewLeave(l)){if(['Pending','Waitlisted'].includes(l.status))return `<button class="btn s" onclick="decide('${l.id}','Approved')">Approve</button> <button class="btn s r" onclick="decide('${l.id}','Rejected')">Reject</button> <button class="btn s o" onclick="decide('${l.id}','Waitlisted')">Waitlist</button>`;return mgr?`<button class="btn s o" onclick="del('leaves','${l.id}')">Delete</button>`:''}return ''}
function clearLeaveFilters(){['leaveEmployee','leaveType','leaveStatus','leaveFrom','leaveTo'].forEach(id=>{const el=$('#'+id);if(el)el.value=''});list()}
function leaveStatus(l){return `<span class="b ${esc(l.status)}">${esc(l.status)}</span>${l.decidedAt?`<div class="hs">${esc(l.status)} ${fmt(l.decidedAt)}${l.decidedBy?' by '+esc(l.decidedBy):''}</div>`:''}${l.status==='Waitlisted'&&l.managerNote?`<div class="hs">${esc(l.managerNote)}</div>`:''}`}
function leaveMobileCard(l){return `<article class="leave-mobile-card"><header><div><strong>${esc(nm(l.emp))}</strong><div class="leave-mobile-meta">${esc(l.type)} · ${nd(l.from,l.to,l.emp)} day(s)</div></div>${leaveStatus(l)}</header><dl><div><dt>From</dt><dd>${fd(l.from)}</dd></div><div><dt>To</dt><dd>${fd(l.to)}</dd></div><div><dt>Submitted</dt><dd>${fmt(l.submittedAt)}${l.by?`<small>by ${esc(l.by)}</small>`:''}</dd></div></dl><p class="leave-mobile-reason">${esc(l.reason||'No reason provided')}</p><div class="leave-mobile-actions">${leaveActions(l)}<button class="btn s o" onclick="teams('${l.id}')">Teams</button></div></article>`}
function monthlyCoderDayAverage(rows){const days=new Set();let balls=0;for(const x of rows){balls+=oversToBalls(x.overs_coded);days.add(`${x.employee_id||x.employee_name}|${x.match_date}`)}return {overs:days.size?ballsToOvers(Math.round(balls/days.size)):'—',days:days.size}}
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const nd=(a,b)=>Math.round((new Date(b+'T00:00:00Z')-new Date(a+'T00:00:00Z'))/864e5)+1;
const mv=n=>{cm=new Date(cm.getFullYear(),cm.getMonth()+n,1);list()};
const wo=(id,a,b)=>new Set(D.attendance.filter(x=>x.status==='Week Off'&&(!id||x.emp===id)&&x.date>=a&&x.date<=b).map(x=>x.emp+'|'+x.date)).size;
const approvedLeaveDays=(id,a,b)=>D.leaves.filter(l=>l.emp===id&&l.status==='Approved'&&l.type!=='Week Off'&&l.from<=b&&l.to>=a).reduce((sum,l)=>sum+Math.max(0,nd(l.from>b?b:l.from,l.to<a?a:l.to)),0);
const showCalendarDay=(date)=>{
 const items=D.leaves.filter(l=>l.status!=='Rejected'&&l.from<=date&&l.to>=date)
  .sort((a,b)=>String(a.status).localeCompare(String(b.status))||nm(a.emp).localeCompare(nm(b.emp)));
 const p=$('#tp');p.style.display='block';
 p.innerHTML=`<h2 style="margin:0 0 8px;font-size:16px">Leave entries · ${fd(date)}</h2>`+
  (items.length?`<div style="max-height:55vh;overflow:auto">${items.map(l=>`<div style="padding:9px 0;border-bottom:1px solid var(--bd)"><b>${esc(nm(l.emp))}</b><div class="hs">${esc(l.type)} · ${esc(l.status)}</div>${l.reason?`<div class="hs">${esc(l.reason)}</div>`:''}</div>`).join('')}</div>`:'<p class="sub">No leave entries for this day.</p>')+
  `<div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="btn s o" onclick="$('#tp').style.display='none'">Close</button></div>`;
};
const addD=(s,n)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const wkStart=s=>addD(s,-((new Date(s+'T00:00:00Z').getUTCDay()+6)%7));
const mEnd=(y,m)=>iso(new Date(y,m+1,0));
const rng=()=>{const t=today(),w=wkStart(t);return{w:[w,addD(w,6)],m:[t.slice(0,8)+'01',mEnd(+t.slice(0,4),+t.slice(5,7)-1)]}};
const today=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const fmt=t=>{const d=new Date(t);if(!t||isNaN(d))return 'Not recorded';const p={};new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true}).formatToParts(d).forEach(x=>p[x.type]=x.value);return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${p.dayPeriod} IST`};
const fd=s=>{const[y,m,d]=String(s).split('-');return `${d} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m-1]} ${y}`};
function toast(m){const t=$('#t');t.textContent=m;t.style.display='block';setTimeout(()=>t.style.display='none',2600)}
function inp(id,l,t,o,v){
  if(o){
    const isEmployee = id === 'e' && l === 'Employee';
    const placeholder = isEmployee
      ? '<option value="" selected disabled>Select an employee</option>'
      : '<option value="" selected disabled>Select an option</option>';
    const options = o.map(x=>{
      const [a,b] = Array.isArray(x) ? x : [x,x];
      return `<option value="${esc(a)}">${esc(b)}</option>`;
    }).join('');
    return `<label>${l}<select id="${id}" ${isEmployee && !o.length ? 'disabled' : ''}>${placeholder}${options}</select>${isEmployee && !o.length ? '<span class="hs">No employees loaded. Refresh the page or check the Team tab.</span>' : ''}</label>`;
  }
  return `<label>${l}<input id="${id}" type="${t||'text'}" value="${esc(v||'')}"></label>`;
}
function box(title,body){return `<div class="card"><h2>${title}</h2>${body}</div>`}
function tbl(h,rows){const body=Array.isArray(rows)?rows.join(''):String(rows||'');return body?`<div class="tw"><table><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr>${body}</table></div>`:'<p class="empty">Nothing here yet.</p>'}
const trackedLeaveKey='kadamba_browser_notify_leave_ids';
const seenCollectionSnapshots=new Set();
function trackedLeaveIds(){try{return JSON.parse(localStorage.getItem(trackedLeaveKey)||'[]')}catch(e){return []}}
function trackLeave(id){if(!id)return;const ids=trackedLeaveIds();if(!ids.includes(id)){ids.push(id);localStorage.setItem(trackedLeaveKey,JSON.stringify(ids.slice(-200)))}}
function untrackLeave(id){localStorage.setItem(trackedLeaveKey,JSON.stringify(trackedLeaveIds().filter(x=>x!==id)))}
function updateNotificationButton(){const b=$('#notifyBtn');if(!b)return;b.style.display=authUser?'':'none';if(!('Notification' in window)){b.textContent='Browser alerts unsupported';b.disabled=true;return}b.disabled=Notification.permission==='denied';b.textContent=Notification.permission==='granted'?'🔔 Browser alerts enabled':Notification.permission==='denied'?'🔕 Alerts blocked in browser':'🔔 Enable browser alerts'}
async function enableBrowserNotifications(){if(!('Notification' in window))return toast('This browser does not support notifications');try{const p=await Notification.requestPermission();updateNotificationButton();if(p==='granted'){browserNotify('Browser alerts enabled','Kadamba leave and shift request updates will appear while this app is open.');toast('Browser notifications enabled')}else toast('Allow notifications in your browser site settings')}catch(e){toast('Could not enable notifications')}}
function browserNotify(title,body,tabName){if(!('Notification' in window)||Notification.permission!=='granted')return;try{const n=new Notification(title,{body,icon:'',tag:'kadamba-'+title+'-'+Date.now()});n.onclick=()=>{window.focus();if(tabName&&TABS[tabName])go(tabName);n.close()}}catch(e){console.warn('Browser notification unavailable:',e)}}
function processBrowserNotificationChanges(c,rows){
 const previous=D[c]||[];
 if(seenCollectionSnapshots.has(c)){
   const oldById=new Map(previous.map(x=>[x.id,x]));
   if(c==='leaves'){
     if(mgr){rows.filter(l=>l.status==='Pending'&&!oldById.has(l.id)).forEach(l=>browserNotify('New leave request',`${nm(l.emp)} · ${l.type} · ${l.from} to ${l.to}`,'dashboard'))}
     else rows.forEach(l=>{const old=oldById.get(l.id);if(old&&old.status!==l.status&&['Approved','Rejected'].includes(l.status)&&trackedLeaveIds().includes(l.id)){browserNotify('Leave request '+l.status.toLowerCase(),`${l.type}: ${l.from} to ${l.to} was ${l.status.toLowerCase()}.`,'leave');untrackLeave(l.id)}});
   }
   if(c==='shift_requests'){
     if(mgr){rows.filter(r=>r.status==='Pending'&&!oldById.has(r.id)).forEach(r=>browserNotify('New shift change request',`${nm(r.emp)} · ${r.matchName||'Match assignment'} · ${r.requestedStart||''}`,'shift'))}
     else rows.forEach(r=>{const old=oldById.get(r.id);if(old&&old.status!==r.status&&['Approved','Rejected'].includes(r.status)){browserNotify('Shift change '+r.status.toLowerCase(),`${r.matchName||'Match assignment'} · ${r.status.toLowerCase()} by ${r.decidedBy||'manager'}`,'shift')}});
   }
 }
 D[c]=rows;seenCollectionSnapshots.add(c);
}
async function add(c,o,req){
  if(req.some(k=>!o[k]))return toast('Please fill in all required fields');
  try{
    const saved=await db.collection(c).add(o);
    toast('Saved');form();
    if(c==='leaves' && o.status==='Pending' && saved && saved.id){trackLeave(saved.id);toast('Leave submitted. Browser alerts will show updates while this app is open.')}
  }catch(e){toast('Could not save: '+(e.message||e.code))}}
async function upd(c,id,o){try{await db.doc(c+'/'+id).update(o)}catch(e){toast('Not allowed: '+(e.message||e.code))}}
const sha=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');

async function getProfile(user){
  const {data,error}=await sb.from('profiles').select('id,full_name,employee_id,role').eq('id',user.id).single();
  if(error)throw new Error('Your account profile is missing. Ask the Supabase administrator to add your profile.');
  return data;
}
async function usernameLogin(username,password,action='login'){
  if(!sb)throw new Error('Supabase is not configured. Check supabase-config.js.');
  const {data,error}=await sb.functions.invoke('username-login',{body:{username,password,action}});
  if(error)throw new Error(error.message||'Sign-in failed.');
  if(data && data.error)throw new Error(data.error);
  if(action==='reset_manager')return data;
  if(!data || !data.session || !data.session.access_token || !data.session.refresh_token)throw new Error('Sign-in failed. Check username and password.');
  const {error:setError}=await sb.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
  if(setError)throw setError;
  const {data:userData,error:userError}=await sb.auth.getUser();
  if(userError||!userData.user)throw new Error('Could not complete sign-in. Please try again.');
  return {user:userData.user};
}
async function login(){
  const username=val('lu').trim(),password=val('lp');
  if(!username||!password)return toast('Enter your username and password');
  try{
    const result=await usernameLogin(username,password);
    const p=await getProfile(result.user);
    if(!['team','supervisor','manager'].includes(p.role)){await sb.auth.signOut();return toast('This account has an unsupported role.');}
    authUser=result.user;profile=p;role=p.role==='manager'?'mgr':p.role;
    init();
  }catch(e){toast('Sign-in failed: '+(e.message||e))}
}

async function createEmployeeAccount(){
 if(!mgr)return toast('Managers only');
 const employeeId=val('acctEmp'),password=val('acctPassword');
 const employee=D.employees.find(e=>String(e.id)===String(employeeId));
 if(!employeeId||!password)return toast('Select an employee and enter a temporary password');
 if(password.length<8)return toast('Use a temporary password with at least 8 characters');
 if(!employee)return toast('Select an employee from the Team list first');
 const username=String(employee.name||'').trim();
 if(!username)return toast('The selected employee has no name');
 try{
  const {data,error}=await sb.functions.invoke('create-employee-account',{
   body:{password,full_name:employee.name,employee_id:employee.id}
  });

  // Supabase FunctionsHttpError often contains the useful JSON response in error.context.
  // Read that response so the manager sees the actual server message instead of only
  // 'Edge Function returned a non-2xx status code'.
  if(error){
   let detail=error.message||'Account creation failed';
   const response=error.context;
   if(response && typeof response.clone==='function'){
    try{
     const responseCopy=response.clone();
     const contentType=responseCopy.headers.get('content-type')||'';
     if(contentType.includes('application/json')){
      const body=await responseCopy.json();
      detail=body.error||body.message||JSON.stringify(body)||detail;
     }else{
      const bodyText=(await responseCopy.text()).trim();
      if(bodyText)detail=bodyText;
     }
    }catch(parseError){
     console.warn('Could not read employee-account error response:',parseError);
    }
   }
   throw new Error(detail);
  }
  if(data&&data.error)throw new Error(data.error);
  if(!data||data.success!==true)throw new Error('The server did not confirm that the employee login was created.');

  ['acctPassword'].forEach(id=>{const el=$('#'+id);if(el)el.value=''});
  showCreatedLoginDetails(username,password,employee.name);
 }catch(e){
  console.error('Could not create employee login:',e);
  toast('Could not create login: '+(e.message||String(e)));
 }
}


function showCreatedLoginDetails(username,password,employeeName){
  const prior=document.getElementById('createdLoginDetails');if(prior)prior.remove();
  const overlay=document.createElement('div');overlay.id='createdLoginDetails';
  overlay.style.cssText='position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;padding:18px;';
  overlay.innerHTML=`<div role="dialog" aria-modal="true" aria-labelledby="createdLoginTitle" style="background:var(--card,#fff);color:var(--text,#222);width:min(460px,100%);border-radius:16px;padding:24px;box-shadow:0 20px 60px rgba(0,0,0,.3)">
   <h2 id="createdLoginTitle" style="margin-top:0">Employee login created</h2>
   <p class="sub">Share these temporary login details privately with <strong>${esc(employeeName)}</strong>. This password is shown now and cannot be retrieved later.</p>
   <label style="display:block;margin:14px 0 6px">Username</label><input id="createdLoginUsername" readonly value="${esc(username)}" style="width:100%;box-sizing:border-box;padding:11px;border-radius:8px">
   <label style="display:block;margin:14px 0 6px">Temporary password</label><input id="createdLoginPassword" readonly value="${esc(password)}" style="width:100%;box-sizing:border-box;padding:11px;border-radius:8px">
   <p class="hs" style="margin-top:12px">For security, the app will not save or display this password again. If it is lost, reset the employee password and share the new temporary password.</p>
   <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px"><button class="btn" type="button" onclick="copyCreatedLoginDetails()">Copy login details</button><button class="btn o" type="button" onclick="document.getElementById('createdLoginDetails').remove()">Close</button></div>
  </div>`;
  document.body.appendChild(overlay);
}
async function copyCreatedLoginDetails(){
  const username=document.getElementById('createdLoginUsername')?.value||'';
  const password=document.getElementById('createdLoginPassword')?.value||'';
  const content=`Kadamba PeopleOps login\nUsername: ${username}\nTemporary password: ${password}\nPlease keep these details private.`;
  try{
    if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(content)}
    else {const ta=document.createElement('textarea');ta.value=content;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();const ok=document.execCommand('copy');ta.remove();if(!ok)throw new Error('Copy unavailable')}
    toast('Login details copied. Share them privately.');
  }catch(e){toast('Could not copy automatically. Please select and copy the username and password.');}
}

function buildNav(){const allowed=mgr?Object.keys(TABS):supervisor?['dashboard','leave','shift','cal','work','chat']:['leave','shift','cal','work','chat'];$('#nav').innerHTML=Object.entries(TABS).filter(([k])=>allowed.includes(k)).map(([k,v])=>`<button data-t="${k}" onclick="go('${k}')">${v}</button>`).join('')}

function loginPage(){
  $('#lo').style.display='none';$('#xl').style.display='none';$('#nav').innerHTML='';$('#who').textContent='';
  $('#app').innerHTML=`<div class="card login-card" style="max-width:430px;margin:30px auto;padding:26px"><div class="login-mark">K</div><h2 class="login-title" style="margin-top:15px">Kadamba PeopleOps</h2><p class="sub">Leave & Shift Management</p><div class="g" style="grid-template-columns:1fr"><label>Username<input id="lu" type="text" autocomplete="username" placeholder="Enter your username"></label><label>Password<input id="lp" type="password" autocomplete="current-password" placeholder="Enter your password"></label><button class="btn" type="button" onclick="login()">Sign in</button><button class="btn o" type="button" onclick="resetManagerPassword()">Reset manager password</button></div><p class="login-note" style="margin:16px 0 0">Use the individual username and password provided by your manager. Keep your password private.</p></div>`;
  const p=$('#lp');if(p)p.addEventListener('keydown',e=>{if(e.key==='Enter')login()});
}
function asMgr(){loginPage()}
async function supervisorLogin(){return login()}
async function mlogin(){return login()}

async function resetManagerPassword(){
  const username=val('lu').trim();
  if(!username)return toast('Enter the manager username first.');
  try{
    await usernameLogin(username,'unused-password-for-reset','reset_manager');
    toast('If this is the manager account, a password reset email has been sent.');
  }catch(e){toast('Could not request password reset: '+(e.message||e))}
}

async function logout(){
  try{await sb.auth.signOut()}catch(e){}
  authUser=null;profile=null;role='';mgr=false;supervisor=false;workMgr=false;subd=false;D={employees:[],leaves:[],attendance:[],approvals:[],shift_requests:[]};init();
}

async function exportXlsx(){
 const tc=['Employee ID','Name','Role','Joined','Week offs (this week)','Week offs (this month)'];
 const lc=['Leave ID','Employee ID','Employee','Type','From','To','Days','Reason','Submitted (IST)','Submitted by','Status','Decided (IST)','Decided by'];
 const ac=['Attendance ID','Date','Employee ID','Employee','Status','Recorded by','Recorded at (IST)'];
 const pc=['Approval ID','Request kind','Request ID','Leave ID','Employee ID','Employee','Decision','Decided by','Decision time (IST)','Note'];
 const sc=['Request ID','Employee ID','Employee','Match / tournament','Match date','Current shift start','Current shift end','Requested shift start','Requested shift end','Replacement coder','Reason','Urgent','Status','Submitted at (IST)','Submitted by','Decided at (IST)','Decided by','Manager comment'];
 const team=D.employees.map(e=>({'Employee ID':e.id,Name:e.name,Role:e.role||'',Joined:e.joined||'','Week offs (this week)':wo(e.id,...rng().w),'Week offs (this month)':wo(e.id,...rng().m)}));
 const lv=[...D.leaves].sort((a,b)=>b.from.localeCompare(a.from)).map(l=>({'Leave ID':l.id,'Employee ID':l.emp,Employee:nm(l.emp),Type:l.type,From:l.from,To:l.to,Days:nd(l.from,l.to),Reason:l.reason||'','Submitted (IST)':fmt(l.submittedAt),'Submitted by':l.by||'',Status:l.status,'Decided (IST)':l.decidedAt?fmt(l.decidedAt):'','Decided by':l.decidedBy||''}));
 const at=[...D.attendance].sort((p,q)=>q.date.localeCompare(p.date)).map(r=>({'Attendance ID':r.id,Date:r.date,'Employee ID':r.emp,Employee:nm(r.emp),Status:r.status,'Recorded by':r.by||'','Recorded at (IST)':r.at?fmt(r.at):''}));
 const ap=[...D.approvals].sort((a,b)=>String(b.decidedAt||'').localeCompare(String(a.decidedAt||''))).map(r=>({'Approval ID':r.id,'Request kind':r.requestKind||'leave','Request ID':r.requestId||'', 'Leave ID':r.leaveId||'', 'Employee ID':r.emp||'',Employee:nm(r.emp),Decision:r.decision||'', 'Decided by':r.decidedBy||'', 'Decision time (IST)':r.decidedAt?fmt(r.decidedAt):'',Note:r.note||''}));
 const sr=[...D.shift_requests].sort((a,b)=>String(b.submittedAt||'').localeCompare(String(a.submittedAt||''))).map(r=>({'Request ID':r.id,'Employee ID':r.emp,Employee:nm(r.emp),'Match / tournament':r.matchName||'','Match date':r.matchDate||'','Current shift start':r.currentStart||'','Current shift end':r.currentEnd||'','Requested shift start':r.requestedStart||'','Requested shift end':r.requestedEnd||'','Replacement coder':r.replacement?nm(r.replacement):'','Reason':r.reason||'',Urgent:r.urgent?'Yes':'No',Status:r.status||'','Submitted at (IST)':r.submittedAt?fmt(r.submittedAt):'','Submitted by':r.by||'','Decided at (IST)':r.decidedAt?fmt(r.decidedAt):'','Decided by':r.decidedBy||'','Manager comment':r.managerNote||''}));
 const wb=XLSX.utils.book_new();
 [['Employees',team,tc],['Leave',lv,lc],['Attendance',at,ac],['Approvals',ap,pc],['Shift Changes',sr,sc]].forEach(([n,r,c])=>{
   const ws=XLSX.utils.json_to_sheet(r,{header:c});
   ws['!cols']=c.map(k=>({wch:Math.min(32,Math.max(k.length+2,16))}));
   XLSX.utils.book_append_sheet(wb,ws,n);
 });
 const bytes=XLSX.write(wb,{bookType:'xlsx',type:'array'});
 const b=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='kadamba-leave-data-'+today()+'.xlsx';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 toast('Database records exported to Excel');
}

function reportMonth(){
 const el=$('#hrMonth'),v=el&&el.value?el.value:iso(new Date()).slice(0,7);
 const [y,m]=v.split('-').map(Number);
 return {y,m,start:`${y}-${String(m).padStart(2,'0')}-01`,end:mEnd(y,m-1),key:v,label:new Date(y,m-1,1).toLocaleDateString('en-IN',{month:'long',year:'numeric'})};
}
function monthDaysOverlap(from,to,start,end){
 if(!from||!to)return 0;
 const a=from>start?from:start,b=to<end?to:end;
 return a<=b?nd(a,b):0;
}
function buildHrReport(){
 const {start,end,label}=reportMonth();
 const monthAtt=D.attendance.filter(a=>a.date>=start&&a.date<=end);
 const monthLeaves=D.leaves.filter(l=>l.from<=end&&l.to>=start);
 const pending=D.leaves.filter(l=>l.status==='Pending');
 const counts=(emp,status)=>monthAtt.filter(a=>a.emp===emp&&a.status===status).length;
 const leaveDays=(emp,type,status='Approved')=>monthLeaves.filter(l=>l.emp===emp&&l.type===type&&l.status===status).reduce((n,l)=>n+monthDaysOverlap(l.from,l.to,start,end),0);
 const summary=D.employees.map(e=>{
  const present=counts(e.id,'Present'),absent=counts(e.id,'Absent'),eligible=present+absent;
  return {'Employee ID':e.id||'','Employee Name':e.name||'','Role':e.role||'','Present Days':present,'Absent Days':absent,
   'Attendance %':eligible?Math.round((present/eligible)*10000)/100:0,'Week Offs':counts(e.id,'Week Off'),
   'Paid Leave Days':leaveDays(e.id,'Paid Leave'),'Sick Leave Days':leaveDays(e.id,'Sick Leave'),
   'Pending Requests':pending.filter(l=>l.emp===e.id).length,
   'Pending Days':pending.filter(l=>l.emp===e.id).reduce((n,l)=>n+monthDaysOverlap(l.from,l.to,start,end),0)};
 });
 const pendingRows=pending.map(l=>({'Leave ID':l.id||'','Employee ID':l.emp||'','Employee Name':nm(l.emp),'Leave Type':l.type||'',
  'From':l.from||'','To':l.to||'','Days in Selected Month':monthDaysOverlap(l.from,l.to,start,end),'Reason':l.reason||'',
  'Submitted At':l.submittedAt?fmt(l.submittedAt):'','Submitted By':l.by||'','Status':l.status||'Pending'}));
 const leaveRows=monthLeaves.map(l=>({'Leave ID':l.id||'','Employee ID':l.emp||'','Employee Name':nm(l.emp),'Leave Type':l.type||'',
  'From':l.from||'','To':l.to||'','Days in Selected Month':monthDaysOverlap(l.from,l.to,start,end),'Reason':l.reason||'',
  'Status':l.status||'','Submitted At':l.submittedAt?fmt(l.submittedAt):'','Decided At':l.decidedAt?fmt(l.decidedAt):'','Decided By':l.decidedBy||''}));
 const attendanceRows=monthAtt.map(a=>({'Date':a.date||'','Employee ID':a.emp||'','Employee Name':nm(a.emp),'Status':a.status||'',
  'Recorded By':a.by||'','Recorded At':a.at?fmt(a.at):'','Leave Request ID':a.leaveId||''}))
  .sort((a,b)=>String(a.Date).localeCompare(String(b.Date))||String(a['Employee Name']).localeCompare(String(b['Employee Name'])));
 summary.sort((a,b)=>Number(b['Week Offs']||0)-Number(a['Week Offs']||0)||Number(b['Approved Leave Days']||0)-Number(a['Approved Leave Days']||0)||String(a['Employee Name']).localeCompare(String(b['Employee Name'])));
 return {start,end,label,summary,pendingRows,leaveRows,attendanceRows};
}
async function exportMonthlyHrReport(){
 if(!mgr)return toast('Managers only');
 if(typeof XLSX==='undefined')return toast('Excel export library did not load. Refresh and try again.');
 const r=buildHrReport(),wb=XLSX.utils.book_new();
 const sheets=[
  ['Employee Summary',r.summary,['Employee ID','Employee Name','Role','Present Days','Absent Days','Attendance %','Week Offs','Approved Leave Days','Paid Leave Days','Sick Leave Days','Pending Requests','Pending Days']],
  ['Pending Approvals',r.pendingRows,['Leave ID','Employee ID','Employee Name','Leave Type','From','To','Days in Selected Month','Reason','Submitted At','Submitted By','Status']],
  ['Leave Details',r.leaveRows,['Leave ID','Employee ID','Employee Name','Leave Type','From','To','Days in Selected Month','Reason','Status','Submitted At','Decided At','Decided By']],
  ['Attendance Details',r.attendanceRows,['Date','Employee ID','Employee Name','Status','Recorded By','Recorded At','Leave Request ID']]
 ];
 sheets.forEach(([name,rows,headers])=>{
  const ws=rows.length?XLSX.utils.json_to_sheet(rows,{header:headers}):XLSX.utils.aoa_to_sheet([headers]);
  ws['!cols']=headers.map(k=>({wch:Math.min(34,Math.max(k.length+2,14))}));
  if(name==='Employee Summary'&&rows.length){
   const idx=headers.indexOf('Attendance %');
   for(let i=2;i<=rows.length+1;i++){const cell=XLSX.utils.encode_cell({r:i-1,c:idx});if(ws[cell])ws[cell].z='0.00"%"';}
  }
  XLSX.utils.book_append_sheet(wb,ws,name);
 });
 const bytes=XLSX.write(wb,{bookType:'xlsx',type:'array'});
 const blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`kadamba-monthly-hr-report-${r.start.slice(0,7)}.xlsx`;
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 toast(`Monthly HR report exported: ${r.label}`);
}

const stats=()=>{const t=today(),on=D.leaves.filter(l=>l.status==='Approved'&&l.type!=='Week Off'&&l.from<=t&&l.to>=t).length,pe=D.leaves.filter(l=>l.status==='Pending').length;return `<div class="st"><div><b>${D.employees.length}</b><span>Team members</span></div><div><b>${on}</b><span>On leave today</span></div><div><b>${pe}</b><span>Pending requests</span></div><div><b>${wo(0,...rng().w)}</b><span>Week offs this week</span></div><div><b>${wo(0,...rng().m)}</b><span>Week offs this month</span></div></div>`};
async function decide(id,s){
 const l=D.leaves.find(x=>x.id===id);if(!l)return;
 if(!mgr&&!supervisor)return toast('You do not have access to decide leave requests.');
 if(supervisor&&!isBalltrackingEmployee(l.emp))return toast('This supervisor can decide only Balltracking employee requests.');
 if(l._deciding)return toast('This request is already being updated.');
 let note='';
 if(s==='Waitlisted'){note=prompt('Waitlist note for employee:','Your request is on the waitlist');if(note===null)return;if(!note.trim())return toast('Please enter a waitlist note');}
 l._deciding=true;const decidedAt=new Date().toISOString();
 try{
   if(supervisor){
     const {error}=await sb.rpc('decide_balltracking_leave',{p_leave_id:String(id),p_status:s,p_note:note||null});
     if(error)throw error;
     Object.assign(l,{status:s,decidedAt,decidedBy:myName,...(s==='Waitlisted'?{managerNote:note}:{})});
     toast(s==='Approved'?'Leave approved.':s==='Waitlisted'?'Leave request waitlisted.':'Leave request rejected.');
     list();return;
   }
   await upd('leaves',id,{status:s,decidedAt,decidedBy:myName,...(s==='Waitlisted'?{managerNote:note}:{})});
   await db.collection('approvals').add({leaveId:id,emp:l.emp,decision:s,decidedAt,decidedBy:myName,note});
   if(s==='Approved'){
     for(let d=l.from;d<=l.to;d=addD(d,1))await db.doc('attendance/'+l.emp+'_'+d).set({emp:l.emp,date:d,status:l.type,by:'Leave request approved by '+myName,at:decidedAt,leaveId:id});
     toast('Leave approved and attendance records updated');
   }else if(s==='Waitlisted')toast('Leave request waitlisted');
   else toast('Leave request rejected');
 }catch(e){toast('Could not save decision: '+(e.message||e))}
 finally{l._deciding=false;list()}
}
const tmsg=l=>['Leave request - '+nm(l.emp),'Type: '+l.type,'Dates: '+fd(l.from)+' to '+fd(l.to)+' ('+nd(l.from,l.to)+' day'+(nd(l.from,l.to)>1?'s':'')+')','Reason: '+(l.reason||'-'),'Submitted: '+fmt(l.submittedAt)+(l.by?' by '+l.by:''),'Status: '+l.status+(l.decidedAt?' on '+fmt(l.decidedAt)+(l.decidedBy?' by '+l.decidedBy:''):'')+(l.managerNote?'\nManager note: '+l.managerNote:'')].join('\n');
function teams(id){const l=D.leaves.find(x=>x.id===id);if(!l)return;const p=$('#tp');p.style.display='block';p.innerHTML=`<h2 style="margin:0 0 8px;font-size:15px">Message for Microsoft Teams</h2><textarea id="tx" readonly rows="7" style="width:100%;font:inherit;padding:8px;border:1px solid var(--bd);border-radius:10px;background:var(--bg);color:var(--tx)">${esc(tmsg(l))}</textarea><div style="display:flex;gap:8px;margin-top:8px"><button class="btn s" onclick="cpTp()">Copy</button><button class="btn s o" onclick="$('#tp').style.display='none'">Close</button></div>`;$('#tx').select()}
async function cpTp(){const t=$('#tx');t.select();try{await navigator.clipboard.writeText(t.value);toast('Copied. Paste it in Teams')}catch(e){try{document.execCommand('copy');toast('Copied. Paste it in Teams')}catch(e2){toast('Press Ctrl+C to copy')}}}
function shiftOverlap(aStart,aEnd,bStart,bEnd){return !!aStart&&!!aEnd&&!!bStart&&!!bEnd&&aStart<bEnd&&bStart<aEnd}
function shiftConflictWarnings(emp,start,end,ignoreId,replacement){
 const warnings=[];
 for(const r of D.shift_requests.filter(x=>x.status==='Approved'&&x.id!==ignoreId)){
   if(shiftOverlap(start,end,r.requestedStart,r.requestedEnd)){
     if(r.emp===emp)warnings.push('This employee already has an approved shift change overlapping this time.');
     if(replacement&&r.emp===replacement)warnings.push('The selected replacement coder has an overlapping approved shift change.');
     if(r.replacement===emp)warnings.push('This employee is already listed as a replacement during this time.');
     if(replacement&&r.replacement===replacement)warnings.push('The selected replacement is already covering another approved shift during this time.');
   }
 }
 return [...new Set(warnings)];
}
async function decideShift(id,status){
 if(!mgr)return toast('Managers only');
 const r=D.shift_requests.find(x=>x.id===id);if(!r)return;
 const warnings=shiftConflictWarnings(r.emp,r.requestedStart,r.requestedEnd,id,r.replacement);
 if(status==='Approved'&&warnings.length&&!confirm('Coverage conflict warning:\n\n'+warnings.join('\n')+'\n\nApprove anyway?'))return;
 const note=prompt('Manager comment (optional):',r.managerNote||'');if(note===null)return;
 const decidedAt=new Date().toISOString();
 try{
   await upd('shift_requests',id,{status,decidedAt,decidedBy:myName,managerNote:note});
   await db.collection('approvals').add({requestKind:'shift_change',requestId:id,emp:r.emp,decision:status,decidedAt,decidedBy:myName,note});
   toast('Shift change '+status.toLowerCase());
 }catch(e){toast('Could not update request: '+(e.message||e.code))}
}
async function submitShiftRequest(){
 const emp=requestEmployeeId('shEmp'),date=val('shDate'),match=val('shMatch').trim(),currentStart=val('shCurrentStart'),currentEnd=val('shCurrentEnd'),requestedStart=val('shRequestedStart'),requestedEnd=val('shRequestedEnd'),replacement=val('shReplacement'),reason=val('shReason').trim(),urgent=val('shUrgent')==='yes';
 if(!emp)return toast('Your login is not linked to an employee record. Ask your manager to check the employee name in Team.');
 if(!emp||!date||!match||!currentStart||!currentEnd||!requestedStart||!requestedEnd||!reason)return toast('Please complete all required fields');
 if(currentEnd<=currentStart||requestedEnd<=requestedStart)return toast('Shift end time must be after the start time. For overnight shifts, select the next calendar day as the end.');
 if(requestedStart===currentStart&&requestedEnd===currentEnd)return toast('Requested shift is identical to the current shift.');
 const warnings=shiftConflictWarnings(emp,requestedStart,requestedEnd,null,replacement);
 if(warnings.length&&!confirm('Potential coverage conflict:\n\n'+warnings.join('\n')+'\n\nSubmit request for manager review anyway?'))return;
 const request={emp,matchName:match,matchDate:date,currentStart,currentEnd,requestedStart,requestedEnd,replacement:replacement||'',reason,urgent,status:'Pending',submittedAt:new Date().toISOString(),by:myName,coverageWarnings:warnings};
 await add('shift_requests',request,['emp','matchName','matchDate','currentStart','currentEnd','requestedStart','requestedEnd','reason']);
}
async function addAtt(){const e=val('e'),a=val('ad'),b=val('ae')||a,s=val('as');if(!e||!a)return toast('Choose an employee and a date');if(b<a)return toast('End date is before start date');if(nd(a,b)>62)return toast('Choose at most 62 days at a time');
 try{for(let d=a;d<=b;d=addD(d,1))await db.doc('attendance/'+e+'_'+d).set({emp:e,date:d,status:s,by:myName,at:new Date().toISOString()});toast('Saved');form()}catch(x){toast('Could not save: '+(x.message||x.code))}}
let pend='';
async function del(c,id){const ev=window.event,b=ev&&(ev.currentTarget||ev.target),k=c+id;
 if(pend!==k){pend=k;const t=b&&b.textContent;if(b)b.textContent='Confirm?';setTimeout(()=>{if(pend===k){pend='';if(b&&t)b.textContent=t}},3000);return}
 pend='';try{await db.doc(c+'/'+id).delete();toast('Deleted');list()}catch(e){toast('Could not delete: '+(e.message||e.code))}}
async function saveEmployeeWhatsapp(){
  const id=val('wae'),phone=val('wan').trim();
  if(!id)return toast('Choose an employee');
  if(!/^\+[1-9]\d{7,14}$/.test(phone))return toast('Enter WhatsApp number in international format, e.g. +919876543210');
  try{await db.doc('employees/'+id).update({whatsapp:phone});toast('WhatsApp contact saved');form()}catch(e){toast('Could not save contact: '+(e.message||e.code))}
}
const needEmp=()=>'<p class="empty">Add a team member in the Team tab first.</p>';
const canRequestOwn=()=>supervisor||D.employees.length>0;

const F={
 dashboard:()=>'',
 team:()=>'',
 reports:()=>mgr?box('Monthly HR report',`<p class="sub">Choose a month, review employee-wise attendance and leave totals, then export the Excel workbook.</p><div class="g"><label>Report month<input id="hrMonth" type="month" value="${iso(new Date()).slice(0,7)}" onchange="list()"></label><button class="btn" onclick="exportMonthlyHrReport()">⇩ Export monthly HR report (.xlsx)</button></div><p class="hs">Attendance % = Present ÷ (Present + Absent) × 100. Leave days are counted only for the selected month; week-offs, holidays and leave days are excluded from the attendance percentage denominator.</p>`):'',
 admin:()=>mgr?box('Manage Logins',`<p class="sub">View usernames, update usernames, reset passwords, and deactivate or delete employee accounts. Passwords are never retrievable; reset creates a new temporary password to share privately.</p><button class="btn o" onclick="loadManagedLogins()">↻ Refresh login list</button><div id="managedLogins"><p class="hs">Click Refresh login list to load accounts.</p></div>`)+box('Create individual employee login',`<p class="sub">Create a separate login for an employee already listed in the Team tab. The employee's name will be their username automatically; no email address is required.</p><div class="g">${inp('acctEmp','Employee',0,eo())}${inp('acctPassword','Temporary password','password')}<button class="btn" onclick="createEmployeeAccount()">Create employee login</button></div><p class="hs">The employee profile is linked to the selected employee record. Do not reuse passwords between employees.</p>`)+box('Add team member',`<div class="g">${inp('n','Name')}${inp('r','Role')}${inp('wa','WhatsApp number (optional, E.164)')}<button class="btn" onclick="add('employees',{name:val('n'),role:val('r'),whatsapp:val('wa').trim()},['name'])">Add</button></div><p class="hs">For WhatsApp notifications, use international format such as +919876543210. Employees must consent to receive WhatsApp messages.</p>`)+ (D.employees.length?box('Update existing WhatsApp contact',`<div class="g">${inp('wae','Employee',0,eo())}${inp('wan','WhatsApp number (E.164)')}<button class="btn" onclick="saveEmployeeWhatsapp()">Save contact</button></div>`):''):'',
 leave:()=>canRequestOwn()?box('Request leave',`<div class="g">${employeeRequestField('e','Employee')}${inp('ty','Type',0,['Paid Leave','Sick Leave','Week Off'])}${inp('f','From','date',null,today())}${inp('to','To','date',null,today())}${inp('re','Reason')}<button class="btn" onclick="if(!requestEmployeeId('e'))return toast('Your login is not linked to an employee record. Ask your manager to check the employee name in Team.');if(val('to')<val('f'))return toast('End date is before start date');add('leaves',{emp:requestEmployeeId('e'),type:val('ty'),from:val('f'),to:val('to'),reason:val('re'),status:'Pending',submittedAt:new Date().toISOString(),by:myName},['emp','from','to'])">Submit</button></div>`):needEmp(),
 shift:()=>canRequestOwn()?box('Request a shift change',`<p class="sub">For match-based work, enter the match/series and exact start and end times. Use the next calendar day as the end date for overnight shifts.</p><div class="g">${employeeRequestField('shEmp','Employee')}${inp('shDate','Match date','date',null,today())}${inp('shMatch','Match / tournament name')}${inp('shCurrentStart','Currently assigned shift starts','datetime-local')}${inp('shCurrentEnd','Currently assigned shift ends','datetime-local')}${inp('shRequestedStart','Requested shift starts','datetime-local')}${inp('shRequestedEnd','Requested shift ends','datetime-local')}${inp('shReplacement','Replacement coder (optional)',0,eo())}${inp('shReason','Reason for change')}<label style="display:flex;align-items:center;gap:8px"><input id="shUrgent" type="checkbox" value="yes" style="width:auto"> Urgent / short-notice request</label><button class="btn" onclick="submitShiftRequest()">Submit shift change request</button></div><p class="hs">Requests remain pending until a manager decides. The app checks for conflicts with other approved shift-change requests; it cannot check match assignments that have not been entered in this app.</p>`):needEmp(),
 cal:()=>'',
 att:()=>mgr?(D.employees.length?box('Record attendance',`<div class="g">${inp('e','Employee',0,eo())}${inp('ad','From','date',null,today())}${inp('ae','To (optional)','date')}${inp('as','Status',0,['Week Off','Paid Leave','Sick Leave','Present','Absent','Holiday'])}<button class="btn" onclick="addAtt()">Save</button></div>`):needEmp()):'',
};
F.dailyAlert=()=>mgr?box('Daily leave & week-off alert',`<p class="sub">Review active employees who have no approved Paid Leave, Sick Leave, or Week Off for the selected date. Pending leave requests are listed separately.</p><div class="g"><label>Report date<input id="dailyAlertDate" type="date" value="${today()}" onchange="list()"></label><button class="btn o" onclick="list()">↻ Refresh report</button></div><p class="hs">This report refreshes when you open the tab or click Refresh. It does not run in the background while the app is closed.</p>`):'<p class="empty">Managers only.</p>';
let workUpdates=[];
F.work=()=>box(workMgr?'Work updates — team report':'Submit match work update',`<p class="sub">Submit one update per match. Enter overs as a decimal (for example, 19.4 means 19 overs and 4 balls).</p><div class="g">${inp('wiDate','Work date','date',null,today())}${inp('wiMatch','Match / tournament')}${inp('wiFormat','Format',0,['T20','ODI','Test','Other'])}${inp('wiType','Work type',0,['Live scoring','Video trimming','Ball tracking','NCE','Fairplay','Pluto Updates','Backlog','Other'])}${inp('wiOvers','Overs coded (e.g. 19.4)','number')}${inp('wiStatus','Status',0,['Completed','In progress','Abandoned'])}${inp('wiRemarks','Remarks / issues')}</div><button class="btn" onclick="submitWorkInfo()">Submit match update</button><p class="hs">Overs are recorded in cricket notation. The report also shows the submitted value, not a misleading decimal conversion.</p>`);
async function submitWorkInfo(){
 const match=val('wiMatch').trim(),date=val('wiDate'),overs=val('wiOvers'),status=val('wiStatus');
 if(!match||!date||overs===''||!status)return toast('Please enter match, date, overs, and status.');
 const ov=Number(overs);if(!Number.isFinite(ov)||ov<0||!/^\d+(\.([0-5]))?$/.test(overs))return toast('Enter overs as X or X.0–X.5 (e.g. 19.4).');
 const payload={employee_id:authUser.id,employee_name:myName,match_date:date,match_name:match,match_format:val('wiFormat'),work_type:val('wiType'),overs_coded:ov,match_status:status,remarks:val('wiRemarks').trim()};
 const {error}=await sb.from('work_info').insert(payload);if(error)return toast('Could not submit update: '+error.message);toast('Match work update submitted.');form();await list();
}
function oversToBalls(value){const n=Number(value||0);if(!Number.isFinite(n)||n<0)return 0;const whole=Math.floor(n);const ball=Math.round((n-whole)*10);return whole*6+Math.max(0,Math.min(5,ball));}
function ballsToOvers(balls){const b=Math.max(0,Math.round(balls||0));return `${Math.floor(b/6)}.${b%6}`;}
function workPeriodRange(){
 const mode=val('wiPeriod')||'all';const now=new Date();const day=new Date(now.getFullYear(),now.getMonth(),now.getDate());
 const isoDay=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 if(mode==='daily')return {from:isoDay(day),to:isoDay(day),label:'Daily'};
 if(mode==='weekly'){const d=new Date(day);const offset=(d.getDay()+6)%7;d.setDate(d.getDate()-offset);const e=new Date(d);e.setDate(e.getDate()+6);return {from:isoDay(d),to:isoDay(e),label:'Weekly'};}
 if(mode==='monthly'){const a=new Date(day.getFullYear(),day.getMonth(),1),b=new Date(day.getFullYear(),day.getMonth()+1,0);return {from:isoDay(a),to:isoDay(b),label:'Monthly'};}
 if(mode==='custom')return {from:val('wiFrom'),to:val('wiTo'),label:'Custom'};
 return {from:'',to:'',label:'All time'};
}
function workRowsFiltered(){const range=workPeriodRange(),n=(val('wiFilterName')||'').trim().toLowerCase();return workUpdates.filter(x=>(!range.from||String(x.match_date||'')>=range.from)&&(!range.to||String(x.match_date||'')<=range.to)&&(!n||String(x.employee_name||'').toLowerCase().includes(n)));}
function workLeaderboard(rows){const map=new Map();rows.forEach(x=>{const name=String(x.employee_name||'Unknown');if(!map.has(name))map.set(name,{name,balls:0,updates:0,completed:0,inProgress:0});const v=map.get(name);v.balls+=oversToBalls(x.overs_coded);v.updates++;if(x.match_status==='Completed')v.completed++;if(x.match_status==='In progress')v.inProgress++;});return [...map.values()].sort((a,b)=>b.balls-a.balls||b.completed-a.completed||a.name.localeCompare(b.name));}
function renderWorkSummary(rows){
 const ranked=workLeaderboard(rows),totalBalls=rows.reduce((a,x)=>a+oversToBalls(x.overs_coded),0),completed=rows.filter(x=>x.match_status==='Completed').length,top=ranked.slice(0,8),max=Math.max(1,...top.map(x=>x.balls));
 const cards=`<div class="g" style="margin:12px 0;grid-template-columns:repeat(auto-fit,minmax(145px,1fr))"><div class="card"><strong>Total overs coded</strong><div style="font-size:1.55rem;font-weight:800;margin-top:6px">${ballsToOvers(totalBalls)}</div><small>${rows.length} updates</small></div><div class="card"><strong>Completed matches</strong><div style="font-size:1.55rem;font-weight:800;margin-top:6px">${completed}</div><small>${rows.length?Math.round(completed/rows.length*100):0}% of updates</small></div><div class="card"><strong>Active coders</strong><div style="font-size:1.55rem;font-weight:800;margin-top:6px">${ranked.length}</div><small>In selected period</small></div><div class="card"><strong>Top coder</strong><div style="font-size:1.05rem;font-weight:800;margin-top:8px">${ranked[0]?esc(ranked[0].name):'—'}</div><small>${ranked[0]?ballsToOvers(ranked[0].balls)+' overs':'No data'}</small></div></div>`;
 const chart=`<div class="card" style="margin:12px 0"><h3 style="margin-top:0">Top coders · overs coded</h3>${top.length?top.map((x,i)=>`<div style="display:grid;grid-template-columns:minmax(90px,150px) 1fr 55px;gap:9px;align-items:center;margin:10px 0"><strong style="font-size:.9rem">${i+1}. ${esc(x.name)}</strong><div style="height:13px;background:var(--line,#e5e7eb);border-radius:20px;overflow:hidden"><div style="height:100%;width:${Math.max(2,x.balls/max*100)}%;background:var(--ac,#16845b);border-radius:20px"></div></div><strong style="text-align:right">${ballsToOvers(x.balls)}</strong></div>`).join(''):'<p class="empty">No work updates for this period.</p>'}</div>`;
 const table=tbl(['Rank','Employee','Total overs','Completed','Updates','In progress','Completion %'],ranked.map((x,i)=>`<tr><td>${i+1}</td><td><strong>${esc(x.name)}</strong></td><td>${ballsToOvers(x.balls)}</td><td>${x.completed}</td><td>${x.updates}</td><td>${x.inProgress}</td><td>${x.updates?Math.round(x.completed/x.updates*100):0}%</td></tr>`).join('')||'<tr><td colspan="7">No updates for selected filters</td></tr>');
 return cards+chart+`<h3>Overall highest overs coded by coder</h3>`+table;
}
function renderWorkRows(rows){return tbl(['Employee','Work date','Match','Format','Work','Overs','Status','Remarks',...(workMgr?['Action']:[])],rows.map(x=>`<tr><td>${esc(x.employee_name)}</td><td>${esc(x.match_date)}</td><td>${esc(x.match_name)}</td><td>${esc(x.match_format)}</td><td>${esc(x.work_type)}</td><td>${esc(x.overs_coded)}</td><td>${esc(x.match_status)}</td><td>${esc(x.remarks||'—')}</td>${workMgr?`<td><button class="btn s o" onclick="editWorkInfo('${x.id}')">Edit</button></td>`:''}</tr>`).join(''));}
function renderEmployeeWorkRows(rows){return tbl(['Work date','Match','Format','Work','Overs','Status','Remarks','Action'],rows.map(x=>`<tr><td>${esc(x.match_date)}</td><td>${esc(x.match_name)}</td><td>${esc(x.match_format)}</td><td>${esc(x.work_type)}</td><td>${esc(x.overs_coded)}</td><td>${esc(x.match_status)}</td><td>${esc(x.remarks||'—')}</td><td><button class="btn s o" onclick="editWorkInfo('${x.id}')">Edit</button></td></tr>`).join(''));}
async function editWorkInfo(id){const row=workUpdates.find(x=>String(x.id)===String(id));if(!row)return toast('Work update not found.');if(!workMgr&&row.employee_id!==authUser.id)return toast('You can edit only your own work info.');const ask=(label,value)=>prompt(label,value??'');const match_date=ask('Work date (YYYY-MM-DD)',row.match_date);if(match_date===null)return;const match_name=ask('Match / tournament',row.match_name);if(match_name===null)return;const match_format=ask('Format',row.match_format);if(match_format===null)return;const work_type=ask('Work type',row.work_type);if(work_type===null)return;const overs_coded=ask('Overs coded (e.g. 12.3)',row.overs_coded);if(overs_coded===null)return;if(!/^\d+(\.[0-5])?$/.test(String(overs_coded).trim()))return toast('Overs must use cricket notation, e.g. 12.3.');const match_status=ask('Status',row.match_status);if(match_status===null)return;const remarks=ask('Remarks',row.remarks||'');if(remarks===null)return;const {error}=await sb.from('work_info').update({match_date,match_name,match_format,work_type,overs_coded:String(overs_coded).trim(),match_status,remarks}).eq('id',id);if(error)return toast('Update failed: '+error.message);toast('Work info updated.');await refreshWorkInfo();if(tab==='work')form();}
async function renderWorkInfo(){
 if(!authUser)return '<p class="empty">Please sign in.</p>';
 try{let q=sb.from('work_info').select('*').order('match_date',{ascending:false}).order('created_at',{ascending:false});if(!workMgr)q=q.eq('employee_id',authUser.id);const {data,error}=await q.limit(500);if(error)throw error;workUpdates=data||[];
 if(!workMgr)return workUpdates.length?renderEmployeeWorkRows(workUpdates):'<p class="empty">No match updates submitted yet.</p>';
 return `<div class="card"><h2>Work Info · Team performance</h2><p class="sub">Daily, weekly, monthly or custom-period analysis. Overs are totalled as cricket balls, so 19.4 means 19 overs and 4 balls.</p><div class="g" style="align-items:end"><label>Report period<select id="wiPeriod" onchange="toggleWorkCustom();filterWorkInfo()"><option value="all">All time</option><option value="daily">Daily · today</option><option value="weekly">Weekly · Monday–Sunday</option><option value="monthly">Monthly · current month</option><option value="custom">Custom date range</option></select></label><label>Employee search<input id="wiFilterName" placeholder="Search coder name" oninput="filterWorkInfo()"></label><button class="btn o" onclick="refreshWorkReport()">↻ Refresh</button><button class="btn" onclick="exportWorkInfoXlsx()">⇩ Export filtered Excel</button></div><div id="wiCustomRange" class="g" style="display:none;margin-top:10px"><label>From<input id="wiFrom" type="date" onchange="filterWorkInfo()"></label><label>To<input id="wiTo" type="date" onchange="filterWorkInfo()"></label></div><div id="wiSummary">${renderWorkSummary(workUpdates)}</div><h3>Match-level work updates</h3><div id="wiRows">${renderWorkRows(workUpdates)}</div></div>`;
 }catch(e){return `<p class="empty">Could not load work updates: ${esc(e.message)}. Run the Work Info SQL setup first.</p>`}
}
async function refreshWorkInfo(){let q=sb.from('work_info').select('*').order('match_date',{ascending:false}).order('created_at',{ascending:false});if(!workMgr)q=q.eq('employee_id',authUser.id);const {data,error}=await q.limit(500);if(error)throw error;workUpdates=data||[];}
async function refreshWorkReport(){try{await refreshWorkInfo();filterWorkInfo();toast('Work report refreshed.');}catch(e){toast('Refresh failed: '+e.message);}}
function toggleWorkCustom(){const el=$('#wiCustomRange');if(el)el.style.display=val('wiPeriod')==='custom'?'grid':'none';}
function filterWorkInfo(){const rows=workRowsFiltered();const summary=$('#wiSummary'),host=$('#wiRows');if(summary)summary.innerHTML=renderWorkSummary(rows);if(host)host.innerHTML=renderWorkRows(rows);}
function exportWorkInfoXlsx(){const rows=workRowsFiltered();if(!window.XLSX)return toast('Excel export library is unavailable.');const ranked=workLeaderboard(rows);const detail=[['Employee','Work date','Match','Format','Work type','Overs coded','Status','Remarks'],...rows.map(x=>[x.employee_name,x.match_date,x.match_name,x.match_format,x.work_type,x.overs_coded,x.match_status,x.remarks||''])];const leaderboard=[['Rank','Employee','Total overs','Total balls','Completed matches','Updates','In progress','Completion %'],...ranked.map((x,i)=>[i+1,x.name,ballsToOvers(x.balls),x.balls,x.completed,x.updates,x.inProgress,x.updates?Math.round(x.completed/x.updates*100):0])];const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(leaderboard),'Coder Leaderboard');XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(detail),'Filtered Work Updates');XLSX.writeFile(wb,'Kadamba-Work-Info-'+(workPeriodRange().label||'Report').replace(/\s+/g,'-')+'.xlsx');}

const L={
 dailyAlert:()=>{if(!mgr)return '<p class="empty">Managers only.</p>';const date=val('dailyAlertDate')||today();const active=D.employees.filter(e=>e.is_active!==false&&e.active!==false&&String(e.status||'').toLowerCase()!=='inactive');const covered=new Set(D.leaves.filter(l=>l.status==='Approved'&&l.from<=date&&l.to>=date&&['Paid Leave','Sick Leave','Week Off'].includes(l.type)).map(l=>String(l.emp)));const uncovered=active.filter(e=>!covered.has(String(e.id||e.record_id)));const pending=D.leaves.filter(l=>l.status==='Pending');return box(`Employees without approved leave or Week Off — ${fd(date)}`,tbl(['Employee','Role','Status'],uncovered.map(e=>`<tr><td>${esc(e.name||'')}</td><td>${esc(e.role||'—')}</td><td><span class="b Pending">No approved leave / Week Off</span></td></tr>`)))+box(`Pending leave requests (${pending.length})`,tbl(['Employee','Type','Dates','Status'],pending.map(l=>`<tr><td>${esc(nm(l.emp))}</td><td>${esc(l.type)}</td><td>${fd(l.from)} – ${fd(l.to)}</td><td>${esc(l.status)}</td></tr>`)));},
 dashboard:()=>{
   if(supervisor){
     const now=new Date(),start=iso(new Date(now.getFullYear(),now.getMonth(),1)),end=mEnd(now.getFullYear(),now.getMonth());
     const currentWork=workUpdates.filter(x=>x.match_date>=start&&x.match_date<=end),average=monthlyCoderDayAverage(currentWork);
     const requests=visibleLeavesForViewer().sort((a,b)=>(b.submittedAt||'').localeCompare(a.submittedAt||''));
     const pending=requests.filter(l=>l.status==='Pending'),recent=requests.filter(l=>l.status!=='Pending').slice(0,5);
     const renderRequest=l=>`<div class="dash-request"><div><div class="dash-request-name">${esc(nm(l.emp))} <span class="dash-pill ${esc(l.status)}">${esc(l.status)}</span></div><div class="dash-request-meta">${esc(l.type)} · ${fd(l.from)} – ${fd(l.to)} · ${nd(l.from,l.to)} day(s)</div><div class="dash-request-meta">${esc(l.reason||'No reason provided')} · Submitted ${fmt(l.submittedAt)}</div></div><div class="dash-actions">${l.status==='Pending'?`<button class="btn s" onclick="decide('${l.id}','Approved')">Approve</button><button class="btn s r" onclick="decide('${l.id}','Rejected')">Reject</button><button class="btn s o" onclick="decide('${l.id}','Waitlisted')">Waitlist</button>`:`<span class="dash-request-meta">${l.decidedBy?'Decided by '+esc(l.decidedBy):''}</span>`}</div></div>`;
     const requestsHtml=pending.length?pending.slice(0,8).map(renderRequest).join(''):'<div class="dash-empty">No pending Balltracking leave requests.</div>';
     const recentHtml=recent.length?recent.map(renderRequest).join(''):'<p class="hs">No recent decisions.</p>';
     const dayLabel=new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
     return `<section class="dash-hero"><div><div class="dash-kicker">Kadamba · Supervisor workspace</div><h2>Welcome, ${esc((myName||'Supervisor').split(' ')[0])}.</h2><p>Review Balltracking leave requests and team coding performance.</p></div><div class="dash-date">📅 ${esc(dayLabel)}</div></section><section class="dash-st"><div class="dash-stat"><div class="dash-stat-top"><span>Work updates this month</span><span class="dash-icon">📝</span></div><strong>${currentWork.length}</strong><small>${esc(now.toLocaleDateString('en',{month:'long',year:'numeric'}))}</small></div><div class="dash-stat"><div class="dash-stat-top"><span>Current month daily average</span><span class="dash-icon">📈</span></div><strong>${average.overs}</strong><small>${average.days} active coder-days counted</small></div><div class="dash-stat"><div class="dash-stat-top"><span>Balltracking leave requests</span><span class="dash-icon">🏖️</span></div><strong>${requests.length}</strong><small>${pending.length} pending decision(s)</small></div></section><section class="dash-panel"><div class="dash-panel-head"><div><h3>Balltracking leave requests</h3><p>Pending requests and the five most recent decisions.</p></div><button class="dash-link" onclick="go('leave')">All requests ↗</button></div>${requestsHtml}${recentHtml}</section><div class="dash-panel" style="margin-top:14px"><div class="dash-panel-head"><div><h3>Work Info</h3><p>Review, filter, edit and export team work updates.</p></div><button class="btn" onclick="go('work')">Open Work Info →</button></div></div>`;
   }
   if(!mgr)return '<p class="empty">Managers only.</p>';
   const t=today(),now=new Date(),monthStart=iso(new Date(now.getFullYear(),now.getMonth(),1)),monthEnd=mEnd(now.getFullYear(),now.getMonth());
   const pending=[...D.leaves].filter(l=>l.status==='Pending').sort((a,b)=>(a.submittedAt||'').localeCompare(b.submittedAt||'')).slice(0,6);
   const onLeave=new Set(D.leaves.filter(l=>l.status==='Approved'&&l.type!=='Week Off'&&l.from<=t&&l.to>=t).map(l=>l.emp)).size;
   const approvedMonth=D.leaves.filter(l=>l.status==='Approved'&&l.to>=monthStart&&l.from<=monthEnd).length;
   const attendanceMonth=D.attendance.filter(a=>a.date>=monthStart&&a.date<=monthEnd).length;const coderDayAverage=monthlyCoderDayAverage(workUpdates.filter(x=>x.match_date>=monthStart&&x.match_date<=monthEnd));
   const dayLabel=now.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
   const reqHtml=pending.length?pending.map(l=>`<div class="dash-request"><div><div class="dash-request-name">${esc(nm(l.emp))} <span class="dash-pill">Pending</span></div><div class="dash-request-meta">${esc(l.type)} · ${fd(l.from)} – ${fd(l.to)} · ${nd(l.from,l.to)} day(s)</div><div class="dash-request-meta">${esc(l.reason||'No reason provided')} · Submitted ${fmt(l.submittedAt)}</div></div><div class="dash-actions"><button class="btn s" onclick="decide('${l.id}','Approved')">Approve</button><button class="btn s r" onclick="decide('${l.id}','Rejected')">Reject</button><button class="btn s o" onclick="decide('${l.id}','Waitlisted')">Waitlist</button></div></div>`).join(''):'<div class="dash-empty">✨ You’re all caught up. No pending leave requests.</div>';
   return `<section class="dash-hero"><div><div class="dash-kicker">Kadamba · People operations</div><h2>Good to see you, ${esc((myName||'Manager').split(' ')[0])}.</h2><p>Here’s your team’s leave and attendance overview.</p></div><div class="dash-date">📅 ${esc(dayLabel)}</div></section>
   <section class="dash-st">
    <div class="dash-stat"><div class="dash-stat-top"><span>Team members</span><span class="dash-icon">♙</span></div><strong>${D.employees.length}</strong><small>Employees in your team list</small></div>
    <div class="dash-stat"><div class="dash-stat-top"><span>Pending requests</span><span class="dash-icon" style="background:#fff4dc;color:#a35d00">◷</span></div><strong>${D.leaves.filter(l=>l.status==='Pending').length}</strong><small>Waiting for your decision</small></div>
    <div class="dash-stat"><div class="dash-stat-top"><span>Pending shift changes</span><span class="dash-icon">🔁</span></div><strong>${D.shift_requests.filter(r=>r.status==='Pending').length}</strong><small>Match-based schedule changes</small></div>
    <div class="dash-stat"><div class="dash-stat-top"><span>On leave today</span><span class="dash-icon" style="background:#fff0f2;color:#d83b59">☀</span></div><strong>${onLeave}</strong><small>Approved leave covering today</small></div>
    <div class="dash-stat"><div class="dash-stat-top"><span>Attendance entries</span><span class="dash-icon" style="background:#e8fbf5;color:#087e63">✓</span></div><strong>${attendanceMonth}</strong><small>Records in ${esc(now.toLocaleDateString('en',{month:'long'}))}</small></div><div class="dash-stat"><div class="dash-stat-top"><span>Current month daily average</span><span class="dash-icon">📈</span></div><strong>${coderDayAverage.overs}</strong><small>${coderDayAverage.days} active coder-days counted</small></div>
   </section>
   <section class="dash-grid"><div class="dash-panel"><div class="dash-panel-head"><div><h3>Leave requests to review</h3><p>Approve or reject requests directly from here.</p></div><button class="dash-link" onclick="go('leave')">All requests ↗</button></div>${reqHtml}</div>
   <div class="dash-panel"><div class="dash-panel-head"><div><h3>Quick actions</h3><p>Jump to common manager tasks.</p></div></div><div class="dash-shortcuts">
    <button class="dash-shortcut" onclick="go('team')"><span class="dash-shortcut-icon">♙</span><span><b>Manage team</b><small>Add or review team members</small></span></button>
    <button class="dash-shortcut" onclick="go('att')"><span class="dash-shortcut-icon" style="background:#e8fbf5;color:#087e63">✓</span><span><b>Attendance register</b><small>${attendanceMonth} entries this month</small></span></button>
    <button class="dash-shortcut" onclick="go('cal')"><span class="dash-shortcut-icon" style="background:#fff4dc;color:#a35d00">▦</span><span><b>Team leave calendar</b><small>See leave dates and overlaps</small></span></button>
    <button class="dash-shortcut" onclick="go('shift')"><span class="dash-shortcut-icon">🔁</span><span><b>Review shift changes</b><small>${D.shift_requests.filter(r=>r.status==='Pending').length} requests awaiting decision</small></span></button>
    <button class="dash-shortcut" onclick="exportXlsx()"><span class="dash-shortcut-icon" style="background:#edf9e9;color:#24763a">⇩</span><span><b>Export Excel report</b><small>Download current team records</small></span></button>
   </div><div style="margin-top:15px;padding:14px;border-radius:13px;background:#f7f8ff;border:1px solid #e9ecff"><div style="font-size:11px;color:#747ca0;font-weight:800;text-transform:uppercase;letter-spacing:.7px">This month</div><div style="font-size:25px;font-weight:800;color:#27324b;margin-top:5px">${approvedMonth}</div><div style="font-size:11px;color:#7d879b">Approved leave requests overlapping this month</div></div></div></section>`;
 },
 team:()=>{const rr=rng();const ranked=[...D.employees].sort((a,b)=>wo(b.id,...rr.m)-wo(a.id,...rr.m)||approvedLeaveDays(b.id,...rr.m)-approvedLeaveDays(a.id,...rr.m)||String(a.name||'').localeCompare(String(b.name||'')));return stats()+box(`Team (${D.employees.length})`,tbl(['Name','Role','Joined','Week offs (this week)','Week offs (this month)','Approved leave days (this month)',''],ranked.map(e=>`<tr><td><span class="av">${esc(String(e.name||'?').slice(0,1).toUpperCase())}</span>${esc(e.name)}</td><td>${esc(e.role||'')}</td><td>${esc(e.joined||'')}</td><td><b>${wo(e.id,...rr.w)}</b></td><td><b>${wo(e.id,...rr.m)}</b></td><td><b>${approvedLeaveDays(e.id,...rr.m)}</b></td><td>${mgr?`<button class="btn s r" onclick="del('employees','${e.id}')">Remove</button>`:''}</td></tr>`)))}, 
 shift:()=>{const ownEmp=loggedInEmployee();const requests=(mgr||supervisor?[...D.shift_requests]:D.shift_requests.filter(r=>ownEmp&&String(r.emp)===String(ownEmp.id||ownEmp.record_id))).sort((a,b)=>(b.submittedAt||'').localeCompare(a.submittedAt||''));const pending=requests.filter(r=>r.status==='Pending').length;const rows=requests.map(r=>{const warnings=shiftConflictWarnings(r.emp,r.requestedStart,r.requestedEnd,r.id,r.replacement);return `<tr><td>${esc(nm(r.emp))}</td><td>${esc(r.matchName||'')}</td><td>${esc(r.matchDate||'')}</td><td>${esc(r.currentStart||'')}<div class="hs">to ${esc(r.currentEnd||'')}</div></td><td>${esc(r.requestedStart||'')}<div class="hs">to ${esc(r.requestedEnd||'')}</div></td><td>${esc(r.replacement?nm(r.replacement):'Not specified')}</td><td>${esc(r.reason||'')}${r.urgent?'<div class="b Pending">Urgent</div>':''}${warnings.length?`<div class="hs" style="color:#b45309">⚠ ${esc(warnings.join(' '))}</div>`:''}${r.coverageWarnings&&r.coverageWarnings.length?`<div class="hs">At submission: ${esc(r.coverageWarnings.join(' '))}</div>`:''}</td><td><span class="b ${esc(r.status)}">${esc(r.status)}</span><div class="hs">Submitted ${fmt(r.submittedAt)}${r.by?' by '+esc(r.by):''}</div>${r.decidedAt?`<div class="hs">${esc(r.status)} ${fmt(r.decidedAt)} by ${esc(r.decidedBy||'')}${r.managerNote?'<br>Note: '+esc(r.managerNote):''}</div>`:''}</td><td>${mgr?(r.status==='Pending'?`<button class="btn s" onclick="decideShift('${r.id}','Approved')">Approve</button> <button class="btn s r" onclick="decideShift('${r.id}','Rejected')">Reject</button> <button class="btn s o" onclick="decideShift('${r.id}','Waitlisted')">Waitlist</button> `:'')+`<button class="btn s r" onclick="del('shift_requests','${r.id}')">Delete</button>`:''}</td></tr>`});return box(`Shift change requests · ${pending} pending`,tbl(['Employee','Match / tournament','Match date','Current shift','Requested shift','Replacement','Reason / coverage check','Status / history','Manager action'],rows))+`<p class="hs">Coverage warnings are based on approved shift-change records in this app, not an external match roster. Manager decisions and comments are retained in request history.</p>`},
 leave:()=>{
   const q=visibleLeavesForViewer().sort((a,b)=>b.from.localeCompare(a.from));
   const employee=val('leaveEmployee'),type=val('leaveType'),status=val('leaveStatus'),from=val('leaveFrom'),to=val('leaveTo');
   const rows=q.filter(l=>(!employee||String(l.emp)===employee)&&(!type||l.type===type)&&(!status||l.status===status)&&(!from||l.to>=from)&&(!to||l.from<=to));
   const employees=[...new Map(q.map(l=>[String(l.emp),nm(l.emp)])).entries()].sort((a,b)=>a[1].localeCompare(b[1]));
   const filters=`<div class="leave-filters" aria-label="Filter leave requests">${mgr||supervisor?`<label>Employee<select id="leaveEmployee" onchange="list()"><option value="">All employees</option>${employees.map(([id,name])=>`<option value="${esc(id)}" ${employee===id?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`:''}<label>Type<select id="leaveType" onchange="list()"><option value="">All types</option>${['Paid Leave','Sick Leave','Week Off'].map(v=>`<option ${type===v?'selected':''}>${v}</option>`).join('')}</select></label><label>Status<select id="leaveStatus" onchange="list()"><option value="">All statuses</option>${['Pending','Waitlisted','Approved','Rejected'].map(v=>`<option ${status===v?'selected':''}>${v}</option>`).join('')}</select></label><label>From date<input id="leaveFrom" type="date" value="${esc(from)}" onchange="list()"></label><label>To date<input id="leaveTo" type="date" value="${esc(to)}" onchange="list()"></label><button class="btn s o" type="button" onclick="clearLeaveFilters()">Clear filters</button></div>`;
   const tableRows=rows.map(l=>`<tr><td>${esc(nm(l.emp))}</td><td>${esc(l.type)}</td><td>${esc(l.from)}</td><td>${esc(l.to)}</td><td>${nd(l.from,l.to,l.emp)}</td><td>${esc(l.reason||'—')}</td><td>${fmt(l.submittedAt)}${l.by?`<div class="hs">by ${esc(l.by)}</div>`:''}</td><td>${leaveStatus(l)}</td><td class="leave-actions-cell">${leaveActions(l)} <button class="btn s o" onclick="teams('${l.id}')">Teams</button></td></tr>`).join('');
   return box(`Leave requests · ${rows.length} shown`,filters+`<div class="leave-desktop">${tbl(['Employee','Type','From','To','Days','Reason','Submitted (IST)','Status / history','Actions'],tableRows||'<tr><td colspan="9" class="empty">No leave requests match these filters.</td></tr>')}</div><div class="leave-mobile-list">${rows.map(leaveMobileCard).join('')||'<div class="empty">No leave requests match these filters.</div>'}</div>`)
  },
 cal:()=>{const y=cm.getFullYear(),m=cm.getMonth(),f=new Date(y,m,1).getDay(),n=new Date(y,m+1,0).getDate(),t=today();
 const col={'Paid Leave':'#6366f1','Sick Leave':'#f43f5e','Week Off':'#14b8a6','Waitlisted':'#eab308'};
 const empOptions=[['all','All employees'],...D.employees.filter(e=>e&&e.id&&e.name).sort((a,b)=>String(a.name).localeCompare(String(b.name))).map(e=>[e.id,e.name])];
 const empFilter=`<label style="min-width:210px;font-size:12px;color:var(--muted)">Filter by employee<select id="calEmployeeFilter" onchange="calEmp=this.value;list()" style="display:block;width:100%;margin-top:5px;padding:9px;border:1px solid var(--bd);border-radius:10px;background:var(--card);color:var(--tx)">${empOptions.map(([id,name])=>`<option value="${esc(id)}" ${calEmp===id?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`;
 let c='';for(let i=0;i<f;i++)c+='<div class="cd e"></div>';
 for(let d=1;d<=n;d++){const k=iso(new Date(y,m,d)),ls=D.leaves.filter(l=>l.status!=='Rejected'&&l.from<=k&&l.to>=k&&(calEmp==='all'||l.emp===calEmp)).sort((a,b)=>nm(a.emp).localeCompare(nm(b.emp)));
  c+=`<div class="cd${k===t?' td':''}"><i>${d}</i>${ls.slice(0,3).map(l=>`<small class="${l.status}" style="--c:${l.status==='Waitlisted'?'#eab308':(col[l.type]||'#6366f1')}" title="${esc(nm(l.emp))} · ${esc(l.type)} · ${l.status}">${esc(nm(l.emp).split(' ')[0])} · ${l.type} · ${l.status==='Waitlisted'?'Waitlist':''}</small>`).join('')}${ls.length>3?`<button type="button" class="cal-more" onclick="showCalendarDay('${k}')">+${ls.length-3} more</button>`:''}</div>`}
 const leg=Object.entries(col).map(([k,v])=>`<span><u style="background:${v}"></u>${k}</span>`).join('');
 return `<div class="card"><div class="ch" style="align-items:flex-end;flex-wrap:wrap"><div><div class="mt">${cm.toLocaleString('en',{month:'long'})}</div><div class="yr">${y}</div></div>${empFilter}<div class="cn"><button class="btn s o" onclick="mv(-1)">‹</button><button class="btn s o" onclick="cm=new Date();list()">Today</button><button class="btn s o" onclick="mv(1)">›</button></div></div><div class="cal">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=>`<b>${x}</b>`).join('')}${c}</div><div class="lg">${leg}<span><u style="background:#eab308"></u>Waitlisted</span><span>Dashed = pending approval</span></div></div>`},
 att:()=>{const y=am.getFullYear(),m=am.getMonth(),a=iso(new Date(y,m,1)),z=mEnd(y,m),n=new Date(y,m+1,0).getDate(),wk=[];
  for(let d=1;d<=n;d++){const k=iso(new Date(y,m,d)),s=wkStart(k);if(!wk.length||wk[wk.length-1].s!==s)wk.push({s,a:k,b:k});else wk[wk.length-1].b=k}
  const count=(emp,status,start=a,end=z)=>D.attendance.filter(r=>r.emp===emp&&r.status===status&&r.date>=start&&r.date<=end).length;
  const totalLeaveAndOff=emp=>count(emp,'Week Off')+count(emp,'Paid Leave')+count(emp,'Sick Leave');
  const rankedAttendance=[...D.employees].sort((x,y)=>count(y.id,'Week Off')-count(x.id,'Week Off')||approvedLeaveDays(y.id,a,z)-approvedLeaveDays(x.id,a,z)||String(x.name||'').localeCompare(String(y.name||'')));const rows=rankedAttendance.map(e=>`<tr><td><span class="av">${esc(String(e.name||'?').slice(0,1).toUpperCase())}</span>${esc(e.name||'')}</td>${wk.map(w=>`<td>${count(e.id,'Week Off',w.a,w.b)}</td>`).join('')}<td><b>${count(e.id,'Week Off')}</b></td><td><b>${count(e.id,'Paid Leave')}</b></td><td><b>${count(e.id,'Sick Leave')}</b></td><td><b>${totalLeaveAndOff(e.id)}</b></td></tr>`);
  const head=['Employee',...wk.map(w=>'Week '+w.a.slice(8)+'\u2013'+w.b.slice(8)),'Week Off total','Paid Leave total','Sick Leave total','Total (Week Off + Paid + Sick)'];
  const recs=D.attendance.filter(r=>r.date>=a&&r.date<=z).sort((p,q)=>q.date.localeCompare(p.date)||nm(p.emp).localeCompare(nm(q.emp)));
  return box(`<span style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>Attendance summary \u2013 ${am.toLocaleString('en',{month:'long',year:'numeric'})}</span><span class="cn"><button class="btn s o" onclick="am=new Date(am.getFullYear(),am.getMonth()-1,1);list()">\u2039</button><button class="btn s o" onclick="am=new Date(am.getFullYear(),am.getMonth()+1,1);list()">\u203a</button></span></span>`,tbl(head,rows)+'<p class="sub" style="margin:10px 0 0">Approved Paid Leave, Sick Leave and Week Off requests are added to attendance automatically, one record per day. Totals count attendance records for the selected month.</p>')+box('Attendance records',tbl(['Date','Employee','Status','Recorded by',''],recs.map(r=>`<tr><td>${fd(r.date)}</td><td>${esc(nm(r.emp))}</td><td><span class="b ${r.status==='Week Off'?'wk':''}">${esc(r.status)}</span></td><td>${esc(r.by||'')}</td><td>${mgr?`<button class="btn s o" onclick="del('attendance','${r.id}')">Delete</button>`:''}</td></tr>`)))},
 reports:()=>{
  if(!mgr)return '<p class="empty">Managers only.</p>';
  const r=buildHrReport();
  const rows=[...r.summary].map(x=>`<tr><td>${esc(x['Employee Name'])}</td><td>${esc(x.Role)}</td><td>${x['Present Days']}</td><td>${x['Absent Days']}</td><td><b>${Number(x['Attendance %']).toFixed(2)}%</b></td><td>${x['Week Offs']}</td><td>${x['Approved Leave Days']}</td><td>${x['Paid Leave Days']}</td><td>${x['Sick Leave Days']}</td><td>${x['Pending Requests']}</td></tr>`);
  const pending=r.pendingRows.map(x=>`<tr><td>${esc(x['Employee Name'])}</td><td>${esc(x['Leave Type'])}</td><td>${esc(x.From)}</td><td>${esc(x.To)}</td><td>${x['Days in Selected Month']}</td><td>${esc(x.Reason)}</td><td><span class="b Pending">Pending</span></td><td><button class="btn s" onclick="decide('${esc(x['Leave ID'])}','Approved')">Approve</button> <button class="btn s r" onclick="decide('${esc(x['Leave ID'])}','Rejected')">Reject</button></td></tr>`);
  return box(`Employee summary · ${esc(r.label)}`,tbl(['Employee','Role','Present','Absent','Attendance %','Week Offs','Approved Leave Days','Paid Leave','Sick Leave','Pending'],rows)+`<p class="hs">Sorted by week-offs first, then approved leave days (highest first). Counts use shared records available to the signed-in user. Attendance percentage uses recorded Present and Absent days only. No eligible attendance records means 0.00%.</p>`)+box(`Pending approvals (${r.pendingRows.length})`,tbl(['Employee','Type','From','To','Days in month','Reason','Status',''],pending))+`<div class="card"><h2>Report contents</h2><p class="sub">Excel workbook includes Employee Summary, Pending Approvals, Leave Details and Attendance Details for ${esc(r.label)}. Leave details include requests overlapping the selected month; pending approvals include all currently pending requests.</p><button class="btn" onclick="exportMonthlyHrReport()">⇩ Export monthly HR report (.xlsx)</button></div>`;
 },
 admin:()=>mgr?L.team():'<p class="empty">Managers only.</p>',
};
function chatRoomTitle(room){return room&&room.name?room.name:'Chat'}
function chatRoomById(id){return chatRooms.find(r=>r.id===id)}
function renderChatSidebar(){
 if(!authUser)return '';
 if(chatLoading&&!chatRooms.length)return box('Team Chat','<p class="empty">Loading chat rooms…</p>');
 if(chatLastError&&!chatRooms.length)return box('Team Chat',`<p class="empty">${esc(chatLastError)}</p><p class="hs">Ask the administrator to run the Chat SQL setup in Supabase.</p><button class="btn s" onclick="loadChatRooms()">Try again</button>`);
 const rooms=chatRooms.map(r=>`<button class="chat-room ${r.id===chatRoomId?'active':''}" onclick="selectChatRoom('${r.id}')"><span class="chat-hash">${r.is_announcement?'📢':'#'}</span><span class="chat-room-name">${esc(r.name)}<small class="chat-online-label">${Object.keys(chatOnlineUsers).length} online</small></span>${chatUnread[r.id]?`<span class="chat-unread">${chatUnread[r.id]>99?'99+':chatUnread[r.id]}</span>`:''}</button>`).join('');
 return `<aside class="chat-sidebar"><div class="chat-side-head"><b>Rooms</b><button class="btn s o" onclick="loadChatRooms()" title="Refresh rooms">↻</button></div>${rooms||'<p class="empty">No rooms are configured.</p>'}<div class="chat-side-head" style="margin-top:14px;border-top:1px solid var(--bd);padding-top:12px"><b>Direct messages</b><button class="btn s o" onclick="loadDmPeople()" title="Refresh people">↻</button></div><input class="dm-search" placeholder="Search team members…" value="${esc(dmSearch)}" oninput="searchDmPeople(this.value)"><div class="dm-people">${renderDmPeople()}</div><div class="chat-side-foot"><button class="btn s o" onclick="enableChatNotifications()">🔔 Enable notifications</button><p class="hs">Notifications work while this app is open. Browser permission is required.</p></div></aside>`;
}
function renderChatMessages(){
 if(!authUser)return '';
 if(dmRecipient)return renderDirectMessages();
 const room=chatRoomById(chatRoomId);
 if(!room)return `<div class="chat-main"><div class="chat-main-head"><b>Team Chat</b></div><div class="chat-empty">${chatLastError?esc(chatLastError):'Choose a chat room to start a conversation.'}</div></div>`;
 const visible=chatMessages;
 const body=visible.map(m=>{
   const author=m.sender_name||(m.sender_id===authUser.id?myName:'Team member');
   const ownMsg=m.sender_id===authUser.id;
   const parent=m.reply_to_id?chatMessages.find(x=>x.id===m.reply_to_id):null;
   const quote=parent?`<div class="chat-quoted"><b>${esc(parent.sender_name||'Reply')}</b><br>${esc(String(parent.body||'').slice(0,180))}</div>`:(m.reply_to_id?`<div class="chat-quoted">↪ Reply to an earlier message</div>`:'');
   const pinned=chatPinnedIds.has(m.id);
   const seen=chatMessageReadCounts[m.id]||0;
   return `<div class="chat-message ${ownMsg?'mine':''}" id="chatmsg-${m.id}"><div class="chat-message-meta"><b>${esc(author)}</b><span>${esc(new Date(m.created_at).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}))}${m.updated_at?' · edited':''}</span>${pinned?'<span title="Pinned">📌</span>':''}</div>${quote}<div class="chat-bubble">${renderMentionText(m.body)}</div><div class="chat-message-tools"><button class="btn s o" onclick="replyToChatMessage('${m.id}')">↩ Reply</button>${ownMsg?`<button class="btn s o" onclick="editChatMessage('${m.id}')">✎ Edit</button>`:''}<button class="btn s o" onclick="toggleChatPin('${m.id}')">${pinned?'Unpin':'📌 Pin'}</button><button class="btn s o" onclick="reactToChatMessage('${m.id}','👍')">👍</button><button class="btn s o" onclick="reactToChatMessage('${m.id}','❤️')">❤️</button><button class="btn s o" onclick="reactToChatMessage('${m.id}','😂')">😂</button><button class="btn s o" onclick="reactToChatMessage('${m.id}','👏')">👏</button></div><div id="reactions-${m.id}" class="chat-reactions"></div>${ownMsg&&seen?`<div class="chat-read-state">Seen by ${seen}</div>`:''}</div>`;
 }).join('');
 const announce=room.is_announcement?`<div class="chat-room-notice">📢 Announcements are manager-posted. All team members can read messages here.</div>`:'';
 const pinnedList=visible.filter(m=>chatPinnedIds.has(m.id));
 const pinnedBar=pinnedList.length?`<div class="chat-pinned-bar">📌 <b>Pinned:</b> ${pinnedList.slice(-3).map(m=>`<a href="#chatmsg-${m.id}" onclick="document.getElementById('chatmsg-${m.id}')?.scrollIntoView({behavior:'smooth'})">${esc((m.body||'').slice(0,65))}</a>`).join(' · ')}</div>`:'';
 const reply=chatReplyTo?`<div class="chat-reply-preview"><span>Replying to <b>${esc(chatReplyTo.sender_name||'Team member')}</b>: ${esc(String(chatReplyTo.body||'').slice(0,140))}</span><button class="btn s o" onclick="clearChatReply()">Cancel</button></div>`:'';
 const typing=Object.values(chatTypingUsers).filter(x=>x.room_id===room.id&&x.user_id!==authUser.id).map(x=>x.name).slice(0,3);
 return `<div class="chat-main"><div class="chat-main-head"><div><b>${room.is_announcement?'📢':'#'} ${esc(room.name)}</b><div class="hs">${esc(room.description||'Team discussion room')} · <span class="chat-presence"><i class="chat-dot"></i>${Object.keys(chatOnlineUsers).length} online</span></div></div><button class="btn s o" onclick="loadChatRooms()">Refresh</button></div>${announce}<div class="chat-tools-row"><input class="chat-search-input" id="chatSearchInput" placeholder="Search messages in this room…" value="${esc(chatSearchTerm)}" onkeydown="if(event.key==='Enter')searchChatMessages()"><button class="btn s o" onclick="searchChatMessages()">Search</button><button class="btn s o" onclick="clearChatSearch()">Clear</button></div>${pinnedBar}<div id="chatMessageScroll" class="chat-messages">${chatLoading&&!chatMessages.length?'<p class="empty">Loading messages…</p>':body||'<p class="empty">No messages found. Start the conversation.</p>'}</div><div class="chat-typing" id="chatTypingIndicator">${typing.length?esc(typing.join(', '))+(typing.length===1?' is':' are')+' typing…':''}</div><div class="chat-compose-wrap"><div id="chatMentionMenu" class="chat-mention-menu"></div>${reply}<div class="chat-compose"><textarea id="chatMessageInput" oninput="chatMentionInput();broadcastChatTyping()" onkeydown="chatKeyHandler(event)" rows="2" maxlength="4000" placeholder="Message #${esc(room.name)}… Type @ to mention a teammate"></textarea><button class="btn" onclick="sendChatMessage()">Send</button></div></div><p class="hs chat-security-note">Keep messages work-related. Messages are visible to everyone with access to this workspace.</p></div>`;
}
async function loadChatRooms(){
 if(!sb||!authUser)return;
 chatLoading=true;chatLastError='';form();list();
 try{
   const {data,error}=await sb.from('chat_rooms').select('id,slug,name,description,is_announcement,sort_order').order('sort_order').order('name');
   if(error)throw error;
   chatRooms=data||[];
   try{const {data:people,error:pe}=await sb.from('profiles').select('id,full_name,role').order('full_name');if(pe)throw pe;dmPeople=people||[]}catch(e){dmPeople=[]}
   try{const {data:managers}=await sb.from('profiles').select('full_name').eq('role','manager');chatManagerNames=(managers||[]).map(p=>String(p.full_name||'').trim()).filter(Boolean)}catch(e){chatManagerNames=[]}
   if(!chatRoomId||!chatRooms.some(r=>r.id===chatRoomId))chatRoomId=chatRooms[0]?.id||null;
   await refreshChatUnread();
   if(chatRoomId)await loadChatMessages(true);
   chatLoading=false;form();list();subscribeChatRealtime();
 }catch(e){chatLoading=false;chatLastError=(e&&e.message)||'Could not load chat rooms.';form();list();}
}
async function refreshChatUnread(){
 if(!authUser)return;
 try{
   const {data:reads,error:rerr}=await sb.from('chat_reads').select('room_id,last_read_at').eq('user_id',authUser.id);
   if(rerr)throw rerr;
   chatReads={};(reads||[]).forEach(r=>chatReads[r.room_id]=r.last_read_at);
   const next={};
   for(const room of chatRooms){
     let q=sb.from('chat_messages').select('id',{count:'exact',head:true}).eq('room_id',room.id).neq('sender_id',authUser.id);
     if(chatReads[room.id])q=q.gt('created_at',chatReads[room.id]);
     const {count,error}=await q;if(error)throw error;next[room.id]=count||0;
   }
   chatUnread=next;
 }catch(e){chatLastError=(e&&e.message)||'Could not update unread counts.';}
}
async function loadChatMessages(markRead=false){
 if(!authUser||!chatRoomId)return;
 chatLoading=true;
 try{
   let query=sb.from('chat_messages').select('id,room_id,sender_id,sender_name,body,created_at,updated_at,reply_to_id').eq('room_id',chatRoomId);if(chatSearchTerm)query=query.ilike('body','%'+chatSearchTerm.replace(/[%_]/g,'\\$&')+'%');const {data,error}=await query.order('created_at',{ascending:true}).limit(300);
   if(error)throw error;
   chatMessages=data||[];chatLoading=false;chatLastError='';await loadChatPins();await markChatMessagesRead();await loadChatMessageReadCounts();list();loadChatReactions();
   const el=$('#chatMessageScroll');if(el)el.scrollTop=el.scrollHeight;
   if(markRead)await markChatRoomRead(chatRoomId);
 }catch(e){chatLoading=false;chatLastError=(e&&e.message)||'Could not load messages.';list();}
}
async function markChatRoomRead(roomId){
 if(!authUser||!roomId)return;
 const now=new Date().toISOString();
 const {error}=await sb.from('chat_reads').upsert({room_id:roomId,user_id:authUser.id,last_read_at:now},{onConflict:'room_id,user_id'});
 if(error){chatLastError=error.message;return;}
 chatReads[roomId]=now;chatUnread[roomId]=0;form();
}
async function selectChatRoom(roomId){
 dmRecipient=null;dmMessages=[];
 if(chatRoomId===roomId){await loadChatMessages(true);return;}
 chatRoomId=roomId;chatMessages=[];chatSearchTerm='';chatReplyTo=null;chatLastError='';form();list();await loadChatMessages(true);subscribeChatRealtime();
}
async function sendChatMessage(){
 if(dmRecipient)return sendDirectMessage();
 const input=$('#chatMessageInput'),body=(input?.value||'').trim(),room=chatRoomById(chatRoomId);
 if(!body)return toast('Type a message first.');
 if(!room)return toast('Choose a chat room first.');
 if(room.is_announcement&&!mgr)return toast('Only the manager can post announcements.');
 if(body.length>4000)return toast('Message is too long.');
 const button=document.querySelector('.chat-compose .btn');if(button)button.disabled=true;
 try{
   const {error}=await sb.from('chat_messages').insert({room_id:room.id,sender_id:authUser.id,body,reply_to_id:chatReplyTo?.id||null});
   if(error)throw error;
   if(input)input.value='';chatReplyTo=null;
   await loadChatMessages(true);await refreshChatUnread();form();
 }catch(e){toast('Could not send message: '+((e&&e.message)||'Please try again.'));}
 finally{if(button)button.disabled=false;}
}
function renderDmPeople(){
 const q=dmSearch.trim().toLowerCase();
 return dmPeople.filter(p=>p.id!==authUser?.id&&(!q||String(p.full_name||'').toLowerCase().includes(q))).sort((a,b)=>(new Date(dmLastActivityByPerson[b.id]||0).getTime())-(new Date(dmLastActivityByPerson[a.id]||0).getTime())).map(p=>`<button class="chat-room ${dmRecipient===p.id?'active':''}" onclick="openDirectMessage('${p.id}')"><span class="chat-hash">👤</span><span class="chat-room-name">${esc(p.full_name||'Team member')}<small style="display:block;color:var(--mu)"><i class="chat-dot ${chatOnlineUsers[p.id]?'':'offline'}"></i> ${chatOnlineUsers[p.id]?'Online':'Offline'} · ${esc(p.role||'Team member')}</small></span>${dmUnreadBySender[p.id]?`<span class="chat-unread">${dmUnreadBySender[p.id]>99?'99+':dmUnreadBySender[p.id]}</span>`:''}</button>`).join('')||'<p class="hs">No matching team members.</p>';
}
function searchDmPeople(v){dmSearch=v;const el=$('.dm-people');if(el)el.innerHTML=renderDmPeople()}
async function loadDmPeople(){
 if(!sb||!authUser)return;
 try{const {data,error}=await sb.from('profiles').select('id,full_name,role').order('full_name');if(error)throw error;dmPeople=data||[];dmLastActivityByPerson={};const {data:activity,error:ae}=await sb.from('direct_messages').select('sender_id,recipient_id,created_at').or(`sender_id.eq.${authUser.id},recipient_id.eq.${authUser.id}`).order('created_at',{ascending:false}).limit(1000);if(!ae)(activity||[]).forEach(m=>{const other=m.sender_id===authUser.id?m.recipient_id:m.sender_id;if(other&&!dmLastActivityByPerson[other])dmLastActivityByPerson[other]=m.created_at});const {data:unread,error:ue}=await sb.from('direct_messages').select('sender_id').eq('recipient_id',authUser.id).is('read_at',null);if(!ue){dmUnreadBySender={};(unread||[]).forEach(m=>dmUnreadBySender[m.sender_id]=(dmUnreadBySender[m.sender_id]||0)+1)}const el=$('.dm-people');if(el)el.innerHTML=renderDmPeople();}
 catch(e){toast('Could not load team members: '+e.message)}
}
function dmPersonName(id){return dmPeople.find(p=>p.id===id)?.full_name||'Team member'}
async function openDirectMessage(id){dmRecipient=id;chatRoomId=null;dmMessages=[];form();list();await loadDirectMessages(true);}
async function loadDirectMessages(markRead=false){
 if(!sb||!authUser||!dmRecipient)return;dmLoading=true;
 try{const {data,error}=await sb.from('direct_messages').select('id,sender_id,recipient_id,body,created_at,read_at').or(`and(sender_id.eq.${authUser.id},recipient_id.eq.${dmRecipient}),and(sender_id.eq.${dmRecipient},recipient_id.eq.${authUser.id})`).order('created_at',{ascending:true}).limit(300);if(error)throw error;dmMessages=data||[];dmLoading=false;
 if(markRead){const unread=dmMessages.filter(m=>m.sender_id===dmRecipient&&!m.read_at).map(m=>m.id);if(unread.length){const {error:ue}=await sb.from('direct_messages').update({read_at:new Date().toISOString()}).in('id',unread).eq('recipient_id',authUser.id);if(ue)throw ue;dmMessages.forEach(m=>{if(unread.includes(m.id))m.read_at=new Date().toISOString()});dmUnreadBySender[dmRecipient]=Math.max(0,(dmUnreadBySender[dmRecipient]||0)-unread.length);}}
 form();const el=$('#chatMessageScroll');if(el)el.scrollTop=el.scrollHeight;
 }catch(e){dmLoading=false;toast('Could not load direct messages: '+e.message)}
}
function renderDirectMessages(){
 const messages=dmMessages.map(m=>{const own=m.sender_id===authUser.id;return `<div class="chat-message ${own?'mine':''}"><div class="chat-message-meta"><b>${own?'You':esc(dmPersonName(dmRecipient))}</b><span>${esc(new Date(m.created_at).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}))}${own&&m.read_at?' · Seen':''}</span></div><div class="chat-bubble">${renderMentionText(m.body)}</div></div>`}).join('');
 return `<div class="chat-main"><div class="chat-main-head"><div><b>👤 ${esc(dmPersonName(dmRecipient))}</b><div class="hs">Private one-to-one conversation</div></div><button class="btn s o" onclick="closeDirectMessage()">Back to rooms</button></div><div id="chatMessageScroll" class="chat-messages">${dmLoading?'<p class="empty">Loading messages…</p>':messages||'<p class="empty">No direct messages yet. Say hello.</p>'}</div><div class="chat-compose-wrap"><div class="chat-compose"><textarea id="chatMessageInput" oninput="broadcastChatTyping()" onkeydown="chatKeyHandler(event)" rows="2" maxlength="4000" placeholder="Message ${esc(dmPersonName(dmRecipient))}…"></textarea><button class="btn" onclick="sendChatMessage()">Send</button></div></div><p class="hs chat-security-note">Only you and ${esc(dmPersonName(dmRecipient))} can read this conversation.</p></div>`;
}
function closeDirectMessage(){dmRecipient=null;dmMessages=[];form();list()}
async function sendDirectMessage(){
 const input=$('#chatMessageInput'),body=(input?.value||'').trim();if(!body)return toast('Type a message first.');if(!dmRecipient)return;
 try{const {error}=await sb.from('direct_messages').insert({sender_id:authUser.id,recipient_id:dmRecipient,body});if(error)throw error;if(input)input.value='';dmLastActivityByPerson[dmRecipient]=new Date().toISOString();const listEl=$('.dm-people');if(listEl)listEl.innerHTML=renderDmPeople();await loadDirectMessages(false)}catch(e){toast('Could not send direct message: '+e.message)}
}
function enableChatNotifications(){
 if(!('Notification' in window))return toast('Browser notifications are not supported in this browser.');
 if(Notification.permission==='granted')return toast('Browser notifications are already enabled.');
 if(Notification.permission==='denied')return toast('Notifications are blocked in browser settings.');
 Notification.requestPermission().then(p=>toast(p==='granted'?'Chat notifications enabled.':'Notification permission was not granted.'));
}
function subscribeChatRealtime(){
 if(!sb||!authUser)return;
 if(chatChannel)sb.removeChannel(chatChannel);
 chatChannel=sb.channel('kadamba-chat-presence',{config:{presence:{key:authUser.id}}})
   .on('presence',{event:'sync'},()=>{const state=chatChannel.presenceState();const next={};Object.entries(state||{}).forEach(([uid,metas])=>{if(uid!==authUser.id)next[uid]=(metas||[])[0]?.name||'Online member'});chatOnlineUsers=next;if(tab==='chat')form();})
   .on('broadcast',{event:'typing'},payload=>{const x=payload.payload||{};if(!x.user_id||x.user_id===authUser.id)return;if(x.typing)chatTypingUsers[x.user_id]={...x,at:Date.now()};else delete chatTypingUsers[x.user_id];if(tab==='chat'&&!dmRecipient)updateChatTypingIndicator();setTimeout(()=>{const t=chatTypingUsers[x.user_id];if(t&&Date.now()-t.at>4500){delete chatTypingUsers[x.user_id];if(tab==='chat'&&!dmRecipient)updateChatTypingIndicator();}},4700);})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_messages'},async payload=>{
     const m=payload.new;if(!m||m.sender_id===authUser.id)return;
     if(m.recipient_id===authUser.id||m.sender_id===dmRecipient){if(dmRecipient&&(m.sender_id===dmRecipient||m.recipient_id===dmRecipient)){await loadDirectMessages(true)}else if('Notification' in window&&Notification.permission==='granted'){try{new Notification('New direct message from '+dmPersonName(m.sender_id),{body:String(m.body||'').slice(0,160),tag:'kadamba-dm-'+m.id})}catch(e){}}return;}
     const room=chatRoomById(m.room_id);
     const mentioned=mentionsCurrentUser(m.body);
     if(tab==='chat'&&m.room_id===chatRoomId){await loadChatMessages(true);}
     if('Notification' in window&&Notification.permission==='granted'&&(mentioned||!(tab==='chat'&&m.room_id===chatRoomId))){
       try{new Notification(mentioned?'You were mentioned in '+(room?room.name:'Kadamba Chat'):(room?room.name:'Kadamba Chat'),{body:(m.sender_name||'Team member')+': '+String(m.body||'New team message').slice(0,160),tag:'kadamba-chat-'+m.id});}catch(e){}
     }
     await refreshChatUnread();if(tab==='chat')form();
   })
   .on('postgres_changes',{event:'*',schema:'public',table:'chat_message_pins'},async()=>{if(tab==='chat'&&!dmRecipient){await loadChatPins();form();}})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_message_reads'},async payload=>{const r=payload.new;if(tab==='chat'&&!dmRecipient&&r&&chatMessages.some(m=>m.id===r.message_id&&m.sender_id===authUser.id)){await loadChatMessageReadCounts();form();}})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'direct_messages',filter:'recipient_id=eq.'+authUser.id},async payload=>{const m=payload.new;if(!m||!m.sender_id)return;dmLastActivityByPerson[m.sender_id]=m.created_at||new Date().toISOString();const isOpen=!!(tab==='chat'&&dmRecipient===m.sender_id);if(isOpen){await loadDirectMessages(true);}else{dmUnreadBySender[m.sender_id]=(dmUnreadBySender[m.sender_id]||0)+1;if('Notification' in window&&Notification.permission==='granted'){try{new Notification('New direct message from '+dmPersonName(m.sender_id),{body:String(m.body||'').slice(0,160),tag:'kadamba-dm-'+m.id})}catch(e){}}}const listEl=$('.dm-people');if(listEl)listEl.innerHTML=renderDmPeople();})
   .subscribe(async status=>{if(status==='SUBSCRIBED'){chatPresenceReady=true;try{await chatChannel.track({user_id:authUser.id,name:myName||'Team member',online_at:new Date().toISOString()});}catch(e){console.warn('Presence tracking unavailable',e);}}});
}
async function searchChatMessages(){
 const input=$('#chatSearchInput');chatSearchTerm=(input?.value||'').trim();await loadChatMessages(false);
}
async function clearChatSearch(){chatSearchTerm='';await loadChatMessages(false);}
function replyToChatMessage(id){chatReplyTo=chatMessages.find(m=>m.id===id)||null;form();const input=$('#chatMessageInput');if(input)input.focus();}
function clearChatReply(){chatReplyTo=null;form();}
function updateChatTypingIndicator(){const el=$('#chatTypingIndicator');if(!el)return;const roomId=chatRoomId;const names=Object.values(chatTypingUsers).filter(x=>x.room_id===roomId&&x.user_id!==authUser?.id).map(x=>x.name).slice(0,3);el.textContent=names.length?names.join(', ')+(names.length===1?' is':' are')+' typing…':'';}
function broadcastChatTyping(){
 if(!chatChannel||!chatPresenceReady||!authUser)return;
 const roomId=dmRecipient?'dm:'+dmRecipient:chatRoomId;
 chatChannel.send({type:'broadcast',event:'typing',payload:{user_id:authUser.id,name:myName||'Team member',room_id:roomId,typing:true}});
 clearTimeout(chatTypingTimer);chatTypingTimer=setTimeout(()=>{if(chatChannel)chatChannel.send({type:'broadcast',event:'typing',payload:{user_id:authUser.id,name:myName||'Team member',room_id:roomId,typing:false}})},1800);
}
async function loadChatPins(){
 chatPinnedIds=new Set();if(!chatRoomId)return;
 try{const ids=chatMessages.map(m=>m.id);if(!ids.length)return;const {data,error}=await sb.from('chat_message_pins').select('message_id').in('message_id',ids);if(error)throw error;(data||[]).forEach(x=>chatPinnedIds.add(x.message_id));}catch(e){console.warn('Pinned messages unavailable. Run chat-enhancements.sql.',e.message||e);}
}
async function toggleChatPin(messageId){
 try{if(chatPinnedIds.has(messageId)){const {error}=await sb.from('chat_message_pins').delete().eq('message_id',messageId).eq('pinned_by',authUser.id);if(error)throw error;chatPinnedIds.delete(messageId);}else{const {error}=await sb.from('chat_message_pins').insert({message_id:messageId,pinned_by:authUser.id});if(error)throw error;chatPinnedIds.add(messageId);}form();}catch(e){toast('Could not update pin. Run chat-enhancements.sql and check pin permissions. '+(e.message||''));}
}
async function markChatMessagesRead(){
 const unread=chatMessages.filter(m=>m.sender_id!==authUser.id).map(m=>m.id);if(!unread.length)return;
 try{const rows=unread.map(message_id=>({message_id,user_id:authUser.id}));const {error}=await sb.from('chat_message_reads').upsert(rows,{onConflict:'message_id,user_id'});if(error)throw error;}catch(e){console.warn('Message receipts unavailable. Run chat-enhancements.sql.',e.message||e);}
}
async function loadChatMessageReadCounts(){
 chatMessageReadCounts={};const ownIds=chatMessages.filter(m=>m.sender_id===authUser.id).map(m=>m.id);if(!ownIds.length)return;
 try{const {data,error}=await sb.from('chat_message_reads').select('message_id,user_id').in('message_id',ownIds).neq('user_id',authUser.id);if(error)throw error;(data||[]).forEach(r=>chatMessageReadCounts[r.message_id]=(chatMessageReadCounts[r.message_id]||0)+1);}catch(e){console.warn('Read receipt counts unavailable.',e.message||e);}
}
function stopChatRealtime(){if(chatChannel&&sb){sb.removeChannel(chatChannel);chatChannel=null;}chatPresenceReady=false;chatOnlineUsers={};chatTypingUsers={};}
function chatKeyHandler(e){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendChatMessage();}}

function renderMentionText(body){
 return esc(body||'').replace(/(^|\s)@([\w .'-]+)/g,(all,space,name)=>space+'<b style="color:var(--ac)">@'+name+'</b>').replace(/\n/g,'<br>');
}
function mentionsCurrentUser(body){
 const b=String(body||'').toLowerCase(),name=String(myName||'').trim().toLowerCase();
 return !!name && new RegExp('(^|[^\\w])@'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=$|[^\\w])','i').test(b);
}
function chatMentionInput(){
 const input=$('#chatMessageInput'),menu=$('#chatMentionMenu');if(!input||!menu)return;
 const pos=input.selectionStart,text=input.value.slice(0,pos),match=text.match(/(?:^|\s)@([\w .'-]*)$/);
 if(!match){menu.style.display='none';menu.innerHTML='';return;}
 const query=match[1].toLowerCase();const names=[...new Set([...D.employees.map(e=>String(e.name||'').trim()),...chatManagerNames,'Priyadharshan'].filter(Boolean))].filter(n=>n.toLowerCase().includes(query)).slice(0,8);
 menu.innerHTML=names.map(n=>`<button class="chat-mention-option" type="button" onclick="insertChatMention('${esc(n).replace(/'/g,"\\'")}')">👤 ${esc(n)}${chatManagerNames.some(m=>m.toLowerCase()===n.toLowerCase())||n.toLowerCase()==='priyadharshan'?' · Manager':''}</button>`).join('')||'<div class="hs" style="padding:8px">No matching team members</div>';menu.style.display='block';
}
function insertChatMention(name){
 const input=$('#chatMessageInput'),menu=$('#chatMentionMenu');if(!input)return;
 const pos=input.selectionStart,before=input.value.slice(0,pos),after=input.value.slice(pos),re=/(^|\s)@[\w .'-]*$/;const m=before.match(re);
 if(m){const start=before.length-m[0].length;input.value=before.slice(0,start)+m[1]+'@'+name+' '+after;const p=(before.slice(0,start)+m[1]+'@'+name+' ').length;input.focus();input.setSelectionRange(p,p);}
 if(menu)menu.style.display='none';
}
async function editChatMessage(id){
 const m=chatMessages.find(x=>x.id===id);if(!m||m.sender_id!==authUser.id)return toast('You can edit only your own messages.');
 const next=prompt('Edit your message',m.body);if(next===null)return;const body=next.trim();if(!body)return toast('Message cannot be empty.');if(body.length>4000)return toast('Message is too long.');
 const {error}=await sb.from('chat_messages').update({body,updated_at:new Date().toISOString()}).eq('id',id).eq('sender_id',authUser.id);if(error)return toast('Could not edit message: '+error.message);await loadChatMessages(false);toast('Message updated.');
}
async function reactToChatMessage(messageId,emoji){
 const {error}=await sb.from('chat_message_reactions').upsert({message_id:messageId,user_id:authUser.id,emoji},{onConflict:'message_id,user_id,emoji'});
 if(error){toast('Could not save reaction. Run the Chat enhancements SQL first.');return;}await loadChatReactions();
}
async function loadChatReactions(){
 if(!chatMessages.length)return;
 const ids=chatMessages.map(m=>m.id);const {data,error}=await sb.from('chat_message_reactions').select('message_id,user_id,emoji').in('message_id',ids);if(error)return;
 const reactions=data||[],userIds=[...new Set(reactions.map(r=>r.user_id).filter(Boolean))];let namesById={};
 if(userIds.length){try{const {data:people}=await sb.from('profiles').select('id,full_name').in('id',userIds);(people||[]).forEach(p=>namesById[p.id]=p.full_name||'Team member')}catch(e){}}
 const grouped={};reactions.forEach(r=>{const g=grouped[r.message_id]||(grouped[r.message_id]={});const x=g[r.emoji]||(g[r.emoji]={count:0,names:[]});x.count++;x.names.push(namesById[r.user_id]||(r.user_id===authUser.id?myName:'Team member'));});
 Object.entries(grouped).forEach(([id,emojis])=>{const el=document.getElementById('reactions-'+id);if(el)el.innerHTML=Object.entries(emojis).map(([e,r])=>`<span title="${esc(r.names.join(', '))}" aria-label="${esc(e+' reacted by '+r.names.join(', '))}" style="border:1px solid var(--bd);border-radius:20px;padding:2px 7px;display:inline-flex;align-items:center;gap:4px;cursor:default">${e}<span>${r.count}</span></span>`).join('');});
}
async function loadManagedLogins(){
 if(!mgr)return toast('Managers only');const host=$('#managedLogins');if(!host)return;
 host.innerHTML='<p class="hs">Loading accounts…</p>';
 try{const {data,error}=await sb.functions.invoke('manage-employee-account',{body:{action:'list'}});if(error)throw error;if(!data||!data.success)throw new Error(data?.error||'Could not load logins');
 const rows=(data.accounts||[]).map(a=>`<tr><td>${esc(a.full_name||a.username)}</td><td><input id="uname-${a.user_id}" value="${esc(a.username)}" style="max-width:180px"></td><td><span class="b ${a.is_active?'Approved':'Rejected'}">${a.is_active?'Active':'Inactive'}</span></td><td><button class="btn s o" onclick="saveManagedUsername('${a.user_id}')">Save username</button> <button class="btn s" onclick="resetManagedPassword('${a.user_id}','${esc(a.username)}')">Reset password</button> <button class="btn s o" onclick="toggleManagedAccount('${a.user_id}',${!a.is_active})">${a.is_active?'Deactivate':'Reactivate'}</button> <button class="btn s r" onclick="deleteManagedAccount('${a.user_id}','${esc(a.username)}')">Delete</button></td></tr>`).join('');
 host.innerHTML=rows?tbl(['Employee','Username','Status','Actions'],rows):'<p class="empty">No individual accounts found.</p>';
 }catch(e){host.innerHTML=`<p class="empty">${esc(e.message||e)}</p><p class="hs">Deploy the manage-employee-account Supabase Edge Function included in the setup package, then try again.</p>`;}
}
async function manageAccount(action,payload){const {data,error}=await sb.functions.invoke('manage-employee-account',{body:{action,...payload}});if(error)throw error;if(!data||!data.success)throw new Error(data?.error||'Account action failed');return data;}
async function saveManagedUsername(user_id){const username=val('uname-'+user_id).trim().toLowerCase();if(!/^[a-z0-9._-]{3,32}$/.test(username))return toast('Username must be 3–32 characters: letters, numbers, dot, underscore or hyphen.');try{await manageAccount('rename',{user_id,username});toast('Username updated.');loadManagedLogins();}catch(e){toast(e.message||String(e));}}
async function resetManagedPassword(user_id,username){if(!confirm('Reset password for '+username+'? A new temporary password will be generated.'))return;try{const d=await manageAccount('reset_password',{user_id});showCreatedLoginDetails(username,d.temporary_password,username);toast('Temporary password generated. Copy and share it privately.');}catch(e){toast(e.message||String(e));}}
async function toggleManagedAccount(user_id,active){try{await manageAccount('set_active',{user_id,is_active:active});toast(active?'Account reactivated.':'Account deactivated.');loadManagedLogins();}catch(e){toast(e.message||String(e));}}
async function deleteManagedAccount(user_id,username){if(!confirm('Permanently delete login for '+username+'? This cannot be undone.'))return;try{await manageAccount('delete',{user_id});toast('Login deleted.');loadManagedLogins();}catch(e){toast(e.message||String(e));}}

F.chat=()=>renderChatSidebar();
F.work=F.work; L.work=()=>renderWorkInfo();
L.chat=()=>renderChatMessages();

function form(){if(tab==='chat'){ $('#form').innerHTML='<div class="chat-workspace">'+renderChatSidebar()+renderChatMessages()+'</div>';$('#list').innerHTML='';return}let h;try{h=F[tab]()}catch(e){h='<p class="empty">Form error: '+esc(e.message)+'</p>'}$('#form').innerHTML=h}
async function list(){if(tab==='chat'){ $('#form').innerHTML='<div class="chat-workspace">'+renderChatSidebar()+renderChatMessages()+'</div>';$('#list').innerHTML='';return}let h;try{h=L[tab]();if(h && typeof h.then==='function')h=await h}catch(e){h='<p class="empty">Display error: '+esc(e.message)+'</p>'}$('#list').innerHTML=h||''}
function go(t){const supervisorAllowed=['dashboard','leave','shift','cal','work','chat'];if(!TABS[t]||(!mgr&&((supervisor&&!supervisorAllowed.includes(t))||(!supervisor&&['dashboard','att','admin','reports','team','dailyAlert'].includes(t)))))t=(mgr||supervisor)?'dashboard':'leave';if(t!=='chat')stopChatRealtime();tab=t;document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));form();list();location.hash=t;if(t==='chat')loadChatRooms()}

/* ---- Supabase central data layer ---- */
const DEMO=false;
let sb=null;
const localDl={save:async({filename,data})=>{const b=data instanceof Blob?data:new Blob([data],{type:filename.endsWith('.csv')?'text/csv;charset=utf-8':'application/octet-stream'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);return{status:'saved'}}};
function resetDemo(){toast('Demo reset is disabled in the database version.')}
function supabaseDb(){
 const table='app_records';
 const parsePath=p=>{const i=p.indexOf('/');return{collection:p.slice(0,i),id:p.slice(i+1)}};
 const mapRows=rows=>({docs:(rows||[]).map(r=>({id:r.record_id,data:()=>r.data}))});
 return {
  collection:c=>({
    add:async o=>{
      const {data,error}=await sb.from(table).insert({collection_name:c,data:o,created_by:authUser.id}).select('record_id').single();
      if(error)throw error;return{id:data.record_id};
    },
    onSnapshot:f=>{
      let active=true;
      const refresh=async()=>{
        const {data,error}=await sb.from(table).select('record_id,data').eq('collection_name',c).order('created_at',{ascending:true});
        if(error){if(active)toast('Could not load '+c+': '+error.message);return}
        if(active)f(mapRows(data));
      };
      refresh();
      const channel=sb.channel('records-'+c+'-'+Math.random().toString(36).slice(2))
       .on('postgres_changes',{event:'*',schema:'public',table,filter:'collection_name=eq.'+c},()=>refresh()).subscribe();
      return ()=>{active=false;sb.removeChannel(channel)};
    }
  }),
  doc:p=>{
    const {collection,id}=parsePath(p);
    return {
      get:async()=>{
        const {data,error}=await sb.from(table).select('record_id,data').eq('collection_name',collection).eq('record_id',id).maybeSingle();
        if(error)throw error;return{exists:!!data,data:()=>data?.data};
      },
      set:async o=>{
        const {error}=await sb.from(table).upsert({collection_name:collection,record_id:id,data:o,created_by:authUser.id},{onConflict:'collection_name,record_id'});
        if(error)throw error;
      },
      update:async o=>{
        const {data:old,error:readErr}=await sb.from(table).select('data').eq('collection_name',collection).eq('record_id',id).single();
        if(readErr)throw readErr;
        const {error}=await sb.from(table).update({data:{...(old.data||{}),...o}}).eq('collection_name',collection).eq('record_id',id);
        if(error)throw error;
      },
      delete:async()=>{
        const {error}=await sb.from(table).delete().eq('collection_name',collection).eq('record_id',id);
        if(error)throw error;
      }
    }
  }
 };
}
async function init(){
 sb=(window.supabase&&window.SUPABASE_URL&&window.SUPABASE_ANON_KEY&&
  !String(window.SUPABASE_URL).includes('YOUR_PROJECT')&&
  !String(window.SUPABASE_ANON_KEY).includes('YOUR_SUPABASE'))
  ?window.supabase.createClient(window.SUPABASE_URL,window.SUPABASE_ANON_KEY):null;
 $('#nav').innerHTML='';
 $('#app').innerHTML='<div id="form"></div><div id="list"></div>';
 if(!sb){
   $('#nt').textContent='Supabase is not configured yet. Edit supabase-config.js with your project URL and anon key.';
   $('#app').innerHTML='<div class="card"><h2>Connect your Supabase project</h2><p>Open <code>supabase-config.js</code> and replace the two placeholder values. Then run <code>supabase-schema.sql</code> in the Supabase SQL Editor and deploy the folder again.</p></div>';
   return;
 }
 $('#nt').textContent='';
 let session=null;
 try{const {data,error}=await sb.auth.getSession();if(error)throw error;session=data.session}catch(e){toast('Could not check sign-in: '+e.message)}
 if(!session){
   authUser=null;profile=null;role='';mgr=false;loginPage();return;
 }
 try{
   authUser=session.user;profile=await getProfile(authUser);role=profile.role==='manager'?'mgr':profile.role==='supervisor'?'supervisor':'team';
 }catch(e){
   await sb.auth.signOut();authUser=null;profile=null;role='';mgr=false;loginPage();toast(e.message);return;
 }
 mgr=role==='mgr';supervisor=role==='supervisor';workMgr=mgr||supervisor;myName=profile.full_name||authUser.email||'User';db=supabaseDb();
 updateNotificationButton();
 $('#lo').style.display='';$('#xl').style.display=mgr?'':'none';buildNav();
 $('#who').textContent=mgr?'Manager view: full team administration and reporting.':supervisor?'Supervisor view: separate supervisor workspace with manager-level Work Info access.':'';
 if(!subd){
   C.filter(c=>mgr||c!=='approvals').forEach(c=>db.collection(c).onSnapshot(s=>{
     processBrowserNotificationChanges(c,s.docs.map(d=>({id:d.id,...d.data()})));
     if(c==='employees')form();
     list();
   }));
   subd=true;
 }
 if(workMgr){try{await refreshWorkInfo()}catch(e){workUpdates=[]}}
 const h=location.hash.slice(1);const supervisorTabs=['dashboard','leave','shift','cal','work','chat'];go(TABS[h]&&(mgr||(supervisor&&supervisorTabs.includes(h))||(!supervisor&&!['dashboard','admin','att','reports','team','dailyAlert'].includes(h)))?h:(mgr||supervisor?'dashboard':'leave'));
}
window.init = init;


