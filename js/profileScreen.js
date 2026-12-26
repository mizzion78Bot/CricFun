import * as THREE from '../vendor/three.module.min.js';
import {Batter} from './batter.js';import {batPose} from './batPose.js';import {poseFigure} from './figure.js';
export function profilePreview(canvas,parts) {
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,0.1,30);
 const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
 scene.add(new THREE.HemisphereLight('#fff7df','#31503d',2));const light=new THREE.DirectionalLight('#ffffff',2);light.position.set(-3,5,-3);scene.add(light);
 const copy=parts.batterGroup.clone(true),originalNodes=[],copyNodes=[];parts.batterGroup.traverse(o=>originalNodes.push(o));copy.traverse(o=>copyNodes.push(o));
 const mapping=new Map(originalNodes.map((o,i)=>[o,copyNodes[i]]));
 const remap=value=>value?.isObject3D?mapping.get(value):typeof value==='object'&&value!==null?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,remap(v)])):value;
 const cloned=remap(parts);scene.add(copy);
 const base=new THREE.Mesh(new THREE.CircleGeometry(0.95,40),new THREE.MeshStandardMaterial({color:'#315c45',roughness:1}));base.rotation.x=-Math.PI/2;base.position.y=0.005;scene.add(base);
 camera.position.set(2,1.55,-3.3);camera.lookAt(0,0.95,-0.15);
 return {draw(profile){const rect=canvas.getBoundingClientRect();renderer.setSize(rect.width||260,rect.height||180,false);camera.aspect=(rect.width||260)/(rect.height||180);camera.updateProjectionMatrix();const b=new Batter(profile.hand);b.t=0.3;poseFigure(cloned,batPose(b,{x:0,y:0.65,z:-1}),{headgear:profile.headgear});renderer.render(scene,camera);},dispose(){renderer.dispose();}};
}
