import * as T from 'three'
import {VEHICLES} from './vehicles'
import {isWater} from './cityData'
import type {Car} from './simStreet'
import type {Effects} from './simFx'
import type {Physics} from './simPhysics'
const {sin,cos,max,min,abs,hypot,exp,sign}=Math
const damp=T.MathUtils.damp
const clamp=T.MathUtils.clamp
const last=new T.Vector3()
export class Drive {
  steer=0
  private roll=0
  private pitch=0
  private vertical=0
  private spring=0
  private ride=0
  private steerRate=0
  private bump=0
  private phase=0
  private slipping=false
  private brake=false
  hardHit=0
  drift=false
  sinking=false
  constructor(private physics:Physics,private effects:Effects){}
  reset(speed:number,yaw:number){
    this.steer=this.roll=this.pitch=this.vertical=this.steerRate=this.bump=this.ride=this.spring=this.hardHit=0
    this.slipping=this.drift=this.sinking=this.brake=false
    this.physics.vel.set(-sin(yaw)*speed,0,-cos(yaw)*speed)
  }

  /** Rear slip is damped in the tyre frame, so leaving a drift retains momentum. */
  tick(c:Car,p:T.Vector3,dt:number,x:number,y:number,hand:boolean,ascend:number,wet:number){
    this.phase+=dt
    this.bump=max(0,this.bump-dt)
    this.hardHit=0
    const v=VEHICLES[c.id]
    const bike=v.kind==='bike',boat=v.kind==='boat',air=v.kind==='heli'
    const sport=v.kind==='sport'||bike
    const velocity=this.physics.vel
    const oldSpeed=hypot(velocity.x,velocity.z)
    const reversing=c.speed*y< -1.2
    const brake=hand||reversing
    const drift=hand&&!air&&!boat&&oldSpeed>6
    const traction=(1-wet*.27)*(1-.3*c.damage)
    const vmax=v.speed/3.6*(1-.61*c.damage)*(1+(c.boost-1)*.19)
    this.steer=damp(this.steer,-x,12,dt)
    const moveSign=c.speed<-.15?-1:1
    const turn=air?1.14:boat?1.28:clamp(2.08-oldSpeed*.026,.75,2.1)
    const steerFlow=air?1:min(1,oldSpeed*.23)*moveSign
    const yawRate=turn*this.steer*steerFlow*(drift?1.44:1)*(bike?1.16:1)
    this.steerRate=damp(this.steerRate,yawRate,air?4.1:6.9,dt)
    c.yaw+=this.steerRate*dt

    const sx=sin(c.yaw),cz=cos(c.yaw)
    let longitudinal=-velocity.x*sx-velocity.z*cz
    let lateral=velocity.x*cz-velocity.z*sx
    const motor=air?13:boat?9:bike?16:sport?13:v.kind==='truck'?6.6:9.5
    const thrust=motor*c.boost*max(.2,1-oldSpeed/(vmax*1.7))*traction
    const drag=(air?1:boat?.65:.56)+oldSpeed*.018+oldSpeed*oldSpeed*.00079
    const decel=(brake?(hand?14:19)*traction:0)+drag
    if(!reversing&&!hand)longitudinal+=y*thrust*dt
    longitudinal=sign(longitudinal)*max(0,abs(longitudinal)-decel*dt)
    longitudinal=clamp(longitudinal,air?-19:boat?-8:-13,vmax)
    lateral*=exp(-dt*(air?2.7:boat?2.3:drift?1.3:9.4)*traction)
    if(drift)lateral+=this.steer*longitudinal*dt*.67
    velocity.x=-sx*longitudinal+cz*lateral
    velocity.z=-cz*longitudinal-sx*lateral
    if(air){
      this.vertical=damp(this.vertical,ascend*13,4.5,dt)
      velocity.y=this.vertical
      if(p.y<=.02&&velocity.y<0)velocity.y=0
      if(p.y>=143&&velocity.y>0)velocity.y=0
    }
    this.slipping=drift||abs(lateral)>6
    this.drift=this.slipping&&!air&&!boat
    this.brake=brake||y<-.01
    last.copy(p)
    this.physics.step(p,dt,c.yaw,air)
    let speed=-velocity.x*sx-velocity.z*cz
    const water=isWater(p.x,p.z)
    this.sinking=water&&!boat&&!air
    if(boat&&!water){
      p.copy(last)
      this.physics.reset(p,v)
      speed=-sign(longitudinal)*1.8
      this.physics.vel.set(-sx*speed,0,-cz*speed)
    }
    const loss=oldSpeed-hypot(velocity.x,velocity.z)
    if(loss>4.8&&this.bump===0){
      this.bump=.42
      this.hardHit=loss
      c.damage=clamp(c.damage+loss*.009,0,.97)
      this.spring=-1.5
      this.effects.burst(new T.Vector3(p.x-sx*c.length*.42,p.y+.68,p.z-cz*c.length*.42),16)
    }
    c.speed=speed
    c.pos.copy(p)

    // Damped chassis movement for acceleration, cornering and compression.
    const bank=clamp(this.steerRate*oldSpeed*.035,-1,1)
    this.roll=damp(this.roll,bank*(bike?.53:air?.25:boat?.16:-.063),7,dt)
    const accel=clamp((abs(speed)-oldSpeed)/dt,-16,16)
    this.pitch=damp(this.pitch,air?-.13*y:boat?.083*y:accel*.0035,6.4,dt)
    const texture=sin(p.x*1.6+p.z*2.71)*min(.022,oldSpeed*.00052)
    const dh=(texture-this.ride)*142-19*this.spring
    this.spring+=dh*dt
    this.ride=clamp(this.ride+this.spring*dt,-.08,.09)
    this.effects.skid(p,c.yaw,c.width,c.length,this.drift&&p.y<.21)
  }

  display(c:Car,dt:number,lights:boolean,signal:number,interior:boolean){
    const p=c.pos
    const kind=VEHICLES[c.id].kind
    const root=c.rig.root
    root.position.copy(p)
    root.position.y+=.012+this.ride
    if(kind==='boat')root.position.y+=-.32+sin(this.phase*2.63)*.079
    root.rotation.set(this.pitch,c.yaw,this.roll,'YXZ')
    c.door=max(0,c.door-1.8*dt)
    c.rig.update(dt,{speed:c.speed,steer:this.steer,door:c.door,signal,lights,brake:this.brake,siren:kind==='police'&&lights,damage:c.damage,interior})
    if(kind==='heli'){
      // The fuselage encloses the cockpit. Keep its frame and instrumentation in first person.
      const shell=root.getObjectByName('body_paint')
      if(shell)shell.visible=!interior
    }
    if(c.id<28)this.effects.shadow(p,c.width*1.7,c.length*1.38,c.yaw)
    if(lights&&kind!=='heli'){
      const light=this.effects.light
      const range=c.length*.51
      light.position.set(p.x-sin(c.yaw)*range,p.y+.83,p.z-cos(c.yaw)*range)
      light.target.position.set(p.x-sin(c.yaw)*20,p.y-.4,p.z-cos(c.yaw)*20)
      light.intensity=145
    }
  }
}
