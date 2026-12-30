(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var WAIT='รอส่ง',HERE='ถึงหน้างาน',DONE='ติดตั้งเสร็จ',ISSUE='มีปัญหา';
var CLS={}; CLS[WAIT]='';CLS[HERE]='ui-b-here';CLS[DONE]='ui-b-done';CLS[ISSUE]='ui-b-issue';
var TYPES=['AIO','Printer ขาว-ดำ','Printer สี','Scanner'];
// ชื่อที่ใช้ในชีตคงเดิม ส่วนนี้ใช้แสดงผลเท่านั้น: [ไอคอน, ชื่อที่แสดง]
var TV={'AIO':['t-aio','AIO'],'Printer ขาว-ดำ':['t-laser','Printer Laser (ขาว-ดำ)'],'Printer สี':['t-ink','Printer InkJet (สี)'],'Scanner':['t-scan','Scanner']};
var TITLES={home:'MSAVE Tracking 2027',dash:'ภาพรวม',map:'แผนที่ความก้าวหน้า',plan:'แผนรายวัน',sites:'สำนักงาน',check:'เช็กลิสต์สำหรับช่าง',site:'รายละเอียดสำนักงาน'};
var S={sites:[],devices:[],checklists:{},today:''},view='dash',from='sites',cur='',filter={q:'',prov:'',team:'',area:'',owner:''};
var pass='',who='',staff=false;

function store(k,v){try{if(v===undefined)return localStorage.getItem(k)||'';localStorage.setItem(k,v)}catch(e){return ''}}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';'})}
function icon(n){return '<svg class="ui-i" aria-hidden="true"><use href="#i-'+n+'"/></svg>'}
function tName(t){return TV[t]?TV[t][1]:t}
function tIcon(t){return '<span class="ui-ti" role="img" aria-label="'+esc(tName(t))+'" title="'+esc(tName(t))+'">'+icon(TV[t]?TV[t][0]:'pc')+'</span>'}
function tHead(t){return '<span class="ui-thead">'+icon(TV[t]?TV[t][0]:'pc')+esc(tName(t))+'</span>'}
/* ยอดแยกประเภท: ไอคอน + เสร็จ/ทั้งหมด */
function tCounts(l){return '<span class="ui-tcs ui-num">'+TYPES.map(function(t){var k=count(l.filter(function(d){return d.type===t}));return k.n?'<span>'+tIcon(t)+k.done+'/'+k.n+'</span>':''}).join('')+'</span>'}
function tLegend(){return '<div class="ui-legend ui-tlegend">'+TYPES.map(function(t){return '<span>'+icon(TV[t][0])+esc(tName(t))+'</span>'}).join('')+'</div>'}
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
/* Google ตอบสะดุดเป็นครั้งคราว จึงลองซ้ำเองเฉพาะการอ่าน การบันทึกไม่ลองซ้ำ เพราะรายการแรกอาจบันทึกไปแล้ว */
function call(action,data){
  var left=action==='load'||action==='public'?2:0;
  var run=function(){return call1(action,data).catch(function(e){
    if(!e.net||left--<=0)throw e;
    return new Promise(function(r){setTimeout(r,1200)}).then(run)})};
  return run();
}
function call1(action,data){
  var url=(window.APP_CONFIG||{}).API_URL||'';
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url))return Promise.reject(new Error('ยังไม่ได้ตั้งค่า API_URL ใน config.js'));
  var ac=new AbortController(),t=setTimeout(function(){ac.abort()},45000);
  return fetch(url,{method:'POST',body:JSON.stringify({pass:action==='public'?'':pass,who:action==='public'?'':who,action:action,data:data||null}),signal:ac.signal,redirect:'follow'})
    .then(function(r){if(!r.ok)throw 0;return r.json()})
    .catch(function(){var ne=new Error('เชื่อมต่อไม่สำเร็จ'+(action==='load'||action==='public'?' ตรวจอินเทอร์เน็ตแล้วลองใหม่':' รายการอาจบันทึกแล้ว กดโหลดข้อมูลล่าสุดก่อนลองอีกครั้ง'));ne.net=true;throw ne})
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
function late(s){return s.late!==undefined?s.late:!s.dlv&&s.date&&s.date<S.today}
/* หลังบ้านรุ่นก่อนหน้าไม่ส่งช่องนี้มา จึงซ่อนไว้จนกว่าจะอัปเดต */
var NOOWN='ยังไม่ระบุ';
function hasOwner(){return S.sites.some(function(s){return s.owner!==undefined})}
function ownerOf(s){return s.owner||NOOWN}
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
  return '<button class="ui-item" data-site="'+esc(s.id)+'"><span class="ui-row ui-spread"><span class="ui-muted">'+esc(s.prov)+' · '+thDate(s.date)+' · '+esc(s.team)+(s.owner?' · '+esc(s.owner):'')+'</span>'+siteBadge(s,c)+'</span>'+
    '<strong>'+esc(s.name)+'</strong><span class="ui-muted ui-num">เสร็จ '+c.done+'/'+c.n+' เครื่อง</span>'+tCounts(l)+bar(c)+'</button>';
}

/* ---------- แผนที่ ---------- */
var PLACES=window.APP_PLACES||[],map=null,mapView=null,moved=false,area='',syncedAt='';
var MST={issue:['มีปัญหา','!'],late:['เลยแผน','!'],done:['ติดตั้งครบ','✓'],work:['กำลังทำ',''],wait:['รอติดตั้ง','']};
function areaOf(s){
  var p=PLACES.filter(function(x){return x.prov===s.prov&&(!x.match||String(s.place).indexOf(x.match)>=0)})[0];
  return p?p.id:s.prov;
}
function areaInfo(p){
  var ss=S.sites.filter(function(s){return areaOf(s)===p.id}),ids=ss.map(function(s){return s.id});
  var l=S.devices.filter(function(d){return ids.indexOf(d.site)>=0}),c=count(l);
  var st=c.issue?'issue':c.n&&c.done===c.n?'done':ss.some(late)?'late':c.done||c.here?'work':'wait';
  return {p:p,sites:ss,list:l,c:c,st:st,pct:c.n?Math.floor(c.done/c.n*100):0,dlv:ss.filter(function(s){return s.dlv}).length};
}
/* เรียงตามจังหวัดในชีต โดยให้พื้นที่นอก อ.เมือง ตามหลังจังหวัดของตัวเอง */
function areas(){
  var pr=[];S.sites.forEach(function(s){if(pr.indexOf(s.prov)<0)pr.push(s.prov)});
  return PLACES.map(areaInfo).filter(function(a){return a.c.n}).sort(function(a,b){return pr.indexOf(a.p.prov)-pr.indexOf(b.p.prov)||(a.p.match?1:0)-(b.p.match?1:0)});
}
function mapBadge(a){return '<span class="ui-badge ui-m-'+a.st+'">'+MST[a.st][0]+(a.st==='issue'?' '+a.c.issue:'')+'</span>'}
function areaPanel(){
  if(!area)return '<h2>ความก้าวหน้า 9 พื้นที่</h2>'.replace('9',areas().length)+'<div class="ui-arealist">'+areas().map(function(a){
    return '<button class="ui-provbtn" data-area="'+esc(a.p.id)+'"><span class="ui-row ui-spread"><strong>'+esc(a.p.name)+'</strong>'+mapBadge(a)+'</span><span class="ui-muted ui-num">เสร็จ '+a.c.done+'/'+a.c.n+' เครื่อง ('+a.pct+'%)</span>'+bar(a.c)+'</button>'}).join('')+'</div>';
  var a=areas().filter(function(x){return x.p.id===area})[0];
  if(!a){area='';return areaPanel()}
  var plan=[];if(staff)a.sites.forEach(function(s){var t=thDate(s.date)+' · '+s.team;if(plan.indexOf(t)<0)plan.push(t)});
  return '<div class="ui-row ui-spread"><h2>'+esc(a.p.name)+'</h2>'+mapBadge(a)+'</div><p class="ui-pct ui-num">'+a.pct+'%</p>'+bar(a.c)+
    '<dl class="ui-dl ui-num"><dt>ติดตั้งเสร็จ</dt><dd>'+a.c.done+'/'+a.c.n+' เครื่อง</dd>'+TYPES.map(function(t){var k=count(a.list.filter(function(d){return d.type===t}));return k.n?'<dt>'+tIcon(t)+'</dt><dd>'+k.done+'/'+k.n+'</dd>':''}).join('')+
    '<dt>ส่งมอบ</dt><dd>'+a.dlv+'/'+a.sites.length+' สำนักงาน</dd>'+(staff?'<dt>แผน</dt><dd>'+plan.map(esc).join('<br>')+'</dd>'+(hasOwner()?'<dt>ผู้รับผิดชอบ</dt><dd>'+a.sites.map(ownerOf).filter(function(o,i,l){return l.indexOf(o)===i}).map(esc).join(', ')+'</dd>':''):'')+'</dl>'+
    '<div class="ui-row"><button class="ui-btn ui-primary" data-area-sites="'+esc(a.p.id)+'">ดูสำนักงาน</button><button class="ui-btn" id="mapAll">'+icon('back')+'ทุกพื้นที่</button></div>';
}
function markerIcon(a){
  return L.divIcon({className:'ui-pin'+(a.p.id===area?' ui-pin-on':''),iconSize:[28,28],
    html:'<b class="ui-lead"></b><i class="ui-dot ui-d-'+a.st+'">'+MST[a.st][1]+'</i><span class="ui-num"><strong>'+esc(a.p.id)+'</strong><br>'+a.c.done+'/'+a.c.n+' ('+a.pct+'%)</span>'});
}
/* วางป้ายในที่ว่างรอบหมุด ไม่ให้ทับป้าย หมุด ปุ่มซูม หรือเครดิตภาพ แล้วโยงเส้นกลับมาที่หมุด */
function placeLabels(){
  if(!map)return;
  var box=map.getContainer().getBoundingClientRect(),R=16;
  var rect=function(e){var r=e.getBoundingClientRect();return {l:r.left-box.left,t:r.top-box.top,r:r.right-box.left,b:r.bottom-box.top}};
  var hit=function(a,b,g){return a.l<b.r+g&&b.l<a.r+g&&a.t<b.b+g&&b.t<a.b+g};
  var fixed=[].map.call(map.getContainer().querySelectorAll('.leaflet-control'),rect);
  var P=[].map.call(map.getContainer().querySelectorAll('.ui-pin'),function(e){
    var r=e.getBoundingClientRect(),s=e.querySelector('span');
    return {e:e,s:s,x:r.left-box.left+r.width/2,y:r.top-box.top+r.height/2,w:s.offsetWidth,h:s.offsetHeight};
  }).filter(function(p){return p.x>-20&&p.y>-20&&p.x<box.width+20&&p.y<box.height+20});
  P.forEach(function(p){
    p.near=P.filter(function(q){return Math.hypot(p.x-q.x,p.y-q.y)<110}).length;p.c=[];
    for(var gap=6;gap<=150;gap+=12)for(var k=0;k<16;k++){
      var an=k*Math.PI/8,cx=Math.cos(an),cy=Math.sin(an);
      // ระยะที่ขอบป้ายพ้นหมุดพอดีในทิศนั้น บวกช่องว่าง
      var d=Math.min(Math.abs(cx)<.01?1e9:(p.w/2+R)/Math.abs(cx),Math.abs(cy)<.01?1e9:(p.h/2+R)/Math.abs(cy))+gap-6;
      var x=p.x+cx*d,y=p.y+cy*d,b={l:x-p.w/2,t:y-p.h/2,r:x+p.w/2,b:y+p.h/2,dx:cx*d,dy:cy*d,cost:gap+(k%4?4:0)};
      if(b.l<3||b.t<3||b.r>box.width-3||b.b>box.height-3)continue;
      if(fixed.some(function(f){return hit(b,f,3)})||P.some(function(q){return q!==p&&hit(b,{l:q.x-R+3,t:q.y-R+3,r:q.x+R-3,b:q.y+R-3},2)}))continue;
      p.c.push(b);
    }
  });
  var cross=function(p,a,q,b){
    var f=function(ax,ay,bx,by,cx,cy){return (bx-ax)*(cy-ay)-(by-ay)*(cx-ax)},x1=p.x+a.dx,y1=p.y+a.dy,x2=q.x+b.dx,y2=q.y+b.dy;
    return f(p.x,p.y,x1,y1,q.x,q.y)*f(p.x,p.y,x1,y1,x2,y2)<0&&f(q.x,q.y,x2,y2,p.x,p.y)*f(q.x,q.y,x2,y2,x1,y1)<0;
  };
  // เส้นโยงของ p พาดทับป้าย b หรือไม่
  var over=function(p,a,b){for(var i=1;i<12;i++){var x=p.x+a.dx*i/12,y=p.y+a.dy*i/12;if(x>b.l&&x<b.r&&y>b.t&&y<b.b)return true}return false};
  var best=null,order=P.slice().sort(function(a,b){return b.near-a.near||a.c.length-b.c.length});
  for(var n=0;n<Math.max(1,P.length)*4;n++){
    var o=n<P.length?order.slice(n).concat(order.slice(0,n)):order.slice().sort(function(a,b){return Math.sin(a.x*(n+1))-Math.sin(b.x*(n+1))});
    var pick=[],sum=0;
    o.forEach(function(p){
      var bc=null,bv=1e9;
      p.c.forEach(function(c){
        var v=c.cost;
        for(var i=0;i<pick.length&&v<bv;i++){if(hit(c,pick[i].c,3))v+=500;else if(cross(p,c,pick[i].p,pick[i].c)||over(p,c,pick[i].c)||over(pick[i].p,pick[i].c,c))v+=60}
        if(v<bv){bv=v;bc=c}
      });
      if(bc){pick.push({p:p,c:bc});sum+=bv}else sum+=1000;
    });
    if(!best||sum<best.sum)best={sum:sum,pick:pick};
  }
  P.forEach(function(p){p.s.style.visibility='hidden'});
  best.pick.forEach(function(o){
    var L0=o.p.e.querySelector('.ui-lead');
    o.p.s.style.visibility='';o.p.s.style.left=14+o.c.dx+'px';o.p.s.style.top=14+o.c.dy+'px';
    L0.style.width=Math.hypot(o.c.dx,o.c.dy)+'px';L0.style.transform='rotate('+Math.atan2(o.c.dy,o.c.dx)+'rad)';
  });
}
function drawMap(){
  if(map){mapView=moved||area?{c:map.getCenter(),z:map.getZoom()}:null;map.remove();map=null}
  var el=$('map');if(!el)return;
  if(!window.L){el.innerHTML='<p class="ui-empty">โหลดแผนที่ไม่สำเร็จ ดูความก้าวหน้าจากรายการแทนได้</p>';return}
  var calm=matchMedia('(prefers-reduced-motion:reduce)').matches,E='https://server.arcgisonline.com/ArcGIS/rest/services/';
  map=L.map(el,{zoomSnap:.25,minZoom:6,maxZoom:18,scrollWheelZoom:false,zoomAnimation:!calm,fadeAnimation:!calm});
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  var warned=false;
  L.tileLayer(E+'World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:18,attribution:'ภาพ: Esri, Maxar, Earthstar Geographics, GIS User Community'})
    .on('tileerror',function(){if(!warned){warned=true;$('mapNote').hidden=false}}).addTo(map);
  L.tileLayer(E+'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',{maxZoom:18}).addTo(map);
  areas().forEach(function(a){
    L.marker(a.p.at,{icon:markerIcon(a),title:a.p.name+' เสร็จ '+a.c.done+'/'+a.c.n+' เครื่อง ร้อยละ '+a.pct+' '+MST[a.st][0],alt:a.p.name,riseOnHover:true})
      .on('click',function(){pickArea(a.p.id)})
      .on('keypress',function(e){if(e.originalEvent.key==='Enter')pickArea(a.p.id)}).addTo(map);
  });
  map.zoomControl.setPosition('topright');
  if(mapView)map.setView(mapView.c,mapView.z,{animate:false});else fitAll(false);
  // จำมุมมองเฉพาะเมื่อผู้ใช้เลื่อนหรือซูมเอง นอกนั้นปรับให้เห็นครบทุกพื้นที่
  var touch=function(){moved=true};
  map.on('dragstart dblclick',touch).on('resize',function(){if(!moved&&!area)fitAll(false)});
  L.DomEvent.on(map.zoomControl.getContainer(),'click',touch);
  map.on('moveend resize',placeLabels);placeLabels();
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(placeLabels);
}
function fitAll(anim){
  moved=false;
  var b=L.latLngBounds(areas().map(function(a){return a.p.at}));
  var sm=map.getSize().x<500;
  if(b.isValid())map.fitBounds(b,{paddingTopLeft:[sm?20:60,40],paddingBottomRight:[sm?24:80,sm?60:60],maxZoom:10,animate:anim});
}
function pickArea(id){
  area=id;$('areaPanel').innerHTML=areaPanel();
  if(!map)return;
  var p=PLACES.filter(function(x){return x.id===id})[0],calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  if(p)map.setView(p.at,14,{animate:!calm});else fitAll(!calm);
  [].forEach.call(document.querySelectorAll('.ui-pin'),function(e){e.classList.toggle('ui-pin-on',!!p&&e.getAttribute('title').indexOf(p.name+' เสร็จ')===0)});
}
/* เปิดหน้าแผนที่ค้างไว้จะอัปเดตเองทุก 1 นาที */
var polling=false,homeErr='';
setInterval(function(){
  var v=view;if(polling||(v!=='map'&&v!=='home')||document.hidden||$('app').hidden)return;
  polling=true;
  (v==='home'?call('public').then(expand):call('load')).then(function(d){
    if(view!==v||(v==='map'&&!staff))return;
    var changed=JSON.stringify(d)!==JSON.stringify(S);S=d;stamp();
    if(changed)render();else $('mapTime').textContent=syncedAt;
  }).catch(function(e){if(e.auth)showLogin(e.message);else if($('mapTime'))$('mapTime').textContent=syncedAt+' (เชื่อมต่อไม่ได้ กำลังลองใหม่)'})
    .then(function(){polling=false});
},60000);
function stamp(){var n=new Date();syncedAt='ข้อมูลเมื่อ '+('0'+n.getHours()).slice(-2)+':'+('0'+n.getMinutes()).slice(-2)+' น.'}

/* ---------- หน้า ---------- */
function mapSection(){
  var c=count(S.devices);
  return '<section class="ui-row ui-spread"><p><strong class="ui-num">ติดตั้งเสร็จ '+c.done+' จาก '+c.n+' เครื่อง</strong> <span class="ui-muted" id="mapTime">'+syncedAt+'</span></p>'+
    '<div class="ui-legend ui-maplegend">'+['wait','work','done','late','issue'].map(function(k){return '<span><i class="ui-dot ui-d-'+k+'">'+MST[k][1]+'</i>'+MST[k][0]+'</span>'}).join('')+'</div></section>'+
    '<section class="ui-mapgrid"><div class="ui-card ui-mapcard"><div id="map" class="ui-map" role="region" aria-label="แผนที่ดาวเทียมแสดงความก้าวหน้า"></div><p id="mapNote" class="ui-mapnote" hidden>โหลดภาพดาวเทียมบางส่วนไม่ได้ ตรวจอินเทอร์เน็ต</p></div>'+
    '<div class="ui-card ui-form" id="areaPanel">'+areaPanel()+'</div></section><p class="ui-muted">ตัวเลขบนแผนที่: เครื่องที่ติดตั้งเสร็จ/เครื่องทั้งหมด (ร้อยละ) · หมุดแสดงตำแหน่งระดับเมือง ไม่ใช่ตำแหน่งอาคาร</p>';
}
/* ---------- หน้าแรกสาธารณะ: หลังบ้านส่งมาเฉพาะยอดรวม ที่อยู่ และเบอร์สำนักงาน ---------- */
function expand(d){
  var dv=[];
  d.sites.forEach(function(s){Object.keys(s.n).forEach(function(t){var n=s.n[t];
    for(var i=0;i<n[0];i++)dv.push({id:'',type:t,site:s.id,status:i<n[1]?DONE:i<n[1]+n[2]?HERE:i<n[1]+n[2]+n[3]?ISSUE:WAIT});
  })});
  return {sites:d.sites,devices:dv,checklists:{},today:''};
}
function telLinks(t){
  var x=String(t||'').replace(/[๐-๙]/g,function(c){return c.charCodeAt(0)-3664});
  // มือถือ 10 หลัก (06/08/09) เบอร์พื้นฐาน 9 หลัก
  return esc(x).replace(/0[\s\-–]*(?:[689](?:[\s\-–]*\d){8}|[2-7](?:[\s\-–]*\d){7})(?!\d)/g,function(m){
    return '<a href="tel:'+m.replace(/\D/g,'')+'">'+m+'</a>'});
}
function homeItem(s){
  var l=devs(s.id),c=count(l);
  return '<article class="ui-item ui-static"><div class="ui-row ui-spread"><span class="ui-muted">'+esc(s.prov)+'</span>'+siteBadge(s,c)+'</div><h3>'+esc(s.name)+'</h3>'+
    '<dl class="ui-dl"><dt>ที่อยู่</dt><dd>'+esc(s.addr)+'</dd><dt>โทร</dt><dd class="ui-num">'+(telLinks(s.tel)||'-')+'</dd></dl>'+
    '<p class="ui-muted ui-num">เสร็จ '+c.done+'/'+c.n+' เครื่อง</p>'+tCounts(l)+bar(c)+'</article>';
}
function homeResults(){
  var q=filter.q.trim().toLowerCase();
  var l=S.sites.filter(function(s){return (!filter.area||areaOf(s)===filter.area)&&(!q||(s.name+' '+s.addr).toLowerCase().indexOf(q)>=0)});
  return '<p class="ui-muted">'+l.length+' สำนักงาน</p>'+(l.map(homeItem).join('')||'<div class="ui-empty">ไม่พบสำนักงานที่ตรงกับคำค้น</div>');
}
var V={
home:function(){
  if(!S.sites.length)return '<div class="ui-card ui-empty">'+(homeErr?esc(homeErr)+'<br><button class="ui-btn" id="retry">ลองใหม่</button>':'<span class="ui-spin" style="display:inline-block"></span><br>กำลังโหลดความคืบหน้า')+'</div>';
  return '<h2>ความคืบหน้าการติดตั้งคอมพิวเตอร์ 6 จังหวัดภาคใต้</h2>'+mapSection()+'<section class="ui-day" id="offices"><h2>สำนักงานและที่อยู่</h2>'+tLegend()+'<div class="ui-filters ui-two-f"><input class="ui-in" id="hq" type="search" aria-label="ค้นหาสำนักงาน" placeholder="ชื่อสำนักงานหรือที่อยู่" value="'+esc(filter.q)+'"><select class="ui-in" id="hArea" aria-label="พื้นที่"><option value="">ทุกพื้นที่</option>'+
    areas().map(function(a){return '<option value="'+esc(a.p.id)+'"'+(filter.area===a.p.id?' selected':'')+'>'+esc(a.p.name)+'</option>'}).join('')+'</select></div><div class="ui-list" id="hResults">'+homeResults()+'</div></section>';
},
map:mapSection,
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
  '<div class="ui-card"><h2>เมนูด่วน</h2><div class="ui-quick"><button class="ui-btn" data-go="map">'+icon('map')+'ดูแผนที่ความก้าวหน้า</button><button class="ui-btn" data-go="plan">'+icon('cal')+'ดูแผนรายวัน</button><button class="ui-btn" data-go="sites">'+icon('build')+'ค้นหาสำนักงานหรือเครื่อง</button><button class="ui-btn" data-go="check">'+icon('check')+'เปิดเช็กลิสต์ช่าง</button></div></div></section>'+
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
  return tLegend()+'<div class="ui-filters"><input class="ui-in" id="q" type="search" aria-label="ค้นหา" placeholder="สำนักงาน ผู้ติดต่อ เลขครุภัณฑ์ หรือ S/N" value="'+esc(filter.q)+'"><select class="ui-in" id="fProv" aria-label="จังหวัด">'+opt('prov','ทุกจังหวัด')+'</select><select class="ui-in" id="fTeam" aria-label="ทีม">'+opt('team','ทุกทีม')+'</select>'+(hasOwner()?'<select class="ui-in" id="fOwner" aria-label="ผู้รับผิดชอบ"><option value="">ผู้รับผิดชอบทั้งหมด</option>'+S.sites.map(ownerOf).filter(function(o,i,l){return l.indexOf(o)===i}).map(function(o){return '<option'+(filter.owner===o?' selected':'')+'>'+esc(o)+'</option>'}).join('')+'</select>':'')+'</div>'+(filter.area?'<div class="ui-row"><span>พื้นที่: <strong>'+esc(filter.area)+'</strong></span><button class="ui-btn" id="clearArea">แสดงทุกพื้นที่</button></div>':'')+'<div class="ui-list" id="results">'+results()+'</div>';
},
check:function(){
  return TYPES.map(function(t){return '<section class="ui-card"><h2>'+tHead(t)+'</h2><ol>'+(S.checklists[t]||[]).map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ol></section>'}).join('');
},
site:function(){
  var s=siteById(cur),l=devs(cur),c=count(l),wait=l.filter(function(d){return d.status===WAIT}).length;
  return '<div class="ui-row"><button class="ui-btn" id="back">'+icon('back')+'กลับ</button></div>'+
  '<section class="ui-card ui-form"><div class="ui-row ui-spread"><span class="ui-muted">'+esc(s.prov)+'</span>'+siteBadge(s,c)+'</div><h2>'+esc(s.name)+'</h2>'+
  '<dl class="ui-dl"><dt>ที่อยู่</dt><dd>'+esc(s.addr)+'</dd><dt>โทร</dt><dd>'+telLinks(s.tel)+'</dd><dt>ผู้ติดต่อ</dt><dd>'+(s.cname||s.ctel?esc(s.cname)+' '+telLinks(s.ctel):'<span class="ui-muted">ยังไม่ได้กรอก</span>')+'</dd><dt>แผน</dt><dd>'+thDate(s.date,true)+' · '+esc(s.team)+'</dd>'+
  (s.owner!==undefined?'<dt>ผู้รับผิดชอบ</dt><dd>'+esc(ownerOf(s))+'</dd>':'')+
  (s.dlv?'<dt>ผู้รับมอบ</dt><dd>'+esc(s.rcv)+' '+esc(s.pos)+' · '+thDate(s.dlv)+'</dd>':'')+'</dl>'+bar(c)+'<p class="ui-muted ui-num">ติดตั้งเสร็จ '+c.done+'/'+c.n+' เครื่อง</p>'+
  '<div class="ui-row">'+(s.dlv?'<button class="ui-btn ui-danger" data-act="undeliver">ยกเลิกส่งมอบ</button>':
    (wait?'<button class="ui-btn" data-act="arrive">ของถึงแล้วทั้งหมด ('+wait+')</button>':'')+
    (c.done===c.n?'<button class="ui-btn ui-primary" data-act="deliver">บันทึกส่งมอบ</button>':'')+'<button class="ui-btn" data-act="plan">แก้แผน</button>')+
  '<button class="ui-btn" data-act="contact">แก้ผู้ติดต่อ</button><button class="ui-btn" data-act="print">'+icon('print')+'พิมพ์ใบส่งมอบ</button></div></section>'+
  TYPES.map(function(t){var k=l.filter(function(d){return d.type===t});return k.length?'<section class="ui-day"><h3>'+tHead(t)+' ('+k.length+')</h3><div class="ui-list">'+k.map(devItem).join('')+'</div></section>':''}).join('');
}};
function devItem(d){
  return '<button class="ui-item" data-dev="'+esc(d.id)+'"><span class="ui-row ui-spread"><strong class="ui-num">'+esc(d.id)+'</strong><span class="ui-badge '+(CLS[d.status]||'')+'">'+esc(d.status)+'</span></span><span class="ui-muted">'+tIcon(d.type)+' '+(d.sn?'S/N '+esc(d.sn):'ยังไม่มี S/N')+(d.note?' · '+esc(d.note):'')+'</span></button>';
}
function results(){
  var q=filter.q.trim().toLowerCase();
  var l=S.sites.filter(function(s){
    if(filter.area&&areaOf(s)!==filter.area)return false;
    if(filter.owner&&ownerOf(s)!==filter.owner)return false;
    if(filter.prov&&s.prov!==filter.prov||filter.team&&s.team!==filter.team)return false;
    return !q||[s.name,s.addr,s.cname,s.ctel,s.rcv,s.owner].join(' ').toLowerCase().indexOf(q)>=0||devs(s.id).some(function(d){return (d.id+' '+d.sn).toLowerCase().indexOf(q)>=0});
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
  $('app').classList.toggle('ui-public',!staff);$('loginBtn').hidden=staff;
  $('userName').textContent=who;$('teamName').textContent=S.team?S.team+' · '+(S.scope?S.scope.join(', '):'ทุกจังหวัด'):'';
  if(view==='home')$('title').innerHTML='<button type="button" class="ui-logo" data-home title="กลับหน้าแรก"><img src="assets/icon.svg" alt="" width="32" height="32"><span>'+TITLES.home+'</span></button>';
  else $('title').textContent=TITLES[view];
  $('main').innerHTML=V[view]();
  drawChart();drawMap();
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
  var dlg=open('<form class="ui-form"><div><h2 id="dlgT" class="ui-num">'+esc(d.id)+'</h2><p class="ui-muted">'+esc(tName(d.type))+' · '+esc(s.name)+'</p></div>'+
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
    var s=siteById(cur),dlg=open('<form class="ui-form"><h2 id="dlgT">แก้แผน</h2><div class="ui-two"><label class="ui-f">วันที่<input type="date" name="date" required value="'+esc(s.date)+'"></label><label class="ui-f">ทีม<input name="team" required maxlength="40" value="'+esc(s.team)+'"></label></div>'+(s.owner!==undefined?'<label class="ui-f">ผู้รับผิดชอบ<input name="owner" maxlength="60" value="'+esc(s.owner)+'"></label>':'')+foot('บันทึก')+'</form>');
    var f=dlg.querySelector('form');f.onsubmit=function(e){e.preventDefault();save(f.querySelector('.ui-primary'),'savePlan',{id:cur,date:f.date.value,team:f.team.value,owner:f.owner?f.owner.value:undefined},'แก้แผนแล้ว',function(){dlg.close()})};
  },
  contact:function(){
    var s=siteById(cur),dlg=open('<form class="ui-form"><div><h2 id="dlgT">ผู้ติดต่อของสำนักงาน</h2><p class="ui-muted">เห็นเฉพาะผู้ที่เข้าระบบ ไม่แสดงในหน้าแรก</p></div><label class="ui-f">ชื่อผู้ติดต่อ<input name="nm" maxlength="100" value="'+esc(s.cname)+'"></label><label class="ui-f">เบอร์ผู้ติดต่อ<input name="tel" type="tel" maxlength="60" value="'+esc(s.ctel)+'"></label>'+foot('บันทึก')+'</form>');
    var f=dlg.querySelector('form');f.onsubmit=function(e){e.preventDefault();save(f.querySelector('.ui-primary'),'saveContact',{id:cur,name:f.nm.value,tel:f.tel.value},'บันทึกผู้ติดต่อแล้ว',function(){dlg.close()})};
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
  else if(b.dataset.prov){filter={q:'',prov:b.dataset.prov,team:'',area:'',owner:''};go('sites')}
  else if(b.dataset.area)pickArea(b.dataset.area);
  else if(b.dataset.areaSites&&!staff){filter.area=b.dataset.areaSites;filter.q='';$('hq').value='';$('hArea').value=filter.area;$('hResults').innerHTML=homeResults();$('offices').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}
  else if(b.id==='retry')goHome()
  else if(b.dataset.areaSites){filter={q:'',prov:'',team:'',area:b.dataset.areaSites,owner:''};go('sites')}
  else if(b.id==='clearArea'){filter.area='';render()}
  else if(b.id==='mapAll')pickArea('')
  else if(b.dataset.act)ACT[b.dataset.act](b);
  else if(b.id==='back')go(from);
});
$('main').addEventListener('input',function(e){
  if(e.target.id==='hq'||e.target.id==='hArea'){filter.q=$('hq').value;filter.area=$('hArea').value;$('hResults').innerHTML=homeResults();return}
  if(e.target.id==='q')filter.q=e.target.value;else if(e.target.id==='fProv')filter.prov=e.target.value;else if(e.target.id==='fTeam')filter.team=e.target.value;else if(e.target.id==='fOwner')filter.owner=e.target.value;else return;
  $('results').innerHTML=results();
});
$('menuBtn').onclick=function(){drawer(true);$('nav').children[0].focus()};
$('scrim').onclick=function(){drawer(false)};
document.addEventListener('keydown',function(e){if(e.key==='Escape')drawer(false)});
$('themeBtn').onclick=function(){var t=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';document.documentElement.setAttribute('data-theme',t);store('inst-theme',t);drawChart()};
$('logoutBtn').onclick=function(){try{localStorage.removeItem('inst-pass')}catch(e){}pass='';$('pass').value='';$('print').innerHTML='';drawer(false);goHome()};
$('loginBtn').onclick=function(){showLogin();$(who?'pass':'who').focus()};
$('homeBtn').onclick=function(){goHome()};
function toTop(){window.scrollTo({top:0,behavior:'instant'})}
/* โลโก้: ทีมที่เข้าระบบแล้วกลับไปภาพรวมโดยไม่หลุดจากระบบ ผู้ชมทั่วไปกลับไปหน้าแรกและล้างตัวกรอง */
document.addEventListener('click',function(e){
  if(!e.target.closest('[data-home]'))return;
  if(staff){filter={q:'',prov:'',team:'',area:'',owner:''};area='';mapView=null;moved=false;go('dash')}
  else if(view==='home'&&S.sites.length){filter.q='';filter.area='';area='';mapView=null;moved=false;render();toTop();loadPublic().then(toTop,function(){})}
  else goHome();
});
$('syncBtn').onclick=function(){var b=$('syncBtn');b.disabled=true;(staff?load():loadPublic()).then(function(){toast('ข้อมูลเป็นปัจจุบันแล้ว')},function(e){if(e.auth)showLogin(e.message);else toast(e.message,true)}).then(function(){b.disabled=false})};

function clear(){S={sites:[],devices:[],checklists:{},today:''};filter={q:'',prov:'',team:'',area:'',owner:''};area='';mapView=null;moved=false}
function load(){return call('load').then(function(d){
  if(!staff){clear();view='dash'}
  staff=true;S=d;stamp();$('login').hidden=true;$('app').hidden=false;render()})}
function loadPublic(){return call('public').then(function(d){
  if(staff||view!=='home')return;
  homeErr='';S=expand(d);stamp();render()})}
/* ล้างข้อมูลของทีมออกจากหน้าจอก่อนกลับไปหน้าสาธารณะเสมอ */
function goHome(){
  staff=false;clear();homeErr='';view='home';$('login').hidden=true;$('app').hidden=false;render();window.scrollTo(0,0);
  loadPublic().catch(function(e){if(view!=='home')return;homeErr=e.auth?'หน้าความคืบหน้ายังไม่เปิดใช้งาน':e.message;render()});
}
function showLogin(msg){staff=false;clear();view='login';if(map){map.remove();map=null}$('main').innerHTML='';$('app').hidden=true;$('login').hidden=false;$('who').value=who;if($('pass').type!=='password')$('eyeBtn').click();$('loginErr').hidden=!msg;$('loginErr').textContent=msg||''}
$('loginForm').onsubmit=function(e){e.preventDefault();
  var b=e.target.querySelector('.ui-primary');who=$('who').value.trim();pass=$('pass').value.trim();
  b.disabled=true;b.innerHTML='<span class="ui-spin" aria-hidden="true"></span>กำลังเข้าใช้งาน';
  var keep=$('remember').checked;
  load().then(function(){store('inst-who',who);store('inst-remember',keep?'1':'0');if(keep)store('inst-pass',pass);else{try{localStorage.removeItem('inst-pass')}catch(x){}}},function(x){showLogin(x.message)}).then(function(){b.disabled=false;b.textContent='เข้าใช้งาน'});
};
/* ปุ่มรูปตา: สลับแสดง/ซ่อนรหัสผ่าน */
$('eyeBtn').onclick=function(){
  var p=$('pass'),show=p.type==='password',t=show?'ซ่อนรหัสผ่าน':'แสดงรหัสผ่าน';
  p.type=show?'text':'password';this.setAttribute('aria-pressed',show);this.setAttribute('aria-label',t);this.title=t;
  this.querySelector('use').setAttribute('href',show?'#i-eye-off':'#i-eye');p.focus();
};
$('remember').checked=store('inst-remember')!=='0';
(function(){var a=window.APP_VERSION;if(a)[].forEach.call(document.querySelectorAll('[data-version]'),function(e){e.textContent='เวอร์ชัน '+a.v+' · ปรับปรุง '+thDate(a.date)})})();
who=store('inst-who');pass=store('inst-pass');
if(who&&pass){$('app').hidden=false;$('loginBtn').hidden=true;$('main').innerHTML='<div class="ui-sk"></div><div class="ui-sk"></div><div class="ui-sk"></div>';$('title').textContent=TITLES.dash;load().catch(function(e){if(e.auth){pass='';try{localStorage.removeItem('inst-pass')}catch(x){}}showLogin(e.message)})}
else goHome();
})();
