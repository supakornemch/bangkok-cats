'use strict';
const $ = id => document.getElementById(id);
const T = THREE;
const {PI, sin, cos, abs, min, max, sqrt, hypot, atan2, random} = Math;
const TAU = 2*PI;
const clamp = (v,a,b)=>max(a,min(b,v));
const V = (x=0,y=0,z=0)=> new T.Vector3(x,y,z);

function createGame(){
 const canvas=$('game');
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(50,1,.1,220);
 scene.fog=new T.FogExp2(0x916557,.029);
 scene.background=new T.Color(0x503343);
 const hemi=new T.HemisphereLight(0xf4dfef,0xb6a4bc,.67);
 scene.add(hemi);
 const key=new T.DirectionalLight(0xffddae,.43);
 key.position.set(-6,9,5);scene.add(key);
 const rim=new T.DirectionalLight(0xff8652,.52);
 rim.position.set(3,4,-8);scene.add(rim);

 let seed=541;
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 const pick=arr=>arr[Math.floor(rand()*arr.length)];
 function put(parent,obj,x=0,y=0,z=0){
   parent.add(obj);obj.position.set(x,y,z);return obj;
 }
 const group=(p,...args)=>put(p,new T.Group(),...args);
 const geometries=new Map(),materials=new Map();
 function geo(key,make){if(!geometries.has(key))geometries.set(key,make());return geometries.get(key)}
 function mat(color,flat=false){
   if(color.isMaterial)return color;
   const id=color+'-'+flat;
   if(!materials.has(id)){
     const Type=flat?T.MeshBasicMaterial:T.MeshLambertMaterial;
     materials.set(id,flat ? new Type({color}):weather(new Type({color})));
   }
   return materials.get(id);
 }
 const lit=color=>mat(color,true);
 const mesh=(p,g,c,...pos)=>put(p,new T.Mesh(g,mat(c)),...pos);
 function shape(p,g,c,x,y,z,w,h,d){
   const o=mesh(p,g,c,x,y,z);o.scale.set(w,h,d);return o;
 }
 const cube=new T.BoxGeometry(), ball=new T.SphereGeometry(1,22,16), pebble=new T.IcosahedronGeometry(1,0);
 const box=(p,c,...args)=>shape(p,cube,c,...args);
 const oval=(p,c,...args)=>shape(p,ball,c,...args);
 const bud=(p,c,...args)=>shape(p,pebble,c,...args);
 function cyl(p,c,x,y,z,top,base,h,n=12){
   const ratio=+(top/base).toFixed(3);
   return shape(p,geo('c'+ratio+','+n,()=>new T.CylinderGeometry(ratio,1,1,n)),c,x,y,z,base,h,base);
 }
 function rod(p,c,a,b,r,n=6){
   const mid=a.clone().lerp(b,.5);
   const m=cyl(p,c,...mid.toArray(),r,r,a.distanceTo(b),n);
   m.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize());return m;
 }
 function line(p,c,points,r,n=10){
   return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v=>V(...v))),n,r,6,false),c);
 }
 // Combine rigid pieces into one vertex-coloured draw call per shading type.
 function bake(root){
   root.updateWorldMatrix(true,true);
   const inv=root.matrixWorld.clone().invert();
   const batches=[[],[]],v=V(),n=V(),m=new T.Matrix4(),nm=new T.Matrix3();
   root.traverse(o=>{if(o.isMesh) batches[+!!o.material.isMeshBasicMaterial].push(o)});
   root.clear();
   batches.forEach((list,i)=>{
     if(!list.length)return;
     let count=0,ic=0;
     for(const o of list){
       const g=o.geometry;count+=g.attributes.position.count;ic+=g.index?g.index.count:g.attributes.position.count;
     }
     const pos=new Float32Array(3*count),norm=new Float32Array(3*count),color=new Float32Array(3*count);
     const idx=count<65536?new Uint16Array(ic):new Uint32Array(ic);
     let off=0,k=0;
     for(const o of list){
       m.multiplyMatrices(inv,o.matrixWorld);nm.getNormalMatrix(m);
       const g=o.geometry,a=g.attributes;
       for(let j=0;j<a.position.count;j++){
         v.fromBufferAttribute(a.position,j).applyMatrix4(m).toArray(pos,3*(off+j));
         n.fromBufferAttribute(a.normal,j).applyNormalMatrix(nm).toArray(norm,3*(off+j));
         o.material.color.toArray(color,3*(off+j));
       }
       if(g.index)for(let j=0;j<g.index.count;j++)idx[k++]=off+g.index.array[j];
       else for(let j=0;j<a.position.count;j++)idx[k++]=off+j;
       off+=a.position.count;
     }
     const g=new T.BufferGeometry();
     for(const [name,arr] of Object.entries({position:pos,normal:norm,color}))g.setAttribute(name,new T.BufferAttribute(arr,3));
     g.setIndex(new T.BufferAttribute(idx,1));
     const Type=i?T.MeshBasicMaterial:T.MeshLambertMaterial;
     const mtl=new Type({vertexColors:true});mesh(root,g,i?mtl:weather(mtl));
   });
   return root;
 }
 function texture(size,draw){
   const cv=document.createElement('canvas');cv.width=cv.height=size;
   draw(cv.getContext('2d'),size);
   return new T.CanvasTexture(cv);
 }
 function radial(stops){
   return texture(128,(ctx,s)=>{
     const g=ctx.createRadialGradient(64,64,0,64,64,64);
     stops.forEach(([t,c])=>g.addColorStop(t,c));ctx.fillStyle=g;ctx.fillRect(0,0,s,s)
   })
 }
 const haloMap=radial([[0,'#fff'],[.1,'#ffffffce'],[.3,'#ffffff66'],[.6,'#ffffff1a'],[1,'#ffffff00']]);
 const shadeMap=radial([[0,'#fff'],[.45,'#ffffffaa'],[.8,'#ffffff22'],[1,'#ffffff00']]);
 const plane=new T.PlaneGeometry();
 function pool(p,x,z,w,d,col=0x160e2d,opacity=.7,y=.012,add=false){
   const m=new T.MeshBasicMaterial({color:col,map:shadeMap,transparent:true,depthWrite:false,opacity,blending:add?T.AdditiveBlending:T.NormalBlending});
   const o=mesh(p,plane,m,x,y,z);o.scale.set(w,d,1);o.rotation.x=-PI/2;return o;
 }
 function glow(p,x,y,z,s,color=0xff932d,opacity=.6){
   const o=put(p,new T.Sprite(new T.SpriteMaterial({map:haloMap,color,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false})),x,y,z);
   o.scale.set(s,s,1);return o;
 }
 const world=group(scene),close=group(scene),obstacles=[];
 const loadManager=new T.LoadingManager();
 const loader=new T.TextureLoader(loadManager);
 function photo(name){
   const map=loader.load('textures/'+name+'.jpg');
   map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=min(4,renderer.capabilities.getMaxAnisotropy());
   return map;
 }
 const paving=photo('pavement_04'),normals=photo('paving-normal'),damp=photo('damp');
 const paint=photo('peeling_painted_wall'),steel=photo('painted_metal_shutter'),old=photo('worn_shutter'),
   concrete=photo('plaster_brick_01'),tiles=photo('dirty_tiles'),rust=photo('rusty_painted_metal');
 // Precompute coloured pools from each sign into two heights of the alley.
 const lamps=[];
 function light(x,y,z,c,power,r){lamps.push([x,y,z,new T.Color(c),power,r])}
 const lightTex=new T.DataTexture(new Uint8Array(96*512*4),96,512,T.RGBAFormat);
 function lightBake(){
   const arr=lightTex.image.data;
   for(let k=0;k<512;k++)for(let i=0;i<96;i++){
     const x=(i+.5)/96*10-5,z=(k%256+.5)/256*68-53,y=k>=256?3.55:.38;
     let r=.094,g=.065,b=.127;
     for(const [xx,yy,zz,c,w,radius] of lamps){
       const d2=(x-xx)**2+(z-zz)**2+(y-yy)**2;
       if(d2>radius*radius*6)continue;
       const v=w*Math.exp(-d2/(radius*radius));
       r+=c.r*v;g+=c.g*v;b+=c.b*v;
     }
     const j=(k*96+i)*4;
     arr[j]=min(255,r*93);arr[j+1]=min(255,g*93);arr[j+2]=min(255,b*93);arr[j+3]=255;
   }
   lightTex.magFilter=lightTex.minFilter=T.LinearFilter;lightTex.needsUpdate=true;
 }
 const illumination=`
 uniform sampler2D lightTex;
 vec3 localLight(vec3 p){
   vec2 a=vec2(clamp((p.x+5.)*.1,.01,.99),clamp((p.z+53.)/136.,.002,.498));
   vec3 g=texture2D(lightTex,a).rgb, u=texture2D(lightTex,a+vec2(0.,.5)).rgb;
   return mix(g,u,smoothstep(0.,3.8,p.y))*2.74*mix(1.,.32,smoothstep(4.,10.,p.y));
 }`;
 function weather(material){
   material.onBeforeCompile=s=>{
     s.uniforms.lightTex={value:lightTex};s.uniforms.grime={value:damp};
     s.vertexShader='varying vec3 street;\n'+s.vertexShader.replace('#include <project_vertex>',`
       street=(modelMatrix*vec4(transformed,1.)).xyz;
       #include <project_vertex>`);
     s.fragmentShader=illumination+'\nvarying vec3 street;uniform sampler2D grime;\n'+s.fragmentShader
       .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );',`
        vec3 L=localLight(street);
        float dirt=texture2D(grime,street.zy*.48+street.xy*.32).r;
        float ao=.57+.43*smoothstep(0.,.58,street.y);
        vec3 fill=vec3(.154,.115,.185)+L*.82;
        gl_FragColor=vec4(outgoingLight*fill*(.33+dirt*1.05)*ao+vec3(.055,.022,.044),diffuseColor.a);`);
   };
   return material;
 }
 const mirror=new T.PerspectiveCamera(),reflection=new T.WebGLRenderTarget(512,320);
 const roadMat=new T.ShaderMaterial({
   uniforms:{ref:{value:reflection.texture},base:{value:paving},bump:{value:normals},wet:{value:damp},lightTex:{value:lightTex},size:{value:new T.Vector2()},time:{value:0}},
   vertexShader:`varying vec3 pos;void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
   fragmentShader:illumination+`
   varying vec3 pos;
   uniform sampler2D ref,base,bump,wet;
   uniform vec2 size;uniform float time;
   float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
   void main(){
     vec2 uv=gl_FragCoord.xy/size;uv.y=1.-uv.y;
     vec2 q=pos.xz;
     float dis=length(cameraPosition-pos);
     vec3 albedo=texture2D(base,q*.305).rgb;
     vec2 n=texture2D(bump,q*.305).xy*2.-1.;
     float stains=texture2D(wet,q*.186).r;
     float dampness=texture2D(wet,q*.052).r;
     float puddle=smoothstep(.597,.68,dampness*.62+stains*.28+.13*texture2D(wet,q*.78).r);
     float rain=noise(floor(q*128.))-.5;
     float rough=.012+.065*(1.-puddle);
     vec2 move=(n*.92+rain*.32)*rough;
     vec3 r=texture2D(ref,uv+move).rgb*.42;
     r+=texture2D(ref,uv+move*.63+vec2(0.,rough*.24)).rgb*.24;
     r+=texture2D(ref,uv+move*1.11-vec2(0.,rough*.19)).rgb*.22;
     r+=texture2D(ref,uv+move*1.51).rgb*.12;
     vec3 L=localLight(pos);
     vec3 rock=albedo*(vec3(.48,.38,.53)+L*1.01)*(stains+.31)*(1.12-n.y*.9);
     vec3 col=mix(rock,r*vec3(.87,.82,.92),.062+.41*puddle);
     col+=r*r*(.16+.53*puddle)+vec3(.027,.013,.026);
     col*=.61+.39*smoothstep(0.,1.7,3.1-abs(q.x));
     gl_FragColor=vec4(mix(col,vec3(.54,.365,.3),smoothstep(9.,53.,dis)*.85),1.);
   }`
 });
 const road=mesh(scene,new T.PlaneGeometry(40,88),roadMat,0,0,-18);road.rotation.x=-PI/2;
 // Opaque shop surfaces are batched by finish, keeping the shop signs and dirt maps in local UVs.
 const panels=new Map();
 function face(parent,map,x,y,z,w,h,rot=0,tint=0xffffff,unlit=false,repeatX=1,repeatY=1){
   const id=map.uuid+'-'+tint+'-'+unlit;
   if(!panels.has(id)){
     const props={map,color:tint,side:T.DoubleSide};
     panels.set(id,{m:unlit?new T.MeshBasicMaterial(props):weather(new T.MeshLambertMaterial(props)),p:[],uv:[],ix:[]});
   }
   const {p,uv,ix}=panels.get(id),i=p.length/3;
   parent.updateWorldMatrix(true,false);
   for(const [a,b] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]){
     const v=V(x+a*w*cos(rot),y+b*h,z-a*w*sin(rot)).applyMatrix4(parent.matrixWorld);
     p.push(...v.toArray());uv.push((a+.5)*repeatX,(b+.5)*repeatY);
   }
   ix.push(i,i+1,i+2,i,i+2,i+3);
 }
 function finishPanels(){
   for(const {p,uv,ix,m} of panels.values()){
     const g=new T.BufferGeometry();
     g.setAttribute('position',new T.Float32BufferAttribute(p,3));
     g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
     mesh(world,g,m);
   }
   panels.clear();
 }
 const iron=0x585157,black=0x282330,brass=0x975936,cream=0xe8dec4,pipe=0x94736b;
 const mint=0x21ffcc,cyan=0x13ccee,red=0xff3622,honey=0xff9b34;
 const hex=c=>'#'+new T.Color(c).getHexString();
 function artwork(w,h,draw){
   const cv=document.createElement('canvas');cv.width=w;cv.height=h;
   draw(cv.getContext('2d'),w,h);
   const tex=new T.CanvasTexture(cv);tex.anisotropy=4;return tex;
 }
 const names=[
   ['เยาวราช','YAOWARAT',0xffb32f,0x7f1109],
   ['龙兴茶室','โรงน้ำชาหลงซิง',0xff5627,0xffeb98],
   ['บะหมี่เกี๊ยว','WONTON NOODLES',0x65ffdf,0x062523],
   ['ร้านยา','PHARMACY  24 H',0x07ffc0,0x164232],
   ['金行','ห้างทอง',0xff3626,0xffde36],
   ['นวดไทย','THAI MASSAGE',0xff6bbb,0x451342],
   ['กาแฟ','COFFEE   •   24',0x34cdff,0x082449],
   ['อาหารตามสั่ง','OPEN   17:00 – 02:00',0xffd279,0x8c1808],
   ['旅社','โฮเต็ล',0xbb85ff,0x351b52],
   ['รุ่งเรือง','รุ่งเรืองการช่าง',0x8ae8d6,0x15332d],
   ['夜市','ตลาดกลางคืน',0xff7849,0xffedb0],
   ['ข้าวต้ม','โต้รุ่ง',0xffe774,0xdb271d],
   ['โรงแรม','GRAND HOTEL',0xfe78ab,0x4f2557],
   ['สยาม','S I A M',0x4ff7ee,0x14304e],
   ['新福','ซินฮก',0x2cffaa,0x143b31],
   ['สุกี้','SUKI  •  HOT POT',0xdfffab,0x135633]
 ];
 const signs=new Map();
 function signArt(index,vertical=false,neon=false){
   const key=[index,vertical,neon].join('-');if(signs.has(key))return signs.get(key);
   const [title,subtitle,base,ink]=names[index];
   const tex=artwork(vertical?224:640,vertical?768:256,(g,w,h)=>{
     g.fillStyle=neon?'#17162a':hex(base);g.fillRect(0,0,w,h);
     const color=hex(neon?base:ink);
     g.strokeStyle=color;g.fillStyle=color;g.lineWidth=6;
     if(neon){g.shadowColor=color;g.shadowBlur=14}
     g.strokeRect(10,10,w-20,h-20);g.lineWidth=2;g.strokeRect(19,19,w-38,h-38);
     g.textAlign='center';g.textBaseline='middle';
     const label=(txt,sz,x,y,maxW)=>{
       g.font='500 '+sz+'px Mitr, "Noto Sans CJK SC", sans-serif';
       if(neon){g.lineWidth=4;g.strokeText(txt,x,y,maxW)}
       else g.fillText(txt,x,y,maxW);
     };
     if(vertical){
       const lines=title.split('');
       lines.forEach((l,i)=>label(l,166,w*.5,51+(i+.5)*(h-177)/lines.length,w*.78));
       label(subtitle,36,w*.5,h-69,w-48);
     }else{
       label(title,137,w/2,h*.425,w-65);
       label(subtitle,36,w/2,h*.808,w-87);
     }
     for(let i=0;i<680;i++){g.fillStyle='rgba(20,5,12,.11)';g.fillRect(rand()*w,rand()*h,rand()*4,rand()*3.5)}
     const fade=g.createLinearGradient(0,0,w,0);
     fade.addColorStop(0,'#190c294d');fade.addColorStop(.11,'#00000000');fade.addColorStop(.87,'#00000000');fade.addColorStop(1,'#220d2855');
     g.fillStyle=fade;g.fillRect(0,0,w,h);
   });
   signs.set(key,tex);return tex;
 }
 const poster=artwork(512,640,(c,w,h)=>{
   c.fillStyle='#b49c83';c.fillRect(0,0,w,h);
   for(let i=0;i<6;i++){
     c.save();c.translate(128+256*(i%2),104+Math.floor(i/2)*212);c.rotate((rand()-.5)*.15);
     c.fillStyle=pick(['#dac89f','#ae5442','#ab3e31','#413548']);c.fillRect(-119,-102,238,204);
     c.fillStyle=i%2?'#ffda9f':'#331e33';c.textAlign='center';c.font='500 50px Mitr';
     c.fillText(['คอนเสิร์ต','เซ้งร้าน','ลด 50%','ซ่อมด่วน','เปิดรับ','ให้เช่า'][i],0,-28,202);
     for(let j=0;j<6;j++)c.fillRect(-92,-6+j*14,80+rand()*100,6);
     c.restore();
   }
 });
 function blade(o,z,i,h,w,height,vertical,neon=false){
   const angle=0,g=group(o,-w*.5-(i===0?1.45:.4),h,z);
   g.rotation.y=angle;
   box(g,black,0,0,0,w+.085,height+.085,.22);
   for(const j of [-1,1]){
     box(g,iron,i===0?.74:0,height*.39*j,0,w+(i===0?1.61:.68),.048,.059);
     face(g,signArt(i,vertical,neon),0,0,j*.115,w,height,j<0?PI:0,0xffffff,true);
   }
   const v=g.getWorldPosition(V()),c=names[i][2];
   light(v.x,h,v.z,c,neon?.62:.91,1.9);
   glow(world,v.x,h,v.z+.15,max(w,height)*1.95,c,neon?.22:.34);
 }
 const staticSet=group(world);
 function condenser(o,x,y,z,s){
   const g=group(o,x,y,z);g.scale.setScalar(s);
   box(g,0xaea190,0,0,0,.48,.69,1.03);
   box(g,0x786754,-.247,0,.31,.022,.58,.25);
   cyl(g,black,-.252,0,-.135,.283,.283,.026,20).rotation.z=PI/2;
   for(let i=-5;i<=5;i++)box(g,0x988e7f,-.28,i*.05,-.136,.022,.016,.602);
   for(let side of [-1,1]){
     box(g,iron,0,-.38,side*.39,.72,.044,.054);
     rod(g,iron,V(-.26,-.38,side*.39),V(.26,-.91,side*.39),.025);
   }
   line(g,black,[[0,0,.5],[-.08,-.17,.75],[0,-.93,.73],[.26,-1.23,1.1]],.028);
 }
 function chineseLamp(o,z,y,idx){
   const g=group(o,-1.16,y,z);
   cyl(g,black,0,.56,0,.012,.012,.64);
   const col=idx?0xff5720:0xffa92d;
   oval(g,lit(col),0,0,0,.198,.306,.198);
   for(const j of [-1,1])cyl(g,black,0,.269*j,0,.118,.118,.068);
   for(let n=-3;n<=3;n++){
     const r=.2*sqrt(1-(n*.068/.304)**2);
     cyl(g,lit(idx?0xd73619:0xdb6111),0,n*.068,0,r,r,.012,18);
   }
   cyl(g,lit(0xe34715),0,-.37,0,.014,.035,.16);
   const a=g.getWorldPosition(V());glow(world,a.x,a.y,a.z,.99,col,.62);
   light(a.x,a.y,a.z,col,.74,1.48);
 }
 // Local shop axes: -X points out of the storefront toward the road.
 function shop(side,k){
   const z=-1-5*k;
   const o=group(staticSet,side*(3.67+rand()*.18),0,z);if(side<0)o.rotation.y=PI;
   const theme=pick([0xe4cdad,0xc3c0af,0x9ca797,0xdf9987,0x8a96a5]);
   const store=k===0?side>0?7:9:k===1?side===1?0:2:k===2?side===1?11:3:Math.floor(rand()*names.length);
   const open= k===1&&side>0||k%3===0&&side<0&&k!==0;
   const color=side===1&&k<=1?honey:pick([cyan,red,mint,honey,0xff8abb]);
   box(o,theme,1.24,6.5,0,2.46,13,4.98);
   face(o,k%3===0?paint:concrete,-.018,7.81,0,4.96,8.28,-PI/2,0xe6e4ce,false,1,2);
   for(let j=0;j<3;j++){
     const y=4.76+2.92*j;
     box(o,0x8b7363,-.23,y+1.16,0,.51,.16,5.02);
     for(let s of [-1,1]){
       const l=s*1.03;
       box(o,iron,-.08,y,l,.114,1.82,1.75);
       box(o,rand()<.24?lit(pick([0x965443,0x559da0,0xffaa5a])):0x271e30,-.147,y,l,.047,1.65,1.6);
       for(let i=-1;i<=1;i++)box(o,iron,-.177,y,l+i*.413,.04,1.68,.04);
       box(o,iron,-.178,y+.43,l,.044,.036,1.62);
     }
     if((k+j)%3===0){
       box(o,theme,-.68,y-.8,0,1.52,.2,4.96);
       box(o,iron,-1.33,y+.03,0,.04,.06,4.96);
       for(let l=-2.4;l<2.5;l+=.265)box(o,iron,-1.33,y-.38,l,.025,.9,.025);
     }
   }
   for(const j of [-1,1]){
     box(o,0xd2b49e,-.114,1.81,j*2.31,.3,3.65,.36);
     box(o,iron,-.188,.22,j*2.31,.33,.44,.37);
   }
   cyl(o,pipe,-.225,5.6,-2.06,.086,.086,11.2,9);
   for(let i=0;i<6;i++)cyl(o,iron,-.225,i*1.9+.48,-2.06,.099,.099,.066,9);
   for(let i=0;i<3;i++)rod(o,black,V(-.39-i*.1,3.73,-2.5),V(-.39-i*.1,3.73,2.51),.044+i*.025);
   face(o,open?tiles:k%2?concrete:paint,-.059,1.84,0,4.77,3.74,-PI/2,0xfff2dd);
   if(open){
     box(o,walnut,-.13,1.53,0,.26,2.7,3.84);
     box(o,lit(0xff993d),-.278,1.59,0,.065,1.98,3.57);
     for(let i=-5;i<=5;i++)box(o,0x4c2830,-.34,1.59,i*.347,.076,2.18,.044);
     for(let i=0;i<3;i++)box(o,0x48242a,-.33,1.21+i*.5,0,.08,.058,3.72);
     box(o,0x85392e,-.51,.53,0,.81,1.04,3.92);
     box(o,0xb98456,-.51,1.08,0,.99,.085,4.08);
     for(let i=-3;i<4;i++){
       cyl(o,cream,-.842,1.18,i*.47,.124,.061,.118);
       rod(o,0xa66847,V(-.86,1.2,i*.47),V(-.82,1.46,i*.47+.15),.009);
     }
     light(side*2.83,1.64,z,honey,1.12,2.26);
   }else{
     const sh=k%2===0?steel:old;
     face(o,sh,-.124,1.41,.46,3,2.83,-PI/2,0xdecdba,false,1,1.5);
     box(o,iron,-.14,1.47,-1.05,.16,2.96,.11);
     face(o,poster,-.091,1.29,-1.51,.74,1.11,-PI/2,0xffefe4);
     if(k%2===0)face(o,rust,-.118,2.14,-1.34,.39,.52,-PI/2);
   }
   if(k%2===0||k===1){
     const shade=group(o,-.823,3.27,0);shade.rotation.z=.241;
     box(shade,k%2?0xac342b:0x464045,0,0,0,1.753,.07,4.96);
     box(shade,k%2?0xb43924:0x453a40,-.86,-.101,0,.058,.208,4.91);
     for(let j=-2.4;j<2.5;j+=.48){
       rod(o,iron,V(-1.68,3.05,j),V(0,3.45,j),.024);
       rod(o,iron,V(-1.48,3.09,j),V(-.18,2.44,j),.019);
       rod(o,iron,V(-.78,2.73,j),V(-.91,3.28,j),.016);
     }
   }
   if((open||k===0)&&side===1){
     for(let j=0;j<5;j++)chineseLamp(o,j*.9-1.87,2.51,k%2);
   }else{
     box(o,lit(color),-.65,2.92,.3,.066,.045,3.18);
     light(side*2.89,2.61,z,color,1.57,1.94);
   }
   const signY=k%2?3.97:3.32;
   if(k%2!==0||k===0){
     box(o,black,-.359,signY,0,.27,1.09,3.64);
     face(o,signArt(store,false,k%4===1),-.502,signY,0,3.52,1.01,-PI/2,0xffffff,true);
   }
   if(k===0&&side===1)blade(o,1.76,1,2.53,1.12,.55,false);
   else if(k>=0){
     if(k===1&&side===1)blade(o,1.66,0,3.56,1.78,.779,false);
     else blade(o,1.87,store,2.52+rand()*.35,1.19,.52,false,k%2===0);
   }
   blade(o,-1.48,pick([1,4,8,10,14]),4.5+rand()*2,.78,2.64,true,k%2===0);
   if(k%2===0)blade(o,.36,pick([1,4,8,10]),7.53,.9,3.6,true,true);
   if(k>-2&&k<8){
     condenser(o,-.44,2.24,-1.41,.81);
     if(k%2===0)condenser(o,-.52,5.34,1.18,.99);
   }
   box(o,0x716363,-.396,.012,0,1.43,.093,4.98);
 }
 const walnut=0x572e2b;
 for(let i=-2;i<=9;i++)for(const side of [-1,1])shop(side,i);
 // Wires, strained cables, drain pipes and metal street grilles.
 for(let k=-1;k<10;k++){
   const z=-5*k-2,y=4.68+rand()*1.84;
   for(let j=0;j<5;j++){
     const drop=1+rand()*.7;
     line(staticSet,0x211b27,[[-3.6,y,z+j*.09],[-1.4,y-drop*.9,z-.4],[.58,y-drop,z-.53+j*.14],[3.64,y-.51,z-1.1+j*.12]],.009+rand()*.013);
   }
   for(const s of [-1,1]){
     line(staticSet,black,[[s*2.44,4.74,z],[s*2.34,3.94,z-2.55],[s*2.44,4.74,z-5]],.021);
     box(staticSet,black,2.56*s,.013,z,.36,.022,1.04);
     for(let j=0;j<15;j++)box(staticSet,iron,2.56*s,.031,z-.48+j*.068,.34,.027,.029);
   }
 }
 function endWall(z){
   const e=group(staticSet,0,0,z);if(z>0)e.rotation.y=PI;
   box(e,iron,0,7,-2.6,12,16,4);
   face(e,concrete,0,4,-.59,10,8,0,0xd4b597,false,2,2);
   face(e,steel,0,1.76,-.41,5,3.54);
   face(e,signArt(0,false,true),0,4.45,-.38,5.8,1.84,0,0xffffff,true);
   for(const j of [-1,1])for(let i=0;i<3;i++)box(e,lit(0x996044),j*1.63,6.94+i*2.92,-.44,2.28,1.79,.118);
   for(const j of [-1,1])box(e,lit(0x56ffe3),j*2.95,2,-.39,.089,3.96,.091);
   light(0,3,z,honey,1.5,3.5);
 }
 endWall(-48);endWall(11.55);
 // A neon gateway halfway down the lane.
 const arch=group(staticSet,0,0,-20.75);
 for(const x of [-2.38,2.38]){
   cyl(arch,0x963c2e,x,2.2,0,.118,.146,4.4);
   for(let i=0;i<3;i++)cyl(arch,brass,x,1+i*1.42,0,.15,.15,.14);
 }
 box(arch,black,0,3.73,0,5.13,1.42,.34);
 for(const s of [-1,1])face(arch,signArt(13,false,true),0,3.73,.19*s,4.86,1.32,s===1?0:PI,0xffffff,true);
 for(let i=-2;i<=2;i++)box(arch,lit(0xffb830),0,4.55+abs(i)*.085,i*.18,5.65,.062,.17);
 light(0,3,-19,mint,1.22,3.4);
 glow(world,0,3.7,-20.35,7,mint,.31);
 // Tall, staggered blocks beyond the lane close the skyline.
 for(const j of [-1,1]){
   const x=j*2.4,z=-26+j*4;
   box(staticSet,0x3e3849,x,13,z,6.91,17,4.7);
   face(staticSet,concrete,x,12,z+2.37,6.89,14.4,0,0xc6b2a2,false,1,2);
   for(let n=0;n<6;n++){
     box(staticSet,iron,x,5.41+n*1.53,z+2.5,6.85,.09,.27);
     cyl(staticSet,pipe,x-2.76+n*1.07,10.0,z+2.53,.047,.057,10.21,6);
   }
   for(let i=0;i<9;i++)for(let k=-2;k<3;k++){
     box(staticSet,rand()<.21?lit(pick([0xffbc84,0x94ddc6])):0x382936,x+k*1.06,6.1+i*1.53,z+2.41,.66,.9,.092);
   }
 }
 const arrowPanel=artwork(384,188,(g,w,h)=>{
   g.fillStyle='#181b28';g.fillRect(0,0,w,h);g.strokeStyle='#92ffe7';g.lineWidth=6;
   g.strokeRect(9,9,w-18,h-18);g.fillStyle='#a9ffe0';g.textAlign='center';
   g.font='500 74px Mitr';g.fillText('ทรงวาด  →',192,88,340);
   g.font='500 40px Mitr';g.fillText('SONG WAT',192,148);
 });
 const guide=group(staticSet,-2.42,1.68,-2.87);guide.rotation.y=.25;
 cyl(guide,iron,0,-.52,0,.035,.039,2.33);
 box(guide,iron,0,0,0,.94,.461,.071);
 face(guide,arrowPanel,0,0,.041,.91,.429,0,0xffffff,true);
 box(guide,black,0,-.462,0,.656,.319,.071);
 face(guide,signArt(6,false),0,-.462,.04,.63,.29,0,0xcecbc5,true);
 light(-2.83,1.6,-2.91,0x26ffca,.62,1.43);
 for(const j of [-1,1]){
   const x=j*3.04;
   line(staticSet,0x70402c,[[x,0,.23],[x,1.83,.23],[x,1.986,.21],[x+j*.127,2.07,.19],[x+j*.44,2.07,.199]],.071);
   for(let i=0;i<4;i++)cyl(staticSet,iron,x,.24+i*.525,.23,.084,.084,.062);
 }
 // Lit vertical panel at a recessed counter.
 box(staticSet,black,2.209,.625,-5.28,.454,1.255,.347);
 face(staticSet,signArt(14,true),2.209,.625,-5.096,.416,1.18,0,0xffffff,true);
 light(2.29,.68,-5.12,0x17fbd1,1.7,1.71);
 glow(world,2.16,.68,-5.05,2.1,0x26ff9e,.54);
 glow(world,-2.7,2.42,-2.2,3.7,cyan,.27);
 glow(world,1.8,3.32,-4.29,3.62,honey,.28);
 for(let k=0;k<4;k++){
   const z=-.56-k*1.03;
   glow(world,2.276,2.47,z,1.41,0xff8625,.37);
 }
 for(let i=0;i<6;i++){
   const z=-1.5-i*1.14;
   rod(staticSet,iron,V(-3.48,3.32,z),V(-2.77,3.32,z),.026);
   line(staticSet,black,[[-3.02,3.31,z],[-2.94,3.08,z-.44],[-3.02,3.31,z-1.14]],.011);
 }
 
 for(let i=0;i<13;i++)rod(staticSet,black,V(-3.28,3.85+i*.026,.9),V(-3.32,3.43,-4.1),.014);
 
 function shadow(x,z,w,d){pool(close,x,z,w,d,0x0f0816,.78,.021)}
 function crate(x,z,h,c){
   const g=group(staticSet,x,h,z);g.rotation.y=(rand()-.5)*.51;
   box(g,c,0,.061,0,.76,.11,.51);
   for(let i=-1;i<=1;i++)for(const j of [-1,1]){
     box(g,c,0,.292+.127*i,j*.25,.76,.096,.037);
     box(g,c,j*.36,.292+.127*i,0,.048,.096,.48);
     if(i)box(g,c,i*.354,.234,j*.236,.068,.47,.056);
   }
   if(!h)shadow(x,z,1.3,1);
 }
 function chair(x,z,a,col){
   const g=group(staticSet,x,0,z);g.rotation.y=a;
   for(const i of [-1,1])for(const j of [-1,1]){
     const leg=box(g,col,i*.231,.237,j*.235,.058,.474,.069);
     leg.rotation.z=i*.156;leg.rotation.x=-j*.163;
     if(j<0){
       box(g,col,i*.199,.736,-.245,.066,.57,.075).rotation.x=-.135;
       box(g,col,i*.219,.911,-.275,.021,.16,.142).rotation.x=-.135;
     }
   }
   box(g,col,0,.482,0,.515,.069,.512);
   box(g,col,0,.986,-.28,.466,.15,.079).rotation.x=-.148;
   for(let j=-2;j<=2;j++)box(g,col,j*.062,.705,-.248,.033,.425,.051).rotation.x=-.15;
   shadow(x,z,1.05,1.1);
 }
 chair(2.72,-.87,-1.17,0xedd5bf);chair(2.78,-1.87,-1.67,0xc4ccc5);
 chair(-2.67,-12.53,1.19,0xc63526);
 for(let i=0;i<42;i++){
   const j=i%2?1:-1,x=j*(2.54+rand()*.47),z=-3.02-rand()*38;
   if(z<-5&&z>-9)continue;
   const n=1+Math.floor(rand()*3);
   for(let k=0;k<n;k++)crate(x,z,k*.461,pick([0xad5134,0x387e73,0xc39b62,0x99352e]));
 }
 crate(-2.65,-1.1,0,0x986346);crate(-2.72,-1.84,0,0xa56e44);crate(-2.69,-1.84,.48,0x63523f);
 function mototaxi(x,z,angle){
   const g=group(staticSet,x,0,z);g.rotation.y=angle;
   const blue=0x15508f,chrome=0xd7d2b9;
   for(const [u,v] of [[0,1.086],[.591,-.8],[-.591,-.8]]){
     cyl(g,0x211d25,u,.313,v,.311,.311,.196,20).rotation.z=PI/2;
     cyl(g,chrome,u,.313,v,.177,.177,.205,18).rotation.z=PI/2;
     cyl(g,iron,u,.313,v,.079,.079,.23,12).rotation.z=PI/2;
   }
   box(g,blue,0,.523,-.298,1.303,.31,1.943);
   box(g,0x74352d,0,.821,-.661,1.21,.213,.743);
   box(g,0x821a1e,0,1.09,-1.064,1.266,.63,.181);
   box(g,black,0,.81,.21,.62,.31,.54);
   box(g,blue,0,.741,.92,1.14,.433,.33);
   box(g,chrome,0,1.004,.95,1.22,.117,.38);
   box(g,0xe94a25,0,.869,1.103,1.11,.088,.036);
   for(let j of [-1,1]){
     rod(g,chrome,V(j*.55,.87,.97),V(j*.597,1.766,.691),.045);
     rod(g,chrome,V(j*.635,.519,-1.18),V(j*.635,1.794,-1.18),.038);
     rod(g,chrome,V(j*.682,.801,-.77),V(j*.682,.801,.47),.033);
     box(g,blue,j*.64,.667,-.885,.163,.391,.991);
     box(g,red,j*.736,.69,-.847,.058,.046,1.027);
     box(g,black,j*.682,.562,-.075,.187,.122,1.765);
     oval(g,chrome,j*.77,1.286,.864,.087,.117,.046);
     rod(g,iron,V(j*.551,1.191,.917),V(j*.77,1.263,.864),.014);
     cyl(g,black,j*.429,.733,1.123,.093,.093,.077).rotation.x=PI/2;
     cyl(g,lit(0xff8a33),j*.429,.733,1.165,.062,.062,.013).rotation.x=PI/2;
     rod(g,chrome,V(j*.139,.327,1.07),V(j*.139,.883,.891),.038);
   }
   cyl(g,chrome,0,.891,1.163,.164,.164,.161,22).rotation.x=PI/2;
   cyl(g,lit(0xffdfa1),0,.891,1.253,.139,.139,.018,22).rotation.x=PI/2;
   box(g,0x293751,0,1.79,-.222,1.536,.17,2.36);
   box(g,chrome,0,1.726,-.222,1.55,.04,2.375);
   box(g,lit(0xffce53),0,1.957,.45,.493,.17,.19);
   box(g,blue,0,.564,.98,.715,.16,.277);
   for(let i=0;i<4;i++)box(g,chrome,0,.532+i*.032,1.128,.636,.012,.03);
   for(let i=0;i<2;i++)rod(g,black,V(.48*i-.41,1.127,1.006),V(.48*i-.17,1.456,.88),.012);
   for(let j of [-1,1])rod(g,chrome,V(j*.128,.425,1.13),V(j*.403,.511,1.09),.023);
   for(let l=-4;l<=4;l++)box(g,iron,l*.043,1.96,.551,.019,.092,.018);
   shadow(x,z,3.35,4.72);
   light(x,.86,z+1.36,0xff8e47,.88,1.2);
   glow(world,x,.876,z+1.48,1.8,0xffb057,.36);
   obstacles.push([x,z,1.25]);
 }
 mototaxi(-1.674,-6.955,.115);
 mototaxi(1.62,-26.217,PI-.24);
 function bike(x,z){
   const g=group(staticSet,x,0,z);
   for(const j of [-1,1]){
     const wheel=group(g,0,.34,j*.54);
     mesh(wheel,geo('wheel',()=>new T.TorusGeometry(.315,.027,7,32)),black).rotation.y=PI/2;
     for(let k=0;k<9;k++)rod(wheel,iron,V(0,sin(k)*.31,cos(k)*.31),V(0,-sin(k)*.31,-cos(k)*.31),.004,4);
     rod(g,brass,V(0,.34,j*.54),V(0,.32,-.08),.021);
   }
   line(g,brass,[[0,.34,-.54],[0,.781,-.233],[0,.34,-.074],[0,.77,.37],[0,.34,.54]],.025,12);
   rod(g,brass,V(0,.77,-.22),V(0,.77,.37),.021);
   rod(g,iron,V(0,.76,.369),V(0,1.01,.309),.02);
   rod(g,black,V(-.281,1,.31),V(.281,1,.31),.018);
   oval(g,black,0,.866,-.242,.115,.056,.166);
   shadow(x,z,.79,2.1);
 }
 bike(2.31,-3.64);bike(-2.46,-17);
 for(let i=0;i<260;i++){
   const x=(i%2?1:-1)*(.64+2.45*rand()),z=7-rand()*54;
   const b=box(staticSet,pick([0x8a6350,0x846944,0x998172,0x474549]),x,.007,z,.032+rand()*.099,.009,.018+rand()*.061);
   b.rotation.y=rand()*TAU;
 }
 for(let j=0;j<23;j++){
   const x=(j%2?1:-1)*2.51,z=-4-j*1.81;
   cyl(staticSet,0xae5533,x,.258,z,.231,.151,.5);
   for(let i=0;i<14;i++){
     const a=i*2.41;
     const o=bud(staticSet,pick([0x337347,0x3c6233,0x254632]),x+.185*cos(a),.6+rand()*.239,z+.185*sin(a),.066,.271,.091);
     o.rotation.set(sin(a),.47,-cos(a));
   }
 }
 light(-2.13,1.61,-.25,0x00dee7,1.13,2.22);
 light(2.34,1,-.14,0xff5729,.93,2.14);
 light(.23,1.1,-11.23,0x2feeee,.92,3.68);
 light(.03,1.21,-28.49,0xfe457b,1.58,3.21);
 bake(staticSet);finishPanels();lightBake();
 // Ginger tabby, in metres. Each hind leg has a thigh, hock and paw.
 const coats=[[0xd16629,0x6b1f16],[0xe2bca2,0xa28468],[0x9897a2,0x404155],[0x372d35,0x1b1820],[0x965438,0x512e21]];
 const scarves=[0xdb512a,0x26d5bf,0x9962df,0xff6c99,0xfabd3c];
 function makeCat(x,z,s,id,scarf){
   const root=group(close,x,0,z);root.rotation.y=PI;
   const rig=group(root);rig.scale.setScalar(s);
   const body=group(rig),head=group(body,0,.509,.35);
   const shadow=pool(close,x,z,.651*s,1.31*s,0x110612,.95,.013);
   const fur=new T.MeshLambertMaterial(),dark=fur.clone(),collar=fur.clone();
   function paint(i,j){fur.color.setHex(coats[i][0]);dark.color.setHex(coats[i][1]);collar.color.setHex(scarves[j])}
   paint(id,scarf);
   fur.onBeforeCompile=s=>{
     s.uniforms.lightTex={value:lightTex};s.uniforms.bands={value:dark.color};s.uniforms.hair={value:damp};
     s.vertexShader='varying vec3 coat;varying vec3 wp;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     coat=position;wp=(modelMatrix*vec4(transformed,1.)).xyz;`);
     s.fragmentShader=illumination+'\nvarying vec3 coat;varying vec3 wp;uniform vec3 bands;uniform sampler2D hair;\n'+s.fragmentShader
       .replace('#include <color_fragment>',`
         #include <color_fragment>
         vec3 q=coat;
         float tufts=texture2D(hair,q.xy*vec2(2.6,.47)+q.zy*.26).r;
         float v=sin(13.*q.z+4.*abs(q.x)+1.5*sin(q.y*2.2)+tufts*.47);
         diffuseColor.rgb=mix(diffuseColor.rgb,bands,smoothstep(.43,.88,v)*.21)*(.69+.56*tufts);
       `)
       .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );',`
         vec3 light=localLight(wp);
         vec3 viewNormal=normalize(coat);
         float edge=pow(1.-abs(viewNormal.z),3.);
         gl_FragColor=vec4(outgoingLight*(vec3(.265,.212,.293)+light*.358)+edge*vec3(.094,.072,.039)+vec3(.035,.014,.029),1.);
       `);
   };
   oval(body,fur,0,.346,0,.114,.128,.334);
   oval(body,fur,0,.342,-.19,.123,.136,.169);
   oval(body,fur,0,.359,.189,.119,.157,.165);
   oval(body,fur,0,.454,.27,.097,.143,.148).rotation.x=.44;
   oval(head,fur,0,.023,.023,.135,.124,.127);
   oval(head,fur,0,-.004,.084,.118,.092,.11);
   const legs=[],ears=[],tail=[];
   const earsShape=geo('auricle',()=>{
     const g=new T.ConeGeometry(1,1,12);
     const v=g.attributes.position;
     for(let i=0;i<v.count;i++)v.setX(i,v.getX(i)+v.getY(i)*.4);
     g.computeVertexNormals();return g;
   });
   for(const j of [-1,1]){
     const ear=group(head,j*.082,.134,0);ears.push(ear);
     const out=shape(ear,earsShape,fur,0,0,0,.058,.142,.045);out.rotation.z=-j*.19;
     shape(ear,earsShape,0x8c4944,0,0,.013,.04,.109,.042);
     oval(head,0x282023,j*.061,.02,.157,.024,.025,.015);
     oval(head,0xbcc66c,j*.062,.022,.162,.018,.019,.014);
     oval(head,0x19101d,j*.062,.022,.174,.006,.017,.004);
     oval(head,0xf9dfc0,j*.032,-.026,.172,.043,.036,.04);
     for(let i=0;i<3;i++)rod(head,0xb69f88,V(j*.05,-.022,.19),V(j*.197,-.075+i*.04,.192),.001,3);
     for(const k of [-1,1]){
       const hip=group(rig,j*.081,.354,k*.201),joint=group(hip,0,-.171,k===1?-.014:.049);
       oval(hip,fur,0,-.063,k===1?0:.021,k===1?.049:.066,.146,k===1?.062:.093).rotation.x=k===1?.09:-.26;
       const foot=group(joint,0,-.146,k===1?.021:-.046);
       if(k===-1){
         oval(joint,fur,0,-.037,-.037,.039,.091,.039).rotation.x=.67;
         oval(joint,fur,0,-.117,-.063,.028,.064,.03).rotation.x=-.39;
       }else oval(joint,fur,0,-.072,.011,.031,.103,.035).rotation.x=-.13;
       oval(foot,fur,0,-.011,.022,.039,.031,.058);
       legs.push({hip,joint,foot,j,k});
     }
   }
   oval(head,0x5b2927,0,-.004,.213,.023,.014,.013);
   const strap=0x272026;
   oval(body,strap,0,.367,.119,.128,.165,.135);
   oval(body,collar,0,.466,.259,.109,.046,.121).rotation.x=-.5;
   box(body,strap,0,.533,.11,.186,.096,.228);
   box(body,iron,0,.579,.114,.157,.015,.19);
   box(body,0x211d22,0,.591,.111,.139,.012,.179);
   for(let j of [-1,1])box(body,collar,j*.09,.539,.109,.009,.074,.218);
   box(body,lit(0x7ae7bc),.041,.546,-.007,.046,.012,.006);
   let base=group(body,0,.382,-.305);
   for(let i=0;i<13;i++){
     const link=group(base,0,0,i?-.038:0);
     const r=.032-i*.00075;
     oval(link,i>10||i%3===2?dark:fur,0,0,-.019,r,r,.049);
     tail.push(link);base=link;
   }
   function animate(t,phase,run,jump){
     rig.position.y=jump;
     shadow.position.set(root.position.x,.013,root.position.z);shadow.rotation.z=root.rotation.y;
     shadow.material.opacity=.95-jump*.6;
     body.position.y=.004*sin(t*2.6)+.011*run*cos(phase*2);
     body.rotation.z=.04*run*sin(phase);
     head.rotation.y=.159*sin(t*1.66)*(1-run);
     head.rotation.x=-.041+.049*sin(t*2.6);
     ears[0].rotation.x=sin(t*4)*.082;ears[1].rotation.z=-.16+sin(t*4.3)*.053;
     for(const {hip,joint,foot,j,k} of legs){
       const a=phase+(j===1?PI:0)+(k===1?2.22:0);
       const step=sin(a)*run,lift=max(0,cos(a))*run;
       hip.rotation.x=step*.48+.62*lift*k+.6*jump*k;
       joint.rotation.x=-1.18*lift*k;
       foot.rotation.x=-(hip.rotation.x+joint.rotation.x);
       hip.position.y=.354+.028*lift-.021*abs(step);
     }
     tail.forEach((link,i)=>{
       link.rotation.x=i===0?-.82+.68*run:i<4?-.164:i>7?.231:0;
       link.rotation.y=i===0?sin(t*1.36)*.15:.038*sin(t*1.7-i*.26)+.045;
     });
   }
   return {root,animate,paint};
 }
 const player=makeCat(0,0,1,0,0);
 const friends=[makeCat(1.77,-8.62,.83,1,2),makeCat(-1.82,-32,.95,3,4)];
 friends[0].root.rotation.y=-.77;friends[1].root.rotation.y=1.12;
 const starShape=new T.Shape();
 for(let i=0;i<10;i++){
   const a=PI/2+i*PI/5,r=i%2?.24:.46;
   starShape[i?'lineTo':'moveTo'](r*cos(a),r*sin(a));
 }
 starShape.closePath();
 const starGeo=new T.ExtrudeGeometry(starShape,{depth:.12,bevelThickness:.057,bevelSize:.05,bevelSegments:4});
 starGeo.center();
 const locations=[[1.35,-7.94],[-1.3,-14.48],[.89,-22.75],[-1.28,-31.1],[.3,-41.46]];
 const stars=locations.map(([x,z])=>{
   const root=group(close,x,0,z),float=group(root,0,.31,0);
   const model=mesh(float,starGeo,lit(0xffc158));model.scale.setScalar(.26);
   glow(float,0,0,0,.99,0xff982d,.8);pool(root,0,0,.71,1.4,0xff8d2c,.62,.012,true);
   return {root,float,model};
 });
 const target=V(),position=player.root.position;
 const pointers=new Map(),keys=new Set(),joystick=new T.Vector2();
 const marker=mesh(close,new T.RingGeometry(.24,.275,32),lit(0xffcd72));marker.rotation.x=-PI/2;marker.visible=false;
 let followStar=null;
 let yaw=0,pitch=0,zoom=1,distance=2.94,walking=false,phase=0,velocity=0,air=0,t=0,count=0,muted=true;
 let camYaw=0,camPitch=0,camDist=2.94;
 const focus=V(),raycaster=new T.Raycaster(),ground=new T.Plane(V(0,1,0),0);
 let reflectionDirty=true,pixelBudget=1700000,slowFrames=0;
 function resize(){
   const w=innerWidth,h=innerHeight;
   renderer.setPixelRatio(min(1.65,devicePixelRatio,sqrt(pixelBudget/(w*h))));
   renderer.setSize(w,h,false);
   camera.aspect=w/h;camera.fov=w<h?69:50;
   camera.updateProjectionMatrix();
   reflection.setSize(clamp(Math.round(w*.45),240,860),clamp(Math.round(h*.45),170,550));
   renderer.getDrawingBufferSize(roadMat.uniforms.size.value);
   reflectionDirty=true;
 }
 resize();window.addEventListener('resize',resize);
 function updateCamera(dt){
   const k=1-Math.exp(-dt*13);
   camYaw+=(yaw-camYaw)*k;camPitch+=(pitch-camPitch)*k;camDist+=(distance*zoom-camDist)*k;
   const angle=camPitch-.042;
   const dir=V(sin(camYaw)*cos(angle),sin(angle),cos(camYaw)*cos(angle));
   let limit=camDist;
   if(abs(dir.x)>.001)limit=min(limit,(Math.sign(dir.x)*2.23-position.x)/dir.x);
   if(abs(dir.z)>.001)limit=min(limit,((dir.z<0?-47.08:10.96)-position.z)/dir.z);
   for(const [x,z,r] of obstacles){
     const v=V(x-position.x,0,z-position.z);
     const along=v.dot(dir),offset=v.lengthSq()-along*along;
     if(along>0&&offset<r*r)limit=min(limit,along-sqrt(r*r-offset));
   }
   limit=max(.84,limit);
   const y=(camera.aspect<.86?.978:.891)*(.29+.71*min(1,limit/distance));
   focus.set(position.x,y+.45*air,position.z);
   camera.position.copy(focus).addScaledVector(dir,limit);
   camera.lookAt(focus);camera.updateMatrixWorld();
 }
 function reset(){
   yaw=0;camYaw=Math.atan2(sin(camYaw),cos(camYaw));pitch=0;zoom=1;$('reset').hidden=true;
 }
 const screen=new T.Vector2();
 function go(x,y){
   screen.set(x/innerWidth*2-1,1-y/innerHeight*2);raycaster.setFromCamera(screen,camera);
   const ray=raycaster.ray;
   let best=Infinity,chosen;
   for(const s of stars){
     if(!s.root.visible)continue;
     const d=ray.distanceToPoint(s.float.getWorldPosition(V()));
     if(d<.41&&d<best){best=d;chosen=s}
   }
   if(chosen)target.copy(chosen.root.position);
   else if(ray.direction.y>-.001||!ray.intersectPlane(ground,target))return;
   target.x=clamp(target.x,-1.94,1.94);target.z=clamp(target.z,-44.9,7.6);
   walking=true;marker.visible=true;marker.position.set(target.x,.036,target.z);dismissHint();
 }
 const dismissHint=()=>{$('hint').hidden=true};
 const pinch=()=>{const [a,b]=pointers.values();return max(1,hypot(a.x-b.x,a.y-b.y))};
 canvas.onpointerdown=e=>{
   if(e.button!==0)return;
   canvas.setPointerCapture(e.pointerId);
   pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,drag:false});
   if(pointers.size>1)for(const p of pointers.values())p.drag=true;
 };
 canvas.onpointermove=e=>{
   const p=pointers.get(e.pointerId);if(!p)return;
   const dx=e.clientX-p.x,dy=e.clientY-p.y;
   if(!p.drag&&hypot(dx,dy)<5)return;
   p.drag=true;const old=pointers.size>1?pinch():0;
   p.x=e.clientX;p.y=e.clientY;
   if(old)zoom=clamp(zoom*old/pinch(),.63,1.54);
   else{
     yaw-=dx*4.1/innerWidth;
     pitch=clamp(pitch+dy*2.03/innerHeight,-.16,.91);
   }
   $('reset').hidden=false;dismissHint();
 };
 canvas.onpointerup=e=>{
   const p=pointers.get(e.pointerId);pointers.delete(e.pointerId);
   if(p&&!p.drag)go(e.clientX,e.clientY);
 };
 canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
 canvas.onwheel=e=>{
   e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.001),.63,1.54);$('reset').hidden=false;
 };
 let stickID=null;
 const stick=$('stick'),knob=stick.firstElementChild;
 function stickMove(e){
   if(e.pointerId!==stickID)return;
   const r=stick.getBoundingClientRect(),len=r.width*.27;
   joystick.set(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2).divideScalar(len).clampLength(0,1);
   knob.style.transform='translate('+joystick.x*len+'px,'+joystick.y*len+'px)';
 }
 stick.onpointerdown=e=>{
   if(stickID!==null)return;
   stickID=e.pointerId;stick.setPointerCapture(stickID);stickMove(e);dismissHint();
 };
 stick.onpointermove=stickMove;
 function release(){joystick.set(0,0);stickID=null;knob.style.transform=''}
 stick.onlostpointercapture=e=>{if(e.pointerId===stickID)release()};
 window.addEventListener('blur',()=>{release();pointers.clear();keys.clear()});
 const moves=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowRight','ArrowDown'];
 window.addEventListener('keydown',e=>{
   if($('panel').open||e.altKey||e.ctrlKey||e.metaKey)return;
   if(moves.includes(e.code)){keys.add(e.code);e.preventDefault();dismissHint()}
   if(e.code==='Space'&&(e.target.tagName!=='BUTTON'||!e.target.matches(':focus-visible'))){e.preventDefault();if(!e.repeat)jump()}
   if(e.code==='KeyR')reset();
 });
 window.addEventListener('keyup',e=>keys.delete(e.code));
 let audio;
 function sound(){
   if(!audio)audio=new AudioContext();
   if(audio.state==='suspended')audio.resume();
   muted=!muted;return !muted;
 }
 function chirp(start,end,duration=.16,gain=.055){
   if(muted||!audio)return;
   const source=audio.createOscillator(),volume=audio.createGain(),now=audio.currentTime;
   source.frequency.setValueAtTime(start,now);source.frequency.exponentialRampToValueAtTime(end,now+duration);
   volume.gain.setValueAtTime(gain,now);volume.gain.exponentialRampToValueAtTime(.0001,now+duration);
   source.connect(volume);volume.connect(audio.destination);source.start();source.stop(now+duration);
 }
 function jump(){if(!air&&!velocity){velocity=4.13;chirp(290,740)}}
 function block(p){
   p.x=clamp(p.x,-1.94,1.94);p.z=clamp(p.z,-44.9,7.6);
   for(const [x,z,r] of obstacles){
     const dx=p.x-x,dz=p.z-z,d=hypot(dx,dz);
     if(d<r){
       const sign=x>0?-1:1;
       p.x=x+sign*sqrt(max(0,r*r-dz*dz));
     }
   }
 }
 const sparks=[],rockets=[];
 const sparkTex=radial([[0,'white'],[.36,'#ffffffee'],[1,'#ffffff00']]);
 const sparkGeo=new T.BufferGeometry(),maxPts=2600;
 const coords=new T.BufferAttribute(new Float32Array(maxPts*3),3);
 const rgb=new T.BufferAttribute(new Float32Array(maxPts*3),3);
 sparkGeo.setAttribute('position',coords);sparkGeo.setAttribute('color',rgb);
 const burstMesh=put(close,new T.Points(sparkGeo,new T.PointsMaterial({size:.092,vertexColors:true,map:sparkTex,blending:T.AdditiveBlending,depthWrite:false,transparent:true})));
 burstMesh.frustumCulled=false;
 function burst(center,small=false){
   const tint=new T.Color(small?0xffbd36:pick([0xff4b85,0xff9842,0x71eaff,0xffdd58,0xc599ff]));
   const amount=small?25:110;
   for(let j=0;j<amount;j++){
     const a=TAU*j/amount,spd=(small?1.31:3.75)*(.27+.78*random());
     const v=V(sin(a),cos(a),random()-.5).applyAxisAngle(V(0,1,0),camYaw).multiplyScalar(spd);
     const col=j%3?tint:new T.Color(0xffeba2);
     sparks.push({p:center.clone(),v,life:(small?.42:1.54)*(.66+random()*.43),col,small});
   }
   if(!small)chirp(140,22,.56,.12);
 }
 function shoot(offset=0){
   const pos=V(0,0,-5.8).applyAxisAngle(V(0,1,0),camYaw).add(position);
   pos.y=3.29+random()*.86;
   pos.x+=cos(camYaw)*offset*.31;pos.z-=sin(camYaw)*offset*.31;
   rockets.push({pos,elapsed:0});chirp(380,1100,.59);
 }
 function fireworks(){
   if(rockets.length>5)return;
   if(position.z < -39 || abs(sin(camYaw))>.33 || cos(camYaw)<0){
     yaw=position.z < -39?PI:0;
     camYaw=yaw;$('reset').hidden=false;
   }
   pitch=-.16;zoom=1;
   setTimeout(()=>{if(pitch===-.16)pitch=0},4400);
   shoot(-4);setTimeout(()=>shoot(3.8),390);setTimeout(()=>shoot(.4),860);
 }
 function updateFX(dt){
   for(let i=rockets.length-1;i>=0;i--){
     const rocket=rockets[i];rocket.elapsed+=dt*1.49;
     if(rocket.elapsed>1){burst(rocket.pos);rockets.splice(i,1)}
     else{
       const p=rocket.pos.clone();p.y*=rocket.elapsed;
       sparks.push({p,v:V(0,-1,0),col:new T.Color(0xffcf72),life:.34});
     }
   }
   let k=0;
   for(let i=sparks.length-1;i>=0;i--){
     let s=sparks[i];s.life-=dt;
     if(s.life<=0||k>=maxPts-4){sparks.splice(i,1);continue}
     s.v.y-=dt*(s.small?4:3);s.p.addScaledVector(s.v,dt);s.v.multiplyScalar(1-dt*.56);
     const n=s.small?1:4;
     for(let j=0;j<n;j++){
       coords.setXYZ(k,s.p.x-s.v.x*j*.027,s.p.y-s.v.y*j*.027,s.p.z-s.v.z*j*.027);
       const f=min(1,s.life*2.9)*(1-j*.24);rgb.setXYZ(k++,s.col.r*f,s.col.g*f,s.col.b*f);
     }
   }
   coords.needsUpdate=rgb.needsUpdate=true;sparkGeo.setDrawRange(0,k);
 }
 function collect(s){
   s.root.visible=false;
   burst(s.float.getWorldPosition(V()),true);count++;$('points').textContent=count;$('score').classList.add('earned');
   chirp(660+count*130,920+count*150,.35);dismissHint();
   if(count===4)notify('อีกดวงเดียว! แตะดาวหรือลูกศรสีทองได้เลย');
   if(count===5){
     fireworks();$('again').hidden=false;
     notify('เก็บดาวครบแล้ว! ชมพลุฉลองกัน ✦',3900);
   }
 }
 function restart(){
   count=0;$('points').textContent='0';$('score').classList.remove('earned');$('again').hidden=true;
   let i=0;
   for(const s of stars){
     s.root.visible=true;
     const [x,z]=locations[i++];
     s.root.position.set(x,0,z);
   }
   position.set(0,0,0);walking=false;player.root.rotation.y=PI;reset();
 }
 function direct(){
   const arrow=$('arrow');
   let nearest=Infinity,angle=0,visible=false;
   for(const {root,float} of stars){
     if(!root.visible)continue;
     const pos=float.getWorldPosition(V()),pt=pos.clone().project(camera);
     if(pt.z<1&&pt.z>0&&abs(pt.x)<.93&&pt.y>-.74&&pt.y<.86){visible=true;break}
     const d=position.distanceTo(pos);
     if(d<nearest){
       nearest=d;followStar=root;
       const dir=root.position.clone().sub(position).applyAxisAngle(V(0,1,0),-camYaw);
       angle=atan2(dir.z,dir.x);
     }
   }
   arrow.hidden=visible||!isFinite(nearest)||walking;
   if(!arrow.hidden){
     arrow.style.setProperty('--angle',angle+'rad');
     arrow.style.left=(innerWidth*(.5+.355*cos(angle))-19)+'px';
     arrow.style.top=(innerHeight*(.5+.234*sin(angle))-19)+'px';
   }
 }
 $('arrow').onclick=()=>{
   if(!followStar||!followStar.visible)return;
   target.copy(followStar.position);walking=true;
   marker.position.set(target.x,.036,target.z);dismissHint();
 };
 const motion=new T.Vector2(),oldPos=V();
 function updatePlayer(dt){
   const held=(a,b)=>Number(keys.has(a)||keys.has(b));
   motion.set(held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),held('KeyS','ArrowDown')-held('KeyW','ArrowUp')).add(joystick);
   if(motion.length()>.07){
     walking=false;
     motion.clampLength(0,1).rotateAround({x:0,y:0},-camYaw).multiplyScalar(dt*2.87);
   }else if(walking){
     motion.set(target.x-position.x,target.z-position.z).clampLength(0,dt*2.87);
   }else motion.set(0,0);
   oldPos.copy(position);position.x+=motion.x;position.z+=motion.y;block(position);
   const dist=oldPos.distanceTo(position);
   if(walking&&(position.distanceTo(target)<.045||dist<dt*.034))walking=false;
   marker.visible=walking;
   if(dist>.00001){
     const angle=atan2(motion.x,motion.y)-player.root.rotation.y;
     player.root.rotation.y+=atan2(sin(angle),cos(angle))*min(1,dt*14);
   }
   phase+=dist*8.75;
   air=max(0,air+velocity*dt-8.6*dt*dt);velocity=air>0?velocity-17.2*dt:0;
   player.animate(t,phase,min(1,dist/max(.00001,dt*1.5)),air);
   friends.forEach((f,i)=>f.animate(t*1.1+i,0,0,0));
   stars.forEach(({root,model,float},i)=>{
     if(!root.visible)return;
     float.position.y=.31+.054*sin(t*2.3+i*3);
     float.rotation.y=camYaw+.38*sin(t*1.9+i*.9);model.rotation.z=.135*sin(t*1.9);
     if(root.position.distanceTo(position)<.69)collect({root,float});
   });
 }
 // Thin plumes of cooking steam rise above the curb.
 const plumes=[];
 for(const [x,z] of [[-2.69,-2.13],[2.23,-9.17],[-2.15,-16.41],[1.95,-33.9]]){
   for(let i=0;i<5;i++){
     const vapour=glow(close,x,0,z,1.2,0xc6b9b2,.12);
     plumes.push({vapour,x,z,i});
   }
 }
 const balloons=[];
 function launch(){
   reset();walking=false;
   const g=group(world,position.x,.4,position.z-1.45);
   cyl(g,lit(0xff853d),0,0,0,.155,.123,.357);
   cyl(g,lit(0xffdb9a),0,-.096,0,.144,.118,.193);
   glow(g,0,0,0,1.45,0xff9034,.78);balloons.push(g);
   notify('ปล่อยโคมแล้ว ขอให้สมหวังนะ ✦');
 }
 let last=0,frameNo=0;
 const previousView=new T.Matrix4();
 function draw(){
   if(reflectionDirty||!previousView.equals(camera.matrixWorld)||(balloons.length&&frameNo++%3===0)){
     reflectionDirty=false;
     previousView.copy(camera.matrixWorld);
     mirror.copy(camera);mirror.position.y=-camera.position.y;
     const aim=focus.clone();aim.y=-aim.y;mirror.lookAt(aim);
     road.visible=close.visible=false;
     renderer.setRenderTarget(reflection);renderer.render(scene,mirror);
     renderer.setRenderTarget(null);road.visible=close.visible=true;
   }
   renderer.render(scene,camera);
 }
 function loop(ms){
   const dt=min(.08,(ms-last)*.001);last=ms;t+=dt;
   if(dt>.05 && !document.hidden)slowFrames++;else slowFrames=max(0,slowFrames-1);
   if(slowFrames>24&&pixelBudget>550000){pixelBudget*=.63;slowFrames=0;resize()}
   if(!$('panel').open)updatePlayer(dt);
   updateCamera(dt);
   for(let j=balloons.length-1;j>=0;j--){
     const g=balloons[j];g.position.y+=.65*dt;g.position.z-=.38*dt;
     if(g.position.y>14){world.remove(g);g.children[2].material.dispose();balloons.splice(j,1)}
   }
   for(const {vapour,x,z,i} of plumes){
     const f=(t*.196+i*.2)%1;
     vapour.position.set(x+sin(t*.75+f*3)*.178,1.18+f*1.92,z+.06*cos(i+t));
     vapour.scale.set(.48+f*1.23,.92+f*1.65,1);
     vapour.material.opacity=.116*sin(f*PI);
   }
   updateFX(dt);direct();draw();
   requestAnimationFrame(loop);
 }
 loadManager.onProgress=(_,finished,total)=>{
   const bar=document.querySelector('progress');bar.max=total;bar.value=finished;
 };
 loadManager.onLoad=()=>{requestAnimationFrame(ms=>{
   loop(ms);$('loading').hidden=true;document.body.classList.add('ready');
 })};
 return {reset,jump,fireworks,launch,sound,restart,coats,scarves,paint:player.paint,
   capture(){draw();return canvas.toDataURL('image/png')}};
}
