'use strict';
let toastTimer;
function notify(text,duration=2600){
 clearTimeout(toastTimer);$('toast').textContent=text;$('toast').hidden=false;
 toastTimer=setTimeout(()=>{$('toast').hidden=true},duration);
}
function initUI(game){
 const panel=$('panel'),input=document.querySelector('textarea'),url=document.querySelector('input');
 function menu(active){
   document.body.classList.toggle('menuOpen',active);
   $('menu').setAttribute('aria-expanded',active);
 }
 $('menu').onclick=()=>menu(!document.body.classList.contains('menuOpen'));
 $('game').addEventListener('pointerdown',()=>menu(false));
 window.addEventListener('keydown',e=>{
   if(panel.open)return;
   if(e.key==='Escape'||e.code==='KeyM')$('menu').click();
 });
 $('activities').addEventListener('click',()=>menu(false));
 const show=id=>{
   menu(false);
   for(const s of panel.querySelectorAll('section'))s.hidden=s.id!==id;
   panel.showModal();
 };
 document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>panel.close());
 panel.addEventListener('click',e=>{
   const r=panel.getBoundingClientRect();
   if(e.target===panel&&(e.clientX<r.x||e.clientX>r.right||e.clientY<r.y||e.clientY>r.bottom))panel.close();
 });
 $('help').onclick=$('score').onclick=()=>show('instructions');
 $('style').onclick=()=>show('dress');
 $('sound').onclick=()=>{
   const on=game.sound();
   $('sound').querySelector('use').setAttribute('href',on?'#i-sound':'#i-mute');
   $('sound').title=on?'ปิดเสียง':'เปิดเสียง';$('sound').setAttribute('aria-label',$('sound').title);
 };
 $('jump').onclick=game.jump;$('fire').onclick=game.fireworks;$('again').onclick=game.restart;$('reset').onclick=game.reset;
 $('photo').onclick=()=>{
   $('download').href=$('snapshot').src=game.capture();
   show('album');
 };
 function read(key,fallback){
   try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}
 }
 function write(key,value){
   try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
 }
 const settings=read('bkk.look',{coat:0,scarf:0});
 function palette(id,colors,names,key){
   const wrap=$(id);
   if(!Number.isInteger(settings[key])||!colors[settings[key]])settings[key]=0;
   colors.forEach((c,i)=>{
     const b=document.createElement('button');
     b.title=names[i];b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',i===settings[key]);
     b.style.backgroundColor='#'+c.toString(16).padStart(6,'0');wrap.append(b);
     b.onclick=()=>{
       settings[key]=i;write('bkk.look',settings);game.paint(settings.coat,settings.scarf);
       [...wrap.children].forEach((child,j)=>child.setAttribute('aria-pressed',j===i));
     };
   });
 }
 palette('coats',game.coats.map(c=>c[0]),['ส้ม','ครีม','เทา','ดำ','น้ำตาล'],'coat');
 palette('scarves',game.scarves,['แดง','เขียว','ม่วง','ชมพู','เหลือง'],'scarf');
 game.paint(settings.coat,settings.scarf);
 const data=read('bkk',[]),list=Array.isArray(data)?data.filter(s=>typeof s==='string').slice(0,30):[];
 function clearLink(){url.hidden=true;$('notice').textContent=''}
 input.oninput=clearLink;
 function notes(){
   $('notes').replaceChildren();
   if(!list.length)$('notes').textContent='ยังไม่มีคำอธิษฐาน';
   for(const text of list){
     const b=document.createElement('button');b.textContent=text;
     b.onclick=()=>{input.value=text;clearLink();input.focus()};
     $('notes').append(b);
   }
 }
 $('wish').onclick=()=>{clearLink();notes();show('letters')};
 function message(){
   if(!input.value.trim()){$('notice').textContent='เขียนคำอธิษฐานก่อนนะ';input.focus();return ''}
   return input.value.trim();
 }
 $('save').onclick=()=>{
   const text=message();if(!text)return;
   list.unshift(text);list.length=Math.min(list.length,30);const ok=write('bkk',list);
   input.value='';panel.close();game.launch();
   if(!ok)notify('ปล่อยโคมแล้ว แต่เก็บได้เฉพาะรอบนี้');
 };
 $('share').onclick=async()=>{
   const text=message();if(!text)return;
   const link=location.href.split('#')[0]+'#'+new URLSearchParams({wish:text});
   url.value=link;
   try{await navigator.clipboard.writeText(link);$('notice').textContent='คัดลอกลิงก์แล้ว นำไปส่งให้เพื่อนได้เลย'}
   catch{url.hidden=false;url.select();$('notice').textContent='เลือกลิงก์ด้านบนแล้วกดคัดลอก'}
 };
 function incoming(){
   const note=new URLSearchParams(location.hash.slice(1)).get('wish')?.slice(0,120);
   $('received').hidden=!note;
   if(note){$('received').querySelector('p').textContent=note;$('wish').click()}
 }
 window.addEventListener('hashchange',incoming);incoming();
}
document.fonts.load('500 18px Mitr').then(()=>{try{
 const game=createGame();initUI(game);
}catch(e){
 console.error(e);$('loading').textContent='เปิดฉาก 3D ไม่สำเร็จ ลองใช้เบราว์เซอร์ที่รองรับ WebGL และเปิดการเร่งผลด้วยฮาร์ดแวร์';
}});
