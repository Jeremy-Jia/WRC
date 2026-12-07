import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, ease, mix, randomGenerator } from './stages.js';
import { assetURL } from './assets.js';

async function loadPhoto(file, detail, repeat) {
  const texture = await new T.TextureLoader().loadAsync(assetURL(file));
  texture.colorSpace = T.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = T.MirroredRepeatWrapping;
  texture.anisotropy = detail ? 8 : 2;
  return texture;
}

function groundMesh(stage, road, surface) {
  const offsets = road
    ? [-1,-.94,-.84,-.66,-.49,-.33,-.23,0,.23,.33,.49,.66,.84,.94,1]
    : [-530,-450,-380,-320,-270,-227,-190,-159,-133,-111,-92,-75,-62,-51,-42,-35,-29,-24,-20,-16.5,-13.5,-11,-9,-7.5,-6,-4.5,-3,-1.8,-1,-.45,0,.45,1,1.8,3,4.5,6,7.5,9,11,13.5,16.5,20,24,29,35,42,51,62,75,92,111,133,159,190,227,270,320,380,450,530];
  const vertices = [], colors = [], uvs = [], indices = [];
  const base = new T.Color(road ? '#d9d8cc' : stage.index===0?'#a9b694':'#c5c7c3');
  const alt = new T.Color(stage.index===0?'#9fa68c':'#a3a4a1');
  const tint = new T.Color();
  const gap = road ? 1.85 : 3.7;
  const start = road ? -34 : -190;
  const end = stage.length + (road ? 45 : 540);
  for (let z = start, row = 0; z <= end; z += gap, row++) {
    const cx = stage.center(z), width = stage.width(z);
    for (let c = 0; c < offsets.length; c++) {
      const side = offsets[c];
      const x = cx + (road ? side * (width + .145 * Math.sin(z*.89+side*1.7) + .08 * Math.sin(z*3.42)) : side);
      const y = stage.height(x,z) + (road ? 0.06 : 0);
      vertices.push(x,y,z);
      let value;
      if (road) {
        const track = 1 - ease(.079,.16, Math.abs(Math.abs(side)-.28 + .027*Math.sin(z*.13)));
        const verge = ease(.68,1,Math.abs(side));
        value = 1.02 - track * (stage.index === 2 ? .28 : .24) - verge * .13 + .039*Math.sin(z*.38 + c*.48);
        tint.copy(base).multiplyScalar(value);
        uvs.push(side * width / 2.8, z / 3.1);
      } else {
        value = .46 + .24*Math.sin(z*.117+x*.092) + .22*Math.cos(x*.31-z*.08);
        const rocky = Math.abs(stage.height(x + 3,z)-y) * .36;
        tint.copy(base).lerp(alt, clamp(value + rocky - (stage.index === 2 ? .25 : 0),0,1));
        uvs.push(x / 4.7, z / 4.7);
      }
      colors.push(tint.r,tint.g,tint.b);
      if (row > 0 && c > 0) {
        const a = row * offsets.length + c;
        const b = a - offsets.length;
        indices.push(b-1,a-1,b,b,a-1,a);
      }
    }
  }
  const mesh = new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  mesh.setAttribute('color', new T.Float32BufferAttribute(colors,3));
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  const material = new T.MeshStandardMaterial({map:surface, bumpMap:surface, bumpScale: road ? .048 : .12, roughness: 0.95, vertexColors:true,
    polygonOffset: road, polygonOffsetFactor: road ? -1 : 0, polygonOffsetUnits: road ? -1 : 0});
  const result = new T.Mesh(mesh,material);
  result.receiveShadow = true;
  return result;
}

function makeSky(stage) {
  const sky = new T.Mesh(new T.SphereGeometry(520, 28, 17), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, fog:false,
    uniforms:{ horizon:{value:new T.Color(stage.fog)}, zenith:{value:new T.Color(stage.sky)},
      sun:{value:new T.Vector3(...stage.sun).normalize()}, snow:{value:stage.index === 2 ? 1 : 0}, phase:{value:stage.seed*.1} },
    vertexShader:`varying vec3 ray;
      void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec3 ray;
      uniform vec3 horizon,zenith,sun;
      uniform float snow,phase;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise2(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);}
      float cloud(vec2 p){return noise2(p)*.55+noise2(p*2.13)*.25+noise2(p*4.32)*.13+noise2(p*9.04)*.07;}
      void main(){
        vec3 d=normalize(ray);float h=max(d.y,0.);
        vec3 col=mix(horizon,zenith,smoothstep(0.,.80,pow(h,.61)));
        float glow=clamp(dot(sun,d),0.,1.);
        vec2 uv=d.xz/(.10+h)*1.3+vec2(phase,-phase);
        float vapor=smoothstep(.47-snow*.12,.75,cloud(uv*1.3)) * smoothstep(.015,.25,h);
        col=mix(col,mix(vec3(.41,.48,.54),vec3(.94,.93,.86),smoothstep(.07,.51,h)),vapor*(.70+snow*.28));
        col+=vec3(.37,.22,.09)*pow(glow,9.)+vec3(1.5,1.1,.63)*smoothstep(.9995,.9999,glow);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder = -9;
  return sky;
}

const dummy = new T.Object3D();
function instances(geometry, material, points, pose, cast = true) {
  const mesh = new T.InstancedMesh(geometry, material, points.length);
  for (const [i, p] of points.entries()) {
    dummy.position.set(p.x,p.y,p.z);
    dummy.rotation.set(0,p.rot,0);
    dummy.scale.setScalar(p.size);
    pose(dummy,p,i);
    dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
    mesh.setColorAt(i,p.color);
  }
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}

function pineGeometry(planes) {
  const originals=Array.from({length:planes},(_,i)=>{
    const plane=new T.PlaneGeometry(.73,1);
    plane.rotateY(i*Math.PI/planes);
    plane.translate(0,.49,0);
    const normal=plane.getAttribute('normal');
    for(let j=0;j<normal.count;j++) normal.setXYZ(j,.30,.936,.18);
    return plane;
  });
  const mesh=mergeGeometries(originals);
  originals.forEach(original=>original.dispose());
  return mesh;
}

function shape(vertices, colors) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  if (colors) geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

function scatter(stage, detail, scene, treeTexture, groundTexture) {
  const random = randomGenerator(stage.seed);
  const trees = [], rocks = [], tufts = [];
  const limit = stage.length + 215;
  const foliage = new T.Color(stage.foliage), stone = new T.Color(stage.rock);
  const obstacles = new Map();
  function place(x,z,size,color) {
    return {x,z,y:stage.height(x,z),size,rot:random()*6.28,color:color.clone().multiplyScalar(.53+random()*.68)};
  }
  function addObstacle(point, radius) {
    const key = Math.floor(point.z/20);
    if (!obstacles.has(key)) obstacles.set(key,[]);
    obstacles.get(key).push({ x:point.x, z:point.z, radius });
  }
  for (let i = 0; i < (detail ? 2400 : 1450) * stage.trees; i++) {
    const z = mix(-55,limit,random());
    const side = (random()<.5?-1:1);
    const dx = stage.width(z) + 4.5 + Math.pow(random(),1.75) * 190;
    if (dx < 9 && z < 40) continue;
    const x = stage.center(z) + dx * side;
    if (stage.index === 2 && Math.sin(z*.023+x*.034) > .48) continue;
    const p = place(x,z, 4 + Math.pow(random(),.74)*17,new T.Color('#ffffff'));
    p.near=dx<35;
    trees.push(p);
    if (dx < 34) addObstacle(p, .30 + p.size*.038);
  }
  for (let i = 0; i < (detail ? 1100 : 610); i++) {
    const z = mix(-56,limit,random());
    const side = random()<.5?-1:1;
    const dx = stage.width(z)+.65 + Math.pow(random(),2.2)*164;
    const x = stage.center(z)+side*dx;
    const size = .15+Math.pow(random(),3.6)*(stage.index === 1 ? 5.1 : 3.5);
    if (dx < stage.width(z)+size*.95 || (z<30 && dx<8)) continue;
    const p = place(x,z,size,stone);
    rocks.push(p);
    if (size>1.15 && dx<34) addObstacle(p,size*.68);
  }
  for (let i = 0; i < (detail ? 3000 : 1350); i++) {
    const z = mix(-25,limit,random());
    const dx = stage.width(z)+.23+Math.pow(random(),2.5)*38;
    const x = stage.center(z)+(random()<.5?-1:1)*dx;
    if (stage.index === 2 && random() < .65) continue;
    const p = place(x,z,.22+random()*.56,foliage);
    p.color.lerp(new T.Color(stage.index === 0 ? '#b2a17a' : '#b5a277'),random()*.65);
    tufts.push(p);
  }
  if (trees.length) {
    const leaves = new T.MeshStandardMaterial({map:treeTexture,emissiveMap:treeTexture,emissive:'#ffffff',emissiveIntensity:.37,
      roughness:.98,side:T.DoubleSide,alphaTest:.59,alphaToCoverage:detail,shadowSide:T.DoubleSide});
    for (const near of [true,false]) {
      const geometry=pineGeometry(near&&detail?3:2);
      for(let z=-70;z<limit;z+=145) {
        const cluster=trees.filter(p=>p.near===near && p.z>=z && p.z<z+145);
        if(cluster.length) scene.add(instances(geometry,leaves,cluster,(d,p,i)=>{d.scale.x*=.69+(i%9)*.048;},near&&detail));
      }
    }
  }
  const rock = new T.IcosahedronGeometry(1,2);
  const rockPos = rock.getAttribute('position');
  for (let i=0;i<rockPos.count;i++) {
    const x=rockPos.getX(i),y=rockPos.getY(i),z=rockPos.getZ(i);
    const k=1+.12*Math.sin(x*12+y*7+z*8)+.10*Math.cos(x*3.1+z*4.18);
    rockPos.setXYZ(i,x*k,y*k,z*k);
  }
  const rockMat = new T.MeshStandardMaterial({roughness:1,map:groundTexture,bumpMap:groundTexture,bumpScale:.13});
  for(let z=-70;z<limit;z+=150) {
    const cluster=rocks.filter(p=>p.z>=z && p.z<z+150);
    if(cluster.length) scene.add(instances(rock,rockMat,cluster,(d,p,i)=>{d.scale.set(p.size*(.8+(i%7)*.07),p.size*.63,p.size*.87);d.position.y+=p.size*.17;},detail));
  }
  const shoots=[];
  for(let i=0;i<8;i++) {
    const a=i*2.4, x=Math.cos(a), z=Math.sin(a), h=.38+i*.038;
    shoots.push(x*.044,0,z*.044,-x*.044,0,-z*.044,x*.25,h,z*.25);
  }
  scene.add(instances(shape(shoots),new T.MeshStandardMaterial({roughness:1,side:T.DoubleSide}),tufts,()=>{},false));
  return obstacles;
}

function skyline(stage, scene) {
  const mountains = new T.Group();
  const random = randomGenerator(stage.seed+140);
  const peakColor = new T.Color(stage.index===2?'#a9b7c4':stage.index===1?'#ba8f74':'#778985');
  for(let side=-1; side<=1; side+=2) {
    const points=[], colors=[], data=[];
    for(let z=-420;z<stage.length+1100;z+=33) {
      const x=side*(300+random()*120);
      const amp=stage.index===2?165:stage.index===1?93:74;
      const top=(.20+Math.pow(random(),.68)*.55+.30*Math.sin(z*.012+side)**2)*amp;
      data.push({x,z,top});
    }
    for(let i=1;i<data.length;i++) {
      const a=data[i-1],b=data[i];
      const foot1=[a.x-side*(120+12*(i%4)),-17,a.z-15];
      const foot2=[b.x-side*(148+12*(i%3)),-17,b.z+10];
      points.push(...foot1,a.x,a.top,a.z,b.x,b.top,b.z,...foot1,b.x,b.top,b.z,...foot2);
      for(const h of [0,a.top,b.top,0,b.top,0]) {
        const c=peakColor.clone().multiplyScalar(.66+random()*.34+ease(78,149,h)*.51);
        colors.push(c.r,c.g,c.b);
      }
    }
    mountains.add(new T.Mesh(shape(points,colors),new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:1})));
  }
  scene.add(mountains);
}

function canyonRims(stage, scene, texture, detail, obstacles) {
  const rng=randomGenerator(stage.seed+401);
  const material=new T.MeshStandardMaterial({map:texture,bumpMap:texture,bumpScale:.32,vertexColors:true,roughness:1,side:T.DoubleSide});
  for(const side of [-1,1]) {
    for(let z=19+side*12;z<stage.length+85;z+=mix(18,54,rng())) {
      const x=stage.center(z)+side*(20+rng()*29);
      const base=stage.height(x,z)-2.6;
      const girth=8+rng()*9;
      const height=11+rng()*26;
      const length=11+rng()*18;
      const vertices=[],colors=[],uvs=[],index=[];
      const count=15,levels=13;
      const edges=Array.from({length:count},()=>.77+rng()*.45);
      for(let j=0;j<=levels;j++) {
        const t=j/levels;
        const ledges=1.14-.33*t+.082*Math.cos(t*19+side)+.064*Math.sin(t*48+side);
        const lum=.85+.11*Math.sin(j*2.89)+.11*Math.sin(j*1.37);
        for(let i=0;i<=count;i++) {
          const range=i/count*Math.PI*2;
          const radius=edges[i%count]*ledges;
          const dy=(.72*Math.sin(range*3+side)+.62*Math.cos(range*5))*Math.min(t*4,1);
          const worldZ=z+Math.sin(range)*length*radius;
          const center=stage.center(worldZ);
          const rawX=x+Math.cos(range)*girth*radius;
          vertices.push(center+side*Math.max(8.5,side*(rawX-center)),base+t*height+dy,worldZ);
          colors.push(lum,lum*.88,lum*.79);
          uvs.push(i/count * 5,t*height/4.8);
          if(j>0&&i>0) {
            const a=j*(count+1)+i, b=a-count-1;
            index.push(b-1,a-1,b,b,a-1,a);
          }
        }
      }
      const cap=vertices.length/3;
      vertices.push(x,base+height-.22,z);colors.push(.82,.74,.68);uvs.push(2.5,height/4.8);
      for(let i=0;i<count;i++) index.push(cap,cap-count-1+i,cap-count+i);
      const geometry=shape(vertices,colors);
      geometry.setIndex(index);
      geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
      geometry.computeVertexNormals();
      const mesa=new T.Mesh(geometry,material);mesa.castShadow=detail;mesa.receiveShadow=true;
      scene.add(mesa);
      for(let offset=-length*.55;offset<=length*.55;offset+=6) {
        const collisionZ=z+offset;
        const collisionRadius=Math.min(girth*.68,Math.abs(x-stage.center(collisionZ))-stage.width(collisionZ)-2);
        if(collisionRadius<2) continue;
        const key=Math.floor(collisionZ/20);
        if(!obstacles.has(key)) obstacles.set(key,[]);
        obstacles.get(key).push({x,z:collisionZ,radius:collisionRadius});
      }
    }
  }
}

function courseMarkers(stage, scene) {
  const banners=[];
  const dark = new T.MeshStandardMaterial({color:'#262e27',roughness:.84});
  const white = new T.MeshStandardMaterial({color:'#e8e8db',roughness:.65});
  const yellow = new T.MeshStandardMaterial({color:'#daec52',roughness:.83});
  const red = new T.MeshStandardMaterial({color:'#d54c31',roughness:.8});
  const paint = (w,h,d,material,parent,x,y,z) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z); parent.add(mesh);
    return mesh;
  };
  function banner(label, z, finish) {
    const group=new T.Group();
    const span=stage.width(z)+.65;
    for (const sign of [-1,1]) {
      paint(.33,4.9,.36,dark,group,span*sign,2.45,0);
      paint(.35,1.65,.38,finish?white:yellow,group,span*sign,.86,-.03);
      paint(.61,.26,.76,dark,group,span*sign,.13,0);
    }
    const c=document.createElement('canvas'); c.width=1024; c.height=128;
    const ctx=c.getContext('2d');
    ctx.fillStyle='#171d19'; ctx.fillRect(0,0,1024,128);
    ctx.fillStyle=finish?'#eeeadd':'#dbed55'; ctx.fillRect(0,114,1024,14);
    ctx.font='italic 900 71px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,512,57);
    for(let i=0;i<5;i++) for(let j=0;j<3;j++) if((i+j)%2===0) {
      ctx.fillRect(22+i*20,23+j*23,20,23);ctx.fillRect(902+i*20,23+j*23,20,23);
    }
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    const panel=new T.Mesh(new T.PlaneGeometry(span*2+.4,1.04),new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.88,transparent:true}));
    panel.rotation.y=Math.PI;panel.position.set(0,4.68,-.20);group.add(panel);
    group.position.set(stage.center(z),stage.altitude(z),z);
    group.rotation.y=Math.atan(stage.slope(z));scene.add(group);
    banners.push(panel);
  }
  banner('RALLY  /  START',10,false);
  banner('RALLY  /  FINISH',stage.length,true);
  for(const z of stage.gates.slice(0,-1)) {
    const group=new T.Group();
    for(const side of [-1,1]) {
      const x=stage.width(z)+.48;
      paint(.15,1.13,.16,white,group,x*side,.55,0);
      paint(.17,.31,.18,yellow,group,x*side,1.03,-.01);
      paint(.54,.07,.49,dark,group,x*side,.04,0);
    }
    group.position.set(stage.center(z),stage.altitude(z),z);scene.add(group);
  }
  const posts=[];
  for(let z=18;z<stage.length;z+=19.5) for(const side of [-1,1]) {
    const x=stage.center(z)+side*(stage.width(z)+.58);
    posts.push({x,y:stage.height(x,z),z,rot:0,size:1,color:new T.Color('#ffffff')});
  }
  scene.add(instances(new T.BoxGeometry(.14,.57,.13),white,posts,d=>{d.position.y+=.27;},false));
  scene.add(instances(new T.BoxGeometry(.16,.145,.15),red,posts,d=>{d.position.y+=.49;},false));
  return banners;
}

export async function buildWorld(stage, detail) {
  const [roadTexture,groundTexture,treeTexture]=await Promise.all([
    loadPhoto(`ground-${stage.index*2}.jpg`,detail,true),
    loadPhoto(`ground-${stage.index*2+1}.jpg`,detail,true),
    stage.trees ? loadPhoto(`tree-${stage.index===2?1:0}.png`,detail,false) : null
  ]);
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(stage.fog, stage.index===0?.0040:stage.index===1?.0035:.00385);
  const sky = makeSky(stage);
  scene.add(sky);
  scene.add(new T.HemisphereLight('#daeaff',stage.index===1?'#b2886e':'#938c7c',1.58));
  const sun = new T.DirectionalLight(stage.light, 2.45);
  sun.castShadow = detail;
  sun.shadow.bias = -.00013;
  sun.shadow.normalBias = .09;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-30,right:30,top:31,bottom:-31,near:1,far:185});
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun,sun.target);
  scene.add(groundMesh(stage,false,groundTexture),groundMesh(stage,true,roadTexture));
  skyline(stage,scene);
  const obstacles = scatter(stage,detail,scene,treeTexture,groundTexture);
  if(stage.index===1) canyonRims(stage,scene,groundTexture,detail,obstacles);
  const banners=courseMarkers(stage,scene);
  const sunlight = new T.Vector3(...stage.sun).normalize().multiplyScalar(72);
  function follow(camera,x,y,z) {
    sky.position.copy(camera.position);
    for(const banner of banners) {
      const opacity=ease(3.2,7.5,Math.abs(camera.position.z-banner.parent.position.z));
      banner.visible=opacity>.015;
      banner.material.opacity=opacity;
      banner.material.depthWrite=opacity>.98;
    }
    sun.target.position.set(Math.round(x),Math.round(y),Math.round(z+10));
    sun.position.copy(sun.target.position).add(sunlight);
  }
  return { scene, follow, obstacles, dispose() {
    const geometries = new Set(), materials = new Set(), textures = new Set();
    scene.traverse(object=>{
      if(object.isInstancedMesh) object.dispose();
      if(object.geometry) geometries.add(object.geometry);
      if(object.material) for(const m of [object.material].flat()) materials.add(m);
    });
    for(const material of materials) {
      for(const key of ['map','bumpMap','alphaMap','emissiveMap']) if(material[key]) textures.add(material[key]);
      material.dispose();
    }
    for(const texture of textures) texture.dispose();
    for(const geometry of geometries) geometry.dispose();
    sun.shadow.dispose();
  }};
}
