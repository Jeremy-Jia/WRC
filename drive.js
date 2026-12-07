import { clamp, mix } from './stages.js';

export const angleDelta = (a,b) => Math.atan2(Math.sin(a-b),Math.cos(a-b));

export class Drive {
  constructor(stage, obstacles) {
    this.stage = stage;
    this.obstacles = obstacles;
    this.age = -3;
    this.penalty = 0;
    this.gate = 0;
    this.progress = 0;
    this.complete = false;
    this.reset(false);
  }

  reset(penalty = true) {
    if (penalty && this.age >= 0) this.penalty += 3;
    this.z = this.gate ? this.stage.gates[this.gate - 1] + 1.8 : 0;
    this.x = this.stage.center(this.z);
    this.y = this.stage.height(this.x,this.z);
    this.yaw = Math.atan(this.stage.slope(this.z));
    this.vx = this.vz = this.forward = this.side = this.steer = this.slip = 0;
    this.armed = false;
    this.braking = false;
    this.offroad = this.missed = this.hit = false;
  }

  step(dt, control) {
    if (this.complete) return;
    this.age += dt;
    if (this.age < 0) return;
    this.armed ||= control.gas || control.brake;
    if (!this.armed) return;
    const { x, z, stage } = this;
    this.offroad = Math.abs(x - stage.center(z)) > stage.width(z) * .99;
    const grip = stage.grip * (this.offroad ? .65 : 1);
    let sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    let forward = this.vx*sn + this.vz*cs;
    let side = this.vx*cs - this.vz*sn;
    const speed = Math.abs(forward);
    this.steer = mix(this.steer, control.steer, 1 - Math.exp(-dt*9));
    const maxAngle = .49 / (1 + speed * .057);
    const steerAuthority = mix(0.68,1,grip);
    const turn = Math.tan(this.steer * maxAngle) * forward / 2.55 * steerAuthority;
    this.yaw += (turn * (control.hand ? 1.44 : 1) - clamp(side,-8,8)*(control.hand ? .024 : .011))*dt;
    sn = Math.sin(this.yaw); cs = Math.cos(this.yaw);
    forward = this.vx*sn+this.vz*cs;
    side = this.vx*cs-this.vz*sn;
    const braking = control.brake && forward > .50;
    const reverse = control.brake && !braking && !control.gas;
    const drive = control.gas ? (forward < -0.6 ? 12 : 9.0 / (1 + Math.max(0,forward-6)*.038)) : reverse ? -4.1 : 0;
    const rolling = .35 + (this.offroad ? 1.32 : .13) + .00135*speed*speed;
    const grade = stage.height(x+sn,z+cs)-stage.height(x-sn,z-cs);
    forward += (drive*stage.drag-grade*2.7)*dt;
    const brakingForce = braking ? 13.8*grip : 0;
    const loss = (rolling + brakingForce + (control.hand ? 5.7*grip : 0))*dt;
    forward -= Math.sign(forward)*Math.min(Math.abs(forward),loss);
    forward = clamp(forward,-8.8,this.offroad ? 32:53);
    side *= Math.exp(-dt*(control.hand ? 1.17 : 4.5)*grip);
    this.vx=sn*forward+cs*side; this.vz=cs*forward-sn*side;
    this.forward=forward; this.side=side; this.slip=Math.abs(side);
    this.braking=braking||control.hand;
    this.x+=this.vx*dt; this.z+=this.vz*dt;
    this.hit=false;
    const bin=Math.floor(this.z/20);
    for(let i=bin-1;i<=bin+1;i++) for(const obstacle of this.obstacles.get(i)||[]) {
      const dx=this.x-obstacle.x,dz=this.z-obstacle.z;
      const distance=Math.hypot(dx,dz), reach=obstacle.radius+.85;
      if(distance>=reach) continue;
      const nx=distance>.01?dx/distance:1,nz=distance>.01?dz/distance:0;
      this.x=obstacle.x+nx*(reach+.03);this.z=obstacle.z+nz*(reach+.03);
      const impact=this.vx*nx+this.vz*nz;
      if(impact<0) {this.vx-=1.25*impact*nx; this.vz-=1.25*impact*nz; this.hit=Math.abs(impact)>3;}
    }
    if(Math.abs(this.x-stage.center(this.z))>45 || this.z<-31 || this.z>stage.length+30) {
      this.reset(); return;
    }
    this.y=stage.height(this.x,this.z);
    const target=stage.gates[this.gate];
    if(z<target && this.z>=target) {
      if(Math.abs(this.x-stage.center(target))<=stage.width(target)+1.55) {
        this.gate++;
        this.missed=false;
        if(this.gate===stage.gates.length) this.complete=true;
      } else this.missed=true;
    }
    this.progress = clamp(this.z / stage.length, 0, 1);
  }

  get time() { return Math.max(0,this.age)+this.penalty; }
  get kmh() { return Math.round(Math.hypot(this.vx,this.vz)*3.6); }
  get gear() { return this.forward < -.6 ? 'R' : this.kmh < 10 ? '1' : Math.min(6, 1+Math.floor(this.kmh/28)); }
}
