(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var WAIT='รอส่ง',HERE='ถึงหน้างาน',DONE='ติดตั้งเสร็จ',ISSUE='มีปัญหา';
var CLS={}; CLS[WAIT]='';CLS[HERE]='ui-b-here';CLS[DONE]='ui-b-done';CLS[ISSUE]='ui-b-issue';
var TYPES=['AIO','Printer ขาว-ดำ','Printer สี','Scanner'];
var TITLES={dash:'ภาพรวม',plan:'แผนรายวัน',sites:'สำนักงาน',check:'เช็กลิสต์สำหรับช่าง',site:'รายละเอียดสำนักงาน'};
var S={sites:[],devices:[],checklists:{},today:''},view='dash',from='sites',cur='',filter={q:'',prov:'',team:''};
var pass='',who='';

function store(k,v){try{if(v===undefined)return localStorage.getItem(k)||'';localStorage.setItem(k,v)}catch(e){return ''}}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';'})}
function icon(n){return '<svg class="ui-i" aria-hidden="true"><use href="#i-'+n+'"/></svg>'}
function thDate(d,long){
  if(!d)return '-';
  var p=d.split('-').map(Number),x=new Date(p[0],p[1]-1,p[2]);
  if(isNaN(x))return esc(d);
  var o={day:'numeric',month:long?'long':'short'};
  if(long)o.weekday='long';
  return x.toLocaleDateString('th-TH',o)+' '+(p[0]+543);
}
function toast(msg,bad){
  var el=document.createElement('div');el.className='ui-toast'+(bad?' ui-bad':'');
  el.innerHTML=icon(bad?'alert':'check')+'<span>'+esc(msg)+'</span><button type="button">ปิด</button>';
  el.querySelector('button').onclick=function(){el.remove()};
  // dialog อยู่บน top layer จึงต้องย้าย toast เข้าไปด้วย
  ($('dlg').open?$('dlg'):document.body).appendChild($('toasts'));
  if(!bad)[].forEach.call($('toasts').querySelectorAll('.ui-toast:not(.ui-bad)'),function(x){x.remove()});
  $('toasts').appendChild(el);
  if(!bad)setTimeout(function(){el.remove()},4000);
}
/* ส่งแบบ text/plain เพื่อไม่ให้เบราว์เซอร์ยิง preflight ซึ่ง Apps Script ไม่รองรับ */
function call(action,data){
  var url=(window.APP_CONFIG||{}).API_URL||'';
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url))return Promise.reject(new Error('ยังไม่ได้ตั้งค่า API_URL ใน config.js'));
  var ac=new AbortController(),t=setTimeout(function(){ac.abort()},45000);
  return fetch(url,{method:'POST',body:JSON.stringify({pass:pass,who:who,action:action,data:data||null}),signal:ac.signal,redirect:'follow'})
    .then(function(r){if(!r.ok)throw 0;return r.json()})
    .catch(function(){throw new Error('เชื่อมต่อไม่สำเร็จ'+(action==='load'?' ตรวจอินเทอร์เน็ตแล้วลองใหม่':' รายการอาจบันทึกแล้ว กดโหลดข้อมูลล่าสุดก่อนลองอีกครั้ง'))})
    .then(function(r){if(r&&r.ok)return r.data;var e=new Error(r&&r.error||'ไม่ได้รับคำตอบจากระบบ');e.auth=r&&r.auth;throw e})
    .finally(function(){clearTimeout(t)});
}
function merge(r){
  ['sites','devices'].forEach(function(k){(r[k]||[]).forEach(function(n){
    S[k]=S[k].map(function(o){return o.id===n.id?n:o});
  })});
}
/* บันทึก: ปิดปุ่มระหว่างรอ และไม่ล้างฟอร์มถ้าไม่สำเร็จ */
function save(btn,action,data,msg,after){
  var old=btn.innerHTML;btn.disabled=true;btn.innerHTML='<span class="ui-spin" aria-hidden="true"></span>กำลังบันทึก';
  return call(action,data).then(function(r){merge(r);if(after)after();render();toast(msg)})
    .catch(function(e){if(e.auth){$('dlg').close();showLogin(e.message)}else toast(e.message,true)})
    .then(function(){btn.disabled=false;btn.innerHTML=old});
}

/* ---------- คำนวณ ---------- */
function devs(id){return S.devices.filter(function(d){return d.site===id})}
function count(list){var c={n:list.length,done:0,here:0,issue:0};
  list.forEach(function(d){if(d.status===DONE)c.done++;else if(d.status===HERE)c.here++;else if(d.status===ISSUE)c.issue++});return c}
function siteById(id){return S.sites.filter(function(s){return s.id===id})[0]}
function late(s){return !s.dlv&&s.date&&s.date<S.today}
function siteBadge(s,c){
  if(s.dlv)return '<span class="ui-badge ui-b-done">ส่งมอบแล้ว</span>';
  if(c.issue)return '<span class="ui-badge ui-b-issue">มีปัญหา '+c.issue+'</span>';
  if(late(s))return '<span class="ui-badge ui-b-late">เลยแผน</span>';
  if(c.done===c.n)return '<span class="ui-badge ui-b-here">รอเซ็นรับ</span>';
  if(c.done||c.here)return '<span class="ui-badge ui-b-here">กำลังติดตั้ง</span>';
  return '<span class="ui-badge">รอติดตั้ง</span>';
}
function bar(c){var w=function(n){return (c.n?n/c.n*100:0)+'%'};
  return '<div class="ui-bar" role="img" aria-label="เสร็จ '+c.done+' จาก '+c.n+' เครื่อง"><i class="ui-s-done" style="width:'+w(c.done)+'"></i><i class="ui-s-here" style="width:'+w(c.here)+'"></i><i class="ui-s-issue" style="width:'+w(c.issue)+'"></i></div>'}
function siteItem(s){
  var l=devs(s.id),c=count(l);
  var mix=TYPES.map(function(t){var n=l.filter(function(d){return d.type===t}).length;return n?t+' '+n:''}).filter(String).join(' · ');
  return '<button class="ui-item" data-site="'+esc(s.id)+'"><span class="ui-row ui-spread"><span class="ui-muted">'+esc(s.prov)+' · '+thDate(s.date)+' · '+esc(s.team)+'</span>'+siteBadge(s,c)+'</span>'+
    '<strong>'+esc(s.name)+'</strong><span class="ui-muted ui-num">เสร็จ '+c.done+'/'+c.n+' เครื่อง · '+mix+'</span>'+bar(c)+'</button>';
}

/* ---------- หน้า ---------- */
var V={
dash:function(){
  var c=count(S.devices),dl=S.sites.filter(function(s){return s.dlv}).length,lt=S.sites.filter(late);
  var next=S.sites.filter(function(s){return !s.dlv&&s.date>=S.today}).map(function(s){return s.date}).sort()[0];
  var provs=[];S.sites.forEach(function(s){if(provs.indexOf(s.prov)<0)provs.push(s.prov)});
  var stat=function(i,col,v,l){return '<div class="ui-card ui-stat"><span class="ui-ic" style="--c:var(--'+col+')">'+icon(i)+'</span><div><b class="ui-num">'+v+'</b><span class="ui-muted">'+l+'</span></div></div>'};
  var issues=S.devices.filter(function(d){return d.status===ISSUE});
  var recent=S.devices.filter(function(d){return d.at}).sort(function(a,b){return a.at<b.at?1:-1}).slice(0,6);
  var soon=next?S.sites.filter(function(s){return !s.dlv&&s.date===next}):[];
  return '<section class="ui-banner"><h2>สวัสดี '+esc(who)+'</h2><p>'+thDate(S.today,true)+' · ติดตั้งเสร็จ '+c.done+' จาก '+c.n+' เครื่อง'+(lt.length?' · เลยแผน '+lt.length+' แห่ง':'')+'</p></section>'+
  '<section class="ui-stats">'+stat('pc','primary',c.done+'/'+c.n,'เครื่องที่ติดตั้งเสร็จ')+stat('build','secondary',dl+'/'+S.sites.length,'สำนักงานที่ส่งมอบ')+stat('cal','accent',c.here,'เครื่องถึงหน้างาน')+stat('alert','orange',c.issue,'เครื่องมีปัญหา')+'</section>'+
  '<section class="ui-dash"><div class="ui-card"><h2>ความคืบหน้ารายจังหวัด</h2><div class="ui-prov">'+provs.map(function(p){
    var ids=S.sites.filter(function(s){return s.prov===p}).map(function(s){return s.id});
    var k=count(S.devices.filter(function(d){return ids.indexOf(d.site)>=0}));
    return '<button class="ui-provbtn" data-prov="'+esc(p)+'"><span class="ui-row ui-spread"><strong>'+esc(p)+'</strong><span class="ui-muted ui-num">'+k.done+'/'+k.n+' เครื่อง</span></span>'+bar(k)+'</button>'}).join('')+
  '</div><div class="ui-legend"><span><i class="ui-s-done"></i>ติดตั้งเสร็จ</span><span><i class="ui-s-here"></i>ถึงหน้างาน</span><span><i class="ui-s-issue"></i>มีปัญหา</span><span><i></i>รอส่ง</span></div></div>'+
  '<div class="ui-card"><h2>จำนวนเครื่องตามวันในแผน</h2><div class="ui-chart"><canvas id="dayChart" role="img"></canvas></div></div>'+
  '<div class="ui-card"><h2>เมนูด่วน</h2><div class="ui-quick"><button class="ui-btn" data-go="plan">'+icon('cal')+'ดูแผนรายวัน</button><button class="ui-btn" data-go="sites">'+icon('build')+'ค้นหาสำนักงานหรือเครื่อง</button><button class="ui-btn" data-go="check">'+icon('check')+'เปิดเช็กลิสต์ช่าง</button></div></div></section>'+
  (issues.length?'<section class="ui-day"><h2>ต้องแก้ไข</h2><div class="ui-list">'+issues.map(devItem).join('')+'</div></section>':'')+
  (lt.length?'<section class="ui-day"><h2>เลยแผน</h2><div class="ui-list">'+lt.map(siteItem).join('')+'</div></section>':'')+
  (next?'<section class="ui-day"><h2>'+(next===S.today?'งานวันนี้':'คิวถัดไป: '+thDate(next,true))+'</h2><div class="ui-list">'+soon.map(siteItem).join('')+'</div></section>':'')+
  (recent.length?'<section class="ui-card"><h2>แก้ไขล่าสุด</h2>'+recent.map(function(d){return '<p class="ui-num">'+esc(d.id)+' '+esc(d.status)+' <span class="ui-muted">'+thDate(d.at.slice(0,10))+' '+esc(d.at.slice(11))+' · '+esc(d.by)+'</span></p>'}).join('')+'</section>':'');
},
plan:function(){
  var g={};S.sites.forEach(function(s){(g[s.date+'|'+s.team]=g[s.date+'|'+s.team]||[]).push(s)});
  return Object.keys(g).sort().map(function(k){
    var l=g[k],n=0;l.forEach(function(s){n+=devs(s.id).length});
    var places=l.map(function(s){return s.place}).filter(function(p,i,a){return a.indexOf(p)===i});
    return '<section class="ui-day"><div class="ui-day-h"><h2>'+thDate(l[0].date,true)+'</h2><strong>'+esc(l[0].team)+'</strong><span class="ui-muted">'+l.length+' แห่ง '+n+' เครื่อง · '+places.map(esc).join(', ')+'</span></div><div class="ui-list">'+l.map(siteItem).join('')+'</div></section>';
  }).join('');
},
sites:function(){
  var opt=function(key,all){var u=[];S.sites.forEach(function(s){if(u.indexOf(s[key])<0)u.push(s[key])});
    return '<option value="">'+all+'</option>'+u.map(function(x){return '<option'+(filter[key]===x?' selected':'')+'>'+esc(x)+'</option>'}).join('')};
  return '<div class="ui-filters"><input class="ui-in" id="q" type="search" aria-label="ค้นหา" placeholder="ชื่อสำนักงาน เลขครุภัณฑ์ หรือ S/N" value="'+esc(filter.q)+'"><select class="ui-in" id="fProv" aria-label="จังหวัด">'+opt('prov','ทุกจังหวัด')+'</select><select class="ui-in" id="fTeam" aria-label="ทีม">'+opt('team','ทุกทีม')+'</select></div><div class="ui-list" id="results">'+results()+'</div>';
},
check:function(){
  return TYPES.map(function(t){return '<section class="ui-card"><h2>'+t+'</h2><ol>'+(S.checklists[t]||[]).map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ol></section>'}).join('');
},
site:function(){
  var s=siteById(cur),l=devs(cur),c=count(l),wait=l.filter(function(d){return d.status===WAIT}).length;
  return '<div class="ui-row"><button class="ui-btn" id="back">'+icon('back')+'กลับ</button></div>'+
  '<section class="ui-card ui-form"><div class="ui-row ui-spread"><span class="ui-muted">'+esc(s.prov)+'</span>'+siteBadge(s,c)+'</div><h2>'+esc(s.name)+'</h2>'+
  '<dl class="ui-dl"><dt>ที่อยู่</dt><dd>'+esc(s.addr)+'</dd><dt>โทร</dt><dd>'+esc(s.tel)+'</dd><dt>แผน</dt><dd>'+thDate(s.date,true)+' · '+esc(s.team)+'</dd>'+
  (s.dlv?'<dt>ผู้รับมอบ</dt><dd>'+esc(s.rcv)+' '+esc(s.pos)+' · '+thDate(s.dlv)+'</dd>':'')+'</dl>'+bar(c)+'<p class="ui-muted ui-num">ติดตั้งเสร็จ '+c.done+'/'+c.n+' เครื่อง</p>'+
  '<div class="ui-row">'+(s.dlv?'<button class="ui-btn ui-danger" data-act="undeliver">ยกเลิกส่งมอบ</button>':
    (wait?'<button class="ui-btn" data-act="arrive">ของถึงแล้วทั้งหมด ('+wait+')</button>':'')+
    (c.done===c.n?'<button class="ui-btn ui-primary" data-act="deliver">บันทึกส่งมอบ</button>':'')+'<button class="ui-btn" data-act="plan">เลื่อนแผน</button>')+
  '<button class="ui-btn" data-act="print">'+icon('print')+'พิมพ์ใบส่งมอบ</button></div></section>'+
  TYPES.map(function(t){var k=l.filter(function(d){return d.type===t});return k.length?'<section class="ui-day"><h3>'+t+' ('+k.length+')</h3><div class="ui-list">'+k.map(devItem).join('')+'</div></section>':''}).join('');
}};
function devItem(d){
  return '<button class="ui-item" data-dev="'+esc(d.id)+'"><span class="ui-row ui-spread"><strong class="ui-num">'+esc(d.id)+'</strong><span class="ui-badge '+(CLS[d.status]||'')+'">'+esc(d.status)+'</span></span><span class="ui-muted">'+esc(d.type)+(d.sn?' · S/N '+esc(d.sn):'')+(d.note?' · '+esc(d.note):'')+'</span></button>';
}
function results(){
  var q=filter.q.trim().toLowerCase();
  var l=S.sites.filter(function(s){
    if(filter.prov&&s.prov!==filter.prov||filter.team&&s.team!==filter.team)return false;
    return !q||(s.name+' '+s.addr).toLowerCase().indexOf(q)>=0||devs(s.id).some(function(d){return (d.id+' '+d.sn).toLowerCase().indexOf(q)>=0});
  });
  return l.map(siteItem).join('')||'<div class="ui-empty">ไม่พบสำนักงานที่ตรงกับตัวกรอง</div>';
}
var chart=null;
function drawChart(){
  if(chart){chart.destroy();chart=null}
  var cv=$('dayChart');if(!cv||!window.Chart)return;
  var css=getComputedStyle(document.documentElement),v=function(n){return css.getPropertyValue('--'+n).trim()};
  var days=S.sites.map(function(s){return s.date}).filter(function(d,i,a){return d&&a.indexOf(d)===i}).sort();
  var rows=days.map(function(d){var ids=S.sites.filter(function(s){return s.date===d}).map(function(s){return s.id});
    return count(S.devices.filter(function(x){return ids.indexOf(x.site)>=0}))});
  cv.setAttribute('aria-label',days.map(function(d,i){return thDate(d)+' เสร็จ '+rows[i].done+' จาก '+rows[i].n}).join(', '));
  Chart.defaults.font.family="'Sarabun',sans-serif";Chart.defaults.font.size=14;Chart.defaults.color=v('text-muted');
  chart=new Chart(cv,{type:'bar',data:{labels:days.map(function(d){return +d.slice(8)+'/'+ +d.slice(5,7)}),datasets:[
    {label:'ติดตั้งเสร็จ',data:rows.map(function(r){return r.done}),backgroundColor:v('primary'),borderRadius:4},
    {label:'ยังไม่เสร็จ',data:rows.map(function(r){return r.n-r.done}),backgroundColor:v('border'),borderRadius:4}]},
    options:{maintainAspectRatio:false,animation:matchMedia('(prefers-reduced-motion:reduce)').matches?false:{duration:250},
      plugins:{legend:{position:'bottom'},tooltip:{callbacks:{title:function(t){return thDate(days[t[0].dataIndex],true)}}}},
      scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,beginAtZero:true,grid:{color:v('border')},ticks:{precision:0}}}}});
}
function render(){
  $('userName').textContent=who;
  $('title').textContent=TITLES[view];
  $('main').innerHTML=V[view]();
  drawChart();
  var on=view==='site'?from:view;
  [].forEach.call($('nav').children,function(b){if(b.dataset.view===on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
}
function go(v,id){if(v==='site'){if(view!=='site')from=view;cur=id}view=v;drawer(false);render();window.scrollTo(0,0)}
function drawer(o){$('side').classList.toggle('ui-open',o);$('scrim').classList.toggle('ui-open',o)}

/* ---------- หน้าต่าง ---------- */
function open(html){var d=$('dlg');d.innerHTML=html;d.showModal();
  [].forEach.call(d.querySelectorAll('[data-close]'),function(b){b.onclick=function(){d.close()}});return d}
$('dlg').addEventListener('close',function(){document.body.appendChild($('toasts'))});
var foot=function(t){return '<div class="ui-row"><button class="ui-btn ui-primary">'+t+'</button><button type="button" class="ui-btn" data-close>ยกเลิก</button></div>'};

function openDev(id){
  var d=S.devices.filter(function(x){return x.id===id})[0],s=siteById(d.site),locked=!!s.dlv;
  var list=S.checklists[d.type];
  var dlg=open('<form class="ui-form"><div><h2 id="dlgT" class="ui-num">'+esc(d.id)+'</h2><p class="ui-muted">'+esc(d.type)+' · '+esc(s.name)+'</p></div>'+
   (locked?'<p class="ui-muted">ส่งมอบแล้ว ดูได้อย่างเดียว</p>':'')+
   '<label class="ui-f">S/N ของเครื่อง<input name="sn" autocapitalize="characters" autocomplete="off" maxlength="60" value="'+esc(d.sn)+'"></label>'+
   '<fieldset class="ui-checks"><legend class="ui-row ui-spread"><strong>เช็กลิสต์</strong></legend>'+list.map(function(t,i){return '<label><input type="checkbox" name="c"'+(d.checks.charAt(i)==='1'?' checked':'')+'><span>'+esc(t)+'</span></label>'}).join('')+'</fieldset>'+
   '<label class="ui-f">สถานะ<select name="status">'+[WAIT,HERE,DONE,ISSUE].map(function(x){return '<option'+(x===d.status?' selected':'')+'>'+x+'</option>'}).join('')+'</select></label>'+
   '<label class="ui-f">หมายเหตุ<textarea name="note" rows="2" maxlength="300">'+esc(d.note)+'</textarea></label>'+
   (locked?'<div><button type="button" class="ui-btn" data-close>ปิด</button></div>':foot('บันทึก'))+'</form>');
  var f=dlg.querySelector('form');
  if(locked){[].forEach.call(f.querySelectorAll('input,select,textarea'),function(e){e.disabled=true});return}
  var boxes=[].slice.call(f.querySelectorAll('[name=c]'));
  // ครบทุกข้อแล้วเลือก "ติดตั้งเสร็จ" ให้ ผู้ใช้ยังเปลี่ยนเองได้
  boxes.forEach(function(b){b.onchange=function(){
    var all=boxes.every(function(x){return x.checked});
    if(all&&f.status.value!==ISSUE)f.status.value=DONE;
    else if(!all&&f.status.value===DONE)f.status.value=HERE;
  }});
  f.onsubmit=function(e){e.preventDefault();
    save(f.querySelector('.ui-primary'),'saveDevice',{id:d.id,sn:f.sn.value,note:f.note.value,status:f.status.value,checks:boxes.map(function(b){return b.checked?'1':'0'}).join('')},'บันทึก '+d.id+' แล้ว',function(){dlg.close()});
  };
}
var ACT={
  arrive:function(b){save(b,'arrive',{id:cur},'บันทึกของถึงหน้างานแล้ว')},
  plan:function(){
    var s=siteById(cur),dlg=open('<form class="ui-form"><h2 id="dlgT">เลื่อนแผน</h2><div class="ui-two"><label class="ui-f">วันที่<input type="date" name="date" required value="'+esc(s.date)+'"></label><label class="ui-f">ทีม<input name="team" required maxlength="40" value="'+esc(s.team)+'"></label></div>'+foot('บันทึก')+'</form>');
    var f=dlg.querySelector('form');f.onsubmit=function(e){e.preventDefault();save(f.querySelector('.ui-primary'),'savePlan',{id:cur,date:f.date.value,team:f.team.value},'เลื่อนแผนแล้ว',function(){dlg.close()})};
  },
  deliver:function(){
    var dlg=open('<form class="ui-form"><h2 id="dlgT">บันทึกส่งมอบ</h2><p class="ui-muted">กรอกตามที่ลงนามในใบส่งมอบ</p><label class="ui-f">ชื่อผู้รับมอบ<input name="nm" required maxlength="100"></label><label class="ui-f">ตำแหน่ง<input name="pos" maxlength="100"></label><label class="ui-f">วันที่ส่งมอบ<input type="date" name="date" required value="'+esc(S.today)+'"></label>'+foot('บันทึกส่งมอบ')+'</form>');
    var f=dlg.querySelector('form');f.onsubmit=function(e){e.preventDefault();save(f.querySelector('.ui-primary'),'deliver',{id:cur,name:f.nm.value,pos:f.pos.value,date:f.date.value},'บันทึกส่งมอบแล้ว',function(){dlg.close()})};
  },
  undeliver:function(){
    var dlg=open('<form class="ui-form"><h2 id="dlgT">ยกเลิกส่งมอบ?</h2><p>ชื่อผู้รับมอบและวันที่จะถูกล้าง และกลับมาแก้ไขรายเครื่องได้</p><div class="ui-row"><button class="ui-btn ui-danger">ยกเลิกส่งมอบ</button><button type="button" class="ui-btn" data-close>ไม่ยกเลิก</button></div></form>');
    var f=dlg.querySelector('form');f.onsubmit=function(e){e.preventDefault();save(f.querySelector('.ui-danger'),'undeliver',{id:cur},'ยกเลิกส่งมอบแล้ว',function(){dlg.close()})};
  },
  print:function(){
    var s=siteById(cur),l=devs(cur),dot='................................................';
    var sign=function(r,n,p,d){return '<div>ลงชื่อ '+dot+'<br>('+(n?esc(n):dot)+')<br>'+r+'<br>ตำแหน่ง '+(p?esc(p):dot)+'<br>วันที่ '+(d?thDate(d):'.......... / .......... / ..........')+'</div>'};
    $('print').innerHTML='<h2>ใบส่งมอบและตรวจรับการติดตั้งอุปกรณ์คอมพิวเตอร์</h2><p><b>สำนักงาน:</b> '+esc(s.name)+'</p><p><b>ที่อยู่:</b> '+esc(s.addr)+'</p><p><b>โทร:</b> '+esc(s.tel)+' &nbsp; <b>วันติดตั้งตามแผน:</b> '+thDate(s.date)+'</p>'+
    '<table><thead><tr><th>ที่</th><th>ประเภท</th><th>เลขครุภัณฑ์</th><th>S/N</th><th>สถานะ</th><th>หมายเหตุ</th></tr></thead><tbody>'+l.map(function(d,i){return '<tr><td>'+(i+1)+'</td><td>'+esc(d.type)+'</td><td>'+esc(d.id)+'</td><td>'+esc(d.sn)+'</td><td>'+esc(d.status)+'</td><td>'+esc(d.note)+'</td></tr>'}).join('')+'</tbody></table><p>รวม '+l.length+' เครื่อง</p>'+
    '<div class="ui-sign">'+sign('ผู้ส่งมอบ / ผู้ติดตั้ง')+sign('ผู้รับมอบ',s.rcv,s.pos,s.dlv)+'</div>';
    window.print();
  }
};

/* ---------- เหตุการณ์ ---------- */
$('nav').onclick=function(e){var b=e.target.closest('button');if(b)go(b.dataset.view)};
$('main').addEventListener('click',function(e){
  var b=e.target.closest('button');if(!b)return;
  if(b.dataset.site)go('site',b.dataset.site);
  else if(b.dataset.dev)openDev(b.dataset.dev);
  else if(b.dataset.go)go(b.dataset.go);
  else if(b.dataset.prov){filter={q:'',prov:b.dataset.prov,team:''};go('sites')}
  else if(b.dataset.act)ACT[b.dataset.act](b);
  else if(b.id==='back')go(from);
});
$('main').addEventListener('input',function(e){
  if(e.target.id==='q')filter.q=e.target.value;else if(e.target.id==='fProv')filter.prov=e.target.value;else if(e.target.id==='fTeam')filter.team=e.target.value;else return;
  $('results').innerHTML=results();
});
$('menuBtn').onclick=function(){drawer(true);$('nav').children[0].focus()};
$('scrim').onclick=function(){drawer(false)};
document.addEventListener('keydown',function(e){if(e.key==='Escape')drawer(false)});
$('themeBtn').onclick=function(){var t=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';document.documentElement.setAttribute('data-theme',t);store('inst-theme',t);drawChart()};
$('logoutBtn').onclick=function(){try{localStorage.removeItem('inst-pass')}catch(e){}pass='';S={sites:[],devices:[],checklists:{},today:''};view='dash';$('main').innerHTML='';$('pass').value='';drawer(false);showLogin()};
$('syncBtn').onclick=function(){var b=$('syncBtn');b.disabled=true;load().then(function(){toast('ข้อมูลเป็นปัจจุบันแล้ว')},function(e){if(e.auth)showLogin(e.message);else toast(e.message,true)}).then(function(){b.disabled=false})};

function load(){return call('load').then(function(d){S=d;$('login').hidden=true;$('app').hidden=false;render()})}
function showLogin(msg){$('app').hidden=true;$('login').hidden=false;$('who').value=who;$('loginErr').hidden=!msg;$('loginErr').textContent=msg||''}
$('loginForm').onsubmit=function(e){e.preventDefault();
  var b=e.target.querySelector('button');who=$('who').value.trim();pass=$('pass').value.trim();
  b.disabled=true;b.innerHTML='<span class="ui-spin" aria-hidden="true"></span>กำลังเข้าใช้งาน';
  load().then(function(){store('inst-who',who);store('inst-pass',pass)},function(x){showLogin(x.message)}).then(function(){b.disabled=false;b.textContent='เข้าใช้งาน'});
};
who=store('inst-who');pass=store('inst-pass');
if(who&&pass){$('app').hidden=false;$('main').innerHTML='<div class="ui-sk"></div><div class="ui-sk"></div><div class="ui-sk"></div>';$('title').textContent=TITLES.dash;load().catch(function(e){showLogin(e.message)})}
else showLogin();
})();
