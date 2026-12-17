import {Vector3 as V,Quaternion,MathUtils} from 'three';
const {clamp,smoothstep}=MathUtils;
const {sin,cos,atan2,abs,exp,max,min}=Math;
const mass=1450,area=22.7,span=13.3,chord=1.71,g=9.80665;
const airDensity=1.225,cruise=44,cl0=.34,slope=4.83;
const cruiseCL=mass*g/(.5*airDensity*area*cruise**2);
const neutral=(cruiseCL-cl0)/slope;
const inertia=new V(2700,4800,2400);
const inverse=new Quaternion(),rotation=new Quaternion();
const local=new V(),force=new V(),axis=new V(),drag=new V(),lift=new V();
const points=[[-6.1,.03,.1],[6.1,.03,.1],[0,.08,-3.5],[0,0,4],[0,1.1,0],[0,0,0]];
const contact=new V();
export class Flight{
 constructor(ground,forest){
  this.ground=ground;
  this.forest=forest;
  this.previousPosition=new V();
  this.previousRotation=new Quaternion();
  this.reset();
 }
 reset(){
  this.pos=new V(0,this.ground(0,0)+34,0);
  this.v=new V(0,0,-cruise);
  this.q=new Quaternion().setFromAxisAngle(new V(1,0,0),neutral);
  this.omega=new V();
  this.power=this.engine=.503;
  this.elevator=this.aileron=this.rudder=this.flap=this.trim=this.time=this.spin=0;
  this.speed=cruise;this.alpha=neutral;this.beta=0;this.gLoad=1;
  this.flapLevel=0;this.crash='';this.grounded=false;
 }
 // The virtual stick commands bank and flight-path angle through the same
 // control surfaces as the keyboard. Its authority falls with airspeed.
 mouseControl(stick){
  const up=axis.set(0,1,0).applyQuaternion(this.q).y;
  const bank=atan2(-axis.set(1,0,0).applyQuaternion(this.q).y,up);
  const path=atan2(this.v.y,Math.hypot(this.v.x,this.v.z));
  const rollError=stick.x*1.05-bank;
  const pitchError=stick.y*.35-path;
  const load=1/max(.5,cos(bank));
  const requiredCL=cruiseCL*(cruise/max(25,this.speed))**2*load;
  const pitchTrim=(requiredCL-cruiseCL-.61*this.flap)*.76-.08*this.flap;
  const elevator=clamp(pitchTrim+2.15*pitchError-.52*this.omega.x,-.83,.83);
  const aileron=clamp(2.05*rollError+.34*this.omega.z,-1,1);
  const rudder=clamp(.19*aileron+.13*sin(bank)-1.7*this.beta,-.49,.49);
  return {elevator,aileron,rudder};
 }
 step(dt,keys,stick=null){
  if(this.crash)return;
  this.previousPosition.copy(this.pos);
  this.previousRotation.copy(this.q);
  this.time+=dt;
  const input=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
  const follow=(x,y,rate)=>x+(y-x)*(1-exp(-dt*rate));
  this.power=clamp(this.power+dt*.36*input('KeyW','KeyS'),0,1);
  this.engine=follow(this.engine,this.power,2.3);
  this.trim=clamp(this.trim+dt*.12*input('KeyX','KeyZ'),-.42,.42);
  this.flap=follow(this.flap,this.flapLevel/2,1.7);
  const mouse=stick?this.mouseControl(stick):null;
  const pitchInput=input('ArrowDown','ArrowUp');
  const rollInput=input('ArrowRight','ArrowLeft')+input('KeyD','KeyA');
  const yawInput=input('KeyE','KeyQ');
  this.elevator=follow(this.elevator,pitchInput||mouse?.elevator||0,5.8);
  this.aileron=follow(this.aileron,clamp(rollInput||mouse?.aileron||0,-1,1),6.7);
  this.rudder=follow(this.rudder,yawInput||mouse?.rudder||0,5.3);
  this.spin=(this.spin+(78+196*Math.sqrt(this.engine))*dt)%(2*Math.PI);
  const {pos,v,q,omega}=this;
  const rho=airDensity*exp(-max(0,pos.y)/9200);
  const turbulence=.29*sin(.056*pos.x+this.time*.78)+.17*sin(.11*pos.z+this.time*1.4);
  inverse.copy(q).invert();
  local.copy(v);
  local.y-=turbulence;
  local.applyQuaternion(inverse);
  const speed=local.length(),u=max(.2,-local.z);
  const alpha=atan2(-local.y,u),beta=atan2(local.x,Math.hypot(u,local.y));
  this.alpha=alpha;this.beta=beta;this.speed=speed;
  const dyn=.5*rho*speed*speed,pressure=dyn*area;
  const stall=smoothstep(alpha,.235,.375)+smoothstep(-alpha,.24,.40);
  const attached=clamp(cl0+slope*alpha+this.flap*.61,-1.18,1.58+this.flap*.51);
  const cl=(1-stall)*attached+stall*(.97*sin(2*alpha)+.16*cos(alpha));
  const clearance=pos.y-this.ground(pos.x,pos.z);
  const induced=.069*(.57+.43*smoothstep(clearance,1,8));
  const cd=.046+induced*cl*cl+.083*this.flap**2+stall*1.3*sin(alpha)**2+.48*beta*beta;
  const thrust=223700*.77*this.engine*(rho/airDensity)/Math.sqrt(23**2+u*u);
  lift.set(0,u,local.y).normalize();
  drag.copy(local).normalize();
  force.copy(lift).multiplyScalar(pressure*cl).addScaledVector(drag,-pressure*cd);
  force.x+=pressure*(-.68*beta-.11*this.rudder);
  force.z-=thrust;
  this.gLoad=force.y/(mass*g);
  v.addScaledVector(force.applyQuaternion(q),dt/mass);
  v.y-=g*dt;
  pos.addScaledVector(v,dt);
  // Body axes are right, up, aft. Damping uses dimensionless angular rates.
  const pitch=omega.x,yaw=-omega.y,roll=-omega.z;
  const flow=max(8,speed);
  const tail=pressure+thrust*1.6;
  const pitchCoeff=-.79*(alpha-neutral)-10.2*pitch*chord/(2*flow)
       +.215*(this.elevator+this.trim)+.018*this.flap-.071*stall;
  const yawCoeff=.138*beta-.25*yaw*span/(2*flow)+.035*this.rudder-.009*this.aileron;
  const rollCoeff=.066*this.aileron*(1-.68*stall)-.084*beta-.48*roll*span/(2*flow)
       +.115*yaw*span/(2*flow)+.005*stall*sin(this.time*19);
  const mx=tail*chord*pitchCoeff-(inertia.z-inertia.y)*omega.y*omega.z;
  const my=-tail*span*yawCoeff-(inertia.x-inertia.z)*omega.z*omega.x;
  const mz=-pressure*span*rollCoeff-(inertia.y-inertia.x)*omega.x*omega.y;
  omega.x+=mx*dt/inertia.x;omega.y+=my*dt/inertia.y;omega.z+=mz*dt/inertia.z;
  const rate=omega.length();
  if(rate>1e-8)q.multiply(rotation.setFromAxisAngle(axis.copy(omega).normalize(),rate*dt)).normalize();
  this.contacts(dt,keys);
 }
 contacts(dt,keys){
  const {pos,v,q,ground}=this;
  const y=ground(pos.x,pos.z);
  if(pos.y-y>38){this.grounded=false;return}
  if(this.hitsFarm?.(this,this.previousPosition,this.previousRotation)){
   this.crash='Colisão na fazenda';return;
  }
  if(this.hitsTractor?.(this,this.previousPosition,this.previousRotation)){
   this.crash='Colisão com trator';return;
  }
  if(this.hitsTree?.(this,this.previousPosition,this.previousRotation)){
   this.crash='Colisão com araucária';
   return;
  }
  for(const pt of points){
   contact.fromArray(pt).applyQuaternion(q).add(pos);
   if(contact.y<ground(contact.x,contact.z)+.14){this.crash='Impacto com o terreno';return}
  }
  this.grounded=false;
  if(pos.y-y>4)return;
  const up=axis.set(0,1,0).applyQuaternion(q);
  for(const x of [-1.2,1.2,0]){
   contact.set(x,x? -1.71:.37,x? -1.28:4.78).applyQuaternion(q).add(pos);
   const penetration=ground(contact.x,contact.z)-contact.y;
   if(penetration<0)continue;
   const slopeY=(ground(contact.x+v.x*.01,contact.z+v.z*.01)-ground(contact.x,contact.z))*100;
   if(slopeY-v.y>3.6||up.y<.935){this.crash='Pouso brusco';return}
   this.grounded=true;pos.y+=penetration;v.y=max(v.y,slopeY);
  }
  if(this.grounded){
   const resistance=(keys.has('KeyB')?4.2:.85)*dt;
   const braking=max(0,1-resistance/max(.01,Math.hypot(v.x,v.z)));
   v.x*=braking;v.z*=braking;
   this.omega.z*=exp(-11*dt);
   local.copy(v).applyQuaternion(inverse);
   v.addScaledVector(axis.set(1,0,0).applyQuaternion(q),-local.x*(1-exp(-4*dt)));
  }
 }
}

