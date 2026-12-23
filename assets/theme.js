// ตั้งธีมก่อนแสดงผล เพื่อไม่ให้หน้ากะพริบ
(function(){var t;try{t=localStorage.getItem('inst-theme')}catch(e){}
if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
document.documentElement.setAttribute('data-theme',t)})();
