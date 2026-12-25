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
 scene.fog=new T.FogExp2(0x9d7cc0,.006);
 scene.background=new T.Color(0x292561);
 const hemi=new T.HemisphereLight(0xffefff,0xb294ba,.81);
 scene.add(hemi);
 const key=new T.DirectionalLight(0xffddae,.69);
 key.position.set(-6,9,5);scene.add(key);
 const rim=new T.DirectionalLight(0xffc285,.55);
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
     materials.set(id,new Type({color}));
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
     mesh(root,g,new Type({vertexColors:true}));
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
 const portrait=innerWidth/innerHeight<.9;
 const world=group(scene), close=group(scene);
 // The night sky follows the camera, including its reflected position.
 const skyMat=new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,uniforms:{sun:{value:V(portrait?.147:.325,.192,-1).normalize()},time:{value:0}},
   vertexShader:`varying vec3 ray;
   void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`
   varying vec3 ray;
   uniform vec3 sun;
   uniform float time;
   float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
   float noise(vec2 p){
      vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
      return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
   }
   void main(){
     vec3 d=normalize(ray);float h=max(d.y,0.);
     vec3 c=mix(vec3(1.,.52,.43),vec3(.56,.34,.65),smoothstep(-.07,.105,h));
     c=mix(c,vec3(.135,.156,.446),smoothstep(.025,.24,h));
     c=mix(c,vec3(.032,.055,.216),smoothstep(.15,.46,h));
     vec2 uv=d.xz/(h+.042)*vec2(1.45,2.6)+time*.002;
     float cloud=noise(uv)*.58+noise(uv*2.1)*.27+noise(uv*4.1)*.15;
     c+=smoothstep(.46,.8,cloud)*vec3(.32,.14,.15)*(1.-smoothstep(.07,.35,h));
     vec2 stars=(d.xz/(abs(d.y)+1.))*124.;
     float id=hash(floor(stars));
     float r=length(fract(stars)-.5);
     float f=(.7+.3*sin(time*1.8+id*250.))*smoothstep(.04,.19,h);
     if(id>.905)c+=vec3(1.,.94,.83)*f*(1.-smoothstep(.0,.07+max(0.,id-.985)*5.,r));
     float m=distance(d,sun);
     c+=vec3(.95,.49,.2)*(.38*exp(-m*10.)+.5*exp(-abs(m-.047)*44.));
     c=mix(c,vec3(1.,.94,.72)+.046*noise(d.xy*92.),1.-smoothstep(.046,.048,m));
     gl_FragColor=vec4(c,1.);
   }`
 });
 const sky=mesh(scene,new T.SphereGeometry(160,48,24),skyMat);
 sky.renderOrder=-10;sky.frustumCulled=false;
 // Reflect the opposite bank in a smaller second pass. The wooden pier masks the near shore.
 const waterY=-.58, mirror=new T.PerspectiveCamera(), reflection=new T.WebGLRenderTarget(512,320);
 const waterMat=new T.ShaderMaterial({
   uniforms:{map:{value:reflection.texture},time:{value:0},resolution:{value:new T.Vector2()}},
   vertexShader:`varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
   fragmentShader:`
   varying vec3 wp;uniform sampler2D map;uniform vec2 resolution;uniform float time;
   float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
   float noise(vec2 p){
     vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
     return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
   }
   void main(){
     vec2 uv=gl_FragCoord.xy/resolution;uv.y=1.-uv.y;
     vec2 q=wp.xz*vec2(2.,9.);
     float ripple=noise(q+time*.7)+noise(q*vec2(.47,.62)-time*.9)-1.;
     float wave=noise(q*.27+time*.52)-.5;
     float dist=length(wp-cameraPosition);
     vec2 shift=vec2(ripple*.021+wave*.018,ripple*.065+wave*.038);
     vec3 refl=texture2D(map,uv+shift).rgb;
     float g=dot(refl,vec3(.4,.45,.15));
     vec3 base=mix(vec3(.035,.15,.28),vec3(.21,.19,.45),clamp(dist*.026,0.,1.));
     base+=vec3(.06,.11,.16)*(ripple+wave);
     vec3 c=mix(base,refl*vec3(.97,.79,.87),.32+.61*smoothstep(.36,.78,g));
     c+=vec3(1.,.72,.4)*smoothstep(.63,.85,ripple+wave*.42)*(.35+g);
     gl_FragColor=vec4(c,1.);
   }`
 });
 const water=mesh(scene,new T.PlaneGeometry(270,270),waterMat,0,waterY,0);water.rotation.x=-PI/2;
 // Distant buildings with individual illuminated window bands.
 const skyline=group(world);
 function tower(x,z,w,h,d,special){
   const c=pick([0x302756,0x323361,0x312449,0x3c3361,0x373668]);
   const b=group(skyline,x,-.7,z);
   b.rotation.y=-atan2(x,-z);
   box(b,c,0,h/2,0,w,h,d);
   const tint=pick([0xffbf74,0xffaaa4,0x92c4ff,0xffdf9f]);
   for(let j=1;j<h-.2;j+=.57){
     for(let k=-w/2+.28;k<w/2-.18;k+=.55){
       if(rand()>.60)box(b,lit(rand()>.24?tint:0x6966a0),k,j,d/2,.28,.205,.038);
     }
   }
   if(special===1){
     for(let i=0;i<9;i++){
       let a=i*.46;
       box(b,0x635888,cos(a)*.86,h*i/9+h/16,sin(a)*.65,w*.84,h/8,d*.93);
       box(b,lit(0x83d8ff),cos(a)*.86,h*(i+1)/9,sin(a)*.65+d*.47,w*.87,.10,.11);
     }
     box(b,lit(0xfab57a),0,h,0,w,.23,d);
   }else if(special===2){
     cyl(b,0x6d4269,0,h+.64,0,w*.31,w*.35,1.3);
     oval(b,lit(0xffcf6b),0,h+1.25,0,w*.33,w*.25,w*.33);
     cyl(b,lit(0xffe193),0,h+2.75,0,0,.16,2);
   }else if(rand()<.36){
     box(b,lit(tint),0,h,0,w,.13,d);box(b,c,0,h+.44,0,w*.68,.85,d*.66);
     cyl(b,c,0,h+1,0,.025,.065,2,5);bud(b,lit(0xff424b),0,h+2,0,.115,.12,.115);
   }
 }
 for(let i=0;i<86;i++){
   const a=i/86*TAU,r=76+rand()*12;
   tower(sin(a)*r,-cos(a)*r,3+rand()*4,3+rand()*7,3,0);
 }
 tower(32,-70,4.1,16,3.4,1);tower(41,-70,5,11.7,4,2);
 tower(-44,-68,4.7,13,3,2);
 bake(skyline);
 const bank=group(world);
 const warm=lit(0xffb952),gold=lit(0xffdc87),ivory=lit(0xffedb6),brick=0x92354a,teal=0x17475b;
 function prang(p,x,y,z,s){
   const o=group(p,x,y,z);o.scale.setScalar(s);
   // Stepped square base, projecting niches and the tapering ribbed spire.
   for(let i=0;i<4;i++){
     const w=8.5-i*1.06,dy=i*1.24;
     box(o,0xbc7853,0,dy+.58,0,w,1.2,w);
     for(let j=-3;j<=3;j++){
       const xx=j*w/7.15;
       box(o,lit(0xffcd82),xx,dy+.55,w/2,w*.073,.8,.36);
       box(o,0xb6422c,xx,dy+.56,w/2+.2,w*.024,.45,.1);
     }
     for(let j of [-1,1]){
       cyl(o,ivory,j*w*.47,dy+1.6,w*.47,0,.24,1.33,6);
       box(o,warm,0,dy+.23*j+.82,0,w+.25,.15,w+.46);
     }
     box(o,ivory,0,dy+1.15,0,w+.34,.13,w+.6);
   }
   for(let k=0;k<4;k++){
     const n=group(o);n.rotation.y=k*PI/2;
     box(n,0x9e5233,0,5.57,2.14,1.84,3.28,1.23);
     box(n,lit(0xffaa52),0,5.75,2.8,1.31,2,.14);
     box(n,0x74313a,0,5.9,2.89,.74,1.65,.14);
     for(const j of [-1,1]){
       rod(n,ivory,V(j*.89,6.67,2.96),V(0,8.66,2.57),.115);
       cyl(n,gold,j*.88,5.83,2.8,.11,.18,2.1);
     }
     cyl(n,ivory,0,6,2.96,0,.23,1.14);
   }
   for(let i=0;i<14;i++){
     const a=i/14,y=4.85+i*.65,w=2.65*(1-.91*a**1.37);
     cyl(o,i%3===0?warm:lit(0xf9b271),0,y+.31,0,w*.93,w,.69,16);
     cyl(o,i%2?ivory:gold,0,y,0,w+.06,w+.13,.14,16);
     for(let j=0;j<14;j++){
       const ang=j*TAU/14;
       cyl(o,j%2?ivory:0xc2633d,sin(ang)*w,y+.36,cos(ang)*w,.038,.105,.62,5);
     }
   }
   cyl(o,ivory,0,14.36,0,.06,.38,2.5);
   for(let i=0;i<5;i++)cyl(o,warm,0,14+i*.27,0,.08,.36-.045*i,.14);
   cyl(o,gold,0,15.95,0,0,.075,2);bud(o,gold,0,16.75,0,.11,.22,.11);
 }
 function temple(p,x,y,z,s){
   const a=group(p,x,y,z);a.scale.setScalar(s);
   box(a,0xebb877,0,1,0,7,2,3);
   for(let j=-3;j<=3;j++)box(a,warm,j,1,1.55,.54,1.46,.24);
   for(let i=0;i<3;i++){
     const w=4.55-.7*i,h=2.13+i*.89;
     for(let side of [-1,1]){
       const o=group(a,side*w*.5,h+.58,0);
       o.rotation.z=-side*atan2(1.3,w);
       box(o,i%2?teal:brick,0,0,0,w+.38,.6,4.35-i*.57);
       box(o,gold,0,-.21,0,w+.55,.09,4.55-i*.57);
       for(let j of [-1,1])
         rod(a,gold,V(side*w,h-.2,j*(2.17-i*.28)),V(side*(w+.34),h+.76,j*(2.17-i*.28)),.075);
     }
   }
   cyl(a,gold,0,5.44,0,.02,.15,1.43);
 }
 const tx=portrait?-5.1:-10.5;
 box(bank,0x432945,0,-.3,-54,138,1.25,13);
 box(bank,warm,0,.36,-47.5,138,.10,.23);
 for(let x=-60;x<66;x+=2.1){
   box(bank,0xb55853,x,.56,-47.47,.26,1.6,.35);
   bud(bank,gold,x,1.43,-47.47,.21,.27,.21);
 }
 for(let x=-62;x<=62;x+=10)temple(bank,x,.23,-54,.73+rand()*.35);
 prang(bank,tx,.4,-53,1.02);
 for(const side of [-1,1]){
   prang(bank,tx+side*5.7,.42,-50,.57);
   prang(bank,tx+side*9.1,.42,-53,.43);
   temple(bank,tx+side*14.45,.35,-51,1.05);
 }
 for(let i=0;i<74;i++){
   let x=rand()*124-62;
   if(abs(x-tx)<11)continue;
   let w=1.2+rand()*1.6;
   bud(bank,pick([0x143746,0x184055,0x132a3c]),x,1,-49,w,rand()*2.8+1,w);
 }
 bake(bank);
 glow(world,tx,8,-48,24,0xff8b32,.34);
 for(let x=-45;x<44;x+=7)glow(world,x,1.25,-46,5,0xff9037,.5);
 const boats=[];
 function boat(x,z,s,dir){
   const root=group(world,x,waterY,z),b=group(root);
   root.scale.setScalar(s);if(dir<0)root.rotation.y=PI;
   const brown=0x702939;
   for(let i=0;i<11;i++){
     const k=i-5,up=Math.pow(abs(k)/5,4);
     const plank=group(b,k*.93,.35+up*.66,0);
     plank.rotation.z=.55*up*Math.sign(k);
     const w=1.88-up*1.5;
     box(plank,brown,0,0,0,1.14,.79,w);
     box(plank,lit(0xff842e),0,.16,0,1.18,.12,w+.08);
     box(plank,teal,0,.33,0,1.19,.15,w+.1);
   }
   for(let j of [-1,1]){
     for(let i=-3;i<=2;i++){
       cyl(b,0x553045,i,1.53,j*.8,.06,.06,1.78,6);
       bud(b,gold,i+.35,2.09,j*.82,.105,.14,.1);
     }
     const roof=group(b,-.5,2.48,j*.55);
     roof.rotation.x=j*.32;
     for(let i=0;i<12;i++)box(roof,i%2?0xf54b36:0xffcf63,i*.53-2.91,0,0,.534,.16,1.23);
     box(b,warm,-.5,2.26,j*1.1,6.48,.1,.09);
     box(b,lit(0xffb555),-.5,1,j*.46,5.4,.63,.15);
   }
   rod(b,brown,V(4.7,1,0),V(5.47,2.58,0),.13);
   for(let i=0;i<4;i++)box(b,lit([0xf9464c,0xffce29,0x55dd97,0xf657a8][i]),5.19+i*.07,1.99+i*.14,0,.34,.14,.43);
   rod(b,0x281c38,V(-4.35,1.2,0),V(-6.78,-.22,0),.09);
   box(b,0x333146,-4.15,1.27,0,1,.78,.82);
   for(let i=0;i<42;i++){
     const dx=rand()*8;
     bud(b,lit(0x898fc0),-3-dx,rand()*.052,(i%2?1:-1)*(.85+dx*.25+rand()*.35),.38,.045,.095);
   }
   bake(b);glow(root,0,1.4,1.3,5,0xff7a31,.5);boats.push({root,x,z,dir});
 }
 boat(portrait?4:9,-21,.79,1);boat(-22,-34,.64,-1);
 const balloons=[];
 function floating(x,y,z,scale,custom=false){
   const g=group(world,x,y,z);
   const o=group(g);
   cyl(o,lit(0xff8338),0,0,0,.43,.34,1.04,9);
   cyl(o,lit(0xffcb55),0,-.22,0,.41,.35,.6,9);
   cyl(o,ivory,0,-.38,0,.38,.34,.32,9);
   cyl(o,brick,0,-.54,0,.34,.34,.06,9);
   bake(o);glow(g,0,-.16,.17,3.9,0xff7824,.88);g.scale.setScalar(scale);
   balloons.push({g,x,y,z,custom});
 }
 for(let i=0;i<25;i++)floating((rand()-.5)*94,5+rand()*16,-29-rand()*30,.23+rand()*.63);
 // The landing has a wide open centre. Large decorations stay outside the walking area.
 const dock=group(close);
 const wood=0x662f38,walnut=0x482538,copper=0xcb7643;
 const grain=texture(512,(ctx,s)=>{
   ctx.fillStyle='#ffe2c9';ctx.fillRect(0,0,s,s);
   for(let i=0;i<650;i++){
     const x=rand()*s,y=rand()*s;
     ctx.strokeStyle='rgba(96,35,38,'+(rand()*.15)+')';
     ctx.lineWidth=rand()*4+.5;
     ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+90,y+rand()*18-9,x+150+rand()*200,y);ctx.stroke();
   }
 });
 const boards=[];
 box(dock,0x432135,0,-.37,0,28,.58,18);
 const slab=geo('plank',()=>new T.BoxGeometry());
 for(let j=0;j<24;j++){
   const z=-8.625+j*.75;
   let x=-14;
   while(x<13.99){
     let w=min(14-x,x===-14?1+rand()*6:3.8+rand()*4);
     boards.push([x+w*.5,-.092,z,w-.018,.182,.733,pick([0xb2654e,0x9e5444,0xa65d4e,0x9c5048,0xa96253,0xb36650])]);
     if(w>.6)for(const side of [-1,1])for(const side2 of [-1,1])
       cyl(dock,0x5c323e,x+w*.5+side*(w*.5-.14),.003,z+.21*side2,.026,.026,.01,6);
     x+=w;
   }
 }
 const deck=put(close,new T.InstancedMesh(slab,new T.MeshLambertMaterial({map:grain}),boards.length));
 boards.forEach(([x,y,z,w,h,d,c],i)=>{
   deck.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z));deck.setColorAt(i,new T.Color(c));
 });
 const obstacles=[];
 function fence(x,z,h){
   const a=group(dock,x,0,z);
   cyl(a,wood,0,h*.5,0,.185,.23,h);
   cyl(a,copper,0,h,0,.226,.226,.11);
   for(let k=0;k<3;k++)cyl(a,0xd79557,0,h-.21-k*.065,0,.215,.215,.053);
   if(h>1){
     cyl(a,walnut,0,h+.05,0,.36,.31,.13,8);
     cyl(a,gold,0,h+.36,0,.23,.23,.51,8);
     cyl(a,walnut,0,h+.72,0,.08,.43,.24,8);
     bud(a,warm,0,h+.88,0,.07,.1,.07);
     glow(close,x,h+.34,z+.16,2,0xff932e,.6);
     pool(close,x,z,3.6,3.6,0xff6c21,.54,.012,true);
   }
 }
 for(let j=0;j<2;j++){
   const z=j?8.84:-8.84;
   for(let x=-14;x<=14;x+=3.5){
     fence(x,z,abs(x)>=7?1.08:.74);
     if(x<14)line(dock,0xd2895a,[[x,.5,z],[x+1.75,.19,z],[x+3.5,.5,z]],.038);
   }
 }
 for(const j of [-1,1]){
   for(let z=-6;z<=6;z+=3){
     fence(j*13.77,z,1.1);
     line(dock,0xd2895a,[[j*13.77,.79,z],[j*13.77,.38,z+1.5],[j*13.77,.79,z+3]],.047);
   }
 }
 function lantern(x,y,z,s){
   const g=group(dock,x,y,z);g.scale.setScalar(s);
   oval(g,lit(0xff4727),0,0,0,.62,.69,.62);
   for(let i=-4;i<=4;i++){
     const r=sqrt(1-(i/5.3)**2)*.63;
     cyl(g,i%2?lit(0xff6b29):lit(0xff5424),0,i*.129,0,r-i*.015,r+i*.015,.118,24);
   }
   for(let i of [-1,1]){
     cyl(g,walnut,0,i*.655,0,.315,.315,.16,16);
     cyl(g,warm,0,i*.59,0,.37,.37,.054,16);
   }
   cyl(g,lit(0xfc3c21),0,-1.17,0,.058,.115,.58,10);
   bud(g,gold,0,-.82,0,.126,.126,.126);
   glow(close,x,y,z+.51*s,3.85*s,0xff5b1d,.86);
   glow(close,x,y,z+.615*s,1.45*s,0xffbd4b,.76);
 }
 function strand(a,b,dip,steps){
   let prev=a;
   for(let i=1;i<=steps;i++){
     const q=i/steps,pt=a.clone().lerp(b,q);
     pt.y-=sin(q*PI)*dip;
     rod(dock,walnut,prev,pt,.022,5);prev=pt;
     if(i%2)continue;
     cyl(dock,wood,pt.x,pt.y-.07,pt.z,.056,.056,.15,6);
     bud(dock,ivory,pt.x,pt.y-.21,pt.z,.11,.15,.11);
     glow(close,pt.x,pt.y-.21,pt.z,.97,0xff913a,.87);
   }
 }
 const pole=portrait?5.15:10.8;
 for(const j of [-1,1]){
   const x=j*pole,z=-6.28;
   obstacles.push([x,z,.82]);
   cyl(dock,wood,x,3.68,z,.155,.251,7.36);
   for(let y of [.4,.54,5.92,6.04,6.16,7.28])cyl(dock,copper,x,y,z,.245,.245,.085);
   box(dock,wood,x-.83*j,6.57,z,2.57,.18,.21);
   rod(dock,wood,V(x,5.64,z),V(x-j*.84,6.58,z),.083);
   const lampX=x-j*1.61;
   cyl(dock,walnut,lampX,6.14,z,.026,.026,.85);
   lantern(lampX,5.24,z,portrait?.68:1.08);
   strand(V(x,6.82,z),V(x*1.02,6.37,7),1.55,32);
   strand(V(x,6.93,z),V(0,9.35,-5),.78,24);
   strand(V(x,6.32,z),V(j*14.8,5.87,-7),1,16);
   for(let k=0;k<3;k++)lantern(j*(12.92-k*.18),4.65+k*.27,-5+k*4.3,.73);
 }
 function flowers(x,z,s){
   const g=group(dock,x,0,z);g.scale.setScalar(s);
   obstacles.push([x,z,.56*s+.43]);
   pool(close,x,z,s*2.6,s*2.2);
   cyl(g,0xa04a34,0,.43,0,.63,.46,.86,10);
   cyl(g,copper,0,.78,0,.71,.68,.22,10);
   cyl(g,0x3d2733,0,.89,0,.64,.64,.05,10);
   for(let i=0;i<28;i++){
     const a=i*2.4,r=rand()*.48;
     const o=bud(g,pick([0x1b7360,0x308250,0x56ab5a,0x2f6c4a]),cos(a)*r,.87+rand()*.45,sin(a)*r,.20,.62,.16);
     o.rotation.set(sin(a)*1.24,0,-cos(a)*1.24);
     if(i<17){
       const px=cos(a)*r*1.48,py=1.23+rand()*.47,pz=sin(a)*r*1.48;
       const c=pick([0xff4679,0xfd6699,0xf12764,0xff9882]);
       for(let j=0;j<4;j++)bud(g,c,px+.095*cos(j*1.57),py+.1*sin(j*1.57),pz,.115,.104,.104);
       bud(g,lit(0xffc854),px,py,pz+.08,.05,.05,.05);
     }
   }
 }
 for(const j of [-1,1]){
   flowers(j*pole,-5.74,1.17);flowers(j*pole-j,-5.93,.77);
   flowers(j*12,3.5,1.14);flowers(j*12,2.38,.8);
   flowers(j*7.6,7.42,.83);
   const a=portrait?4.35:7.69;
   flowers(j*a,-1.6,1.14);
   flowers(j*(a+.94),-1.82,.72);
   const x=(a-.99)*j;
   lantern(x,.92,-1.74,.62);
   cyl(dock,wood,x,.24,-1.74,.41,.51,.46,8);
   pool(close,x,-1.74,4.5,4.4,0xff7926,.56,.011,true);
   obstacles.push([x,-1.74,.8]);
 }
 for(let i=0;i<160;i++){
   const x=rand()*26-13,z=rand()*17-8.5;
   bud(dock,pick([0xe55360,0xeb8491,0xe6a34e]),x,.021,z,.04+rand()*.07,.019,.048).rotation.y=rand()*6.28;
 }
 bake(dock);
 const town=group(world);
 box(town,0x51334c,0,-.26,19,66,1.06,18);
 for(let i=-2;i<=2;i++){
   const x=10*i;
   const house=group(town,x,0,14.5+abs(i)*1.14);
   box(house,0x833d41,0,2.7,0,8.6,5.5,6.4);
   box(house,0x4b283a,0,2.9,-3.28,9.2,.34,.85);
   for(let j=0;j<2;j++)for(let k=-3;k<=3;k++){
     box(house,lit(pick([0xffb14c,0xff9040,0xffcf78])),k*1.12,1.75+2.41*j,-3.24,.92,1.73,.14);
     box(house,wood,k*1.12,1.75+2.41*j,-3.32,.079,1.73,.08);
     box(house,wood,k*1.12,2.18+2.41*j,-3.32,.92,.084,.08);
   }
   for(let j of [-1,1]){
     const roof=group(house,0,6.23,j*2.16);roof.rotation.x=j*.47;
     box(roof,i%2?0x28344f:0x16717a,0,0,0,9.8,.41,4.89);
     box(roof,copper,0,-.17,0,10,.13,5);
   }
   for(let k=-2;k<=2;k++){
     bud(house,lit(0xff5021),k*1.8,4.62,-4.18,.36,.47,.36);
     bud(house,gold,k*1.8,4.28,-4.18,.16,.16,.16);
   }
 }
 for(let j of [-1,1]){
   for(let i=0;i<8;i++){
     const x=j*(15+rand()*6),z=i*3.8-7;
     cyl(town,walnut,x,2,z,.26,.49,6);
     for(let k=0;k<26;k++)
       bud(town,pick([0x174455,0x12494b,0x266353,0x25796a]),x+rand()*4-2,3.5+rand()*4,z+rand()*4-2,1.65,1.79,1.58);
   }
 }
 bake(town);
 // Kitten rig. Feet move in diagonal pairs. The tail bends at four joints.
 const coats=[
   [0xff9b3e,0xc15822,0xfff0d7],[0xfaf0da,0xe4bea4,0xfff9f2],
   [0x9e9bb4,0x524f70,0xfff1dc],[0x3f364f,0x201e33,0xe4dce5],
   [0xcd8e65,0x733d39,0xf9dec2]
 ];
 const scarves=[0xf33442,0x27bcac,0x8c63ff,0xff74aa,0xffbf29];
 function makeCat(x,z,scale,idx,collar){
   const root=group(close,x,0,z),rig=group(root);rig.scale.setScalar(scale);
   const skin=new T.MeshLambertMaterial(),stripe=skin.clone(),milk=skin.clone(),red=skin.clone();
   function paint(id,sid){
     skin.color.setHex(coats[id][0]);stripe.color.setHex(coats[id][1]);milk.color.setHex(coats[id][2]);
     red.color.setHex(scarves[sid]);
   }
   paint(idx,collar);
   const torso=group(rig),head=group(torso,0,1.34,.24);
   const shadow=pool(close,x,z,2.23*scale,1.94*scale,0x25112b,.84,.025);
   oval(torso,skin,0,.67,-.1,.525,.59,.695);
   oval(torso,milk,0,.644,.232,.41,.48,.408);
   oval(torso,red,0,.997,.115,.574,.174,.602);
   oval(torso,red,.45,.837,.38,.144,.304,.1).rotation.z=.46;
   oval(torso,0xf7a523,0,.791,.705,.144,.146,.144);
   oval(torso,ivory,-.042,.852,.818,.038,.032,.021);
   oval(torso,0x7c3d23,0,.754,.843,.032,.032,.012);
   const feet=[],eyes=[],tail=[];
   oval(head,skin,0,.058,0,.805,.651,.684);
   oval(head,milk,0,-.139,.132,.73,.435,.589);
   const dark=0x271a2e;
   const earGeo=geo('ear',()=>{
     const g=new T.SphereGeometry(1,22,18),a=g.attributes.position;
     for(let i=0;i<a.count;i++){
       const f=1-a.getY(i)*.68;
       a.setX(i,a.getX(i)*f);a.setZ(i,a.getZ(i)*f);
     }
     g.computeVertexNormals();return g;
   });
   for(const j of [-1,1]){
     const ear=group(head,j*.523,.525,-.04);ear.rotation.z=-j*.41;
     shape(ear,earGeo,skin,0,0,0,.308,.474,.25);
     shape(ear,earGeo,0xff857c,0,.046,.099,.203,.338,.184);
     const eye=group(head,j*.335,.046,.64);eye.rotation.y=j*.37;
     eyes.push(eye);
     oval(eye,dark,0,0,0,.084,.116,.059);
     oval(eye,lit(0xfff9e8),-.019,.047,.054,.026,.029,.012);
     oval(head,0xff9189,j*.48,-.104,.576,.111,.053,.027).rotation.y=j*.59;
     oval(head,0xfff7e8,j*.11,-.12,.683,.151,.125,.067);
     line(head,dark,[[0,-.109,.754],[j*.066,-.165,.754],[j*.138,-.129,.75]],.012,7);
     for(let k=0;k<2;k++){
       rod(head,0x603532,V(j*.577,-.096-k*.073,.51),V(j*(.961-k*.035),-.04-k*.188,.52),.009);
       oval(head,stripe,j*.715,.12+k*.143,.25,.071,.041,.18).rotation.set(0,-j*.47,-j*.16);
     }
     for(const k of [-1,1]){
       const leg=group(rig,j*.295,.377,k*.383-.069);
       feet.push({leg,j,k});
       oval(leg,skin,0,.026,0,.193,.283,.191);
       oval(leg,milk,0,-.221,.059,.198,.153,.238);
     }
   }
   oval(head,0x9e4a4c,0,-.067,.761,.069,.046,.04);
   for(let j=-1;j<=1;j++){
     const mark=oval(head,stripe,j*.18,.535+abs(j)*.02,.433-abs(j)*.055,.064,.041,j?.161:.223);
     mark.rotation.set(.76,j*.21,-j*.065);
   }
   let link=group(torso,-.25,.59,-.534);
   for(let i=0;i<6;i++){
     link=group(link,0,i?.235:0,0);tail.push(link);
     oval(link,i===5?milk:i%2?stripe:skin,0,.125,0,.131,.208,.131);
   }
   function animate(t,phase,run,jump){
     rig.position.y=jump;
     shadow.position.set(root.position.x,.025,root.position.z);
     shadow.material.opacity=.84-jump*.34;
     torso.position.y=.026*sin(t*2.7)+run*.064*abs(sin(phase));
     head.rotation.z=.053*sin(t*2.3)+.036*run*sin(phase);
     head.rotation.y=.083*sin(t*1.72);
     head.rotation.x=-.11+.027*cos(t*2);
     for(const e of eyes)e.scale.y=clamp(abs((t+2)%4.4-2.2)*13,.075,1);
     for(const {leg,j,k} of feet){
       const step=sin(phase)*k*j*run;
       leg.rotation.x=.64*step-.5*jump*k;
       leg.position.y=.377+.144*max(0,-cos(phase)*k*j*run);
     }
     tail.forEach((a,i)=>{
       a.rotation.z=(i===0?1.41:i===1?.038:-.397)+.097*sin(3*t-i*.54);
       a.rotation.x=(i===0?-.38:.07)+.084*cos(t*2-i*.5);
     });
   }
   return {root,animate,paint};
 }
 const player=makeCat(0,.75,1,0,0);
 player.root.rotation.y=-.31;
 const friends=[makeCat(-6,-5,.68,1,2),makeCat(8,4.4,.75,3,4)];
 friends[0].root.rotation.y=.8;friends[1].root.rotation.y=-2;
 for(const f of friends)obstacles.push([f.root.position.x,f.root.position.z,.93]);
 const starShape=new T.Shape();
 for(let i=0;i<10;i++){
   const a=PI/2+i*PI/5,r=i%2?.24:.46;
   starShape[i?'lineTo':'moveTo'](r*cos(a),r*sin(a));
 }
 starShape.closePath();
 const starGeo=new T.ExtrudeGeometry(starShape,{depth:.12,bevelThickness:.057,bevelSize:.05,bevelSegments:4});
 starGeo.center();
 const locations=portrait?[[-1.78,1.2],[1.76,.2],[-2.35,-4.73],[2.1,-5.4],[0,4.5]]:
   [[-3.8,1.68],[4.13,.56],[-3.3,-4.43],[3.48,-5.25],[.52,4.6]];
 const stars=locations.map(([x,z])=>{
   const root=group(close,x,0,z),float=group(root,0,.8,0);
   const model=mesh(float,starGeo,new T.MeshPhongMaterial({color:0xffc02b,emissive:0x7b3802,specular:0xffb13d,shininess:12}));
   glow(float,0,0,0,2.84,0xff941b,.72);
   pool(root,0,0,1.96,1.9,0xffa21a,.64,.014,true);
   const ring=mesh(root,geo('ring',()=>new T.RingGeometry(.34,.37,42)),lit(0xffdb5f),0,.029,0);ring.rotation.x=-PI/2;
   for(let i=0;i<7;i++){
     let a=i*TAU/7;
     bud(float,ivory,.61*cos(a),.58*sin(a),.099*sin(i*3),.021,.045,.021);
   }
   return {root,float,model};
 });
 const target=V(),position=player.root.position;
 const pointers=new Map(),keys=new Set(),joystick=new T.Vector2();
 const marker=mesh(close,new T.RingGeometry(.24,.275,32),ivory);marker.rotation.x=-PI/2;marker.visible=false;
 let yaw=0,pitch=0,zoom=1,distance=9,walking=false,phase=0,velocity=0,air=0,t=0,count=0,muted=true;
 let camYaw=0,camPitch=0,camDist=9;
 const focus=V(),raycaster=new T.Raycaster(),ground=new T.Plane(V(0,1,0),0);
 function resize(){
   const w=innerWidth,h=innerHeight;
   renderer.setPixelRatio(min(1.75,devicePixelRatio,Math.sqrt(2100000/(w*h))));
   renderer.setSize(w,h,false);
   camera.aspect=w/h;camera.fov=w<h?59:h<540?55:50;
   camera.updateProjectionMatrix();
   reflection.setSize(clamp(Math.round(w*.56),256,960),clamp(Math.round(h*.56),192,640));
   renderer.getDrawingBufferSize(waterMat.uniforms.resolution.value);
 }
 resize();window.addEventListener('resize',resize);
 function updateCamera(dt){
   const k=1-Math.exp(-dt*15);
   camYaw+=(yaw-camYaw)*k;camPitch+=(pitch-camPitch)*k;camDist+=(distance*zoom-camDist)*k;
   const angle=.157+camPitch,short=innerHeight<540;
   focus.set(position.x,short?2.51:camera.aspect<.89?2.21:1.98,position.z);
   camera.position.set(sin(camYaw)*cos(angle)*camDist,sin(angle)*camDist,cos(camYaw)*cos(angle)*camDist).add(focus);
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
     if(d<.78&&d<best){best=d;chosen=s}
   }
   if(chosen)target.copy(chosen.root.position);
   else if(ray.direction.y>-.001||!ray.intersectPlane(ground,target))return;
   target.x=clamp(target.x,-12.86,12.86);target.z=clamp(target.z,-8,8);
   walking=true;marker.visible=true;marker.position.set(target.x,.036,target.z);dismissHint();
 }
 const dismissHint=()=>{$('hint').style.opacity=0};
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
   if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();if(!e.repeat)jump()}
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
 function jump(){if(!air&&!velocity){velocity=6.24;chirp(290,740)}}
 function block(p){
   p.x=clamp(p.x,-12.86,12.86);p.z=clamp(p.z,-8,8);
   for(const [x,z,r] of obstacles){
     const dx=p.x-x,dz=p.z-z,d=hypot(dx,dz);
     if(d<r&&d>.00001){p.x=x+dx*r/d;p.z=z+dz*r/d}
   }
 }
 const sparks=[],rockets=[];
 const sparkTex=radial([[0,'white'],[.36,'#ffffffee'],[1,'#ffffff00']]);
 const sparkGeo=new T.BufferGeometry(),maxPts=2600;
 const coords=new T.BufferAttribute(new Float32Array(maxPts*3),3);
 const rgb=new T.BufferAttribute(new Float32Array(maxPts*3),3);
 sparkGeo.setAttribute('position',coords);sparkGeo.setAttribute('color',rgb);
 const burstMesh=put(close,new T.Points(sparkGeo,new T.PointsMaterial({size:.29,vertexColors:true,map:sparkTex,blending:T.AdditiveBlending,depthWrite:false,transparent:true})));
 burstMesh.frustumCulled=false;
 function burst(center,small=false){
   const tint=new T.Color(small?0xffbd36:pick([0xff4b85,0xff9842,0x71eaff,0xffdd58,0xc599ff]));
   const amount=small?25:110;
   for(let j=0;j<amount;j++){
     const a=TAU*j/amount,spd=(small?2.96:7.7)*(.27+.78*random());
     const v=V(sin(a),cos(a),random()-.5).applyAxisAngle(V(0,1,0),camYaw).multiplyScalar(spd);
     const col=j%3?tint:new T.Color(0xffeba2);
     sparks.push({p:center.clone(),v,life:(small?.42:1.54)*(.66+random()*.43),col,small});
   }
   if(!small)chirp(140,22,.56,.12);
 }
 function shoot(offset=0){
   const pos=V(0,0,-28).applyAxisAngle(V(0,1,0),camYaw).add(position);
   pos.y=10.1+random()*2.3;
   pos.x+=cos(camYaw)*offset;pos.z-=sin(camYaw)*offset;
   rockets.push({pos,elapsed:0});chirp(380,1100,.59);
 }
 function fireworks(){
   if(rockets.length>5)return;
   pitch=0;zoom=1;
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
   burst(s.float.getWorldPosition(V()),true);count++;$('points').textContent=count;
   chirp(660+count*130,920+count*150,.35);dismissHint();
   if(count===5){
     fireworks();$('again').hidden=false;
     notify('เก็บดาวครบแล้ว! ชมพลุฉลองกัน ✦',3900);
   }
 }
 function restart(){
   count=0;$('points').textContent='0';$('again').hidden=true;
   let i=0;
   for(const s of stars){
     s.root.visible=true;
     const [x,z]=locations[i++];
     s.root.position.set(x,0,z);
   }
   position.set(0,0,.75);walking=false;player.root.rotation.y=-.31;reset();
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
       nearest=d;
       const dir=root.position.clone().sub(position).applyAxisAngle(V(0,1,0),-camYaw);
       angle=atan2(dir.z,dir.x);
     }
   }
   arrow.hidden=visible||!isFinite(nearest);
   if(!arrow.hidden){
     arrow.style.setProperty('--angle',angle+'rad');
     arrow.style.left=(innerWidth*(.5+.355*cos(angle))-19)+'px';
     arrow.style.top=(innerHeight*(.5+.234*sin(angle))-19)+'px';
   }
 }
 const motion=new T.Vector2(),oldPos=V();
 function updatePlayer(dt){
   const held=(a,b)=>Number(keys.has(a)||keys.has(b));
   motion.set(held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),held('KeyS','ArrowDown')-held('KeyW','ArrowUp')).add(joystick);
   if(motion.length()>.07){
     walking=false;
     motion.clampLength(0,1).rotateAround({x:0,y:0},-camYaw).multiplyScalar(dt*5.12);
   }else if(walking){
     motion.set(target.x-position.x,target.z-position.z).clampLength(0,dt*5.12);
   }else motion.set(0,0);
   oldPos.copy(position);position.x+=motion.x;position.z+=motion.y;block(position);
   const dist=oldPos.distanceTo(position);
   if(walking&&(position.distanceTo(target)<.045||dist<dt*.034))walking=false;
   marker.visible=walking;
   if(dist>.00001){
     const angle=atan2(motion.x,motion.y)-player.root.rotation.y;
     player.root.rotation.y+=atan2(sin(angle),cos(angle))*min(1,dt*14);
   }
   phase+=dist*3.7;
   air=max(0,air+velocity*dt-8.6*dt*dt);velocity=air>0?velocity-17.2*dt:0;
   player.animate(t,phase,min(1,dist/max(.00001,dt*3)),air);
   friends.forEach((f,i)=>f.animate(t*1.1+i,0,0,0));
   stars.forEach(({root,model,float},i)=>{
     if(!root.visible)return;
     float.position.y=.8+.104*sin(t*2.3+i*3);
     float.rotation.y=camYaw+.38*sin(t*1.9+i*.9);model.rotation.z=.135*sin(t*1.9);
     if(root.position.distanceTo(position)<.89)collect({root,float});
   });
 }
 function launch(){
   reset();walking=false;
   floating(position.x,1.06,position.z-1.32,.84,true);
   notify('ปล่อยโคมแล้ว ขอให้สมหวังนะ ✦');
 }
 let last=0,frameNo=0;
 const previousView=new T.Matrix4();
 function draw(){
   sky.position.copy(camera.position);
   if(frameNo++%3===0||!previousView.equals(camera.matrixWorld)){
     previousView.copy(camera.matrixWorld);
     mirror.copy(camera);
     mirror.position.y=2*waterY-camera.position.y;
     const aim=focus.clone();aim.y=2*waterY-focus.y;
     mirror.lookAt(aim);sky.position.copy(mirror.position);
     water.visible=close.visible=false;
     renderer.setRenderTarget(reflection);renderer.render(scene,mirror);
     renderer.setRenderTarget(null);water.visible=close.visible=true;
     sky.position.copy(camera.position);
   }
   renderer.render(scene,camera);
 }
 function loop(ms){
   const dt=min(.08,(ms-last)*.001);last=ms;t+=dt;
   if(!$('panel').open)updatePlayer(dt);
   updateCamera(dt);
   skyMat.uniforms.time.value=waterMat.uniforms.time.value=t;
   boats.forEach(({root,z,dir},i)=>{
     root.position.x+=dt*dir*(1.31+i*.35);
     if(abs(root.position.x)>58)root.position.x=-dir*58;
     root.position.y=waterY+.047*sin(t*2+i);root.rotation.z=.021*sin(t*1.51+i);
   });
   for(let i=balloons.length-1;i>=0;i--){
     const b=balloons[i];b.y+=dt*(b.custom?1.14:.16);
     if(b.custom)b.z-=dt*1.87;
     if(b.y>26){
       if(b.custom){
         world.remove(b.g);
         b.g.traverse(o=>{if(o.isMesh)o.geometry.dispose();if(o.material)o.material.dispose()});
         balloons.splice(i,1);continue;
       }
       b.y=4;
     }
     b.g.position.set(b.x+sin(t*.52+i)*.45,b.y,b.z);b.g.rotation.z=.12*sin(t+i*.7);
   }
   updateFX(dt);direct();draw();
   requestAnimationFrame(loop);
 }
 requestAnimationFrame(loop);
 return {reset,jump,fireworks,launch,sound,restart,coats,scarves,paint:player.paint,
   capture(){draw();return canvas.toDataURL('image/png')}};
}
