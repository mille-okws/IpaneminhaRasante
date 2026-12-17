import {clearLand,site} from './farms.mjs';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {treeContacts} from './contacts.mjs';

const {sin,cos,PI}=Math;
const paint=['#ca3520','#428445','#2063a3'];
const tyre='#202226',rim='#e2d6b3',frame='#323a3b',glass='#345868',chrome='#a4abaa';
function tractor(color){
 const pieces=[];
 const hub=color===paint[1]?'#f2b32c':rim;
 function part(geometry,c,x,y,z,rx=0,ry=0,rz=0){
  const geo=geometry.index?geometry.toNonIndexed():geometry;
  geo.rotateX(rx);geo.rotateY(ry);geo.rotateZ(rz);geo.translate(x,y,z);
  geo.deleteAttribute('uv');
  const rgb=new T.Color(c),attr=new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
  for(let i=0;i<attr.count;i++)attr.setXYZ(i,rgb.r,rgb.g,rgb.b);
  geo.setAttribute('color',attr);pieces.push(geo);
 }
 function box(x,y,z,w,h,d,c,r=0){
  part(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z);
 }
 function axle(x,y,z,r,w,c){
  part(new T.CylinderGeometry(r,r,w,20),c,x,y,z,0,0,PI/2);
 }
 const cab=[],black='#171c1d',rubber='#282624',lamp='#fff5cd',dark='#293033';
 function rod(a,b,r,c,n=8){
  const A=new T.Vector3(...a),B=new T.Vector3(...b),D=B.clone().sub(A),M=A.lerp(B,.5);
  const g=new T.CylinderGeometry(r,r,D.length(),n).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),D.normalize()));
  part(g,c,...M.toArray());
 }
 function quad(a,b,c,d,col,window=false){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));
  g.computeVertexNormals();part(g,col,0,0,0);
  if(window)cab.push(pieces.pop());
 }
 function hoop(x,y,z,r,t,c){part(new T.TorusGeometry(r,t,6,36),c,x,y,z,0,PI/2)}
 // Chassis, transmission, cast front weights
 box(0,.91,.05,.86,.51,4.23,dark,.075);
 box(0,1.29,-.84,1.68,.44,1.94,color,.1);
 box(0,1.15,1.17,1.04,.5,2.14,frame,.1);
 for(let i=-5;i<=5;i++)box(i*.116,.852,2.505,.108,.44,.54,'#414849',.027);
 box(0,.86,2.8,.28,.215,.16,black,.03);
 rod([0,.74,2.86],[0,1,2.86],.042,chrome);
 // Tapered bonnet with rounded shoulders
 const sections=[[.01,.692,2.22],[.27,.72,2.22],[1.53,.68,2.13],[2.18,.61,2.01],[2.37,.564,1.91]];
 function skin([z,w,h]){return [[-w+.09,1.24],[-w,1.36],[-w,h-.21],[-w+.045,h-.083],[-w+.17,h-.018],[0,h],[w-.17,h-.018],[w-.045,h-.083],[w,h-.21],[w,1.36],[w-.09,1.24]].map(([x,y])=>[x,y,z])}
 for(let i=1;i<sections.length;i++){
  const a=skin(sections[i-1]),b=skin(sections[i]);
  for(let j=0;j<a.length-1;j++)quad(a[j],b[j],b[j+1],a[j+1],color);
 }
 box(0,1.573,2.357,1.13,.68,.159,black,.078);
 for(let i=-15;i<=15;i++)box(i*.032,1.53,2.438,.012,.44,.014,'#4b5152');
 for(let i=0;i<5;i++)box(0,1.331+i*.1,2.446,.99,.011,.013,frame);
 box(0,1.818,2.445,1.05,.137,.035,frame,.023);
 box(0,1.813,2.481,.13,.13,.033,hub,.025);
 // Cabin, upholstered seat, dashboard and steering column
 box(0,1.51,-.794,1.78,.15,1.94,dark,.04);
 box(0,1.79,-.98,.48,.42,.52,black,.06);
 box(0,2,-1,.69,.15,.66,'#76685b',.07);
 part(new RoundedBoxGeometry(.67,.7,.155,2,.07),'#6a6054',0,2.32,-1.29,-.14);
 box(0,2.71,-1.36,.39,.2,.14,dark,.05);
 box(0,1.9,-.03,1.22,.65,.28,dark,.065);
 rod([0,1.78,-.09],[0,2.31,-.45],.045,frame);
 part(new T.TorusGeometry(.227,.022,6,23),black,0,2.31,-.45,1.01);
 rod([-.225,2.31,-.45],[.225,2.31,-.45],.016,frame);
 box(0,3.059,-.802,1.927,.11,1.951,black,.052);
 box(0,3.166,-.802,2.019,.187,2.053,color,.089);
 box(0,3.26,-.926,1.63,.141,1.42,color,.07);
 for(let k=-3;k<=3;k++)box(k*.188,3.334,-.962,.082,.026,1.09,color,.012);
 for(const s of [-1,1]){
  const lo=[s*.865,1.55,.189],hi=[s*.806,3.06,.01],back=[s*.835,1.55,-1.723],top=[s*.806,3.06,-1.626];
  rod(lo,hi,.058,dark);rod(back,top,.066,dark);
  rod([s*.85,1.55,-1.028],[s*.81,3.06,-1.028],.05,frame);
  rod([s*.864,1.991,.144],[s*.843,1.99,-1.683],.028,black);
  quad(lo,hi,top,back,glass,true);
  box(s*.879,2.249,-.9,.046,.054,.216,black,.016);
  rod([s*.86,2.91,-.07],[s*1.32,2.975,.24],.027,black);
  rod([s*1.32,2.975,.24],[s*1.32,2.76,.24],.021,black);
  box(s*1.323,2.745,.24,.173,.326,.096,black,.04);
  box(s*1.323,2.745,.183,.148,.274,.023,chrome,.01);
  box(s*.671,3.086,.175,.36,.142,.116,black,.043);
  for(const m of [-1,1]){
   box(s*.671+m*.079,3.087,.24,.124,.095,.034,lamp,.015);
   box(s*.33+m*.105,1.821,2.474,.184,.105,.03,lamp,.016);
  }
  const stripe=[[.731,.29,1.92],[.691,1.53,1.825],[.622,2.18,1.732]];
  for(let j=0;j<2;j++){
   const [u,z0,y0]=stripe[j],[v,z1,y1]=stripe[j+1];
   quad([s*u,y0,z0],[s*u,y0-.084,z0],[s*v,y1-.084,z1],[s*v,y1,z1],hub);
   quad([s*u,y0-.089,z0],[s*u,y0-.113,z0],[s*v,y1-.113,z1],[s*v,y1-.089,z1],dark);
  }
  for(let j=0;j<13;j++)box(s*(.725-j*.00168),1.563,.405+j*.055,.022,.244,.032,black);
  for(let k=0;k<3;k++)rod([s*.57,.99+k*.081,.44],[s*.57,1.02+k*.081,1.501],.031,k===1?chrome:black);
  for(const u of [-.31,.219])rod([s*.843,1.47,u],[s*1.14,.464,u],.032,frame);
  for(let k=0;k<3;k++){
   const x=s*(1.116-k*.085),y=.489+k*.298;
   box(x,y,-.046,.347,.064,.605,frame);
   for(let j=-3;j<=3;j++)box(x,y+.034,-.046+j*.079,.308,.015,.025,chrome);
  }
  rod([s*.879,1.28,.23],[s*.92,2.196,.23],.024,black);
  rod([s*.92,2.196,.23],[s*.838,2.36,.096],.024,black);
  // Three point hitch, mudguards and tail lights
  rod([s*.36,.923,-1.628],[s*.598,.578,-2.503],.06,frame);
  rod([s*.43,1.59,-1.791],[s*.524,.72,-2.156],.042,chrome);
  hoop(s*.598,.578,-2.503,.071,.032,frame);
  for(let k=0;k<14;k++){
   const a=-1.11+(k+.5)*1.99/14;
   part(new T.BoxGeometry(.809,.078,.165),color,s*1.194,1+1.081*cos(a),-1.29+1.081*sin(a),a);
   part(new T.BoxGeometry(.038,.094,.165),dark,s*1.595,1+1.068*cos(a),-1.29+1.068*sin(a),a);
  }
  box(s*1.184,1.712,-2.161,.461,.189,.123,black,.035);
  box(s*1.105,1.712,-2.231,.222,.126,.029,'#cb2210',.014);
  box(s*1.306,1.712,-2.231,.138,.126,.029,'#ff9507',.012);
  for(const rear of [true,false]){
   const r=rear?.99:.688,w=rear?.696:.524,x=s*(rear?1.173:1.118),z=rear?-1.29:1.56;
   if(s===1)axle(0,r,z,r*.157,2.29,frame);
   const profile=[[.514,-.39],[.614,-.488],[.756,-.504],[.871,-.424],[.933,-.309],[.949,0],[.933,.309],[.871,.424],[.756,.504],[.614,.488],[.514,.39],[.514,-.39]];
   part(new T.LatheGeometry(profile.map(([u,v])=>new T.Vector2(u*r,v*w)),40),tyre,x,r,z,0,0,PI/2);
   const lip=x+s*w*.453;
   axle(x,r,z,r*.545,w*.875,hub);
   hoop(lip,r,z,r*.527,.032,hub);
   hoop(lip+s*.023,r,z,r*.61,.011,rubber);
   hoop(lip+s*.036,r,z,r*.697,.009,rubber);
   axle(lip-s*.043,r,z,r*.266,.107,hub);
   axle(lip+s*.024,r,z,r*.226,.07,frame);
   axle(lip+s*.08,r,z,r*.137,.127,hub);
   for(let i=0;i<8;i++)axle(lip+s*.071,r+r*.191*cos(i*PI/4),z+r*.191*sin(i*PI/4),.025,.046,chrome);
   for(let i=0;i<19;i++)for(const half of [-1,1]){
    const a=(i+half*.133)*2*PI/19;
    part(new T.BoxGeometry(w*.624,r*.109,r*.106),rubber,0,0,0,0,half*.605,-half*.157);
    pieces.at(-1).translate(half*w*.223,r*.934,0).rotateX(a).translate(x,r,z);
   }
  }
 }
 quad([-.865,1.55,.189],[.865,1.55,.189],[.806,3.06,.01],[-.806,3.06,.01],glass,true);
 quad([-.835,1.55,-1.723],[.835,1.55,-1.723],[.806,3.06,-1.626],[-.806,3.06,-1.626],glass,true);
 rod([0,3.03,.041],[.372,2.437,.149],.012,black);
 rod([.047,2.334,.154],[.707,2.544,.133],.017,black);
 rod([.746,1.46,.449],[.746,2.738,.449],.099,dark);
 rod([.746,1.851,.449],[.746,2.616,.449],.114,'#62696d');
 for(const y of [1.924,2.536])rod([.746,y,.449],[.746,y+.043,.449],.119,chrome);
 rod([.746,2.738,.449],[.746,3.207,.449],.067,black);
 rod([.746,3.197,.449],[.746,3.307,.562],.067,black);
 rod([-.694,3.29,-1.396],[-.694,3.434,-1.396],.089,frame);
 part(new T.CylinderGeometry(.085,.113,.173,14),'#ff9207',-.694,3.517,-1.396);
 const geometry=mergeGeometries([...pieces,...cab]);
 const end=geometry.attributes.position.count;
 geometry.addGroup(0,end-24,0);geometry.addGroup(end-24,24,1);
 return geometry;
}
export function createTractors(scene,shadowScene,mist,ground,pivot,updatePose){
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.15});
 mat.side=T.DoubleSide;
 const pane=new T.MeshStandardMaterial({vertexColors:true,roughness:.136,metalness:.21,transparent:true,opacity:.54,depthWrite:false,side:T.DoubleSide,envMapIntensity:1.45});
 pane.forceSinglePass=true;
 mist(pane,'plane');
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 machineP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n machineP=position;');
  shader.fragmentShader=`
  varying vec3 machineP;
  float machineHash(vec2 p){
   vec3 v=fract(p.xyx*vec3(.129,.153,.131));v+=dot(v,v.yzx+31.2);return fract((v.x+v.y)*v.z);
  }
  float machineDust(vec2 p){
   vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(machineHash(i),machineHash(i+vec2(1,0)),f.x),mix(machineHash(i+vec2(0,1)),machineHash(i+1.),f.x),f.y);
  }
  `+shader.fragmentShader.replace('#include <color_fragment>',`
  #include <color_fragment>
  vec3 p=machineP;
  vec2 coords=p.zy+vec2(p.x*.67,p.x*1.21);
  float dust=.47*machineDust(coords*9.)+.28*machineDust(coords*31.)+.25*machineDust(coords*116.);
  bool tire=abs(p.x)>.807&&max(max(vColor.r,vColor.g),vColor.b)<.027&&p.y<2.;
  float stain=1.-smoothstep(.09,1.48,p.y);
  float dirt=smoothstep(.41,.82,dust+.19*stain)*(.56*stain+(tire?.43:.01));
  diffuseColor.rgb=mix(diffuseColor.rgb*(.91+.15*dust),vec3(.205,.117,.061)*(.23+.85*dust),dirt);
  `).replace('#include <roughnessmap_fragment>',`
  #include <roughnessmap_fragment>
  roughnessFactor=tire?.91:clamp(.275+.22*dust+.49*dirt,.25,.98);
  `).replace('#include <metalnessmap_fragment>',`
  #include <metalnessmap_fragment>
  metalnessFactor=tire?.01:.28*(1.-dirt);
  `);
 };
 mist(mat,'plane');
 const depth=new T.MeshBasicMaterial({colorWrite:false});
 const models=paint.map(c=>{
  const geo=tractor(c);
  const objects=new T.InstancedMesh(geo,[mat,pane],32);
  const shadows=new T.InstancedMesh(geo,depth,32);
  objects.frustumCulled=shadows.frustumCulled=false;
  scene.add(objects);shadowScene.add(shadows);
  return {objects,shadows,nearby:[],hit:treeContacts(geo,pivot,updatePose)};
 });
 const road=z=>39-12*sin(.018*z)-4*sin(.043*z+.4);
 const headland=(x,j)=>167*j-84-8*sin(.026*x);
 const forward=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3();
 const transform=new T.Matrix4();
 function update(p,t){
  for(const m of models){m.objects.count=0;m.nearby.length=0}
  function place(i,x,z,dx,dz){
   if((x-p.x)**2+(z-p.z)**2>190**2)return;
   const m=models[i];
   const y=ground(x,z);
   up.set(ground(x-1,z)-ground(x+1,z),2,ground(x,z-1)-ground(x,z+1)).normalize();
   forward.set(dx,0,dz);
   right.crossVectors(up,forward).normalize();
   forward.crossVectors(right,up);
   transform.makeBasis(right,up,forward).setPosition(x,y-.022,z);
   const k=m.objects.count++;
   m.objects.setMatrixAt(k,transform);
   m.shadows.setMatrixAt(k,transform);
   if((x-p.x)**2+(z-p.z)**2<18**2){
    m.nearby.push({x,y,z,h:1,matrix:transform.clone(),toLocal:transform.clone().invert()});
   }
  }
  // A pull-off by the first field, then parked machines at irregular field ends.
  place(0,-10,-22,.85,.53);
  const sector=Math.round(p.x/135),strip=Math.round((p.z+84)/167);
  for(let i=sector-2;i<=sector+2;i++)for(let j=strip-2;j<=strip+2;j++){
   const hash=Math.abs(Math.imul(i,83591)^Math.imul(j,7919));
   if(hash%5===1||hash%5===3)continue;
   const x=135*i+(hash%63)-18,z=headland(x,j);
   if(clearLand(x,z,3)||Math.abs(x-road(z))<8)continue;
   const sign=(hash&1)?1:-1;
   place((hash+1)%3,x,z,sign,-sign*.208*cos(.026*x));
  }
  const col=Math.round((p.x+38)/270),row=Math.round((p.z+51)/334);
  for(let i=col-1;i<=col+1;i++)for(let j=row-1;j<=row+1;j++){
   const f=site(i,j);
   const side=f.variant===1||f.variant===3?-1:1;
   place((f.variant+1)%3,f.x+7*side*f.sign,f.z+6*f.sign,-side*f.sign*.64,.77*f.sign);
  }
  const lane=Math.round((p.z+12+t*3.8)/196);
  for(let j=lane-1;j<=lane+1;j++){
   const z=j*196-12-3.8*t;
   place((j%3+5)%3,road(z),z,road(z-1)-road(z+1),-2);
  }
  for(const m of models){
   m.shadows.count=m.objects.count;
   m.objects.instanceMatrix.needsUpdate=m.shadows.instanceMatrix.needsUpdate=true;
  }
 }
 function hit(sim,from,rotation){
  for(const m of models){
   if(m.nearby.length&&m.hit(sim,from,rotation,m.nearby))return true;
  }
  return false;
 }
 return {update,hit};
}
