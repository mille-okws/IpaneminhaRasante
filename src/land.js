import {flightAudio} from './sound.mjs';
import {objectives} from './objectives.mjs';
import {localSite,clearLand,createFarms,roadShader} from './farms.mjs';
import {createTractors} from './tractors.mjs';
import {treeContacts,treeMatrix} from './contacts.mjs';
import {Flight} from './flight.mjs';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
const {sin,cos,PI}=Math,V=T.Vector3;
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.15,1600/innerWidth));
document.body.append(renderer.domElement);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.12,2200);
function resize(){
 camera.aspect=innerWidth/innerHeight;
 camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);
}
resize();addEventListener('resize',resize);
const loader=new GLTFLoader();
async function model(key){
 const data=Uint8Array.from(atob(assets[key+'.glb']),s=>s.charCodeAt(0));
 return (await loader.parseAsync(data.buffer,'')).scene;
}
let seed=13819;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const noise=`
float hash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`;

const lightField=`
vec3 air(vec3 ray){
 float spot=distance(ray,normalize(vec3(-.62,.132,-1.)));
 float up=smoothstep(-.13,.63,ray.y);
 vec3 c=mix(vec3(.195,.274,.307),vec3(.083,.139,.18),up);
 c+=vec3(.84,.426,.166)*exp(-spot*3.1);
 c+=vec3(.39,.33,.21)*exp(-spot*10.);
 return c;
}
`;
const sky=new T.Mesh(new T.SphereGeometry(1500,48,32),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,
 vertexShader:`varying vec3 ray;
 void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 ray;
 ${noise}
 ${lightField}
 void main(){
 vec3 d=normalize(ray);
 vec2 uv=d.xz/(max(0.,d.y)+.19);
 float vapor=.65*noise(uv*1.3)+.25*noise(uv*3.2)+.1*noise(uv*8.);
 vec3 c=air(d)+.092*(vapor-.48)*smoothstep(0.,.25,d.y);
 float r=distance(d,normalize(vec3(-.62,.132,-1.)));
 c+=vec3(.16,.15,.116)*(1.-smoothstep(.014,.021,r));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`
}));
scene.add(sky);
const env=new T.Scene();
env.add(sky.clone());
const pm=new T.PMREMGenerator(renderer);
scene.environment=pm.fromScene(env,0.025,.1,2000).texture;
scene.environmentIntensity=.48;
scene.add(new T.HemisphereLight(0xaccfea,0x504433,.82));
const sun=new T.DirectionalLight(0xffcf91,4.1);
sun.position.set(-.62,.32,-1);scene.add(sun);
const fill=new T.DirectionalLight(0xbcd6f4,.42);fill.position.set(1,.5,1);scene.add(fill);
const clock={value:0};
const lightCamera=new T.OrthographicCamera(-84,84,60,-60,.1,440);
const shadowScene=new T.Scene();
const gl=renderer.getContext();
const info=gl.getExtension('WEBGL_debug_renderer_info');
const software=info && /swiftshader|llvmpipe|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
const shadowWidth=software?768:2048;
const shadowHeight=software?576:1536;
const depthTarget=new T.WebGLRenderTarget(shadowWidth,shadowHeight,{
 depthTexture:new T.DepthTexture(shadowWidth,shadowHeight,T.UnsignedIntType)
});
const sunMatrix=new T.Matrix4();
const shafts=new T.WebGLRenderTarget(software?144:320,software?81:180,{depthBuffer:false});
const viewToLight=new T.Matrix4();
const eyeLight=new V();
const beamCamera=new T.OrthographicCamera(-1,1,1,-1,0,2);
const beamScene=new T.Scene();
const volume=`
uniform sampler2D sunDepth;
uniform mat4 toSun;
float occlusion(vec3 coord,float bias){
 vec2 uv=coord.xy*.5+.5;
 float depth=coord.z*.5+.5-bias;
 return step(texture2D(sunDepth,uv).x,depth)*(1.-smoothstep(.84,1.,max(abs(coord.x),abs(coord.y))));
}
float filteredShadow(vec3 coord){
 float shade=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  shade+=occlusion(coord+vec3(float(i)*.00115,float(j)*.00148,0.),.00042);
 }
 return shade/9.;
}
`;
const beamMat=new T.ShaderMaterial({
 uniforms:{sunDepth:{value:depthTarget.depthTexture},toSun:{value:sunMatrix},viewToLight:{value:viewToLight},eyeLight:{value:eyeLight}},
 vertexShader:`varying vec2 tex;void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:volume+`
 varying vec2 tex;
 uniform mat4 viewToLight;
 uniform vec3 eyeLight;
 void main(){
  vec3 relative=(viewToLight*vec4(tex*2.-1.,1.,1.)).xyz;
  vec3 stepUV=(toSun*vec4(normalize(relative),0.)).xyz*1.5;
  float total=0.;
  vec3 integrated=vec3(0.);
  for(int i=0;i<64;i++){
   vec3 coord=eyeLight+stepUV*(float(i)+.5);
   total+=occlusion(coord,.0002);
   if(i==15) integrated.x=total/16.;
   if(i==31) integrated.y=total/32.;
  }
  integrated.z=total/64.;
  gl_FragColor=vec4(integrated,1.);
 }`
});
beamScene.add(new T.Mesh(new T.PlaneGeometry(2,2),beamMat));
const resolution=new T.Vector2();
function mist(material,style='land'){
 const prev=material.onBeforeCompile;
 material.onBeforeCompile=function(shader,...args){
  prev.call(this,shader,...args);
  shader.uniforms.airTime=clock;
  shader.uniforms.sunDepth={value:depthTarget.depthTexture};
  shader.uniforms.toSun={value:sunMatrix};
  shader.uniforms.beams={value:shafts.texture};
  shader.uniforms.screenSize={value:resolution};
  shader.vertexShader='varying vec3 airPos;\n'+shader.vertexShader.replace('#include <project_vertex>',`
  #include <project_vertex>
  airPos=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz+cameraPosition;
  `);
  const fn=noise.replaceAll('hash','mistHash').replaceAll('noise','mistNoise');
  shader.fragmentShader='varying vec3 airPos;uniform float airTime;uniform sampler2D beams;uniform vec2 screenSize;\n'+fn+lightField+volume+shader.fragmentShader.replace('#include <fog_fragment>','').replace('#include <opaque_fragment>',`
   vec3 delta=airPos-cameraPosition;
   float len=length(delta);
   vec3 dir=delta/len;
   vec3 mid=airPos*.58+cameraPosition*.42;
   vec2 wind=vec2(airTime*.52,airTime*.19);
   float bank=.60*mistNoise((mid.xz+wind)*.023)+.28*mistNoise((airPos.xz+wind)*.051)+.12*mistNoise(mid.xy*.134);
   float low=1.-smoothstep(-12.,26.,mid.y+12.*(bank-.5));
   float tau=max(0.,len-20.)*(.0041+.0037*low+.006*bank)*(1.-.46*smoothstep(.055,.58,-dir.y));
   float trans=exp(-pow(tau,1.54));
   if(len<35. && airPos.y>35.)trans=max(trans,.94);
   float high=smoothstep(40.,115.,cameraPosition.y);
   float windowBelow=smoothstep(.055,.63,-dir.y)*(1.-smoothstep(245.,350.,len));
   trans=max(trans,(.57+.27*high)*windowBelow);
   trans*=1.-smoothstep(235.,310.,length(delta.xz));
   vec3 endSun=(toSun*vec4(airPos,1.)).xyz;
   float shadow=${style==='plane'?'filteredShadow(endSun-vec3(0.,0.,.042))*.76':'filteredShadow(endSun)'};
   vec2 cuv=gl_FragCoord.xy/screenSize;
   vec3 streak=vec3(0.);
   for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    streak+=texture2D(beams,cuv+vec2(float(x),float(y))*vec2(.0028,.0049)).rgb/9.;
   }
   float scatter=mix(mix(streak.x,streak.y,smoothstep(20.,48.,len)),streak.z,smoothstep(48.,96.,len));
   vec3 glow=air(dir);
   vec3 fogLight=mix(glow,glow*vec3(.11,.195,.29),smoothstep(.02,.67,scatter));
   float rays=pow(max(dot(dir,normalize(vec3(-.62,.2,-1.))),0.),7.);
   fogLight+=vec3(.14,.075,.028)*rays*(1.-smoothstep(.0,.38,scatter));
   fogLight=mix(fogLight,glow,smoothstep(62.,121.,len));
   outgoingLight*=mix(${style==='plane'?'vec3(1.0)':style==='leaf'?'vec3(1.29,1.11,.81)':'vec3(1.35,1.22,1.04)'},vec3(.082,.145,.234),shadow);
   outgoingLight=mix(fogLight,outgoingLight,trans);
   #include <opaque_fragment>
  `);
 };
 material.customProgramCacheKey=()=>prev.toString()+'mist'+style;
}
function height(x,z){
 const farm=localSite(x,z);
 const edge=Math.max(Math.abs(x-farm.x)-28,Math.abs(z-farm.z)-21);
 const natural=relief(x,z);
 if(edge>=27)return natural;
 const base=relief(farm.x,farm.z);
 return T.MathUtils.lerp(base,natural,T.MathUtils.smoothstep(edge,0,27));
}
function relief(x,z){
 return 12*sin(x*.014+z*.007)+8*cos(z*.021-x*.006)+3.6*sin(x*.032+z*.023)+1.45*sin(z*.054+x*.011)+
  .62*cos(x*.071-z*.042)+21*sin(x*.006-z*.004);
}
const terrain=new T.PlaneGeometry(768,768,192,192);
terrain.rotateX(-PI/2);
const pos=terrain.attributes.position;
const groundMat=new T.MeshLambertMaterial();
groundMat.onBeforeCompile=shader=>{
 shader.vertexShader='varying vec3 land;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nland=position;');
 shader.fragmentShader='varying vec3 land;\n'+noise+shader.fragmentShader.replace('#include <color_fragment>',`
 vec2 p=land.xz;
 float a=p.x+12.*sin(.018*p.y)+4.*sin(.043*p.y+.4);
 float b=p.y+8.*sin(.026*p.x);
 vec2 field=floor(vec2((a+66.)/135.,(b+84.)/167.));
 vec2 rim=(.5-abs(fract(vec2((a+66.)/135.,(b+84.)/167.))-.5))*vec2(135.,167.);
 float r=hash(field+3.41);
 float line=mix(p.x+2.4*sin(p.y*.037)+.12*p.y,p.y-.24*p.x+3.*sin(p.x*.035),step(.5,mod(field.x+field.y,2.)));
 float frequency=line/1.06;
 float aa=smoothstep(.16,.7,fwidth(frequency));
 float row=mix(smoothstep(.10,.32,abs(fract(frequency+.042*noise(p*2.))-.5)),.59,aa);
 float lump=noise(p*.064)*.44+noise(p*.017)*.56;
 float grain=noise(p*2.5)*.55+noise(p*7.)*.45;
 float damp=noise(p*.25)*.55+noise(p*.74)*.45;
 vec3 soil=mix(vec3(.029,.016,.009),vec3(.119,.065,.031),grain);
 vec3 leaf=mix(vec3(.045,.116,.029),vec3(.108,.193,.047),r);
 vec3 crop=mix(soil,leaf,row);
 crop*=.49+.47*grain+.48*lump+.23*damp;
 vec3 meadow=mix(vec3(.049,.069,.024),vec3(.233,.214,.083),lump*.52+grain*.32+damp*.16);
 float edge=min(rim.x,rim.y)+.47*damp;
 ${roadShader}
 float pullOff=length((p-vec2(-10.,-22.))/vec2(5.8,4.2));
 ground=mix(ground,lane*(.61+.55*grain),1.-smoothstep(.76,1.,pullOff+.07*damp));
 diffuseColor.rgb=ground;
 `);
};
mist(groundMat);scene.add(new T.Mesh(terrain,groundMat));
const dummy=new T.Object3D();
function put(mesh,i,x,y,z,a,w,h=w){
 dummy.position.set(x,y,z);dummy.rotation.set(0,a,0);dummy.scale.set(w,h,w);dummy.updateMatrix();
 mesh.setMatrixAt(i,dummy.matrix);
}
const trees=[];
let sector='';
function streamMap(x,z){
 const ix=Math.round(x/96),iz=Math.round(z/96);
 const key=ix+','+iz;
 if(key===sector)return false;
 sector=key;
 const cx=ix*96,cz=iz*96;
 for(let i=0;i<pos.count;i++){
  const px=cx+(i%193-96)*4,pz=cz+(Math.floor(i/193)-96)*4;
  pos.setXYZ(i,px,height(px,pz),pz);
 }
 pos.needsUpdate=true;
 terrain.computeVertexNormals();
 terrain.computeBoundingSphere();
 trees.length=0;
 function addTree(tx,tz){
  const h=.52+.64*random(),a=random()*6.28;
  if(clearLand(tx,tz,2.5))return;
  if(Math.abs(tx)<13&&Math.abs(tz)<150) return;
  if(Math.abs(tx+12*sin(.018*tz)+4*sin(.043*tz+.4)-39)<3.1)return;
  if(Math.abs((tz+8*sin(.026*tx)+84)/167-Math.round((tz+8*sin(.026*tx)+84)/167))<.021)return;
  trees.push({x:tx,z:tz,y:height(tx,tz)-.22,h,a});
 }
 for(let i=ix-4;i<=ix+4;i++)for(let j=iz-4;j<=iz+4;j++){
  seed=(Math.imul(i,73856093)^Math.imul(j,19349663)^13819)>>>0;
  for(let k=0;k<3;k++){
   const tz=(j+random())*96;
   const tx=135*Math.round((i*96-69)/135)+69-12*sin(.018*tz)-4*sin(.043*tz+.4);
   if(tx>=i*96-28&&tx<(i+1)*96-28)addTree(tx+random()*5,tz);
  }
  const count=2+Math.floor(7*random());
  const tx=(i+random())*96,tz=(j+random())*96;
  for(let k=0;k<count;k++)addTree(tx+random()*36-18,tz+random()*36-18);
  if(i===0)for(let k=0;k<3;k++){
   const zz=j*96+k*32+random()*12;
   addTree(34-12*sin(.018*zz)-4*sin(.043*zz+.4),zz);
  }
 }
 return true;
}
streamMap(0,0);
function detailedPine(source){
 let state=89471;
 function r(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
 const g=canvas.getContext('2d');
 function line(x,y,X,Y,w,c){
  g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.strokeStyle=c;g.lineWidth=w;g.stroke();
 }
 function frond(x,y,angle,len,level){
  const bend=(r()-.5)*.39;
  let px=x,py=y;
  const count=Math.ceil(len/2.2);
  for(let j=1;j<=count;j++){
   const u=j/count,a=angle+bend*u,dx=Math.sin(a),dy=-Math.cos(a);
   const X=px+dx*len/count,Y=py+dy*len/count;
   line(px,py,X,Y,(1-u)*level*2+2,'#35432a');
   for(const side of [-1,1]){
    const size=(10+r()*19)*(.62+.22*level)*(1-.57*u**5);
    const dir=a+side*(.44+r()*.81);
    const h=.25+r()*.55+u*.2;
    const red=46+82*h,green=72+100*h,blue=36+57*h;
    g.fillStyle='rgb('+red+','+green+','+blue+')';
    g.beginPath();g.moveTo(X-dx*4,Y-dy*4);g.lineTo(X+Math.sin(dir)*size,Y-Math.cos(dir)*size);g.lineTo(X+dx*3,Y+dy*3);g.fill();
   }
   if(level>1&&j%12===0&&u>.12&&u<.83)frond(X,Y,a+(j%24?1:-1)*(.45+r()*.7),len*(.19+r()*.24)*(1-.49*u),level-1);
   px=X;py=Y;
  }
 }
 for(let i=-3;i<=3;i++)frond(252,495,i*.32,(394+r()*50)*(1-.15*Math.abs(i)),2);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 const wood=source.clone(),indices=[],pos=source.attributes.position,col=source.attributes.color;
 const green=i=>col.getY(i)>col.getX(i)*1.22;
 for(let i=0;i<source.index.count;i+=3){
  const a=source.index.getX(i);
  if(!green(a))indices.push(a,source.index.getX(i+1),source.index.getX(i+2));
 }
 wood.setIndex(indices);
 const vertices=[],uv=[],colors=[],ids=[],used=new Set();
 for(let j=0;j<pos.count;j++){
  if(!green(j))continue;
  const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j);
  const key=Math.floor(x/.56)+','+Math.floor(y/.55)+','+Math.floor(z/.56);
  if(used.has(key))continue;
  used.add(key);
  const center=new V(x,y-.22,z);
  const phase=r()*6.283;
  const brightness=(.56+r()*.59)*(.78+.32*(y-15)/7);
  for(let k=0;k<3;k++){
   const a=phase+k*2.094;
   const axis=new V(cos(a),0,sin(a)),out=new V(-sin(a),0,cos(a));
   const tilt=.28+r()*.99;
   const tip=center.clone().addScaledVector(out,tilt*.55);tip.y+=.36+r()*.46;
   const w=.315+r()*.31;
   const n=vertices.length/3;
   for(const t of [0,1])for(const side of [-1,1]){
    const p=(t?tip:center).clone().addScaledVector(axis,side*w);
    vertices.push(p.x,p.y,p.z);uv.push(side===1?1:0,t);
    const light=brightness*(t?1.16:.31);
    colors.push(light*.85,light,light*.94);
   }
   ids.push(n,n+1,n+2,n+1,n+3,n+2);
  }
 }
 const crown=new T.BufferGeometry();
 crown.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 crown.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 crown.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 crown.setIndex(ids);crown.computeVertexNormals();
 const leaves=new T.MeshBasicMaterial({map:tex,vertexColors:true,alphaTest:.38,side:T.DoubleSide});
 leaves.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
  #include <color_vertex>
  vec3 outward=normalize(mat3(instanceMatrix)*vec3(position.x,.75*(position.y-17.),position.z));
  float lit=smoothstep(-.63,.92,dot(outward,normalize(vec3(-.62,.32,-1.))));
  vColor.rgb*=mix(vec3(.24,.34,.46),vec3(1.18,.99,.69),lit)*(.73+.33*uv.y);
  `);
 };
 mist(leaves,'plane');
 const bark=new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide});
 bark.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 barkP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n barkP=position;');
  shader.fragmentShader='varying vec3 barkP;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 b=vec2(atan(barkP.z,barkP.x)*.44,barkP.y);
   float grain=mistNoise(b*vec2(45.,17.));
   float scales=mistNoise(b*vec2(9.,15.)+.8*grain);
   float crack=1.-smoothstep(.017,.115,abs(scales-.48));
   float lichen=smoothstep(.57,.88,mistNoise(b*3.4)+grain*.2);
   diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.78,.91,1.07),vec3(.183,.197,.117),lichen*.68);
   diffuseColor.rgb*=(.49+.81*grain+.27*scales)*(1.-.57*crack);
  `);
 };
 mist(bark,'leaf');
 const trunk=new T.InstancedMesh(wood,bark,1200);
 const needles=new T.InstancedMesh(crown,leaves,1200);
 trunk.frustumCulled=needles.frustumCulled=false;
 needles.instanceMatrix=trunk.instanceMatrix;
 needles.onBeforeRender=()=>{needles.count=trunk.count};
 scene.add(trunk,needles);
 return trunk;
}

function conifer(variant){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=1024;
 const g=canvas.getContext('2d',{willReadFrequently:true});
 let state=67438+variant*801;
 function rand(){state=Math.imul(16807,state)>>>0;return state/4294967296}
 const range=(lo,hi)=>lo+(hi-lo)*rand();
 const bark=['#332f29','#3b3730','#423d34','#4e473e','#514a3f'];
 function twig(x,y,u,v,width,color,bow=0){
   g.beginPath();g.moveTo(x,y);
   g.quadraticCurveTo((x+u)/2,(y+v)/2+bow,u,v);
   g.lineWidth=width;g.strokeStyle=color;g.stroke();
 }
 function tuft(x,y,r){
   const palette=['#14251c','#1a2f24','#22382b','#233b2d','#2a4432','#304b37','#3c563d'];
   for(let q=0;q<10;q++){
     const a=range(0,PI*2),w=range(.16,1.1)*r;
     const cx=x+cos(a)*w,cy=y+sin(a)*w*.47;
     const tone=Math.max(0,Math.min(4,(rand()*3+1-(cy-y)/r*4)|0));
     twig(x,y+6,cx,cy,1.5,palette[tone]);
     g.fillStyle=palette[tone];g.beginPath();
     for(let k=0;k<36;k++){
       const t=k*PI/18,len=r*range(.1,.66);
       g.lineTo(cx+cos(t)*len,cy+sin(t)*len*.72);
     }
     g.closePath();g.fill();
     for(let k=0;k<5;k++){
       const t=range(-3.4,.21),len=r*range(.33,.81);
       twig(cx+cos(t)*r*.13,cy+sin(t)*r*.13,cx+cos(t)*len,cy+sin(t)*len*.79,range(.45,1.9),palette[tone+(rand()*2.99|0)]);
     }
   }
 }
 g.lineCap='round';
 const trunk=y=>512+sin(y*.008+variant)*5;
 for(let i=0;i<86;i++){
  const y=972-i*10;
  const r=4+14*y/972+Math.max(0,(y-908)*.16);
  twig(trunk(y),y,trunk(y-11),y-11,r*1.58,bark[1]);
  for(let j=0;j<20;j++){
   const x=range(-.73,.73);
   twig(trunk(y)+r*x,y,trunk(y-8)+r*x,y-range(3,15),range(.6,2.7),bark[(rand()*4+.5-x*.63)|0]||bark[1]);
  }
  if(rand()<.39&&i>7)twig(trunk(y),y,trunk(y)+range(-1,1)*31,y-range(1,15),range(2,6),bark[1]);
 }
 const shoots=[];
 for(let level=0;level<7;level++){
   const phase=rand()*6.28;
   for(let j=0;j<7;j++){
    const a=phase+j*6.28/7+rand()*.39;
    const length=(398-level*38)*range(.76,1.08);
    const dx=cos(a)*length;
    const y0=range(402,484)-level*46;
    const y1=range(196,256)-level*19+sin(a)*41;
    const at=t=>[trunk(y0)+dx*t+sin(t*6)*4,y0+(y1-y0)*(.13*t+.87*t*t*t)+sin(t*3.14)*10];
    let prev=at(0);
    for(let k=1;k<=13;k++){
      const pt=at(k/13);
      twig(...prev,...pt,(1-k/15)*(8-level*.55)+.8,bark[1+((rand()*2)|0)]);
      prev=pt;
      if(k<7)continue;
      const bx=pt[0]+range(-54,54),by=pt[1]-(pt[1]-y1)*range(.46,.98)-range(2,22);
      twig(...pt,bx,by,range(1.4,3.5),bark[1],range(5,21));
      for(let l=0;l<3;l++){
       const tx=bx+range(-35,35),ty=by-range(6,33);
       twig(bx,by,tx,ty,1.4,bark[1],6);
       shoots.push([tx,ty,range(11,25)]);
      }
    }
   }
 }
 for(const [x,y,r] of shoots)tuft(x,y,r);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
 return tex;
}

async function run(){
 const [plane,soy,treeAsset]=await Promise.all([model('Ipaneminha-amarelo'),model('Soja-sprite'),model('Araucaria')]);
 const treeModel=treeAsset.children[0];
   const closeTrees=detailedPine(treeModel.geometry);
 const pivot=new T.Group();pivot.add(plane);plane.position.x=-3.62;scene.add(pivot);
 const propeller=plane.getObjectByName('Helice');
 const propBase=propeller.quaternion.clone();
 const paints=new Set();
 plane.traverse(o=>{if(o.isMesh)paints.add(o.material)});
 for(const mat of paints){
   if(mat.name.includes('Vidros')){mat.roughness=.17;mat.metalness=.54;mat.envMapIntensity=1.05}
   else {mat.roughness=Math.max(.49,mat.roughness);mat.envMapIntensity=.32}
   mist(mat,'plane');
 }
 const spinMat=new T.MeshBasicMaterial({color:0x36352d,transparent:true,opacity:.105,depthWrite:false,side:T.DoubleSide});
 const disc=new T.Mesh(new T.RingGeometry(.17,1.27,64),spinMat);
 disc.rotation.y=PI/2;disc.position.x=.345;plane.add(disc);
 propeller.traverse(o=>{if(o.isMesh && o.material.name.includes('Grafite')){
   o.material=o.material.clone();o.material.transparent=true;o.material.opacity=.16;o.material.depthWrite=false;
 }});

 const card=new T.PlaneGeometry(23.6,23.6);card.translate(0,10.7,0);
 const forest=[0,1,2].map(i=>{
   const mat=new T.MeshBasicMaterial({map:conifer(i),alphaTest:.35,side:T.DoubleSide,alphaToCoverage:false});
   mist(mat,'plane');
   const trees3d=new T.InstancedMesh(card,mat,1200);
   return trees3d;
 });
 // The foliage faces the sun in the depth pass, independent of camera rotation.
 const casters=forest.map(mesh=>{
   const depth=new T.MeshBasicMaterial({map:mesh.material.map,alphaTest:.29,side:T.DoubleSide,colorWrite:false});
   const batch=new T.InstancedMesh(card,depth,1200);
   batch.count=0;
   batch.frustumCulled=false;
   shadowScene.add(batch);
   return batch;
 });
 const sunAzimuth=Math.atan2(sun.position.x,sun.position.z);
 function setCasters(){
 for(const batch of casters)batch.count=0;
 for(const {x,y,z,h,a} of trees){
   const batch=casters[Math.floor(a*.47)];
   put(batch,batch.count++,x,y,z,sunAzimuth,h*(.88+.21*sin(a*7)),h);
 }
 for(const batch of casters)batch.instanceMatrix.needsUpdate=true;
 }
 setCasters();
 const silhouette=pivot.clone(true);
 const solid=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false});
 silhouette.traverse(o=>{if(o.isMesh){o.visible=o.material!==spinMat;o.material=solid}});
 shadowScene.add(silhouette);
 const shadowProp=silhouette.getObjectByName('Helice');
 function lightPass(p){
   silhouette.position.copy(p);
   silhouette.quaternion.copy(pivot.quaternion);
   shadowProp.quaternion.copy(propeller.quaternion);
   lightCamera.position.copy(p).addScaledVector(sun.position.clone().normalize(),220);
   lightCamera.lookAt(p);
   lightCamera.updateMatrixWorld();
   sunMatrix.multiplyMatrices(lightCamera.projectionMatrix,lightCamera.matrixWorldInverse);
   renderer.setRenderTarget(depthTarget);
   renderer.render(shadowScene,lightCamera);
   camera.updateMatrixWorld();
   viewToLight.copy(camera.matrixWorld).setPosition(0,0,0).multiply(camera.projectionMatrixInverse);
   eyeLight.copy(camera.position).applyMatrix4(sunMatrix);
   renderer.getDrawingBufferSize(resolution);
   renderer.setRenderTarget(shafts);
   renderer.render(beamScene,beamCamera);
   renderer.setRenderTarget(null);
 }
 const sm=soy.children[0];
 const soyMat=new T.MeshBasicMaterial({map:sm.material.map,alphaTest:.35,side:T.DoubleSide});
 soyMat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 leafPos; varying float blade;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  leafPos=(instanceMatrix*vec4(position,1.)).xyz;
  blade=position.y;`);
  shader.fragmentShader='varying vec3 leafPos; varying float blade;\n'+noise+shader.fragmentShader.replace('#include <color_fragment>',`
  #include <color_fragment>
  vec2 p=leafPos.xz;
  float patches=noise(p*.059)*.34+noise(p*.37)*.23+noise(p*5.)*.14;
  diffuseColor.rgb*=vec3(.51,.52,.59)*(.39+patches+.50*blade);
  `);
 };
 mist(soyMat,'leaf');
 const crops=new T.InstancedMesh(sm.geometry,soyMat,30000);
 for(const m of [...forest,crops]){m.frustumCulled=false;scene.add(m)}
 let lastX=1e6,lastZ=1e6;
 function updateCrop(x,z){
  if(Math.hypot(x-lastX,z-lastZ)<8)return;
  lastX=x;lastZ=z;
  let k=0;
  for(let axis=0;axis<2;axis++){
   const along=axis?x:z,across=axis?z:x;
   for(let j=Math.floor(along/.45)-116;j<along/.45+116;j++){
    const v=j*.45;
    const shift=axis?3*sin(v*.035)-.24*v:2.4*sin(v*.037)+.12*v;
    const mid=Math.round((across+shift)/1.06);
    for(let i=mid-49;i<=mid+49;i++){
     const u=i*1.06-shift,px=axis?v:u,pz=axis?u:v;
     const d2=(px-x)**2+(pz-z)**2;
     if(d2>graphics.crops**2||clearLand(px,pz)||((px+10)/5.8)**2+((pz+22)/4.2)**2<.89)continue;
     const xx=px+12*sin(.018*pz)+4*sin(.043*pz+.4);
     const bx=(xx+66)/135,bz=(pz+8*sin(.026*px)+84)/167;
     if(((Math.floor(bx)+Math.floor(bz))&1)!==axis)continue;
     if(Math.abs(xx-39)<4.1||Math.abs(bx-Math.round(bx))<.022||Math.abs(bz-Math.round(bz))<.019)continue;
     const r=(sin(i*249.2+j*83.137)*4375.54)%1;
     const h=(1+.21*r)*Math.min(1,(50-Math.sqrt(d2))*.067);
     put(crops,k,px+.05*r,height(px,pz)-.06,pz,r*3,1.16*h,h);
     crops.setColorAt(k++,new T.Color(.83+r*.09,.98,.83+r*.12));
    }
   }
  }
  crops.count=k;crops.instanceMatrix.needsUpdate=true;crops.instanceColor.needsUpdate=true;
 }
 const sim=new Flight(height,trees);
 const keys=new Set();
 const modelAlignment=new T.Quaternion().setFromAxisAngle(new V(0,1,0),-PI/2);
 const hinges=['Aileron_A','Aileron_B','Profundor_A','Profundor_B','Leme','Flape_A','Flape_B'].map(name=>{
  const part=plane.getObjectByName(name);
  return {part,rest:part.quaternion.clone()};
 });
 function updatePose(p,rotation){
  pivot.position.copy(p);
  pivot.quaternion.copy(rotation).multiply(modelAlignment);
  propeller.quaternion.copy(propBase);propeller.rotateX(sim.spin+.83);
  const deflections=[-.31*sim.aileron,-.31*sim.aileron,-.32*sim.elevator,.32*sim.elevator,.4*sim.rudder,.52*sim.flap,-.52*sim.flap];
  hinges.forEach(({part,rest},i)=>{part.quaternion.copy(rest);part.rotateX(deflections[i])});
 }
 sim.hitsTree=treeContacts(treeModel.geometry,pivot,updatePose);
 const farms=createFarms(scene,shadowScene,mist,height,pivot,updatePose);
 sim.hitsFarm=farms.hit;
 const tractors=createTractors(scene,shadowScene,mist,height,pivot,updatePose);
 sim.hitsTractor=tractors.hit;
 const get=id=>document.getElementById(id);
 const sound=flightAudio();
 const goals=objectives(scene,height,sound.score);
 const hud=get('hud'),panel=get('panel'),banner=get('warning');
 const nav=document.querySelector('nav'),buttons=nav.querySelectorAll('button');
 let view=0,zoom=1,yaw=0,lift=0,drag=null,paused=true,dirty=true;
 let previous=0,remainder=0;
 const stick={x:0,y:0};
 let assisted=true;
 const canvas=renderer.domElement;
 const guide=get('stick'),knob=get('knob');
 const home=get('home'),touch=get('touch'),throttle=get('touchThrottle'),quality=get('quality');
 const presets={
  low:{ratio:.72,width:900,shadow:640,beam:120,crops:27,trees:28},
  medium:{ratio:1,width:1400,shadow:1152,beam:220,crops:40,trees:37},
  high:{ratio:1.35,width:2000,shadow:2048,beam:320,crops:50,trees:46}
 };
 let atHome=true,menuPage='',graphics=presets.medium;
 let usesTouch=matchMedia('(pointer: coarse)').matches;
 function setTouch(value){
  usesTouch=value;
  document.body.classList.toggle('using-touch',value);
  touch.hidden=atHome||paused||!value;
  for(const b of Array.from(buttons).slice(1,4))b.hidden=value;
  get('touchCamera').hidden=!value;
 }
 setTouch(usesTouch);
 function setQuality(value){
  graphics=presets[value]||presets.medium;
  quality.value=value;
  depthTarget.setSize(graphics.shadow,Math.round(graphics.shadow*.75));
  shafts.setSize(graphics.beam,Math.round(graphics.beam*9/16));
  lastX=Infinity;
  dirty=true;
 }
 let savedQuality;
 try{savedQuality=localStorage.getItem('rasante-quality')}catch{}
 setQuality(Object.hasOwn(presets,savedQuality)?savedQuality:usesTouch?'low':software?'medium':'high');
 quality.onchange=()=>{
  setQuality(quality.value);
  try{localStorage.setItem('rasante-quality',quality.value)}catch{}
 };
 function displayMenu(page=''){
  menuPage=page;
  home.hidden=!atHome||!!page;
  panel.hidden=!paused||(atHome&&!page);
  nav.hidden=atHome||paused;
  hud.hidden=atHome||paused;
  touch.hidden=atHome||paused||!usesTouch;
  get('title').textContent=page==='settings'?'Configurações':page==='controls'?'Como jogar':sim.crash||'Voo pausado';
  get('settingsContent').hidden=page!=='settings';
  get('controlsContent').hidden=page!=='controls';
  get('start').hidden=atHome||!!page;
  get('pauseSettings').hidden=!!page;
  get('pauseControls').hidden=!!page;
  get('back').textContent=!atHome&&page?'Voltar à pausa':'Menu principal';
 }
 get('play').onclick=()=>{
  atHome=false;restart();
 };
 get('settings').onclick=get('pauseSettings').onclick=()=>displayMenu('settings');
 get('controls').onclick=get('pauseControls').onclick=()=>displayMenu('controls');
 get('back').onclick=()=>{
  if(!atHome&&menuPage){displayMenu();return}
  atHome=true;pause(true);
 };
 throttle.oninput=()=>{sim.power=Number(throttle.value)/100};
 throttle.onkeydown=e=>e.stopPropagation();
 quality.onkeydown=e=>e.stopPropagation();
 get('touchCamera').onclick=()=>choose((view+1)%3);

 function release(){
  drag=null;
  stick.x=stick.y=0;
  guide.hidden=true;
 }
 function pause(value){
  release();
  get('brake').classList.remove('on');
  sound.run(!value,sim);
  paused=value;keys.clear();dirty=true;previous=performance.now();remainder=0;
  buttons[0].textContent=paused?'▶':'Ⅱ';
  buttons[0].ariaLabel=paused?'Continuar voo':'Pausar voo';
  displayMenu();
  get('start').textContent=sim.crash?'Reiniciar voo  ·  R':(sim.time?'Continuar  ·  Espaço':'Pilotar  ·  Espaço');
  get('status').textContent=atHome?'':sim.crash?'VOO INTERROMPIDO':'PAUSA';
 }
 function restart(){
  goals.reset();sim.reset();assisted=true;choose(0);pause(false);get("warning").hidden=true;
 }
 function toggle(){
  if(atHome){if(!menuPage)get('play').click();return}
  if(menuPage)return;
  if(sim.crash)restart();else pause(!paused);
 }
 function choose(i){
  view=i;yaw=lift=0;zoom=1;dirty=true;
  for(let j=0;j<3;j++)buttons[j+1].classList.toggle('on',j===view);
 }
 function instruments(f,right){
  const clearance=sim.pos.y-height(sim.pos.x,sim.pos.z);
  const heading=(Math.round(Math.atan2(f.x,-f.z)*180/PI)+360)%360;
  const bank=Math.atan2(-right.y,new V(0,1,0).applyQuaternion(sim.q).y)*180/PI;
  const pitch=Math.asin(T.MathUtils.clamp(f.y,-1,1))*180/PI;
  get('speed').textContent=Math.round(sim.speed*3.6);
  get('agl').textContent=Math.max(0,Math.round(clearance));
  get('vs').textContent=(sim.v.y>0?'+':'')+sim.v.y.toFixed(1);
  get('heading').textContent=String(heading).padStart(3,'0')+'°';
  throttle.value=Math.round(sim.power*100);
  get('power').textContent=Math.round(sim.power*100)+'%';
  get('powerBar').style.width=100*sim.power+'%';
  get('horizon').style.transform='rotate('+(-bank)+'deg) translateY('+T.MathUtils.clamp(pitch,-27,27)+'px)';
  get('flaps').textContent='Flapes '+sim.flapLevel*15+'°';
  get('extras').textContent=(assisted?'Mouse':'Teclado')+'   ·   Trim '+Math.round(sim.trim/.42*100)+'%   ·   '+sim.gLoad.toFixed(1)+' g';
  const warn=sim.grounded?'No solo':sim.alpha>.245||sim.alpha<-.245?'Estol':clearance<6?'Solo próximo':sim.speed>78?'Excesso de velocidade':'';
  banner.textContent=warn;banner.hidden=!warn||paused;
 }
 function frame(){
  const p=sim.pos;
  if(streamMap(p.x,p.z))setCasters();
  const f=new V(0,0,-1).applyQuaternion(sim.q);
  const right=new V(1,0,0).applyQuaternion(sim.q);
  clock.value=sim.time;
  updatePose(p,sim.q);
  const offset=[[0,4.15,-17.8],[-11,2.3,12.5],[16,17,-18]][view];
  const angle=Math.atan2(offset[0],offset[2])+yaw;
  const radius=Math.hypot(offset[0],offset[2])*zoom;
  const direction=sim.v.length()>4?sim.v.clone().normalize():f.clone();
  if(Math.abs(direction.y)>.94){
   direction.y=Math.sign(direction.y)*Math.hypot(direction.x,direction.z)*2.75;
   direction.normalize();
  }
  const side=new V(-direction.z,0,direction.x).normalize();
  camera.position.copy(p).addScaledVector(side,radius*sin(angle)).addScaledVector(direction,radius*cos(angle));
  camera.position.y+=offset[1]*zoom+lift;
  camera.position.y=Math.max(camera.position.y,height(camera.position.x,camera.position.z)+2);
  const target=p.clone().addScaledVector(f,view===0?4:0);
  target.y+=view===2?0:1.25;
  camera.lookAt(target);
  if(paused && innerWidth>700){
   const inset=innerWidth>970?Math.min(316,innerWidth*.3):218;
   camera.setViewOffset(innerWidth+inset,innerHeight,0,0,innerWidth,innerHeight);
  }else{
   camera.clearViewOffset();camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  }
  sky.position.copy(camera.position);
  let counts=[0,0,0];
  closeTrees.count=0;
  for(const b of trees){
   const {x,y,z,h,a}=b;
   const dx=camera.position.x-x,dz=camera.position.z-z,d=dx*dx+dz*dz;
   const separation=(p.x-x)**2+(p.z-z)**2;
   if(separation<graphics.trees**2||d<graphics.trees**2){
    closeTrees.setMatrixAt(closeTrees.count++,treeMatrix(b));
    continue;
   }
   if(d>310*310)continue;
   const variant=Math.floor(a*.47);
   put(forest[variant],counts[variant]++,x,y,z,Math.atan2(dx,dz),h*(.88+.21*sin(a*7)),h);
  }
  closeTrees.instanceMatrix.needsUpdate=true;
  forest.forEach((mesh,i)=>{mesh.count=counts[i];mesh.instanceMatrix.needsUpdate=true});
  farms.update(p);
  tractors.update(p,sim.time);
  sound.update(sim,keys);
  goals.draw(p,sim.time,camera);
  updateCrop(p.x,p.z);
  lightPass(p);
  renderer.render(scene,camera);
  instruments(f,right);
  dirty=false;
 }
 buttons[0].onclick=toggle;
 get('start').onclick=toggle;
 for(let i=0;i<3;i++)buttons[i+1].onclick=()=>choose(i);
 get('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.();
 const flyKeys=['ArrowDown','ArrowUp','ArrowRight','ArrowLeft','KeyA','KeyD','KeyW','KeyS','KeyQ','KeyE','KeyB','KeyX','KeyZ'];
 addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.target.matches?.('button,input,select'))return;
  if(e.code==='Escape'&&menuPage){displayMenu();return}
  if(atHome&&e.code!=='Space')return;
  if(flyKeys.includes(e.code)){
   e.preventDefault();
   if(paused&&!sim.crash&&!e.repeat)pause(false);
   if(e.code.startsWith('Arrow')||['KeyA','KeyD'].includes(e.code))assisted=false;
   keys.add(e.code);return;
  }
  if(e.code==='Space')e.preventDefault();
  if(e.repeat)return;
  if(e.code==='Space')toggle();
  if(e.code==='KeyR')restart();
  if(e.code==='KeyM')sound.toggle();
  if(e.code==='KeyH'||e.code==='Escape')pause(true);
  if(['1','2','3'].includes(e.key))choose(Number(e.key)-1);
  if(!paused&&e.code==='KeyF')sim.flapLevel=(sim.flapLevel+1)%3;
 });
 addEventListener('keyup',e=>keys.delete(e.code));
 addEventListener('blur',()=>pause(true));
 addEventListener('resize',()=>dirty=true);
 get('reset').onclick=restart;
 get('flaps').onclick=()=>{
  if(!sim.crash)sim.flapLevel=(sim.flapLevel+1)%3;
  dirty=true;
 };
 const brake=get('brake');
 brake.onpointerdown=e=>{
  if(paused)return;
  brake.setPointerCapture(e.pointerId);
  keys.add('KeyB');brake.classList.add('on');
 };
 brake.onlostpointercapture=()=>{keys.delete('KeyB');brake.classList.remove('on')};
 canvas.oncontextmenu=e=>e.preventDefault();
 const touchStick=get('touchStick');
 function startDrag(e){
  if(atHome||menuPage||drag||sim.crash||![0,2].includes(e.button))return;
  if(e.pointerType==='touch'&&e.currentTarget!==touchStick){setTouch(true);return}
  if(e.pointerType==='mouse'&&e.currentTarget===canvas)setTouch(false);
  e.preventDefault();
  if(paused&&e.button===0)pause(false);
  const onStick=e.currentTarget===touchStick;
  const rect=onStick?touchStick.getBoundingClientRect():null;
  const radius=rect?rect.width*.4:T.MathUtils.clamp(Math.min(innerHeight,innerWidth)*.19,70,155);
  drag={id:e.pointerId,x:rect?rect.x+rect.width/2:e.clientX,y:rect?rect.y+rect.height/2:e.clientY,orbit:e.button===2,radius};
  e.currentTarget.setPointerCapture(e.pointerId);
  if(drag.orbit)return;
  assisted=true;
  guide.style.left=drag.x+'px';guide.style.top=drag.y+'px';
  guide.style.width=guide.style.height=2*radius+'px';
  knob.style.transform='translate(0,0)';
  guide.hidden=false;
 }
 function moveDrag(e){
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(drag.orbit){
   yaw+=dx*.009;
   lift=T.MathUtils.clamp(lift+dy*.06,-7,24);
   drag.x=e.clientX;drag.y=e.clientY;dirty=true;
   return;
  }
  const distance=Math.hypot(dx,dy);
  const scale=Math.min(1,drag.radius/Math.max(distance,1));
  knob.style.transform='translate('+dx*scale+'px,'+dy*scale+'px)';
  const response=T.MathUtils.clamp((distance/drag.radius-.05)/.95,0,1)**1.35;
  stick.x=response*dx/Math.max(distance,1);
  stick.y=-response*dy/Math.max(distance,1);
 }
 function endDrag(e){
  if(drag?.id===e.pointerId)release();
 }
 for(const target of [canvas,touchStick]){
  target.addEventListener('pointerdown',startDrag);
  target.addEventListener('pointermove',moveDrag);
  for(const event of ['pointerup','pointercancel','lostpointercapture'])target.addEventListener(event,endDrag);
 }
 canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  if(drag?.orbit||paused){
   zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),.65,2.8);
  }else{
   const delta=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?100:1);
   sim.power=T.MathUtils.clamp(sim.power-T.MathUtils.clamp(delta*.0005,-.12,.12),0,1);
  }
  dirty=true;
 },{passive:false});

 pause(true);
 frame();
 get('load').remove();

 function tick(now){
  const dt=T.MathUtils.clamp((now-previous)*.001,0,.25);
  previous=now;
  if(!paused){
   remainder+=dt;
   while(remainder>=1/120){
    sim.step(1/120,keys,assisted?stick:null);
    goals.step(sim);
    remainder-=1/120;
    if(sim.crash){pause(true);break}
   }
   dirty=true;
  }
  if(dirty){
   const ratio=Math.min(devicePixelRatio,graphics.ratio,graphics.width/innerWidth);
   if(Math.abs(renderer.getPixelRatio()-ratio)>.01)renderer.setPixelRatio(ratio);
   frame();
  }
  requestAnimationFrame(tick);
 }
 requestAnimationFrame(tick);
}
run().catch(e=>{console.error(e);document.querySelector('#load').textContent='Falha ao abrir o voo. '+e.message});
