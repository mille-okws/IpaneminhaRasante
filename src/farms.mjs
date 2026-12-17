import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {treeContacts} from './contacts.mjs';

const {sin,cos,abs,PI}=Math;
const wrap=(x,n)=>x-n*Math.floor(x/n);
export function site(i,j){
 const seed=wrap(i*13+j*7+i*j*3,23);
 const x=270*i-20-seed*1.65;
 const sign=seed%2===0?1:-1;
 const z=334*j-51-8*sin(.026*x)-sign*29;
 return {x,z,sign,variant:seed%5};
}
export function localSite(x,z){
 return site(Math.round((x+38)/270),Math.round((z+51)/334));
}
export function clearLand(x,z,pad=0){
 const east=x+12*sin(.018*z)+4*sin(.043*z+.4);
 const north=z+8*sin(.026*x);
 if(abs(wrap(east-39+135,270)-135)<3.6+pad||abs(wrap(north+51+167,334)-167)<3.4+pad)return true;
 const farm=localSite(x,z);
 const a=abs(x-farm.x),b=(z-farm.z)*farm.sign;
 return (a<27+pad&&abs(b)<20+pad)||(a<3.5+pad&&b>=0&&b<30+pad);
}

// Road curves and farm coordinates match the CPU-side exclusion tests.
export const roadShader=`
 vec2 tile=floor((p+vec2(38.,51.))/vec2(270.,334.)+.5);
 float seed=mod(tile.x*13.+tile.y*7.+tile.x*tile.y*3.,23.);
 float fx=270.*tile.x-20.-seed*1.65;
 float orientation=1.-2.*mod(seed,2.);
 float fz=334.*tile.y-51.-8.*sin(.026*fx)-orientation*29.;
 vec2 yard=(p-vec2(fx,fz))*orientation;
 float border=max(abs(yard.x)-25.8,abs(yard.y)-18.7);
 float roadX=abs(mod(a-39.+135.,270.)-135.);
 float roadZ=abs(mod(b+51.+167.,334.)-167.);
 float approach=max(abs(yard.x),max(-yard.y,yard.y-29.));
 float track=min(min(roadX,roadZ),approach)+.25*damp+.12*grain;
 float dirt=1.-smoothstep(2.12,2.68,track);
 float tracks=1.-smoothstep(.18,.49,abs(track-1.04));
 vec3 lane=mix(vec3(.28,.145,.068),vec3(.146,.068,.027),tracks*.78);
 vec3 ground=mix(meadow,crop,smoothstep(2.,3.4,edge)*smoothstep(2.6,3.7,track));
 float yardMask=1.-smoothstep(-.55,1.2,border+damp*.85);
 float drive=min(length(yard*vec2(.69,1.)),max(abs(yard.x)-15.,abs(yard.y-3.))*1.9);
 float gravel=1.-smoothstep(5.8,9.5,drive+1.3*grain);
 float lawn=noise(p*15.)*.29+noise(p*4.)*.3+noise(p*.98)*.41;
 vec3 grass=mix(vec3(.044,.071,.018),vec3(.21,.248,.06),lawn);
 grass*=.41+1.14*noise(p*27.);
 float padSign=(mod(seed,5.)==1.||mod(seed,5.)==3.)?-1.:1.;
 vec2 cottage=yard-vec2(-15.*padSign,5.+mod(mod(seed,5.),3.));
 vec2 foot=abs(cottage-vec2(0.,.95))-vec2(5.4,5.16);
 float ao=smoothstep(-.2,1.19,max(foot.x,foot.y));
 grass*=mix(.32,1.,ao);
 grass*=.71+.42*noise(p*.48);
 vec3 yardBase=mix(grass,vec3(.26,.165,.087),gravel)*(.63+.51*grain+.25*damp);
 ground=mix(ground,yardBase,yardMask);
 ground=mix(ground,lane*(.48+.57*grain+.31*damp),dirt);
`;

function farmGeometry(v){
 const pieces=[];
 let finish=0;
 function surface(n){pieces[pieces.length-1].userData.finish=n}
 const white=0xf3ecd6,wood=0x75432a,iron=0x485459,steel=0xb2baba,shadow=0x222b2e;
 const tile=[0xb64925,0x9d3c21,0xc86537,0x844432,0xaf5030][v];
 const plaster=[0xffe7b3,0xd5e3d7,0xe8d2ae,0xe8e3cf,0xe8bd85][v];
 const barn=[0x9a3524,0x4b706b,0x876043,0xb04124,0x597688][v];
 const side=v===1||v===3?-1:1;
 function add(geo,c,x,y,z){
  const g=geo.index?geo.toNonIndexed():geo;
  g.deleteAttribute('uv');
  g.translate(x,y,z);
  const color=new T.Color(c);
  const attr=new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
  for(let i=0;i<attr.count;i++)attr.setXYZ(i,color.r,color.g,color.b);
  g.setAttribute('color',attr);
  if(finish)g.userData.finish=finish;
  pieces.push(g);
 }
 function box(x,y,z,w,h,d,color,angle=0){
  add(new T.BoxGeometry(w,h,d).rotateX(angle),color,x,y,z);
 }
 function post(x,y,z,r,h,c,n=12){add(new T.CylinderGeometry(r,r,h,n),c,x,y,z)}
 function bar(a,b,r,c,n=6){
  const start=new T.Vector3(...a),end=new T.Vector3(...b);
  const dir=end.clone().sub(start),center=start.lerp(end,.5);
  const g=new T.CylinderGeometry(r,r,dir.length(),n);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
  add(g,c,...center.toArray());
 }
 function roof(x,y,z,w,d,rise,c,wall,seam){
  const slope=Math.atan2(rise,d/2),length=Math.hypot(d/2,rise);
  const triangle=new T.Shape();
  triangle.moveTo(-d/2,0);triangle.lineTo(0,rise);triangle.lineTo(d/2,0);triangle.closePath();
  add(new T.ExtrudeGeometry(triangle,{depth:w,bevelEnabled:false}).rotateY(PI/2),wall,x-w/2,y,z);surface(8);
  for(const s of [-1,1]){
   box(x,y+rise/2,z+s*d/4,w+.87,.17,length+1,c,s*slope);
   for(let t=-w/2;t<=w/2;t+=seam){
    box(x+t,y+rise/2+.105,z+s*d/4,.044,.055,length+.94,c,s*slope);
   }
   box(x,y-.24,z+s*(d/2+.44),w+.9,.19,.14,wall);
  }
  bar([x-w/2-.5,y+rise+.09,z],[x+w/2+.5,y+rise+.09,z],.14,c,10);
 }
 // Local coordinates for a raised masonry home with a timber veranda.
 const hx=-15*side,hz=5+v%3,w=10.2+v%2*.88;
 const trim=[0x285448,0x33576a,0x654735,0x335649,0x42555c][v];
 const cream=0xf0e5cb,soffit=0x553b2c,baseStone=0x807566;
 const half=w*.5;
 let n=1153+v*371;
 function rand(){n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296}
 function tint(c,s){return new T.Color(c).multiplyScalar(s)}
 function block(x,y,z,a,b,d,c,angle=0){box(hx+x,y,hz+z,a,b,d,c,angle)}
 function beam(a,b,r,c){bar([hx+a[0],a[1],hz+a[2]],[hx+b[0],b[1],hz+b[2]],r,c,8)}
 function mass(x,y,z,a,b,d,c,kind){
  block(x,y,z,a,b,d,c);
  pieces.at(-1).userData.finish=kind;
 }
 // Continuous barrel-tile caps and tapered hip ends.
 function hip(cx,cz,hw,hd,top,slope,hipRatio){
  const ridge=hw-hd*hipRatio;
  const bottom=top-slope*hd;
  function roofFace(a,b,c,d,kind){
   const geom=new T.BufferGeometry().setFromPoints([a,b,c,a,c,d].map(q=>new T.Vector3(...q)));
   geom.computeVertexNormals();
   add(geom,tile,hx+cx,0,hz+cz);
   pieces.at(-1).userData.finish=kind;
  }
  for(const s of [-1,1]){
   const A=[-hw,bottom,s*hd],B=[hw,bottom,s*hd],C=[ridge,top,0],D=[-ridge,top,0];
   if(s>0)roofFace(A,B,C,D,2);else roofFace(B,A,D,C,2);
   if(hipRatio>0){
    const p=[s*hw,bottom,-hd],q=[s*hw,bottom,hd],r=[s*ridge,top,0];
    const geom=new T.BufferGeometry().setFromPoints((s>0?[q,p,r]:[p,q,r]).map(t=>new T.Vector3(...t)));
    geom.computeVertexNormals();
    add(geom,tile,hx+cx,0,hz+cz);
    pieces.at(-1).userData.finish=3;
    for(const end of [-1,1])beam([cx+s*hw,bottom+.06,cz+end*hd],[cx+s*ridge,top+.06,cz],.108,tint(tile,1.17));
   }
   block(cx,bottom-.088,cz+s*hd,hw*2+.1,.195,.13,soffit);
   block(cx,bottom-.029,cz+s*(hd+.065),hw*2+.14,.09,.065,cream);
   block(cx+s*hw,bottom-.08,cz,.14,.18,2*hd,soffit);
   block(cx+s*(hw+.07),bottom-.03,cz,.075,.095,2*hd,cream);
  }
  block(cx,bottom-.12,cz,2*hw,.085,2*hd,soffit);
  beam([cx-ridge-.07,top+.065,cz],[cx+ridge+.07,top+.065,cz],.125,tint(tile,1.22));
 }
 mass(0,.29,0,w+.18,.66,8.15,baseStone,4);
 mass(0,2.09,0,w,3.12,8,plaster,v===1||v===4?5:1);
 block(0,.63,0,w+.18,.135,8.17,cream);
 block(0,3.5,0,w+.12,.13,8.14,cream);
 for(const sx of [-1,1])for(const sz of [-1,1])
  block(sx*(half-.06),2.08,sz*3.96,.19,2.96,.18,cream);
 hip(0,0,half+.71,4.68,5.98+v%2*.32,.48+v%2*.068,.69+v%3*.12);
 // Chimney with a corbelled cap and flue.
 const chimneyX=(half-2.22)*side;
 mass(chimneyX,5.35,-1.52,.89,2.93,.74,0x9d5439,6);
 block(chimneyX,6.57,-1.52,1.04,.16,.86,0xae7254);
 block(chimneyX,6.78,-1.52,.86,.28,.7,0x412c22);
 block(chimneyX,6.96,-1.52,1.04,.14,.9,0x86513a);
 // Window assemblies have separate trim, panes, sills and louvred shutters.
 function windowAt(x,z,angle){
  const cs=cos(angle),sn=sin(angle);
  function detail(u,y,d,b,h,a,col,tilt=0){
   add(new T.BoxGeometry(b,h,a).rotateX(tilt).rotateY(angle),col,
       hx+x+u*cs+d*sn,y,hz+z-u*sn+d*cs);
  }
  detail(0,2.15,.038,1.64,1.89,.115,trim);
  detail(0,2.15,.101,1.39,1.68,.055,cream);
  for(const sign of [-1,1]){
   for(let i=0;i<3;i++){
    detail(sign*.327,1.64+i*.506,.137,.57,.451,.028,tint(0x28414a,.74+rand()*.43+i*.2));
   }
   const offset=sign*1.136;
   detail(offset,2.14,.105,.61,1.78,.088,tint(trim,.65));
   for(let j=0;j<12;j++)detail(offset,1.395+j*.135,.158,.513,.113,.047,tint(trim,1.12),-.3);
   for(const k of [-1,1])detail(offset+k*.28,2.14,.168,.061,1.79,.06,trim);
  }
  detail(0,1.17,.145,1.86,.128,.36,cream);
  detail(0,3.13,.112,1.85,.105,.228,cream);
 }
 for(const s of [-1,1]){
  windowAt(s*3.13,4,0);
  windowAt(s*2.36,-4,PI);
  for(const z of [-1.97,1.93])windowAt(s*half,z,s*PI/2);
 }
 block(0,1.87,4.05,1.62,2.69,.19,cream);
 block(0,1.83,4.16,1.34,2.5,.12,trim);
 for(const s of [-1,1]){
  block(.305*s,2.34,4.235,.488,1.04,.038,0x23383a);
  block(.305*s,1.24,4.235,.49,.86,.06,tint(trim,.67));
  block(.305*s,1.24,4.269,.399,.76,.037,trim);
  block(.305*s,2.34,4.27,.52,.046,.045,cream);
 }
 block(.51,1.73,4.29,.086,.21,.12,0xd49f47);
 mass(0,.255,5.05,w+.28,.54,2.36,baseStone,4);
 for(let j=0;j<14;j++)block(0,.563,4.12+j*.157,w+.42,.082,.15,tint(0x976442,.78+rand()*.27));
 for(let k=0;k<3;k++)block(0,.41-.17*k,6.42+k*.36,2.2,.18,.41,baseStone);
 const verandaWidth=half+.53;
 mass(0,3.28,5.31,verandaWidth*2,.112,3.18,tile,7);
 pieces.at(-1).translate(-hx,-3.28,-hz-5.31).rotateX(.275).translate(hx,3.28,hz+5.31);
 block(0,2.81,6.815,2*verandaWidth+.05,.176,.142,soffit);
 block(0,2.842,6.898,2*verandaWidth+.06,.085,.04,cream);
 block(0,2.79,6.01,w+.23,.18,.176,trim);
 for(let k=-8;k<=8;k++)block(k*verandaWidth/8,3.12,5.33,.083,.12,3.07,wood,.275);
 for(const s of [-1,1]){
  for(const a of [1.27,half-.1]){
   const x=s*a;
   block(x,1.66,6.01,.148,2.24,.148,cream);
   block(x,.83,6.01,.24,.54,.24,trim);
   for(const y of [1.12,2.56])block(x,y,6.01,.205,.12,.205,cream);
   beam([x,2.14,6.01],[x-s*.53,2.74,6.01],.054,cream);
   beam([x,2.12,6.01],[x,2.84,5.37],.055,cream);
  }
  const span=half-1.36;
  for(const y of [.73,1.47])block(s*(1.27+span/2),y,6.01,span,.097,.117,trim);
  for(let j=1;j<15;j++)block(s*(1.27+j*span/15),1.1,6.01,.061,.69,.064,cream);
  for(const y of [.73,1.47])block(s*(half-.1),y,5.03,.102,.105,2,trim);
  for(let j=1;j<8;j++)block(s*(half-.1),1.1,4+j*.25,.055,.7,.06,cream);
  post(hx+s*(half+.16),1.78,hz-4.18,.051,3.56,iron,8);
 }
 // Garden beds and worn stepping stones.
 for(let j=0;j<17;j++){
  const z=7.56+Math.min(j,2)*.91+.47*sin(Math.max(0,j-2)*.245)-.67*(hz-5)*Math.min(1,Math.max(0,j-2)*.45);
  const shift=side*Math.max(0,j-2)*.92;
  add(new T.CylinderGeometry(.54,.57,.074,7).scale(j<=2?1.4:.74,1,j<=2?.74:1.14).rotateY(rand()*.18),tint(0xa49b86,.8+rand()*.36),hx+shift+sin(j*.74)*.08,.032,hz+z);
 }
 function shrub(x,y,z,r){
  for(let j=0;j<9;j++){
   const a=rand()*PI*2;
   const u=x+r*cos(a)*.53,b=z+r*sin(a)*.53;
   const size=r*(.49+rand()*.39);
   add(new T.IcosahedronGeometry(size,0).scale(1,.79,1),tint(0x416125,.59+rand()*.83),hx+u,y+r*(.26+rand()*.38),hz+b);
   if(j%2===0)add(new T.IcosahedronGeometry(.088,0),j%4===0?0xb53235:0xf4be83,hx+u,y+r*.86,hz+b+.6*size);
  }
 }
 for(const s of [-1,1]){
  for(let k=0;k<7;k++)shrub(s*(1.97+k*.6),.03,6.72,.36+rand()*.32);
  for(let k=0;k<5;k++)shrub(s*(half+.6),.02,-3+k*1.46,.56+rand()*.35);
  add(new T.CylinderGeometry(.34,.215,.49,10),tile,hx+s*1.58,.84,hz+5.76);
  shrub(s*1.58,1.08,5.76,.3);
 }
 // Sliding workshop doors and industrial roof.
 const bx=-4.7*side,bz=-10.1,bw=18+(v%3)*1.75,bh=5.45+v%2*.6;
 box(bx,.17,bz,bw+.58,.48,11.5,0x9b9588);
 box(bx,bh/2,bz,bw,bh,11,barn);surface(8);
 const zinc=v===2?0x6f858b:0xa6b0ae;
 finish=9;
 roof(bx,bh,bz,bw,11,2.27,zinc,barn,.91);
 finish=13;
 for(const s of [-1,1]){
  const ex=bx+s*(bw/2+.06);
  for(const k of [-2.2,2.2]){
   box(ex,3.61,bz+k,.18,1.47,3.1,iron);
   for(let m=-2;m<=2;m++)for(const n of [-1,1]){
    box(ex+s*.11,3.61+n*.34,bz+k+m*.59,.05,.61,.54,m===1?0x4c6063:0x30434a);surface(0);
   }
   box(ex+s*.1,2.85,bz+k,.29,.08,3.25,steel);
  }
  for(let k=-4;k<=4;k+=2)box(ex,6.06-.13*abs(k),bz+k,.085,.19,.9,shadow);
  box(ex,.43,bz,.21,.88,11.22,0xa39b89);surface(0);
  for(const k of [-1,1]){
   const dx=bx+k*(bw/2-.26),dz=bz+s*5.89;
   box(dx,.38,bz+s*5.52,.27,.75,.56,0x706960);
   post(dx,2.58,dz,.095,5.16,steel);
   bar([dx,5.04,dz],[dx,bh-.24,dz+s*.12],.108,steel);
   for(const y of [.51,2.3,4.6])post(dx,y,dz,.119,.075,iron);
  }
  box(bx,bh-.29,bz+s*5.99,bw+.88,.21,.18,steel);
 }
 const z=bz+5.68;
 for(const a of [-4.4,4.4]){
  const x=bx+a;
  box(x,2.45,z,7.85,4.9,.17,0x17191a);surface(0);
  for(const s of [-1,1]){
   const mid=x+1.94*s;
   box(mid,2.49,z+.12,3.81,4.68,.14,barn);surface(8);
   for(const edge of [-1,1]){
    box(mid+1.85*edge,2.5,z+.23,.098,4.78,.09,0x978d75);
    box(mid+1.48*edge,4.92,z+.23,.18,.32,.13,iron);
   }
   for(const y of [.25,3.46,4.79])box(mid,y,z+.22,3.75,.12,.09,0x9c9482);
   box(mid,4.12,z+.21,3.43,.93,.09,iron);
   for(let k=-2;k<=2;k++){
    box(mid+.665*k,4.12,z+.27,.606,.78,.05,(v+k)%3?0x39494c:0x536363);surface(0);
   }
   box(mid-s*1.63,1.48,z+.26,.1,.52,.18,shadow);
   box(mid,.48,z+.205,3.66,.29,.04,iron);
  }
  box(x,5.06,z+.27,8.44,.13,.21,iron);
  box(x,5.19,z+.25,8.51,.076,.56,steel,.13);
 }
 for(const x of [bx-8.55,bx,bx+8.55]){
  box(x,2.54,z,.22,5.08,.32,iron);
  box(x,.45,z+.06,.39,.9,.49,0xa29880);surface(0);
  box(x,4.58,z+.23,.39,.22,.35,iron);
  box(x,4.53,z+.414,.31,.105,.02,0xffdf9e);surface(0);
 }
 finish=0;
 // Ribbed grain bins with access ladders and a common elevator.
 const bins=v===0||v===3?3:2;
 const centers=[[13*side,-8],[21*side,-8],[17*side,-.5]];
 const tower=17*side;
 for(let i=0;i<bins;i++){
  const [x,z]=centers[i],h=9.3+((i+v)%3)*1.3;
  finish=0;
  post(x,.28,z,3.7,.75,0x8d897e,24);
  post(x,h/2+.33,z,3.39,h,steel,48);surface(10);
  finish=13;
  for(let k=1;k<h+.35;k+=1.12)post(x,k,z,3.426,.056,0x879293,48);
  const cap=new T.CylinderGeometry(.44,3.68,2.04,24).toNonIndexed();
  cap.computeVertexNormals();
  add(cap,0x95a4ab,x,h+1.35,z);surface(12);
  for(let k=0;k<24;k++){
   const a=k*PI/12,u=sin(a),w=cos(a);
   bar([x+u*3.69,h+.35,z+w*3.69],[x+u*.45,h+2.41,z+w*.45],.036,steel,5);
   if(k%2===1){
    const g=new T.BoxGeometry(.123,h-.25,.115).rotateY(a);
    add(g,0x969e9c,x+u*3.434,h/2+.48,z+w*3.434);
    add(new T.BoxGeometry(.24,.29,.24).rotateY(a),iron,x+u*3.43,.77,z+w*3.43);
   }
   if(k%6===2){
    post(x+u*2.26,h+1.37,z+w*2.26,.204,.74,iron);
    post(x+u*2.26,h+1.75,z+w*2.26,.29,.121,steel);
   }
  }
  post(x,h+.29,z,3.675,.125,iron,48);
  for(let y=2.75;y<h+.82;y+=1.11){
   add(new T.TorusGeometry(.47,.029,4,14,PI).rotateX(PI/2),iron,x,y,z+3.51);
  }
  for(let k=0;k<=4;k++){
   const a=k*PI/4;
   post(x+.47*cos(a),(h+3.54)/2,z+3.51+.47*sin(a),.025,h-1.96,iron,5);
  }
  box(x,1.47,z-3.405,1.14,1.47,.17,iron);
  box(x,1.47,z-3.51,.97,1.29,.1,steel);
  finish=13;
  post(x,h+2.45,z,.48,.32,iron);
  for(const t of [-.33,.33])post(x+t,h/2+.49,z+3.5,.043,h+.44,iron,6);
  for(let k=.64;k<h+.8;k+=.47)box(x,k,z+3.5,.68,.054,.085,iron);
  bar([tower,16.65,-5.3],[x,h+2.6,z],.166,iron,10);
 }
 for(const dx of [-.52,.52])box(tower+dx,8.3,-5.3,.16,16.6,.32,iron);
 for(let k=0;k<16;k+=2){
  bar([tower-.52,k,-5.3],[tower+.52,k+1,-5.3],.052,iron);
  bar([tower+.52,k+1,-5.3],[tower-.52,k+2,-5.3],.052,iron);
 }
 box(tower,16.7,-5.3,1.7,1.36,1.25,0x68777c);
 box(tower,17.46,-5.3,1.96,.16,1.59,tile);
 finish=0;
 // Fences leave an opening for the dirt lane.
 for(const s of [-1,1]){
  for(let k=0;k<=7;k++)box(s*(3.4+3*k),.74,17,.18,1.52,.18,wood);
  for(const y of [.61,1.15])box(s*13.9,y,17,21,.13,.13,0xb99b70);
  for(let k=0;k<12;k++)box(s*24.4,.74,17-3*k,.18,1.52,.18,wood);
  for(const y of [.61,1.15])box(s*24.4,y,.5,.13,.13,33,0xb99b70);
 }
 if(v===1||v===2||v===4){
  // Open equipment shelter on the side of the yard opposite the residence.
  const sx=side*16;
  box(sx,.06,8,12,.22,6.5,0x8b8174);
  for(const offset of [-5.6,0,5.6]){
   box(sx+offset,1.81,5.2,.23,3.7,.23,wood);
   box(sx+offset,1.54,10.8,.23,3.14,.23,wood);
  }
  box(sx,3.38,8,12.3,.17,7.2,zinc,.095);surface(9);
  for(let i=0;i<9;i++)box(sx-5.8+i*1.45,3.49,8,.06,.06,7.2,iron,.095);
 }
 for(let k=0;k<(v===3?3:4);k++){
  const x=side*(10.9+k*2.65),z=(v===1||v===2||v===4?13.68:12.3)+(k%2)*.93;
  const radius=.93+rand()*.104,half=.97+rand()*.125,yaw=(rand()-.5)*.38;
  const phase=rand()*PI*2;
  const rope=[-.66+rand()*.05,.61+rand()*.055];
  const start=pieces.length,base=tint([0xc6a462,0xb58944,0xd1b778,0xbe974d][(k+v)%4],.96+.15*rand());
  function radiusAt(a,t){
   let r=1+.014*sin(5*a+phase)+.007*sin(8*a-2*t)+.005*cos(13*a+phase+t)+.013*sin(7*t+phase)+.009*sin(17*t+2*a);
   for(const band of rope)r-=.024*Math.exp(-((t-band)**2)/.0015);
   return r;
  }
  function pt(a,t,r=1){
   const f=radiusAt(a,t)*r;
   return [cos(a)*f,Math.max(-.952,sin(a)*f),t+.016*sin(a*6+t)*r+.016*cos(13*a)*r];
  }
  const pts=[],idx=[];
  function ring(t,r){
   const offset=pts.length/3;
   for(let i=0;i<36;i++){
    pts.push(...pt(i*PI/18,t,r));
    const a=offset+i,b=offset+(i+1)%36;
    if(offset)idx.push(a-36,b-36,a,b-36,b,a);
   }
  }
  for(const r of [.001,.23,.49,.76,.936])ring(-1,r);
  ring(-.978,.986);
  const rows=Array.from({length:11},(_,j)=>-.94+1.88*j/10);
  for(const t of rope)rows.push(t-.038,t,t+.038);
  for(const t of rows.sort((a,b)=>a-b))ring(t,1);
  ring(.978,.986);
  for(const r of [.936,.76,.49,.23,.001])ring(1,r);
  const body=new T.BufferGeometry();
  body.setAttribute('position',new T.Float32BufferAttribute(pts,3));body.setIndex(idx);body.computeVertexNormals();
  add(body,base,0,0,0);surface(14);
  for(const t of rope){
   const line=new T.CatmullRomCurve3(Array.from({length:64},(_,i)=>new T.Vector3(...pt(i*PI/32,t,1.008))),true);
   add(new T.TubeGeometry(line,48,.012,4,true),0x9b7942,0,0,0);surface(15);
  }
  // Short tangential stalks catch light at the rim and break the silhouette.
  for(const c of [0xe2b966,0x977034,0xffdb8a,0xc09449]){
   const blades=[];
   for(let j=0;j<350;j++){
    const a=rand()*2*PI,t=rand()*2-1,s=rand()<.5?-1:1;
    let p0,p1,p2;
    if(j<174){
     const u=j<75?s*(.91+rand()*.066):t;
     p0=pt(a,u,.983);p1=pt(a,u+.009,.987);
     p2=pt(a+.035+rand()*.19,u+rand()*.115-.058,1.01+rand()*.052);
    }else if(j<291){
     const r=.18+.8*Math.sqrt(rand());
     p0=pt(a,s*1.001,r);p1=pt(a,s*1.003,r+.009);
     p2=pt(a+.055+rand()*.18,s*(1.008+rand()*.036),r+.095*rand()-.03);
    }else{
     const u=rand()*2.46-1.23,f=rand()*2.68-1.34;
     p0=[u,-.931,f];p1=[u+.014,-.933,f+.014];p2=[u+rand()*.29-.14,-.928+rand()*.022,f+rand()*.31-.16];
    }
    blades.push(...p0,...p1,...p2);
   }
   const stems=new T.BufferGeometry();stems.setAttribute('position',new T.Float32BufferAttribute(blades,3));stems.computeVertexNormals();
   add(stems,c,0,0,0);surface(15);
  }
  for(let j=start;j<pieces.length;j++){
   const g=pieces[j];
   if(j===start)g.setAttribute('baleCoord',g.attributes.position.clone());
   g.scale(radius,radius,half).rotateY(yaw).translate(x,radius*.94,z);
  }

 }
 for(const g of pieces){
  if(!g.attributes.baleCoord)g.setAttribute("baleCoord",new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3));
  const type=new Float32Array(g.attributes.position.count);
  type.fill(g.userData.finish||0);
  g.setAttribute('finish',new T.BufferAttribute(type,1));
 }
 return mergeGeometries(pieces);
}
// Seeded strand texture shared by the wrapped layers and the cut ends.
function strawTexture(){
 const canvas=document.createElement('canvas');
 const size=1024;canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d');
 let seed=10243;
 function sample(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 ctx.fillStyle='#806c40';ctx.fillRect(0,0,size,size);
 const tones=['#634620','#a88449','#efd488','#fff4c4','#bb9a54','#f2bf6c','#85672d','#e6c684'];
 for(let i=0;i<39500;i++){
  const x=sample()*size,y=sample()*size,len=11+sample()*89;
  const dy=(sample()-.5)*len*(i%6===0?1.6:.52);
  const kink=(sample()-.5)*9;
  ctx.strokeStyle=tones[Math.floor(sample()*8)];
  ctx.lineWidth=i<15000?3+sample()*4:1.13+sample()*2.61;
  ctx.globalAlpha=.58+sample()*.42;
  for(const ox of x+len>size?[0,-size]:[0])for(const oy of y<95?[0,size]:y>size-95?[0,-size]:[0]){
   ctx.beginPath();ctx.moveTo(x+ox,y+oy);ctx.lineTo(x+ox+len*.43,y+oy+dy*.45+kink);ctx.lineTo(x+ox+len,y+oy+dy);ctx.stroke();
  }
 }
 const tex=new T.CanvasTexture(canvas);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
 return tex;
}

function ruralSurfaces(material){
 let straw;
 material.onBeforeCompile=shader=>{
  shader.uniforms.strawMap={value:straw??=strawTexture()};
  shader.vertexShader='attribute vec3 baleCoord; varying vec3 hayLocal; attribute float finish; varying vec4 farmLocal; varying vec3 farmNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  farmLocal=vec4(position,finish);hayLocal=baleCoord;
  farmNormal=normal;
  `);
  shader.fragmentShader=`
  uniform sampler2D strawMap; varying vec3 hayLocal;
  varying vec4 farmLocal;
  varying vec3 farmNormal;
  float randTile(vec2 p){
   vec3 v=fract(p.xyx*vec3(.12,.154,.133));
   v+=dot(v,v.yzx+31.2);
   return fract((v.x+v.y)*v.z);
  }
  float patina(vec2 uv){
   vec2 f=fract(uv),i=floor(uv);
   f=f*f*(3.-2.*f);
   return mix(mix(randTile(i),randTile(i+vec2(1,0)),f.x),mix(randTile(i+vec2(0,1)),randTile(i+1.),f.x),f.y);
  }
  `+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 q=farmLocal.xyz;
   float category=floor(farmLocal.w+.5);
   vec3 face=abs(farmNormal);
   vec2 uv=face.y>.6?q.xz:(face.x>.6?q.zy:q.xy);
   float coarse=patina(uv*2.73),fine=patina(uv*32.);
   float faded=patina(uv*vec2(6.,1.7));
   diffuseColor.rgb*=.86+.18*coarse+.11*fine;
   float metalRough=.46,metalAmount=.55,oxidation=0.,relief=0.;
   if(category==14.){
    vec3 b=hayLocal;
    float angle=atan(b.y,b.x)/6.2831853;
    float rad=length(b.xy+vec2(.046,-.038)+.026*sin(b.yx*5.));
    float sideOn=smoothstep(.938,.996,abs(b.z));
    float perturb=patina(b.xy*6.2)*.028+patina(b.xy*19.)*.012;
    float layers=rad*10.5 + perturb*14. -angle+.16*sin(24.*rad)+.12*sin(31.4159*angle+rad*9.);
    vec2 endST=vec2(angle*2.+rad*.07,rad*.89+perturb*.37);
    vec2 wrapST=vec2(angle*2.,b.z*.43+.02*sin(18.84955*angle));
    vec2 st=mix(wrapST,endST,step(.5,sideOn));
    float grain=texture2D(strawMap,st).g;
    float crossGrain=texture2D(strawMap,st*vec2(1.5,1.7)+.52).g;
    float roll=1.-smoothstep(.02,.22,abs(fract(layers)-.5));
    float center=smoothstep(.0,.22,rad);
    float wrap=1.-smoothstep(.0,.24,abs(fract(b.z*6.+.05*sin(angle*37.7))-.5));
    float loose=texture2D(strawMap,b.xy*.55+vec2(.13,.37)).g;
    float fiber=clamp((grain*.74+crossGrain*.26-.68)*1.66+.61,0.,1.);
    fiber=mix(fiber,loose,.21*sideOn);
    float grooves=mix(.085*wrap,.35*roll*smoothstep(.18,.78,coarse+.21*fine),sideOn);
    float shade=(.17+1.28*fiber*fiber+.29*fiber)*(.6+.48*coarse+.33*fine);
    shade*=1.-grooves;
    shade*=mix(.88+.17*patina(wrapST*vec2(4.,27.)),.52+.48*center,sideOn);
    diffuseColor.rgb*=vec3(shade)*mix(vec3(.81,.63,.41),vec3(1.18,1.2,1.32),fiber);
    relief=.006*fiber-.009*grooves;
    metalAmount=0.;metalRough=.975;
   }else if(category==15.){
    metalAmount=0.;metalRough=.98;
   }else if(category>7.5){


    bool binWall=category==10.;
    bool panel=category==8.;
    bool roofSheet=category==9.;
    bool edging=category==13.;
    vec2 st=uv;
    if(binWall)st=vec2(3.39*atan(farmNormal.x,farmNormal.z),q.y);
    if(roofSheet)st=q.xz;
    float wave=(binWall?st.y:st.x)*(binWall?8.04:6.6);
    float aa=1.-smoothstep(.21,.65,fwidth(wave));
    float ridge=cos(wave*6.283185);
    float rib=binWall?ridge:smoothstep(.26,.95,ridge);
    float sheet=binWall?(st.y-1.)/1.12:st.x/.91;
    float joint=abs(fract(sheet+.5)-.5);
    float seam=1.-smoothstep(.003,.029+fwidth(sheet)*.36,joint);
    float grain=patina(st*103.);
    float cloud=patina(st*1.43+q.x*.03);
    float run=patina(st*vec2(14.,1.24)+.58*coarse);
    float scratches=patina(st*vec2(69.,3.4));
    float bottom=1.-smoothstep(.18,1.56,q.y+.26*coarse);
    float drips=pow(run,3.)*(.36+.64*scratches);
    float damp=binWall?exp(-fract(sheet)*5.):exp(-abs(q.y-3.43)*3.);
    float wearMap=.33*cloud+.27*coarse+.14*fine+.06*grain+.20*patina(st*vec2(4.,1.1));
    float damage=wearMap+.24*drips+.16*seam+.166*bottom+.095*damp;
    if(binWall)damage-=.045;
    if(edging)damage+=.037;
    if(roofSheet)damage+=.044;
    oxidation=smoothstep(.72,.849,damage);
    vec3 oxide=mix(vec3(.115,.032,.014),vec3(.55,.17,.046),grain*.62+fine*.28);
    vec3 paint=diffuseColor.rgb;
    if(panel){
     paint=mix(paint,vec3(.43,.45,.408),.23*smoothstep(.57,.79,wearMap)+.08*cloud);
     metalRough=.63;metalAmount=.21;
    }
    float clarity=1.-smoothstep(.28,.98,fwidth(sheet));
    if(panel||binWall||roofSheet){
     paint*=1.+aa*(binWall?.26*ridge:.26*rib-.11);
     paint*=1.-.4*seam*clarity;
     paint*=.88+.21*randTile(vec2(floor(sheet),binWall?floor(st.x*.28):0.));
     relief=aa*rib*(binWall?.0035:.009);
     vec2 bolt=fract(vec2(binWall?st.x*3.:sheet,binWall?sheet:st.y*1.13)+.5)-.5;
     float d=length(bolt*vec2(binWall?.33:.91,.93));
     paint*=1.+(.5-1.25*smoothstep(.009,.016,d))*(1.-smoothstep(.018,.033,d))*aa;
    }
    paint*=.81+.18*cloud+.19*grain+.09*scratches-.32*drips;
    metalRough+=.19*(fine-.5)+.16*drips;
    diffuseColor.rgb=mix(paint,oxide,oxidation)*(.99-.39*bottom);
    diffuseColor.rgb*=1.-.35*smoothstep(.59,.77,damage);
   }


   if(category==2.||category==3.||category==7.){
    vec2 tileUV=category==3.?q.zx:q.xz;
    tileUV*=vec2(4.95,2.97);
    float clarity=1.-smoothstep(.32,1.6,max(fwidth(tileUV.x),fwidth(tileUV.y)));
    vec2 phase=fract(tileUV);
    float roll=.5+.5*cos(phase.x*6.28318);
    float line=smoothstep(.0,.12,phase.y)*smoothstep(.0,.045,1.-phase.y);
    float hue=randTile(floor(tileUV));
    float shade=(.50+.68*roll+.14*sin(phase.x*6.28318))*(.36+.74*line);
    diffuseColor.rgb*=mix(vec3(.91,.85,.84),vec3(.79+hue*.54,.66+hue*.78,.64+hue*.74)*shade,clarity);
    diffuseColor.rgb*=.85+.25*coarse+.09*fine;
   }else if(category==1.||category==5.){
    float eave=1.-smoothstep(2.46,3.61,q.y);
    float splash=smoothstep(.64,1.22,q.y+.27*coarse);
    diffuseColor.rgb*=(.42+.58*eave)*(.62+.38*splash)*(.91+.1*faded);
    if(category==5.)diffuseColor.rgb*=.66+.34*smoothstep(.01,.11,fract(q.y*6.));
   }else if(category==4.||category==6.){
    vec2 stone=uv*(category==4.?vec2(2.2,4.2):vec2(4.,9.5));
    stone.x+=.5*mod(floor(stone.y),2.);
    vec2 border=min(fract(stone),1.-fract(stone));
    float grout=1.-smoothstep(.016,.055,min(border.x,border.y));
    diffuseColor.rgb*=.68+.51*randTile(floor(stone))+.3*grout;
   }
   diffuseColor.rgb*=.56+.44*smoothstep(.02,.76,q.y);
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   if(category>7.5)roughnessFactor=mix(metalRough,.94,oxidation);
  `).replace('#include <metalnessmap_fragment>',`
   #include <metalnessmap_fragment>
   if(category>7.5)metalnessFactor=metalAmount*(1.-oxidation);
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
   vec3 r1=cross(dy,normal),r2=cross(normal,dx);
   float det=dot(dx,r1);
   vec3 grad=dFdx(relief)*r1+dFdy(relief)*r2;
   if(category>7.5)normal=normalize(normal-sign(det)*grad/max(abs(det),.0000001));
  `);
 };
}

export function createFarms(scene,shadows,mist,height,pivot,pose){
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:.055,side:T.DoubleSide});
 ruralSurfaces(material);
 mist(material,'plane');
 const depth=new T.MeshBasicMaterial({colorWrite:false});
 const types=Array.from({length:5},(_,v)=>{
  const geo=farmGeometry(v);
  const visible=new T.InstancedMesh(geo,material,16);
  const caster=new T.InstancedMesh(geo,depth,16);
  visible.frustumCulled=caster.frustumCulled=false;
  scene.add(visible);shadows.add(caster);
  return {visible,caster,near:[],contact:treeContacts(geo,pivot,pose)};
 });
 let previous='';
 function update(p){
  const i0=Math.round((p.x+38)/270),j0=Math.round((p.z+51)/334);
  const key=i0+','+j0+','+Math.floor(p.x/48)+','+Math.floor(p.z/48);
  if(key===previous)return;
  previous=key;
  for(const t of types){t.visible.count=t.caster.count=0;t.near.length=0}
  for(let i=i0-1;i<=i0+1;i++)for(let j=j0-1;j<=j0+1;j++){
   const {x,z,sign,variant}=site(i,j);
   if(Math.hypot(x-p.x,z-p.z)>360)continue;
   const t=types[variant],y=height(x,z);
   const matrix=new T.Matrix4().makeRotationY(sign===1?0:PI).setPosition(x,y,z);
   t.visible.setMatrixAt(t.visible.count++,matrix);
   t.caster.setMatrixAt(t.caster.count++,matrix);
   t.near.push({x,y,z,h:1,matrix,toLocal:matrix.clone().invert()});
  }
  for(const t of types){
   t.visible.visible=t.caster.visible=t.visible.count>0;
   t.visible.instanceMatrix.needsUpdate=t.caster.instanceMatrix.needsUpdate=true;
  }
 }
 function hit(sim,from,rotation){
  return types.some(t=>t.contact(sim,from,rotation,t.near));
 }
 return {update,hit};
}
