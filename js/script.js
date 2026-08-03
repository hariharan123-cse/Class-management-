/* js/script.js - application behavior */
const STORAGE_KEY = 'class-management:v1:students';
let students = load();

// DOM refs
const form = document.getElementById('student-form');
const q = document.getElementById('query');
const list = document.getElementById('list');
const stats = document.getElementById('stats');
const importFile = document.getElementById('import-file');
const exportBtn = document.getElementById('export-csv');

function load(){try{const raw = localStorage.getItem(STORAGE_KEY);return raw?JSON.parse(raw):[]}catch(e){console.error('load',e);return[]}}
function save(){localStorage.setItem(STORAGE_KEY,JSON.stringify(students))}

function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8)}

function validateStudent(s){if(!s.n||!s.r) return 'Name and Reg No are required';
 if(s.e && !/^\S+@\S+\.\S+$/.test(s.e)) return 'Email looks invalid';
 if(s.f<0) return 'Fee must be zero or positive';
 // duplicate reg check
 const dup = students.find(x=>x.r===s.r && x.id!==s.id);
 if(dup) return 'Registration number already exists';
 return ''}

function resetForm(){form.reset();document.getElementById('fee').value = 0}

form.addEventListener('submit',e=>{e.preventDefault();const data = new FormData(form);
 const s = {id:uid(), n:data.get('name').trim(), r:data.get('reg').trim(), d:data.get('dob')||'', dep:data.get('department')||'', e:data.get('email')||'', p:data.get('phone')||'', f:Math.max(0,Number(data.get('fee')||0)), s:data.get('status')||'Paid', pr:0, ab:0};
 const err = validateStudent(s); if(err){alert(err);return}
 students.push(s); save(); resetForm(); render();
});

q.addEventListener('input',render);

function attendancePercent(s){const t=s.pr+s.ab; return t?Math.round(s.pr*100/t):0}

function render(){const term = q.value.trim().toLowerCase();
 let html = '';
 let pending=0, totalPresent=0;
 students.forEach((s,idx)=>{
   if(!(s.n+s.r).toLowerCase().includes(term)) return;
   if(s.s==='Pending') pending++;
   totalPresent+=s.pr;
   const pc = attendancePercent(s);
   html += `<article class="card" data-id="${s.id}">
     <div class="meta">
       <b>${escapeHtml(s.n)}</b> <small>(${escapeHtml(s.r)})</small>
       <div><small>DOB: ${escapeHtml(s.d)} • ${escapeHtml(s.dep)}</small></div>
       <div><small>${escapeHtml(s.e)} • ${escapeHtml(s.p)}</small></div>
       <div><small>Fee: ₹${s.f} • ${escapeHtml(s.s)}</small></div>
       <div>Attendance: ${pc}%
         <div class="bar" aria-hidden="true"><div class="fill" style="width:${pc}%"></div></div>
       </div>
     </div>
     <div class="actions">
       <button data-action="present">Present</button>
       <button data-action="absent">Absent</button>
       <button data-action="delete">Delete</button>
     </div>
   </article>`;
 });
 list.innerHTML = html || '<p>No students</p>';
 stats.textContent = `Total Students: ${students.length} | Pending Fees: ${pending} | Total Presents: ${totalPresent}`;
}

// event delegation for buttons
list.addEventListener('click',e=>{
 const btn = e.target.closest('button'); if(!btn) return;
 const card = e.target.closest('.card'); if(!card) return;
 const id = card.dataset.id; const idx = students.findIndex(x=>x.id===id); if(idx<0) return;
 const action = btn.dataset.action;
 if(action==='present'){students[idx].pr++; save(); render();}
 if(action==='absent'){students[idx].ab++; save(); render();}
 if(action==='delete'){if(confirm('Delete this student?')){students.splice(idx,1);save();render();}}
});

// CSV Export
exportBtn.addEventListener('click',()=>{
 if(students.length===0){alert('No students to export');return}
 const header = ['id','name','reg','dob','department','email','phone','fee','status','present','absent'];
 const rows = students.map(s=>[s.id, s.n, s.r, s.d, s.dep, s.e, s.p, s.f, s.s, s.pr, s.ab]);
 const csv = [header.join(','), ...rows.map(r=>r.map(escapeCsv).join(','))].join('\n');
 const blob = new Blob([csv],{type:'text/csv'});
 const url = URL.createObjectURL(blob);
 const a = document.createElement('a'); a.href=url; a.download='students.csv'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
});

// CSV Import
importFile.addEventListener('change',e=>{
 const f = e.target.files[0]; if(!f) return; const reader = new FileReader();
 reader.onload = ev=>{
   try{
     const text = ev.target.result; const parsed = parseCsv(text);
     // expect header line
     const headers = parsed[0].map(h=>h.trim().toLowerCase());
     const hasId = headers.includes('id');
     const map = parsed.slice(1).map(cols=>{
       const obj = {};
       headers.forEach((h,i)=>obj[h]=cols[i]||'');
       return obj;
     });
     // convert to internal shape
     let added = 0, updated = 0;
     map.forEach(r=>{
       const s = {id: r.id||uid(), n:(r.name||r.n||'').trim(), r:(r.reg||r.r||'').trim(), d:r.dob||r.d||'', dep:r.department||r.dep||'', e:r.email||r.e||'', p:r.phone||r.p||'', f: Number(r.fee||r.f||0), s: r.status||r.s||'Paid', pr:Number(r.present||r.pr||0), ab:Number(r.absent||r.ab||0)};
       const err = validateStudent(s); if(err){console.warn('skipping',s,err);return}
       const existing = students.find(x=>x.r===s.r);
       if(existing){ // update
         Object.assign(existing, s); updated++;
       } else {students.push(s); added++}
     });
     save(); render(); alert(`Import complete — added ${added}, updated ${updated}`);
   }catch(err){console.error(err);alert('Failed to import CSV')}
 };
 reader.readAsText(f,'utf-8');
});

// small CSV helpers
function escapeCsv(val){if(val===null||val===undefined) return '';
 const s = String(val).replace(/"/g,'""'); if(s.search(/[",\n]/)>=0) return '"'+s+'"'; return s}
function parseCsv(text){// naive CSV parser for common cases
 const lines = text.replace(/\r\n/g,'\n').split(/\n/).filter(l=>l.length>0);
 return lines.map(line=>{
   const cols = []; let cur=''; let inQuote=false; for(let i=0;i<line.length;i++){const ch=line[i]; if(inQuote){if(ch==='"'){if(line[i+1]==='"'){cur+='"';i++;} else {inQuote=false}} else {cur+=ch}} else {if(ch==='"'){inQuote=true} else if(ch===','){cols.push(cur);cur=''} else{cur+=ch}}} cols.push(cur); return cols.map(c=>c.trim());
 });
}

// escape for innerHTML
function escapeHtml(s){if(!s) return ''; return String(s).replace(/[&<>\"]+/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' })[c]||c)}

// initial render
render();

// expose for debugging
window.__STUDENTS = students;
