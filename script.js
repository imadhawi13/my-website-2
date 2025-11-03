/*  === ROWD portal script (clean, error-free) ===
    Features:
     - Admin code (default 2513) editable
     - Add employee with password, create unique code + link
     - Employee opens link -> sees name -> clicks -> enters password -> views own schedule/events & can submit report
     - Admin: tabs for Employees, Schedule/Event editor, Reports, Settings, Custom windows
     - Data persisted in localStorage
     - Star canvas at background (simple, performant)
*/

// ----------------- Utilities -----------------
const $ = sel => document.querySelector(sel);
const uid = () => 'u' + Math.random().toString(36).slice(2,9);

// ----------------- Data model (load/save) -----------------
let STORE = {
  adminCode: localStorage.getItem('rowd_adminCode') || '2513',
  employees: JSON.parse(localStorage.getItem('rowd_employees') || '[]'),
  windows: JSON.parse(localStorage.getItem('rowd_windows') || '[]'), // custom admin windows
  reports: JSON.parse(localStorage.getItem('rowd_reports') || '[]')
};

function saveStore(){ 
  localStorage.setItem('rowd_adminCode', STORE.adminCode);
  localStorage.setItem('rowd_employees', JSON.stringify(STORE.employees));
  localStorage.setItem('rowd_windows', JSON.stringify(STORE.windows));
  localStorage.setItem('rowd_reports', JSON.stringify(STORE.reports));
}

// ----------------- Star background (simple) -----------------
(function initStars(){
  const canvas = document.getElementById('bgStars');
  if(!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  canvas.style.width = window.innerWidth + 'px';
  canvas.style.height = window.innerHeight + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr,dpr);
  const stars = Array.from({length:120}).map(()=>({
    x: Math.random()*window.innerWidth,
    y: Math.random()*window.innerHeight,
    r: Math.random()*1.2 + 0.2,
    speed: 0.1 + Math.random()*0.6
  }));
  function tick(){
    ctx.clearRect(0,0,window.innerWidth,window.innerHeight);
    for(const s of stars){
      ctx.beginPath();
      ctx.fillStyle = `rgba(255,255,255,${0.15 + Math.random()*0.55})`;
      ctx.arc(s.x, s.y, s.r, 0, Math.PI*2);
      ctx.fill();
      s.y -= s.speed;
      if(s.y < -10) s.y = window.innerHeight + 10;
    }
    requestAnimationFrame(tick);
  }
  tick();
})();

// ----------------- Elements -----------------
const entryScreen = $('#entryScreen');
const entryName = $('#entryName');
const entryCode = $('#entryCode');
const entryBtn = $('#entryBtn');
const entryMsg = $('#entryMsg');
const linkEmployeeBox = $('#linkEmployeeBox');
const employeePreview = $('#employeePreview');
const employeeOpenBtn = $('#employeeOpenBtn');
const goBackBtn = $('#goBackBtn');

const adminPanel = $('#adminPanel');
const adminTabs = $('#adminTabs');
const adminContent = $('#adminContent');
const logoutAdmin = $('#logoutAdmin');

const employeePanel = $('#employeePanel');
const empHeading = $('#empHeading');
const empNameTitle = $('#empNameTitle');
const empScheduleBox = $('#empSchedule');
const empEventsBox = $('#empEvents');
const empSubmitReport = $('#empSubmitReport');
const empReportText = $('#empReportText');
const empReportStatus = $('#empReportStatus');
const empLogout = $('#empLogout');

const modal = $('#modal');
const modalCard = $('#modalCard');

// ----------------- Entry flow & URL-handling -----------------
function getUrlParams(){
  try{ return new URLSearchParams(window.location.search); }catch(e){ return new URLSearchParams(''); }
}
function showEntry(){
  entryScreen.classList.remove('hidden');
  adminPanel.classList.add('hidden');
  employeePanel.classList.add('hidden');
  linkEmployeeBox.classList.add('hidden');
}
function showAdmin(){
  entryScreen.classList.add('hidden');
  adminPanel.classList.remove('hidden');
  employeePanel.classList.add('hidden');
  renderAdminTabs();
  openAdminTab('employees');
}
function showEmployeePanel(emp){
  entryScreen.classList.add('hidden');
  adminPanel.classList.add('hidden');
  employeePanel.classList.remove('hidden');
  empHeading.textContent = `Employee: ${emp.name}`;
  empNameTitle.textContent = emp.name;
  renderEmployeeData(emp);
}

// Entry button behavior: admin or employee quick-check
entryBtn && entryBtn.addEventListener('click', ()=> {
  const name = (entryName.value||'').trim();
  const code = (entryCode.value||'').trim();
  entryMsg.textContent = '';
  if(!name || !code){ entryMsg.textContent = 'Enter both name and code.'; return; }
  // Admin quick-login if code matches admin
  if(code === STORE.adminCode){
    showAdmin();
    return;
  }
  // Employee quick-check: if code matches an employee show their preview & open password modal
  const emp = STORE.employees.find(e=> e.code === code && e.name === name);
  if(emp){
    // show preview box (name + "Open")
    employeePreview.innerHTML = `<strong>${emp.name}</strong><div class="muted small">Email: ${emp.email || '—'}</div>`;
    linkEmployeeBox.classList.remove('hidden');
    // Hook open button -> prompt password
    employeeOpenBtn.onclick = ()=> promptEmployeePassword(emp);
    goBackBtn.onclick = ()=> linkEmployeeBox.classList.add('hidden');
    return;
  }
  entryMsg.textContent = 'Invalid code or name. Admins enter admin code.';
});

// If URL has ?code=XYZ it should show the employee preview directly (single-click experience)
(function handleUrl(){
  const params = getUrlParams();
  const code = params.get('code');
  const name = params.get('name');
  if(code){
    // find employee by code (name optional)
    const emp = STORE.employees.find(e => e.code === code && (!name || e.name === name));
    if(emp){
      // show the entry screen but reveal employee preview
      entryName.value = emp.name;
      entryCode.value = emp.code;
      employeePreview.innerHTML = `<strong>${emp.name}</strong><div class="muted small">Email: ${emp.email || '—'}</div>`;
      linkEmployeeBox.classList.remove('hidden');
      employeeOpenBtn.onclick = ()=> promptEmployeePassword(emp);
      goBackBtn.onclick = ()=> linkEmployeeBox.classList.add('hidden');
    }
  }
})();

// ----------------- Employee password prompt + auth -----------------
function promptEmployeePassword(emp){
  // show modal to ask password (modal simple)
  openModal(`<h3>Welcome ${escapeHtml(emp.name)}</h3>
    <p class="muted small">Enter the password provided by admin.</p>
    <input id="pwPrompt" placeholder="Password" />
    <div class="row" style="margin-top:10px;"><button id="pwOk" class="btn">Enter</button><button id="pwCancel" class="btn ghost">Cancel</button></div>`);
  $('#pwCancel').onclick = closeModal;
  $('#pwOk').onclick = ()=>{
    const v = $('#pwPrompt').value || '';
    if(v === emp.password){
      closeModal();
      linkEmployeeBox.classList.add('hidden');
      showEmployeePanel(emp);
    } else {
      $('#pwPrompt').value = '';
      alert('Wrong password.');
    }
  };
}

// ----------------- Admin UI: tabs, employees, events, schedule, settings -----------------
function renderAdminTabs(){
  adminTabs.innerHTML = '';
  const tabs = [
    {id:'employees', title:'Employees'},
    {id:'events', title:'Events'},
    {id:'schedule', title:'Schedule'},
    {id:'reports', title:'Reports'},
    {id:'settings', title:'Settings'},
    {id:'custom', title:'Custom Windows'}
  ];
  for(const t of tabs){
    const b = document.createElement('div'); b.className='tab'; b.textContent=t.title; b.dataset.id=t.id;
    b.onclick = ()=>{ document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active')); b.classList.add('active'); openAdminTab(t.id) };
    adminTabs.appendChild(b);
  }
  // set first tab active
  const first = adminTabs.querySelector('.tab');
  if(first) first.classList.add('active');
}

function openAdminTab(id){
  adminContent.innerHTML = '';
  if(id === 'employees') renderAdminEmployees();
  else if(id === 'events') renderAdminEvents();
  else if(id === 'schedule') renderAdminSchedule();
  else if(id === 'reports') renderAdminReports();
  else if(id === 'settings') renderAdminSettings();
  else if(id === 'custom') renderAdminCustom();
}

// --- Employees tab ---
function renderAdminEmployees(){
  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div class="section-block">
      <h3>Add Employee</h3>
      <input id="newEmpName" placeholder="Full name" />
      <input id="newEmpEmail" placeholder="Email (optional)" />
      <input id="newEmpPassword" placeholder="Password (create for them)" />
      <div class="row" style="margin-top:8px"><button id="createEmp" class="btn">Create & Generate link</button></div>
      <p class="muted small">After creation, copy the link & send it to the employee. They must use their password to login.</p>
    </div>
    <div class="section-block">
      <h3>Employees</h3>
      <div id="adminEmpList"></div>
    </div>`;
  adminContent.appendChild(wrap);

  $('#createEmp').onclick = ()=>{
    const name = $('#newEmpName').value.trim();
    const email = $('#newEmpEmail').value.trim();
    const password = $('#newEmpPassword').value;
    if(!name || !password){ alert('Name and password required'); return; }
    const code = generateUniqueCode();
    const link = `${window.location.origin}${window.location.pathname}?code=${code}&name=${encodeURIComponent(name)}`;
    const emp = {id:uid(), name, email, code, password, schedule:[], events:[], created:Date.now(), reports:[]};
    STORE.employees.push(emp); saveStore();
    $('#newEmpName').value=''; $('#newEmpEmail').value=''; $('#newEmpPassword').value='';
    renderAdminEmployeeList();
    // show link dialog
    openModal(`<h3>Employee created</h3><p>Code: <strong>${code}</strong></p><p>Link (copy & send):</p>
      <input id="generatedLink" value="${link}" />
      <div class="row" style="margin-top:8px"><button id="copyLink" class="btn">Copy link</button><button id="closeGen" class="btn ghost">Close</button></div>`);
    $('#copyLink').onclick = ()=>{
      try{ navigator.clipboard.writeText(link); alert('Link copied'); }catch(e){ alert('Copy manually: ' + link) }
    };
    $('#closeGen').onclick = closeModal;
  };

  renderAdminEmployeeList();
}
function renderAdminEmployeeList(){
  const listBox = $('#adminEmpList');
  if(!listBox) return;
  listBox.innerHTML = '';
  if(STORE.employees.length === 0) listBox.innerHTML = '<div class="muted">No employees yet</div>';
  for(const emp of STORE.employees){
    const el = document.createElement('div');
    el.className = 'section-block';
    el.innerHTML = `<strong>${escapeHtml(emp.name)}</strong> <div class="muted small">${escapeHtml(emp.email||'')}</div>
      <div class="row" style="margin-top:8px">
        <button class="btn" data-id="${emp.id}" data-action="edit">Edit</button>
        <button class="btn ghost" data-id="${emp.id}" data-action="link">Link</button>
        <button class="btn ghost" data-id="${emp.id}" data-action="remove">Delete</button>
      </div>`;
    listBox.appendChild(el);
    el.querySelector('[data-action="edit"]').onclick = ()=> openEditEmployee(emp.id);
    el.querySelector('[data-action="link"]').onclick = ()=> {
      const link = `${window.location.origin}${window.location.pathname}?code=${emp.code}&name=${encodeURIComponent(emp.name)}`;
      openModal(`<h3>Employee link</h3><input id="lnkVal" value="${link}" /><div class="row" style="margin-top:8px"><button id="cp" class="btn">Copy</button><button id="cl" class="btn ghost">Close</button></div>`);
      $('#cp').onclick = ()=>{ navigator.clipboard.writeText(link).then(()=>alert('copied')) };
      $('#cl').onclick = closeModal;
    };
    el.querySelector('[data-action="remove"]').onclick = ()=>{
      if(!confirm('Delete employee?')) return;
      STORE.employees = STORE.employees.filter(x => x.id !== emp.id); saveStore(); renderAdminEmployeeList();
    };
  }
}
function openEditEmployee(empId){
  const emp = STORE.employees.find(e=>e.id===empId);
  if(!emp) return;
  openModal(`<h3>Edit ${escapeHtml(emp.name)}</h3>
    <input id="editName" value="${escapeHtml(emp.name)}" />
    <input id="editEmail" value="${escapeHtml(emp.email||'')}" />
    <input id="editPass" placeholder="New password (leave blank to keep)" />
    <div class="row" style="margin-top:8px"><button id="saveEmp" class="btn">Save</button><button id="cancelEmp" class="btn ghost">Cancel</button></div>`);
  $('#cancelEmp').onclick = closeModal;
  $('#saveEmp').onclick = ()=>{
    const newName = $('#editName').value.trim();
    const newEmail = $('#editEmail').value.trim();
    const newPass = $('#editPass').value;
    if(!newName){ alert('Name required'); return; }
    emp.name = newName; emp.email = newEmail || '';
    if(newPass) emp.password = newPass;
    saveStore(); closeModal(); renderAdminEmployeeList();
  };
}

// --- Events editor (global events that can be assigned to employees) ---
function renderAdminEvents(){
  adminContent.innerHTML = `<div class="section-block"><h3>Global Events (assignable)</h3>
    <input id="newEventTitle" placeholder="Event title" />
    <input id="newEventDate" placeholder="Date / time (text)" />
    <div class="row" style="margin-top:10px"><button id="createEventBtn" class="btn">Create Event</button></div>
    <div id="globalEventsList"></div></div>`;
  $('#createEventBtn').onclick = ()=>{
    const t = $('#newEventTitle').value.trim(); const d = $('#newEventDate').value.trim();
    if(!t){ alert('Title required'); return; }
    const ev = {id:uid(), title:t, date:d};
    STORE.windows = STORE.windows || []; // reuse windows as placeholder for global events if needed
    STORE.windows.push({type:'globalEvent', ev});
    saveStore(); renderAdminEvents();
  };
  // list events
  const list = $('#globalEventsList'); list.innerHTML = '';
  (STORE.windows||[]).filter(w=>w.type==='globalEvent').forEach(w=>{
    const el = document.createElement('div'); el.className='section-block';
    el.innerHTML = `<strong>${escapeHtml(w.ev.title)}</strong> <div class="muted small">${escapeHtml(w.ev.date)}</div>
      <div class="row" style="margin-top:8px"><button class="btn" data-id="${w.ev.id}">Assign</button><button class="btn ghost" data-id="${w.ev.id}">Remove</button></div>`;
    list.appendChild(el);
    el.querySelector('.btn').onclick = ()=> openAssignEventToEmployee(w.ev.id);
    el.querySelectorAll('.btn.ghost')[0].onclick = ()=> {
      STORE.windows = STORE.windows.filter(x=> !(x.type==='globalEvent' && x.ev.id===w.ev.id));
      saveStore(); renderAdminEvents();
    };
  });
}
function openAssignEventToEmployee(eventId){
  // show list of employees to assign
  const opts = STORE.employees.map(e=>`<div><button class="btn" data-id="${e.id}">${escapeHtml(e.name)}</button></div>`).join('');
  openModal(`<h3>Assign event</h3><div>${opts}</div><div class="row" style="margin-top:8px"><button id="closeAssign" class="btn ghost">Cancel</button></div>`);
  $('#closeAssign').onclick = closeModal;
  modalCard.querySelectorAll('.btn').forEach(b=>{
    const id = b.dataset.id;
    if(!id) return;
    b.onclick = ()=>{
      const emp = STORE.employees.find(x=>x.id===id); if(!emp) return;
      const we = STORE.windows.find(x=> x.type==='globalEvent' && x.ev.id===eventId);
      if(!we) return alert('Event not found');
      emp.events = emp.events || []; emp.events.push(`${we.ev.title} — ${we.ev.date}`);
      saveStore(); closeModal(); alert('Assigned');
    };
  });
}

// --- Schedule editor (per employee) ---
function renderAdminSchedule(){
  adminContent.innerHTML = `<div class="section-block"><h3>Set employee schedule</h3>
    <div id="scheduleSelector"></div>
    <div id="scheduleEditor"></div>
  </div>`;
  const sel = $('#scheduleSelector');
  sel.innerHTML = STORE.employees.map(e=>`<button class="btn" data-id="${e.id}">${escapeHtml(e.name)}</button>`).join(' ');
  sel.querySelectorAll('button').forEach(b=>{
    b.onclick = ()=> {
      const emp = STORE.employees.find(x=>x.id===b.dataset.id);
      showScheduleEditor(emp);
    };
  });
}
function showScheduleEditor(emp){
  if(!emp) return;
  $('#scheduleEditor').innerHTML = `<h4>Schedule for ${escapeHtml(emp.name)}</h4>
    <input id="schText" placeholder="e.g. Mon-Fri 9:00-17:00 or custom text" />
    <div class="row" style="margin-top:8px"><button id="saveSch" class="btn">Save</button><button id="delSch" class="btn ghost">Clear</button></div>
    <div id="schList" style="margin-top:12px"></div>`;
  $('#saveSch').onclick = ()=>{
    const txt = $('#schText').value.trim(); if(!txt) return alert('Enter schedule text');
    emp.schedule = emp.schedule || []; emp.schedule.push(txt); saveStore(); showScheduleEditor(emp);
  };
  $('#delSch').onclick = ()=>{ emp.schedule = []; saveStore(); showScheduleEditor(emp) };
  const list = $('#schList'); list.innerHTML = '';
  (emp.schedule||[]).forEach(s => { const p = document.createElement('div'); p.className='muted small'; p.textContent = s; list.appendChild(p); });
}

// --- Reports view ---
function renderAdminReports(){
  adminContent.innerHTML = '<div class="section-block"><h3>Reports</h3><div id="reportsList"></div></div>';
  const out = $('#reportsList'); out.innerHTML = '';
  STORE.reports.forEach(r=>{
    const el = document.createElement('div'); el.className='section-block';
    el.innerHTML = `<strong>${escapeHtml(r.name)}</strong><div class="muted small">${new Date(r.when).toLocaleString()}</div><p>${escapeHtml(r.text)}</p>
      <div class="row"><button class="btn ghost" data-id="${r.id}">Delete</button></div>`;
    out.appendChild(el);
    el.querySelector('button').onclick = ()=> {
      STORE.reports = STORE.reports.filter(rr => rr.id !== r.id); saveStore(); renderAdminReports();
    };
  });
}

// --- Settings -->
function renderAdminSettings(){
  adminContent.innerHTML = `<div class="section-block"><h3>Settings</h3>
    <label class="muted small">Admin Code (current: <strong>${escapeHtml(STORE.adminCode)}</strong>)</label>
    <input id="newAdminCode" placeholder="New admin code" />
    <div class="row" style="margin-top:8px"><button id="saveAdminCode" class="btn">Save</button></div>
    <hr />
    <h4>Custom windows (add/remove)</h4>
    <input id="newWindowTitle" placeholder="Window title" />
    <div class="row" style="margin-top:8px"><button id="addWindowBtn" class="btn">Add Window</button></div>
    <div id="winList" style="margin-top:12px"></div>
  </div>`;
  $('#saveAdminCode').onclick = ()=>{
    const v = $('#newAdminCode').value.trim(); if(!v){ alert('Enter code'); return; }
    STORE.adminCode = v; saveStore(); alert('Admin code updated');
    renderAdminSettings();
  };
  $('#addWindowBtn').onclick = ()=>{
    const t = $('#newWindowTitle').value.trim(); if(!t) return alert('Title required');
    STORE.windows.push({id:uid(), type:'custom', title:t});
    saveStore(); renderAdminSettings();
  };
  const list = $('#winList'); list.innerHTML = '';
  (STORE.windows||[]).filter(w=>w.type==='custom').forEach(w=>{
    const d = document.createElement('div'); d.className='section-block';
    d.innerHTML = `<strong>${escapeHtml(w.title)}</strong><div class="row" style="margin-top:8px"><button class="btn" data-id="${w.id}">Edit</button><button class="btn ghost" data-id="${w.id}">Delete</button></div>`;
    list.appendChild(d);
    d.querySelector('.btn').onclick = ()=> openEditWindow(w.id);
    d.querySelector('.btn.ghost').onclick = ()=> { STORE.windows = STORE.windows.filter(x=>x.id!==w.id); saveStore(); renderAdminSettings(); };
  });
}
function openEditWindow(id){
  const w = STORE.windows.find(x=>x.id===id); if(!w) return;
  openModal(`<h3>Edit Window</h3><input id="winTitle" value="${escapeHtml(w.title)}" /><div class="row" style="margin-top:8px"><button id="saveWin" class="btn">Save</button><button id="cancelWin" class="btn ghost">Cancel</button></div>`);
  $('#cancelWin').onclick = closeModal;
  $('#saveWin').onclick = ()=>{ w.title = $('#winTitle').value.trim()||w.title; saveStore(); closeModal(); renderAdminSettings(); };
}

// show "custom windows" list (and open them)
function renderAdminCustom(){
  adminContent.innerHTML = '<div class="section-block"><h3>Custom Windows</h3><div id="customList"></div></div>';
  const list = $('#customList'); list.innerHTML = '';
  (STORE.windows||[]).filter(w=>w.type==='custom').forEach(w=>{
    const el = document.createElement('div'); el.className='section-block';
    el.innerHTML = `<strong>${escapeHtml(w.title)}</strong><div class="row" style="margin-top:8px"><button class="btn" data-id="${w.id}">Open</button></div>`;
    list.appendChild(el);
    el.querySelector('button').onclick = ()=> openModal(`<h3>${escapeHtml(w.title)}</h3><p class="muted small">Custom content window — admin can extend this later.</p><div class="row" style="margin-top:8px"><button id="cwClose" class="btn ghost">Close</button></div>`);
    $('#cwClose') && ($('#cwClose').onclick = closeModal);
  });
}

// ----------------- Employee panel rendering -----------------
function renderEmployeeData(emp){
  empScheduleBox.innerHTML = '<h4>Schedule</h4>';
  if((emp.schedule||[]).length === 0) empScheduleBox.innerHTML += '<div class="muted small">No schedule</div>';
  else emp.schedule.forEach(s=>{ const p=document.createElement('div'); p.textContent = s; empScheduleBox.appendChild(p); });

  empEventsBox.innerHTML = '<h4>Events</h4>';
  if((emp.events||[]).length === 0) empEventsBox.innerHTML += '<div class="muted small">No events</div>';
  else emp.events.forEach(e=>{ const p=document.createElement('div'); p.textContent = e; empEventsBox.appendChild(p); });
}

// ----------------- Reports from employee -----------------
empSubmitReport && empSubmitReport.addEventListener('click', ()=>{
  const text = (empReportText.value || '').trim();
  if(!text) return alert('Enter report text');
  const currentName = empNameTitle.textContent || '';
  const emp = STORE.employees.find(e=> e.name === currentName);
  if(!emp){ alert('Employee not recognized'); return; }
  const r = {id: uid(), name: emp.name, idEmp: emp.id, text, when: Date.now()};
  STORE.reports.push(r); saveStore();
  empReportText.value = ''; empReportStatus.textContent = 'Report sent';
  setTimeout(()=> empReportStatus.textContent = '', 2500);
});

// ----------------- small helpers -----------------
function generateUniqueCode(){
  let code;
  do { code = Math.floor(1000 + Math.random()*9000).toString(); }
  while(STORE.employees.some(e=>e.code===code));
  return code;
}
function openModal(html){
  modal.classList.remove('hidden'); modalCard.innerHTML = html;
}
function closeModal(){ modal.classList.add('hidden'); modalCard.innerHTML = ''; }
modal && modal.addEventListener('click', (e)=>{ if(e.target === modal) closeModal(); });

// ----------------- escape for safety display -----------------
function escapeHtml(s){ return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;"}[c])); }

// ----------------- logout handlers -----------------
logoutAdmin && logoutAdmin.addEventListener('click', ()=>{
  showEntry();
});
empLogout && empLogout.addEventListener('click', ()=> showEntry());

// ----------------- Admin quick tab opening (on load) -----------------
function initAdminFirst(){
  renderAdminTabs();
  // mark first tab active
  const t0 = adminTabs.querySelector('.tab'); if(t0) t0.classList.add('active');
  openAdminTab('employees');
}

// ----------------- Auto-login via URL for employees
window.addEventListener('DOMContentLoaded', ()=>{
  // if URL has code param show preview
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  const name = params.get('name');
  if(code){
    const emp = STORE.employees.find(e => e.code === code && (!name || e.name === name));
    if(emp){
      // show entry + preview
      entryName.value = emp.name; entryCode.value = emp.code;
      employeePreview.innerHTML = `<strong>${escapeHtml(emp.name)}</strong><div class="muted small">${escapeHtml(emp.email||'')}</div>`;
      linkEmployeeBox.classList.remove('hidden');
      employeeOpenBtn.onclick = ()=> promptEmployeePassword(emp);
      goBackBtn.onclick = ()=> linkEmployeeBox.classList.add('hidden');
      return;
    }
  }
  // else show entry screen
  showEntry();
});

// Expose some functions to console for debugging (safe)
window.ROWD = { STORE, saveStore, renderAdminTabs, openAdminTab };

// done — if admin logs in we initialize admin UI
(function(){
  // attach admin quick button behavior on entry screen
  $('#openAdminBtn') && $('#openAdminBtn').addEventListener('click', ()=>{
    const code = (entryCode.value||'').trim();
    if(code === STORE.adminCode) showAdmin();
    else entryMsg.textContent = 'Admin code incorrect';
  });
  // attach the single Enter button to call same flow
  $('#entryBtn') && $('#entryBtn').addEventListener('click', ()=> entryBtn && entryBtn.click());
  // when admin panel shows, init tabs
  // ensure modal click handlers present
})();
