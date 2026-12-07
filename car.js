import * as T from 'three';
import { clamp, mix, randomGenerator } from './stages.js';

function panel(vertices, material, index = null) {
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices.flat(),3));
  if(index) geo.setIndex(index);
  geo.computeVertexNormals();
  const result=new T.Mesh(geo,material); result.castShadow=true;result.receiveShadow=true;
  return result;
}

function bodyGeometry(sections, material) {
  const points=[], faces=[];
  for(const [z,width,top,bottom] of sections) {
    points.push([-width*.78,bottom,z],[-width,bottom+.16,z],[-width,top-.14,z],[-width*.82,top,z],
      [width*.82,top,z],[width,top-.14,z],[width,bottom+.16,z],[width*.78,bottom,z]);
  }
  for(let section=0;section<sections.length-1;section++) for(let i=0;i<8;i++) {
    const a=section*8+i,b=section*8+(i+1)%8;
    faces.push(a,a+8,b,b,a+8,b+8);
  }
  for(let i=1;i<7;i++) faces.push(0,i,i+1);
  const end=(sections.length-1)*8;
  for(let i=1;i<7;i++) faces.push(end,end+i+1,end+i);
  return panel(points,material,faces);
}

export function makeCar(stage) {
  const car=new T.Group(), chassis=new T.Group();
  car.add(chassis);
  const mat=(color,roughness=.55,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide});
  const paint=new T.MeshPhysicalMaterial({color:'#dde0d5',roughness:.31,metalness:.38,clearcoat:1,clearcoatRoughness:.23,side:T.DoubleSide});
  const glass=new T.MeshPhysicalMaterial({color:'#243742',roughness:.21,metalness:.59,clearcoat:1,side:T.DoubleSide});
  const dark=mat('#171a1c',.62), edge=mat('#2e3332',.48), lime=mat('#c6dc30',.52,.1);
  const rubber=mat('#252627',.97), rim=mat('#909b9d',.35,.69), rimDark=mat('#424747',.44,.68);
  const lamp=new T.MeshStandardMaterial({color:'#ab1827',emissive:'#ae1720',emissiveIntensity:.40,roughness:.29,side:T.DoubleSide});
  const lampWhite=new T.MeshStandardMaterial({color:'#e3eced',emissive:'#eef8ff',emissiveIntensity:.35,roughness:.23,side:T.DoubleSide});
  const plate=mat('#b6bbad',.67);
  function box(x,y,z,w,h,d,material,parent=chassis,angle=0) {
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z);mesh.rotation.z=angle;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);
    return mesh;
  }
  function quad(a,b,c,d,material) { const mesh=panel([a,b,c,d],material,[0,1,2,0,2,3]);chassis.add(mesh);return mesh; }
  chassis.add(bodyGeometry([[-2.18,.84,.82,.38],[-2.02,.96,1.02,.32],[-1.55,1.005,1.05,.30],[-.8,.97,1.04,.30],
    [.72,.97,1.01,.30],[1.38,1.0,.96,.30],[1.86,.93,.83,.34],[2.13,.77,.70,.39]],paint));
  chassis.add(bodyGeometry([[-2.15,.72,.66,.29],[-1.99,.90,.70,.27],[-1.52,.92,.64,.27], [.97,.91,.63,.27],[1.93,.85,.67,.28],[2.16,.74,.61,.32]],dark));
  quad([-.76,1.05,-1.94],[.76,1.05,-1.94],[.62,1.53,-1.40],[-.62,1.53,-1.40],glass);
  quad([-.74,1.03,1.04],[-.65,1.54,.39],[.65,1.54,.39],[.74,1.03,1.04],glass);
  quad([-.645,1.54,-1.42],[.645,1.54,-1.42],[.675,1.55,.42],[-.675,1.55,.42],paint);
  for(const side of [-1,1]) {
    const x=(v)=>side*v;
    quad([x(.81),1.03,-1.99],[x(.79),1.03,1.06],[x(.672),1.54,.42],[x(.64),1.54,-1.42],paint);
    quad([x(.795),1.12,-1.73],[x(.755),1.12,-.48],[x(.681),1.49,-.48],[x(.656),1.49,-1.38],glass);
    quad([x(.765),1.12,-.39],[x(.781),1.12,.90],[x(.677),1.49,.39],[x(.677),1.49,-.39],glass);
    quad([x(.979),.51,-.27],[x(.979),.51,.49],[x(.983),1.008,-.07],[x(.983),1.008,-.67],lime);
    quad([x(.97),.39,-1.62],[x(.975),.38,.77],[x(.98),.51,.68],[x(.986),.51,-1.64],edge);
    box(x(1.00),1.10,.74,.30,.13,.24,dark);
    box(x(1.04),1.105,.651,.21,.078,.024,rimDark);
    box(x(.45),1.58,-1.79,.11,.38,.13,dark).rotation.x=-.18;
    const taillight=box(x(.652),.902,-2.112,.362,.131,.045,lamp,chassis,-side*.15);
    taillight.rotation.y=-side*.13;
    box(x(.64),.868,-2.138,.226,.027,.018,lampWhite);
    box(x(.64),.526,-2.182,.13,.055,.028,lamp);
    box(x(.654),.725,2.046,.34,.146,.057,lampWhite,chassis,side*.12);
    box(x(.98),.37,-1.70,.18,.27,.085,rubber);
    const exhaust=new T.Mesh(new T.CylinderGeometry(.072,.067,.22,12),rimDark);
    exhaust.rotation.x=Math.PI/2;exhaust.position.set(x(.55),.382,-2.14);chassis.add(exhaust);
  }
  box(0,1.76,-1.85,1.86,.095,.36,dark);
  box(-.93,1.76,-1.84,.053,.16,.41,dark);
  box(.93,1.76,-1.84,.053,.16,.41,dark);
  box(0,1.78,-2.03,1.80,.035,.045,lime);
  box(0,1.59,.18,.36,.105,.31,dark);
  box(0,.61,-2.205,.77,.17,.053,edge);
  box(0,.687,-2.237,.43,.104,.023,plate);
  box(0,.548,-2.236,1.02,.043,.027,lime);
  box(0,.53,2.18,1.22,.15,.065,dark);
  box(0,.65,2.16,.63,.089,.028,edge);
  const decal=document.createElement('canvas');decal.width=256;decal.height=52;
  const ctx=decal.getContext('2d');ctx.fillStyle='#22292b';ctx.fillRect(0,0,256,52);
  ctx.fillStyle='#d6e757';ctx.textAlign='center';ctx.font='italic 900 32px sans-serif';ctx.fillText('WILDLINE',128,36);
  const map=new T.CanvasTexture(decal);map.colorSpace=T.SRGBColorSpace;
  const label=new T.Mesh(new T.PlaneGeometry(.56,.115),new T.MeshStandardMaterial({map,roughness:.78}));
  label.rotation.y=Math.PI;label.position.set(0,.954,-2.104);chassis.add(label);

  const wheels=[];
  function cylinder(parent,radius,width,material,x) {
    const mesh=new T.Mesh(new T.CylinderGeometry(radius,radius,width,22,1),material);
    mesh.rotation.z=Math.PI/2;mesh.position.x=x;mesh.castShadow=true;parent.add(mesh);
  }
  for(const side of [-1,1]) for(const z of [-1.27,1.26]) {
    const pod=new T.Group(),tire=new T.Group();
    pod.position.set(side*.91,.414,z);car.add(pod);pod.add(tire);
    cylinder(tire,.408,.245,rubber,0);
    cylinder(tire,.288,.025,rimDark,side*.129);
    cylinder(tire,.246,.028,rim,side*.139);
    cylinder(tire,.206,.021,dark,side*.157);
    cylinder(tire,.081,.038,rimDark,side*.162);
    for(let i=0;i<9;i++) {
      const s=i*Math.PI*2/9;
      const spoke=box(side*.168,.143*Math.cos(s),.143*Math.sin(s),.028,.153,.033,rim,tire);
      spoke.rotation.x=s;
    }
    for(let i=0;i<24;i++) {
      const s=i*Math.PI*2/24;
      const tread=box(0,.403*Math.cos(s),.403*Math.sin(s),.248,.012,.043,dark,tire);
      tread.rotation.x=s;
    }
    wheels.push({pod,tire,side,z});
  }
  const shadowMap=document.createElement('canvas');shadowMap.width=shadowMap.height=64;
  const shadowBrush=shadowMap.getContext('2d');
  const gradient=shadowBrush.createRadialGradient(32,32,4,32,32,32);
  gradient.addColorStop(0,'rgba(10,10,9,.78)');gradient.addColorStop(.55,'rgba(10,10,8,.53)');gradient.addColorStop(1,'rgba(10,10,8,0)');
  shadowBrush.fillStyle=gradient;shadowBrush.fillRect(0,0,64,64);
  const shadow=new T.Mesh(new T.PlaneGeometry(3.6,5.7),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowMap),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  shadow.rotation.x=-Math.PI/2;car.add(shadow);shadow.position.y=.073;
  const sample = (drive,localX,localZ) => stage.height(drive.x + Math.cos(drive.yaw)*localX + Math.sin(drive.yaw)*localZ,drive.z - Math.sin(drive.yaw)*localX + Math.cos(drive.yaw)*localZ);
  return {object:car, update(drive,dt,hood) {
    car.position.set(drive.x,drive.y,drive.z);car.rotation.y=drive.yaw;
    const front=sample(drive,0,1.33), rear=sample(drive,0,-1.33);
    const pitch=-Math.atan2(front-rear,2.66)+(drive.braking?.035:0);
    const roll=clamp((sample(drive,1,0)-sample(drive,-1,0))*.44-drive.steer*drive.kmh*.00063,-.34,.34);
    chassis.rotation.x=mix(chassis.rotation.x,pitch,Math.min(1,dt*11));
    chassis.rotation.z=mix(chassis.rotation.z,roll,Math.min(1,dt*10));
    shadow.rotation.set(-Math.PI/2+chassis.rotation.x,0,chassis.rotation.z);
    chassis.position.y=(front+rear)*.5-drive.y;
    lamp.emissiveIntensity=drive.braking?2:.43;
    for(const {pod,tire,side,z} of wheels) {
      pod.position.y=sample(drive,side*.91,z)-drive.y+.406;
      pod.rotation.y=z>0?drive.steer*.29:0;
      tire.rotation.x=(tire.rotation.x+drive.forward*dt/.408)%(Math.PI*2);
      pod.visible=!hood;
    }
  }};
}

export function dustCloud(stage, detail) {
  const count=detail?148:72;
  const random=randomGenerator(stage.seed+31);
  const parts=Array.from({length:count},()=>({age:0}));
  const positions=new Float32Array(count*3), sizes=new Float32Array(count), fades=new Float32Array(count);
  const geometry=new T.BufferGeometry();
  for(const [name,data,size] of [['position',positions,3],['size',sizes,1],['fade',fades,1]]) geometry.setAttribute(name,new T.BufferAttribute(data,size).setUsage(T.DynamicDrawUsage));
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{tint:{value:new T.Color(stage.dust)},scale:{value:1}},
    vertexShader:`attribute float size,fade;varying float a;uniform float scale;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(size*scale/max(.8,-p.z),1.,145.);a=fade;}`,
    fragmentShader:`varying float a;uniform vec3 tint;
      void main(){float r=length(gl_PointCoord-.5)*2.;float soft=1.-smoothstep(0.,1.,r);gl_FragColor=vec4(tint,a*soft*soft);
      #include <colorspace_fragment>
      }`});
  const object=new T.Points(geometry,mat);object.frustumCulled=false;object.renderOrder=3;
  let head=0,budget=0;
  return {object,update(dt,drive,pixels) {
    mat.uniforms.scale.value=pixels*.86;
    if(drive.kmh>13) budget+=dt*(9+drive.kmh*.28+drive.slip*3.3);
    while(budget>=1) {
      budget--;const sn=Math.sin(drive.yaw),cs=Math.cos(drive.yaw),side=random()<.5?-.78:.78;
      parts[head]={x:drive.x+cs*side-sn*1.46,y:drive.y+.12,z:drive.z-cs*1.46-sn*side,
        age:1+random()*.9,life:0,vx:drive.vx*.13+(random()-.5)*2.5,vz:drive.vz*.13+(random()-.5)*2.5};
      head=(head+1)%count;
    }
    for(const [i,p] of parts.entries()) {
      if(!p.age) {fades[i]=0;continue;}
      p.life+=dt;
      if(p.life>=p.age) {p.age=0;fades[i]=0;continue;}
      p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=dt*.61;
      positions.set([p.x,p.y,p.z],i*3);sizes[i]=.43+p.life*1.60;
      fades[i]=Math.min(1,p.life*10)*Math.pow(1-p.life/p.age,1.7)*.30;
    }
    for(const a of Object.values(geometry.attributes)) a.needsUpdate=true;
  }};
}
