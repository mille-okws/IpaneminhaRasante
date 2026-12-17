import {Matrix4,Vector3,Quaternion} from 'three';
import {MeshBVH} from 'three-mesh-bvh';

// Keep the near tree and the collider in identical coordinates, even while
// the distant sprites rotate toward the camera.
export function treeMatrix(tree){
 if(!tree.matrix){
  tree.matrix=new Matrix4().makeRotationY(tree.a)
    .scale(new Vector3(tree.h,tree.h,tree.h)).setPosition(tree.x,tree.y,tree.z);
  tree.toLocal=tree.matrix.clone().invert();
 }
 return tree.matrix;
}

export function treeContacts(geometry,aircraft,updatePose){
 const trunkAndBranches=new MeshBVH(geometry);
 const bounds=geometry.boundingBox;
 const reach=Math.hypot(Math.max(-bounds.min.x,bounds.max.x),Math.max(-bounds.min.z,bounds.max.z));
 const surfaces=[];
 aircraft.traverse(part=>{
  if(!part.isMesh)return;
  const mesh=part.geometry;
  if(!mesh.boundsTree)mesh.boundsTree=new MeshBVH(mesh);
  surfaces.push(part);
 });
 const transform=new Matrix4(),at=new Vector3(),orientation=new Quaternion();
 const candidates=[];
 return function contact(sim,from,initialRotation,forest=sim.forest){
  const {pos,q}=sim;
  const distance=pos.distanceTo(from)+7*initialRotation.angleTo(q);
  candidates.length=0;
  for(const tree of forest){
   const dx=pos.x-tree.x,dz=pos.z-tree.z;
   const limit=7+distance+reach*tree.h;
   if(dx*dx+dz*dz>limit*limit)continue;
   const altitude=pos.y-tree.y;
   if(altitude>bounds.max.y*tree.h+7+distance||altitude<-7-distance)continue;
   treeMatrix(tree);
   candidates.push(tree);
  }
  if(!candidates.length)return false;
  // Subdivide translation and rotation to catch fast passes by thin branches.
  const steps=Math.max(1,Math.ceil(distance/.095));
  for(let k=1;k<=steps;k++){
   at.lerpVectors(from,pos,k/steps);
   orientation.slerpQuaternions(initialRotation,q,k/steps);
   updatePose(at,orientation);
   aircraft.updateMatrixWorld(true);
   for(const tree of candidates){
    for(const part of surfaces){
     transform.multiplyMatrices(tree.toLocal,part.matrixWorld);
     if(trunkAndBranches.intersectsGeometry(part.geometry,transform)){
      pos.copy(at);
      q.copy(orientation);
      return true;
     }
    }
   }
  }
  return false;
 };
}
