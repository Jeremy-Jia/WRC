import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeStage, clamp, mix } from './stages.js';
import { buildWorld } from './world.js';
import { makeCar, dustCloud } from './car.js';
import { Drive, angleDelta } from './drive.js';
import { EngineSound } from './sound.js';
import { assetURL } from './assets.js';
import { setupTouchLayout } from './controls.js';

const $ = id => document.getElementById(id);
const stages = [0,1,2].map(makeStage);
const audio = new EngineSound();
const keys = new Set();
const fingers = new Map();
const controls = Array.from(document.querySelectorAll('[data-drive]'));
const rev = Array.from({length:16},()=>document.createElement('i'));
$('rev').replaceChildren(...rev);
const map = $('minimap').getContext('2d');
const touch = matchMedia('(pointer:coarse)').matches;
const looks = ['追尾视角','引擎盖视角'];
let settings = { detail: true, audio: true };
let records = {};
let selected = 0, mode = 'menu', subview = '', paused = false, cameraMode = 0, mapRange;
let renderer, camera, environment, world, drive, car, particles, clock = 0, tick = 0, lastHud = -1;
let cameraYaw = 0;
const lookAt = new T.Vector3();
const destination = new T.Vector3();
const flatDistance = z => drive.stage.distanceAt[Math.floor(clamp(z,0,drive.stage.length))];

try { Object.assign(settings,JSON.parse(localStorage.getItem('wildline/settings'))); } catch {}
try { records = JSON.parse(localStorage.getItem('wildline/records')) || {}; } catch {}
const save = (name,value) => { try { localStorage.setItem('wildline/'+name,JSON.stringify(value)); } catch {} };
let savedLayout = {};
try { savedLayout = JSON.parse(localStorage.getItem('wildline/touch-layout')); } catch {}
const touchLayout = setupTouchLayout({
  raceField: $('raceControls'), editor: $('layoutEditor'), editField: $('editControls'),
  backdrop: $('layoutBackdrop'), reserved: $('layoutReserved'), slider: $('layoutSize'), label: $('layoutLabel'),
  value: $('layoutValue'), message: $('layoutMessage'), cancel: $('layoutCancel'), reset: $('layoutReset'),
  save: $('layoutSave'), initial: savedLayout, persist: layout => save('touch-layout', layout),
});

function timeText(value) {
  const n = Math.floor(value * 100);
  return `${String(Math.floor(n/6000)).padStart(2,'0')}:${String(Math.floor(n/100)%60).padStart(2,'0')}.${String(n%100).padStart(2,'0')}`;
}

const cards=stages.map((data,index)=>{
  const button=document.createElement('button');button.className='stage-card';
  button.style.backgroundImage=`url('${assetURL(`stage-${index}.jpg`)}')`;
  const title=document.createElement('b'), description=document.createElement('small');
  title.textContent=data.name;description.textContent=`${data.surface} · ${data.condition}`;
  button.append(title,description);
  button.addEventListener('click',()=>select(index));
  $('stageList').append(button);
  return button;
});

function select(index) {
  selected=index;
  const data=stages[index];
  $('heroImage').style.backgroundImage=`url('${assetURL(`stage-${index}.jpg`)}')`;
  $('stageLocation').textContent=data.locale;
  $('stageName').textContent=data.name;
  $('englishName').textContent=data.english;
  $('length').textContent=`${(data.distance/1000).toFixed(2)} km`;
  $('surface').textContent=data.surface;
  $('best').textContent=records[index] ? timeText(records[index]) : '—';
  cards.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
}
select(0);

function panel(kind,label,title,markup) {
  subview=kind;
  $('panelLabel').textContent=label;
  $('panelTitle').textContent=title;
  $('panelBody').innerHTML=markup;
  $('overlay').hidden=false;
  $('menu').inert=true;
  $('race').inert=true;
  $('panelBody').querySelector('button')?.focus();
}
function closePanel() {
  $('overlay').hidden=true;
  $('menu').inert=false;
  $('race').inert=false;
  subview='';
}

function openTouchLayout(onClose) {
  subview = 'layout';
  $('overlay').hidden = true;
  touchLayout.open(assetURL(`stage-${selected}.jpg`), onClose);
}

function settingsPanel(returnTo='menu') {
  panel('settings','OPTIONS','设置',`
    <div class="row"><span>触控布局</span><button id="editTouch" class="outline">调整按键</button></div>
    <div class="row"><span>画质</span><button id="detailSetting" class="outline"></button></div>
    <div class="row"><span>引擎及路面音效</span><button id="soundSetting" class="outline"></button></div>
    <p>触屏可同时按住方向与油门。长按制动可倒车。${touch?'':'键盘支持方向键、WASD、空格手刹、C 切换视角、R 复位。'}</p>
    <div class="actions"><button id="closeSettings" class="primary">返回</button></div>`);
  const refresh = () => {
    $('detailSetting').textContent = settings.detail?'高画质':'流畅';
    $('soundSetting').textContent = settings.audio?'开启':'关闭';
    $('detailSetting').setAttribute('aria-pressed',settings.detail);
    $('soundSetting').setAttribute('aria-pressed',settings.audio);
  };
  refresh();
  $('editTouch').onclick = () => openTouchLayout(() => {
    settingsPanel(returnTo);
    $('editTouch').focus({ preventScroll: true });
  });
  $('detailSetting').onclick=()=>{
    settings.detail=!settings.detail;save('settings',settings);refresh();
    if(renderer) applyQuality();
  };
  $('soundSetting').onclick=()=>{
    settings.audio=!settings.audio;save('settings',settings);refresh();
    if(settings.audio) audio.start();
  };
  const back=()=>returnTo==='pause'?pausePanel():closePanel();
  $('closeSettings').onclick=back;
  settingsPanel.back=back;
}

function initRenderer() {
  if(renderer) return;
  const instance=new T.WebGLRenderer({antialias:!touch, powerPreference:'high-performance'});
  instance.toneMapping=T.ACESFilmicToneMapping;
  instance.toneMappingExposure=1.07;
  instance.outputColorSpace=T.SRGBColorSpace;
  instance.shadowMap.type=T.PCFSoftShadowMap;
  const envSource=new RoomEnvironment();
  const pmrem=new T.PMREMGenerator(instance);
  environment=pmrem.fromScene(envSource,.03).texture;
  envSource.dispose();pmrem.dispose();
  renderer=instance;
  camera=new T.PerspectiveCamera(57,1,.14,1140);
  $('viewport').replaceChildren(renderer.domElement);
  applyQuality();
}

function applyQuality() {
  renderer.shadowMap.enabled=settings.detail;
  renderer.setPixelRatio(settings.detail?Math.min(devicePixelRatio,touch?1.35:1.5):Math.min(1,devicePixelRatio));
  resize();
}

function resize() {
  if(!renderer) return;
  const width=window.innerWidth,height=window.innerHeight;
  renderer.setSize(width,height);
  camera.aspect=width/height;camera.updateProjectionMatrix();
  if(world&&paused) draw(1/60,true);
}
window.addEventListener('resize',resize);

function clearInput() {
  keys.clear();fingers.clear();
  for(const button of controls) button.classList.remove('active');
}

function start() {
  if(mode==='loading') return;
  mode='loading';
  closePanel();clearInput();
  if(settings.audio) audio.start();
  panel('loading','WILDLINE RALLY','正在载入赛段','');
  setTimeout(async()=>{
    try {
      initRenderer();
      if(world) { world.dispose(); world=null; }
      const stage=stages[selected];
      world=await buildWorld(stage,settings.detail);
      world.scene.environment=environment;
      world.scene.environmentIntensity=.36;
      drive=new Drive(stage,world.obstacles);
      car=makeCar(stage);particles=dustCloud(stage,settings.detail);
      world.scene.add(car.object,particles.object);
      cameraYaw=drive.yaw;
      mapRange=prepareMap(stage);
      lastHud=-1;tick=0;
      $('raceName').textContent=stage.name;
      $('menu').hidden=true;$('race').hidden=false;
      touchLayout.renderRace();
      mode='race';paused=false;closePanel();
      car.update(drive,1/60,cameraMode===1);
      hud();draw(1/60,true);
      audio.mute(!settings.audio);
    } catch(error) {
      console.error(error);
      toMenu();
      panel('error','WILDLINE RALLY','赛段载入失败','<p>需要支持 WebGL 2 的图形环境。安卓端可更新 Android System WebView 后重试。</p><div class="actions"><button id="dismiss" class="primary">返回选关</button></div>');
      $('dismiss').onclick=closePanel;
    }
  },45);
}

function toMenu() {
  if(world) world.dispose();
  world=null;drive=null;car=null;particles=null;
  mode='menu';paused=false;
  clearInput();closePanel();audio.mute(true);
  $('race').hidden=true;$('menu').hidden=false;select(selected);
}

function finish() {
  const best=records[selected];
  const improved=!best||drive.time<best;
  if(improved) {records[selected]=drive.time;save('records',records);}
  mode='finish';paused=true;clearInput();audio.mute(true);
  panel('result',drive.stage.english,improved?'刷新个人最佳':'赛段完成',`
    <div class="result-time">${timeText(drive.time)}</div>
    <p>${drive.stage.name}　·　复位罚时 ${drive.penalty} 秒${improved?'':`　·　最佳 ${timeText(best)}`}</p>
    <div class="actions"><button id="again" class="primary">再跑一次</button><button id="next" class="outline">下一赛段</button><button id="finishMenu" class="outline">赛段选择</button></div>`);
  $('again').onclick=start;
  $('next').onclick=()=>{select((selected+1)%stages.length);start();};
  $('finishMenu').onclick=toMenu;
}

function pausePanel() {
  if(mode!=='race') return;
  paused=true;clearInput();audio.mute(true);
  panel('pause',drive.stage.english,'比赛暂停',`<div class="actions"><button id="resume" class="primary">继续比赛</button><button id="raceLayout" class="outline">触控布局</button><button id="retry" class="outline">重新开始</button><button id="raceSettings" class="outline">设置</button><button id="raceMenu" class="outline">赛段选择</button></div>`);
  $('resume').onclick=resume;
  $('raceLayout').onclick=()=>openTouchLayout(() => {
    pausePanel();
    $('raceLayout').focus({ preventScroll: true });
  });
  $('retry').onclick=start;
  $('raceMenu').onclick=toMenu;
  $('raceSettings').onclick=()=>settingsPanel('pause');
}

function resume() {
  closePanel();paused=false;tick=0;
  if(settings.audio) audio.start();
  audio.mute(!settings.audio);
}

function back() {
  if (subview==='layout') { touchLayout.close(); return true; }
  if (subview==='settings') { settingsPanel.back(); return true; }
  if (subview==='pause') { resume(); return true; }
  if (mode==='race') { pausePanel(); return true; }
  if (mode==='finish') { toMenu(); return true; }
  if (subview==='error') { closePanel(); return true; }
  return mode==='loading';
}
window.rallyBack=back;

function changeCamera() {
  cameraMode=1-cameraMode;
  $('camera').setAttribute('aria-label',`切换视角，当前${looks[cameraMode]}`);
  if(world) draw(1/60,true);
}
function recover() {
  if(mode==='race'&&!paused) {
    drive.reset();cameraYaw=drive.yaw;car.update(drive,1/30,cameraMode===1);hud();draw(1/60,true);
  }
}

const keymap = {ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',Space:'hand'};
window.addEventListener('keydown',event=>{
  if(event.code==='Escape') {event.preventDefault();if(!event.repeat) back();return;}
  if(mode!=='race'||paused) return;
  if(keymap[event.code]) {keys.add(event.code);event.preventDefault();}
  if(event.code==='KeyC'&&!event.repeat) changeCamera();
  if(event.code==='KeyR'&&!event.repeat) recover();
});
window.addEventListener('keyup',event=>keys.delete(event.code));
window.addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='race'&&!paused) pausePanel();});
const driveGroup = action => action === 'left' || action === 'right' ? 'steering' : 'pedals';
const buttonByAction = Object.fromEntries(controls.map(button => [button.dataset.drive, button]));
for(const button of controls) {
  button.addEventListener('pointerdown',event=>{
    if(mode!=='race'||paused||event.button!==0) return;
    event.preventDefault();button.setPointerCapture(event.pointerId);
    const action = button.dataset.drive;
    fingers.set(event.pointerId, { action, group: driveGroup(action) });
  });
  button.addEventListener('pointermove', event => {
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    const target = touchLayout.buttonAt(event.clientX, event.clientY)?.dataset.drive;
    if (target && driveGroup(target) === finger.group) {
      finger.action = target;
      return;
    }
    if (!finger.action) return;
    const rect = buttonByAction[finger.action].getBoundingClientRect();
    const slop = 10;
    if (event.clientX < rect.left - slop || event.clientX > rect.right + slop || event.clientY < rect.top - slop || event.clientY > rect.bottom + slop) {
      finger.action = null;
    }
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(type,event=>fingers.delete(event.pointerId));
}
$('start').onclick=start;$('pause').onclick=pausePanel;$('camera').onclick=changeCamera;$('recover').onclick=recover;$('openSettings').onclick=()=>settingsPanel();

function input() {
  const down = new Set(Array.from(fingers.values(), finger => finger.action));
  for(const key of keys) down.add(keymap[key]);
  for(const button of controls) button.classList.toggle('active',down.has(button.dataset.drive));
  return {gas:down.has('gas'),brake:down.has('brake'),hand:down.has('hand'),steer:Number(down.has('left'))-Number(down.has('right'))};
}

function prepareMap(stage) {
  const z0=-18,z1=stage.length+16;
  const w=$('minimap').width,h=$('minimap').height;
  const xs=Array.from({length:161},(_,i)=>stage.center(stage.length*i/160));
  const left=Math.min(...xs)-12,right=Math.max(...xs)+12;
  const point=(x,z)=>[w-15-(x-left)/(right-left)*(w-30),h-16-(z-z0)/(z1-z0)*(h-32)];
  return point;
}

function drawMap() {
  const w=$('minimap').width,h=$('minimap').height;
  map.clearRect(0,0,w,h);
  map.strokeStyle='#9daf9733';map.lineWidth=1;
  map.beginPath();
  for(let x=20;x<w;x+=24){map.moveTo(x,0);map.lineTo(x,h);}
  for(let y=17;y<h;y+=24){map.moveTo(0,y);map.lineTo(w,y);}
  map.stroke();
  map.beginPath();
  for(let i=0;i<=150;i++) {
    const z=drive.stage.length*i/150;
    const [x,y]=mapRange(drive.stage.center(z),z);
    if(i===0) map.moveTo(x,y);else map.lineTo(x,y);
  }
  map.lineJoin='round';map.lineWidth=9;map.strokeStyle='#101811';map.stroke();
  map.lineWidth=4;map.strokeStyle='#c5cdbd';map.stroke();
  for(const [i,z] of drive.stage.gates.entries()) {
    const [x,y]=mapRange(drive.stage.center(z),z);
    map.fillStyle=i<drive.gate?'#d9f362':'#687e64';
    map.fillRect(x-3,y-3,6,6);
  }
  const [x,y]=mapRange(drive.x,drive.z);
  map.beginPath();map.arc(clamp(x,7,w-7),clamp(y,7,h-7),6,0,Math.PI*2);map.fillStyle='#e8fa5e';map.fill();map.strokeStyle='#1b2216';map.lineWidth=2;map.stroke();
}

function hud() {
  const {kmh, gear, penalty, age, stage} = drive;
  $('speed').textContent=kmh;$('gear').textContent=gear;
  const rpm=clamp(2+((kmh-(Number(gear||1)-1)*23)||kmh)*.32,2,16);
  rev.forEach((segment,i)=>segment.classList.toggle('on',i<rpm));
  $('timer').textContent=timeText(drive.time);
  const percent=Math.round(drive.progress*100);
  $('progress').style.width=`${percent}%`;
  $('progress').parentElement.setAttribute('aria-valuenow',percent);
  const remaining=Math.max(0,stage.distance-flatDistance(drive.z));
  $('splitMeta').textContent=`${(remaining/1000).toFixed(2)} km · ${drive.gate}/${stage.gates.length} 点${penalty ? ` · +${penalty} 秒`:''}`;
  $('countdown').textContent=age<0?Math.ceil(-age):age<.64?'出发':'';
  const hint=stage.pace(drive.z);
  $('paceIcon').textContent=hint.icon;$('paceLabel').textContent=hint.label;$('paceMeters').textContent=hint.meters>0?`${hint.meters} m`:'';
  const alert=drive.missed?'漏过检查点 · 返向驶回或复位':drive.hit?'碰撞':drive.offroad&&kmh>23?'驶出赛道':'';
  $('alert').textContent=alert;$('alert').hidden=!alert;
  drawMap();
}

function draw(dt, snap=false) {
  const stage=drive.stage, hood=cameraMode===1;
  cameraYaw+=angleDelta(drive.yaw,cameraYaw)*(snap ? 1 : 1-Math.exp(-dt*(hood?15:5.3)));
  const sx=Math.sin(cameraYaw),sz=Math.cos(cameraYaw);
  const distance=hood ? -1.26 : 8.8+drive.kmh*.016;
  const dx=drive.x-sx*distance,dz=drive.z-sz*distance;
  const gy=stage.height(dx,dz);
  destination.set(dx,Math.max(gy+(hood?1.16:3.00),drive.y+(hood?1.11:3.58)),dz);
  if(snap||hood) camera.position.copy(destination);else camera.position.lerp(destination,1-Math.exp(-dt*10.5));
  const ahead=hood?18:6.5;
  const lookX=drive.x+sx*ahead,lookZ=drive.z+sz*ahead;
  lookAt.set(lookX,mix(drive.y,stage.height(lookX,lookZ),.32)+(hood?1.35:.31),lookZ);
  camera.lookAt(lookAt);
  const fov=(hood?61:55)+drive.kmh*.037;
  if(Math.abs(camera.fov-fov)>.2) {camera.fov=fov; camera.updateProjectionMatrix();}
  car.update(drive,dt,hood);
  particles.update(dt,drive,renderer.domElement.height);
  world.follow(camera,drive.x,drive.y,drive.z);
  renderer.render(world.scene,camera);
}

function frame(now) {
  requestAnimationFrame(frame);
  if(mode!=='race'||paused) {clock=now;return;}
  const dt=clock?clamp((now-clock)/1000,0,.20):1/60;
  clock=now;tick+=dt;
  const control=input();
  while(tick>=1/90) {drive.step(1/90,control);tick-=1/90;}
  if(now-lastHud>33 || drive.complete) {lastHud=now;hud();}
  audio.update(drive,control.gas);
  draw(dt);
  if(drive.complete) finish();
}
requestAnimationFrame(frame);
