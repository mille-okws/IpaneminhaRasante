import * as T from 'three';
export const tiers=[
 {points:100,radius:12,color:'#40f2ff'},
 {points:250,radius:9,color:'#ffbf35'},
 {points:500,radius:6.5,color:'#ff559b'}
];
export function crosses(a,b,g){
 const u=(a.x-g.x)*g.nx+(a.z-g.z)*g.nz;
 const v=(b.x-g.x)*g.nx+(b.z-g.z)*g.nz;
 if(u===v||u*v>0||u===0)return false;
 const t=u/(u-v);
 return (a.x-g.x+t*(b.x-a.x))**2+(a.y-g.y+t*(b.y-a.y))**2+(a.z-g.z+t*(b.z-a.z))**2<=g.radius**2;
}
export function nearby(p,height){
 const gates=[];
 const y=height(0,0)+34;
 function put(id,x,z,alt,k,angle=0){
  if((p.x-x)**2+(p.z-z)**2>385**2)return;
  gates.push({...tiers[k],id,x,z,y:alt,k,angle,nx:Math.sin(angle),nz:Math.cos(angle)});
 }
 put('start',0,-108,y,0);
 put('west',-64,-162,Math.max(y+4,height(-64,-162)+32),1,.34);
 put('east',62,-161,Math.max(y-5,height(62,-161)+31),2,-.37);
 put('line',-26,-308,Math.max(y+3,height(-26,-308)+32),1);
 const i0=Math.round(p.x/183),j0=Math.round(p.z/172);
 for(let i=i0-3;i<=i0+3;i++)for(let j=j0-3;j<=j0+3;j++){
  if(i===0&&j>=-2&&j<=0)continue;
  const seed=(Math.imul(i,73856093)^Math.imul(j,19349663))>>>0;
  const x=i*183+(seed%61)-30,z=j*172+((seed>>>7)%53)-26;
  const k=[0,1,2,0,1][(seed>>>14)%5];
  let ground=height(x,z);
  for(const dx of [-18,0,18])for(const dz of [-18,0,18])ground=Math.max(ground,height(x+dx,z+dz));
  put(i+','+j,x,z,ground+[40,35,31][k]+seed%9,k,((seed>>>9)%4)*Math.PI/4);
 }
 return gates;
}
function tag(tier){
 const c=document.createElement('canvas');c.width=256;c.height=96;
 const g=c.getContext('2d');
 g.fillStyle='rgba(5,19,28,.93)';g.strokeStyle=tier.color;g.lineWidth=5;
 g.beginPath();g.roundRect(6,6,244,84,42);g.fill();g.stroke();
 g.fillStyle=tier.color;g.font='bold 63px Arial';g.textAlign='center';g.fillText('+'+tier.points,128,70);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}
export function objectives(scene,height,onScore=()=>{}){
 const textures=tiers.map(tag),active=new Map(),won=new Set(),pool=[];
 const score=document.getElementById('points'),notice=document.getElementById('earned');
 let total=0,until=0,key='';
 const surface=new T.PlaneGeometry(3,3),hoop=new T.TorusGeometry(1,.014,6,96);
 function make(){
  const group=new T.Group();
  const glow=new T.Mesh(surface,new T.ShaderMaterial({
   transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,
   uniforms:{tint:{value:new T.Color()},seconds:{value:0},alpha:{value:1}},
   vertexShader:`varying vec2 xy;
   void main(){xy=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 xy;uniform vec3 tint;uniform float seconds,alpha;
   void main(){
    float d=abs(length(xy)-1.);
    float arc=atan(xy.y,xy.x);
    float pulse=.86+.14*sin(3.2*seconds);
    float beam=pow(max(0.,cos(4.*arc-2.*seconds)),18.);
    float edge=abs(d-.076);
    float a=.87*exp(-34.*d)+.52*exp(-8.*d)*pulse+.83*exp(-112.*edge)*beam;
    gl_FragColor=vec4(mix(tint,vec3(1.),.38*beam*exp(-48.*d)),clamp(a,0.,1.)*alpha);
    #include <colorspace_fragment>
   }`
  }));
  const core=new T.Mesh(hoop,new T.MeshBasicMaterial({transparent:true,depthWrite:false}));
  const label=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false}));
  group.add(glow,core,label);scene.add(group);
  return {group,glow,core,label};
 }
 function sync(p){
  const cell=Math.floor(p.x/40)+':'+Math.floor(p.z/40);
  if(key===cell)return;
  key=cell;
  for(const item of active.values()){item.group.visible=false;pool.push(item)}
  active.clear();
  for(const g of nearby(p,height)){
   if(won.has(g.id))continue;
   const obj=pool.pop()||make();
   const {group,glow,core,label}=obj;
   group.position.set(g.x,g.y,g.z);group.rotation.y=g.angle;
   group.scale.setScalar(g.radius);
   glow.material.uniforms.tint.value.set(g.color);
   core.material.color.set(g.color).lerp(new T.Color(0xffffff),.71);
   label.material.map=textures[g.k];
   obj.g=g; active.set(g.id,obj);
  }
 }
 function step(sim){
  if(sim.crash)return;
  for(const {g,group} of active.values()){
   if(won.has(g.id)||!crosses(sim.previousPosition,sim.pos,g))continue;
   won.add(g.id);group.visible=false;
   total+=g.points;onScore(g.points);score.textContent=total.toLocaleString('pt-BR');
   until=sim.time+1.65;notice.style.color=g.color;notice.textContent='+'+g.points+' pts';
  }
 }
 function draw(p,time,camera){
  sync(p);
  notice.hidden=time>=until;
  for(const {g,group,core,glow,label} of active.values()){
   const d=group.position.distanceTo(camera.position);
   group.visible=!won.has(g.id)&&d<310;
   if(!group.visible)continue;
   const opacity=1-T.MathUtils.smoothstep(d,208,310);
   glow.material.uniforms.seconds.value=time;
   glow.material.uniforms.alpha.value=core.material.opacity=opacity;
   const size=Math.max(.63,d*.076/g.radius);
   label.position.y=1.13+size*.2;
   label.scale.set(size,size*.375,1);
   label.material.opacity=opacity*T.MathUtils.smoothstep(d,12,30);
  }
 }
 function reset(){key='';total=until=0;won.clear();score.textContent='0';notice.hidden=true}
 return {draw,step,reset};
}
