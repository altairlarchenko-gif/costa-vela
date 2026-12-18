import * as T from 'three'
import {makeActor,armament} from './actors'
import {VEHICLES,prefetchVehicle} from './vehicles'
import {isWater} from './cityData'
import {net} from './net'
import type {Input} from './input'
import {Physics} from './simPhysics'
import type {Obstacle} from './simPhysics'
import {Street,Car,steerTo} from './simStreet'
import type {Walker} from './simStreet'
import {Effects} from './simFx'
import {Peers} from './simPeers'
import {Drive} from './simDrive'

const {sin,cos,abs,min,max,round,hypot,atan2,PI}=Math
const V=T.Vector3
const clamp=T.MathUtils.clamp,damp=T.MathUtils.damp
const forward=new V(),right=new V(),wish=new V(),pivot=new V(),from=new V(),dir=new V(),impact=new V(),point=new V(),muzzle=new V()
const ray=new T.Ray(),box=new T.Box3()
const angle=(a:number)=>atan2(sin(a),cos(a))
const period=[0,.27,.09,.14,.8]
const power=[0,26,13,23,70]
const range=[0,85,95,175,30]
const duration=[0,1.15,1.42,1.62,1.79]
const shots=['','pistol','smg','rifle','shotgun']
const lengths=[0,.173,.345,.65,.79]
const grid=(n:number)=>round(n/120)*120
const chaseDistance=(car:Car)=>car.length*.55+4.65+max(0,car.height-1.8)*1.4+(car.id>=30?4:0)
const chaseHeight=(car:Car)=>min(car.height+.45,2.8)

export class Sim {
  pos=new V(123,0,62)
  yaw=0
  health=100
  armor=35
  wanted=0
  weapon=0
  readonly clip=[0,12,30,30,8]
  ammo=this.clip.slice()
  reserve=[0,72,180,150,40]
  money=2500
  outfit=0
  driving=false
  carId=-1
  nearCar=-1
  speed=0
  dead=0
  kills=0
  radio=0
  reloading=0
  first=false
  crouch=false
  swim=false
  cover=false
  aiming=false
  lights=false
  signal=0
  flash=0
  hit=0
  damage=0
  drifting=false

  private actor:ReturnType<typeof makeActor>
  private world=new Physics()
  private effects:Effects
  private street:Street
  private drive:Drive
  private peers:Peers
  private car:Car|null=null
  private pitch=-.109
  private facing=0
  private cold=0
  private crimeTime=0
  private fireDelay=0
  private fired=0
  private recoil=0
  private shake=0
  private land=0
  private lastLook=0
  private vault=0
  private vaultDir=new V()
  private coverBox:Obstacle|null=null
  private coverX=false
  private invincible=0
  private bob=0
  private follow=4.3
  private shoulder=.73
  private camHeight=1.41
  private mouseAim=0
  private viewGun:T.Mesh|null=null
  private viewId=0
  private spawns=0
  private online=false
  private loaded=false
  private lightsTouched=false
  private prefetched=-1

  constructor(private scene:T.Scene,private camera:T.PerspectiveCamera,private notify:(text:string)=>void,private sound:(name:string)=>void){
    this.actor=makeActor('hero')
    this.scene.add(this.actor.root)
    this.effects=new Effects(scene)
    this.street=new Street(scene,this.world,this.effects)
    this.drive=new Drive(this.world,this.effects)
    this.peers=new Peers(scene,this.world,this.effects)
  }
  get cops(){return this.street.police}
  get carColor(){return this.car?.color??0}
  get carBoost(){return this.car?.boost??1}
  get onGround(){return !this.swim&&this.pos.y<.075&&this.world.vel.y<.3}
  async init(){
    await Promise.all([this.world.init(),this.actor.ready,prefetchVehicle(0)])
    this.loaded=true
    this.reset()
  }
  dispose(){
    this.peers.dispose()
    this.actor.dispose()
    this.street.clear()
    this.effects.dispose()
    this.world.dispose()
    this.viewGun?.removeFromParent()
  }

  reset(){
    this.money=2500
    this.armor=35
    this.weapon=this.kills=this.outfit=this.radio=0
    this.ammo=this.clip.slice()
    this.reserve=[0,72,180,150,40]
    this.first=false
    this.peers.clear()
    this.restart()
    this.invincible=0
  }

  private restart(){
    this.street.clear()
    const start=net.active?net.start:{x:123,y:0,z:62}
    this.pos.set(start.x,start.y,start.z)
    this.online=net.active
    this.spawns=net.spawn
    this.health=net.active?net.myHp:100
    this.invincible=1.7
    this.dead=this.wanted=this.fireDelay=this.reloading=this.speed=this.yaw=this.facing=0
    this.flash=this.damage=this.signal=this.recoil=this.fired=this.shake=this.vault=this.hit=0
    this.car=null
    this.driving=this.aiming=this.cover=this.crouch=this.swim=this.lights=this.lightsTouched=this.drifting=false
    this.carId=-1
    this.pitch=-.109
    this.follow=4.3
    this.shoulder=.73
    this.camHeight=1.41
    if(this.loaded){
      this.world.syncTraffic([])
      this.world.reset(this.pos)
      this.street.begin(this.pos)
      this.findCar()
      this.placeActor(.016,false)
      this.view(.016)
    }
  }
  private findCar(){
    const car=this.driving?null:this.street.near(this.pos)
    this.nearCar=car?.id??-1
    if(car&&car.id!==this.prefetched){
      this.prefetched=car.id
      void prefetchVehicle(car.id)
    }
    return car
  }

  teleport(x:number,z:number){
    if(this.dead||!Number.isFinite(x+z))return false
    x=clamp(x,-2384,2384);z=clamp(z,-2384,2384)
    if(!net.teleport({x,z})){
      this.notify('В этом режиме быстрое перемещение недоступно')
      return false
    }
    this.world.syncTraffic([])
    this.pos.set(x,0,z)
    this.world.sync(this.pos)
    if(this.car){
      const ground=VEHICLES[this.car.id].kind
      const canStay=this.world.free(x,z,this.car.width*.6)&&
        (ground==='heli'||isWater(x,z)===(ground==='boat'))
      if(!canStay)this.unseat()
      else{
        if(ground!=='boat'&&ground!=='heli'){
          const vert=abs(grid(x)-x)<abs(grid(z)-z)
          if(vert)this.pos.x=grid(x)+3.15
          else this.pos.z=grid(z)+3.15
          this.yaw=this.car.yaw=vert?0:-PI/2
        }
        this.car.pos.copy(this.pos)
        this.car.speed=0
      }
    }
    this.speed=this.vault=0
    this.cover=false
    this.world.reset(this.pos,this.car?VEHICLES[this.car.id]:undefined)
    this.drive.reset(0,this.yaw)
    this.findCar()
    return true
  }

  /** Deliver to the closest lane. Boats are launched off the coast. */
  spawnCar(id:number,color?:number){
    const v=VEHICLES[id]
    if(!v||this.dead)return false
    let x=this.pos.x,z=this.pos.z,yaw=0
    const water=isWater(x,z)
    if(v.kind==='boat'){
      if(!water){x=201;z=50}
    }else if(v.kind!=='heli'||!water){
      if(water){x=120;z=58}
      const gx=min(x>480?600:120,grid(x)),gz=grid(z)
      const vert=abs(x-gx)<abs(z-gz)||x>118&&x<460&&abs(z+480)>12
      if(vert)x=gx+3.3
      else {z=gz+3.3;yaw=-PI/2}
    }
    if(!net.teleport({x,z})){
      this.notify('Подойдите ближе к дороге, чтобы вызвать транспорт')
      return false
    }
    const prior=this.car
    this.unseat()
    for(const c of [...this.street.cars]){
      if(c===prior||hypot(c.pos.x-x,c.pos.z-z)<v.length*.48+c.length*.5)this.street.remove(c)
    }
    const car=this.street.add(id,x,z,yaw,'owned',color)
    this.enter(car)
    return true
  }
  tune(color:number,boost:number){
    const car=this.car??this.street.near(this.pos)??this.street.cars.find(c=>c.mode==='owned')
    if(!car)return false
    car.color=color
    car.boost=clamp(boost,1,2)
    car.damage=this.damage=0
    car.rig.paint(color)
    return true
  }
  private enter(c:Car){
    if(c.mode==='flow'||c.mode==='block'||c.mode==='chase')this.heat(c.id>=26?2:1)
    this.world.syncTraffic([])
    c.upgrade()
    c.mode='owned'
    c.door=1
    this.car=c
    this.carId=c.id
    this.nearCar=-1
    this.pos.copy(c.pos)
    this.yaw=this.facing=c.yaw
    this.pitch=this.first?-.055:-.182
    this.speed=c.speed
    this.damage=c.damage
    this.follow=chaseDistance(c)
    this.shoulder=0
    this.camHeight=chaseHeight(c)
    this.lightsTouched=false
    this.driving=true
    this.swim=this.cover=this.crouch=this.aiming=false
    this.vault=this.lastLook=this.signal=this.reloading=0
    this.world.reset(this.pos,VEHICLES[c.id])
    this.drive.reset(this.speed,c.yaw)
    this.sound('enter')
  }

  private unseat(){
    if(!this.car)return
    this.car.speed=0
    if(this.car.id>=30){
      const shell=this.car.rig.root.getObjectByName('body_paint')
      if(shell)shell.visible=true
    }
    this.car.door=1
    this.car=null
    this.carId=-1
    this.damage=this.speed=this.signal=0
    this.driving=this.lights=this.drifting=false
  }
  private exit(forced=false){
    const c=this.car
    if(!c)return
    if(!forced&&abs(this.speed)>11){
      this.notify('Сбавьте скорость до 40 км/ч')
      return
    }
    const air=VEHICLES[c.id].kind==='heli'
    if(!forced&&air&&this.pos.y>3.8){this.notify('Для выхода посадите вертолёт  ·  Ctrl');return}
    let x=this.pos.x,z=this.pos.z
    const sx=sin(c.yaw),cz=cos(c.yaw)
    for(const side of [-1,1,-1.55,1.55,0]){
      const d=(c.width*.5+.71)*side
      x=c.pos.x+cz*d+(side?0:sx*(c.length*.5+.95))
      z=c.pos.z-sx*d+(side?0:cz*(c.length*.5+.95))
      if(this.world.free(x,z,.44))break
    }
    this.pos.set(x,this.pos.y,z)
    this.unseat()
    this.facing=this.yaw=c.yaw
    this.pitch=-.105
    this.follow=4.3
    this.shoulder=.67
    this.world.syncTraffic([])
    this.world.reset(this.pos)
    this.sound('exit')
    if(forced)this.street.remove(c)
  }
  heat(stars:number){
    const next=clamp(round(stars),0,5)
    if(next>0){
      if(!this.wanted)this.sound('police')
      this.cold=10+2*next
      this.crimeTime=0
      this.wanted=max(this.wanted,next)
      this.street.react()
    }else this.wanted=0
  }
  private crime=(level:number)=>{
    if(net.active&&net.mode==='teams')return
    this.heat(min(5,max(level,this.wanted+(this.crimeTime>2?1:0))))
  }
  private takeHit=(amount:number)=>{
    if(this.dead||this.invincible>0)return
    const block=min(this.armor,Math.ceil(amount*.74))
    this.armor-=block
    const value=max(1,round(amount-block))
    if(net.active)net.injure(value)
    else this.health=max(0,this.health-value)
    this.flash=1
    this.shake=.18
    this.sound('hurt')
  }
  private die(){
    if(this.dead)return
    this.health=0
    this.dead=5
    this.wanted=this.reloading=this.vault=0
    this.aiming=this.cover=false
    this.unseat()
    this.world.syncTraffic([])
    this.world.fall(this.pos,this.facing)
    this.sound('death')
    this.pitch=-.26
    this.invincible=5
  }
  switchWeapon(id:number){
    if(this.dead||id<0||id>4||!Number.isInteger(id))return
    if(id!==this.weapon){
      this.weapon=id
      this.reloading=0
      this.fireDelay=.105
    }
  }
  private reload(){
    const n=this.weapon
    if(n===0||this.reloading||this.ammo[n]>=this.clip[n]||this.reserve[n]<=0)return
    this.reloading=duration[n]
    this.sound('reload')
  }

  private shelter(){
    if(this.cover){this.cover=false;return}
    let best=2.4,o:Obstacle|null=null
    for(const b of this.world.boxes){
      if(b.h<.55||max(b.d,b.w)<1)continue
      const x=max(0,abs(b.x-this.pos.x)-b.w*.5)
      const z=max(0,abs(b.z-this.pos.z)-b.d*.5)
      const d=hypot(x,z)
      if(d<best){best=d;o=b}
    }
    for(const car of this.street.cars){
      if(abs(car.speed)>.05||car.pos.distanceTo(this.pos)>3.5||car.id>=28)continue
      const vert=abs(cos(car.yaw))>.71
      o={x:car.pos.x,z:car.pos.z,w:vert?car.width:car.length,d:vert?car.length:car.width,h:car.height}
      break
    }
    if(!o){this.notify('Подойдите к машине, ограждению или стене');return}
    this.coverBox=o
    const dx=this.pos.x-o.x,dz=this.pos.z-o.z
    this.coverX=abs(dx)-o.w*.5>abs(dz)-o.d*.5
    this.cover=true
    this.notify('В укрытии  ·  Q, чтобы выйти')
  }

  private walk(dt:number,i:Input,x:number,y:number){
    const p=this.pos,v=this.world.vel
    const wasWater=this.swim
    this.swim=isWater(p.x,p.z)
    if(!wasWater&&this.swim)this.sound('splash')
    if(this.swim)this.cover=false
    if(!this.swim&&i.pressed.has('KeyQ'))this.shelter()
    if(this.weapon===0&&(i.shoot||i.aim)&&!this.swim)this.switchWeapon(1)
    this.aiming=!this.swim&&(i.aim||i.shoot||this.fired>.01)&&this.weapon!==0
    this.crouch=!this.swim&&(this.cover&&!this.aiming||i.keys.has('ControlLeft')||i.keys.has('ControlRight'))
    const grounded=(p.y<=.08||abs(v.y)<.035)&&v.y<=.14
    const run=i.keys.has('ShiftLeft')||i.keys.has('ShiftRight')||abs(i.moveY)>.94
    const pace=this.swim?(run?3.9:2.55):this.crouch?1.6:this.aiming?2.32:run?8.5:3.85
    forward.set(-sin(this.yaw),0,-cos(this.yaw))
    right.set(cos(this.yaw),0,-sin(this.yaw))
    wish.copy(forward).multiplyScalar(y).addScaledVector(right,x).clampLength(0,1).multiplyScalar(pace)
    if(this.cover&&this.coverBox){
      const o=this.coverBox
      const dx=p.x-o.x,dz=p.z-o.z
      if(abs(dx)>o.w*.5+2.6||abs(dz)>o.d*.5+2.6)this.cover=false
      else if(this.coverX)wish.x=clamp((Math.sign(dx)*(o.w*.5+.53)-dx)*7,-3,3)
      else wish.z=clamp((Math.sign(dz)*(o.d*.5+.53)-dz)*7,-3,3)
    }
    if(i.pressed.has('Space')&&grounded&&!this.swim){
      this.cover=false
      this.vaultDir.copy(wish.lengthSq()>.04?wish:forward).normalize()
      const tx=p.x+this.vaultDir.x*1.13,tz=p.z+this.vaultDir.z*1.13
      if(!this.world.free(tx,tz,.36)&&this.world.free(tx,tz,.36,1.44))this.vault=.58
      v.y=this.vault?7.8:6.37
      this.sound('jump')
      this.land=.15
    }
    this.vault=max(0,this.vault-dt)
    if(this.vault>0)wish.copy(this.vaultDir).multiplyScalar(5.7)
    const rate=this.swim?5.1:grounded?18:5.9
    v.x=damp(v.x,wish.x,rate,dt)
    v.z=damp(v.z,wish.z,rate,dt)
    if(this.aiming||this.first)this.facing=this.yaw
    else if(wish.lengthSq()>.08)this.facing=steerTo(this.facing,atan2(-wish.x,-wish.z),15,dt)
    const fall=-v.y
    this.world.step(p,dt,this.facing,false)
    this.speed=hypot(v.x,v.z)
    if(this.land<=0&&fall>4.7&&v.y>-.8){
      this.sound(this.swim?'splash':'land')
      this.land=.25
      this.shake=.042
      if(fall>13&&!this.swim)this.takeHit((fall-13)*4)
    }
    this.land=max(0,this.land-dt)
    this.bob+=this.speed*dt*2.45
  }

  private pilot(dt:number,i:Input,x:number,y:number,wet:number,night:number){
    const car=this.car!
    if(!this.lightsTouched)this.lights=night>.27||wet>.26
    if(i.pressed.has('KeyH')){this.lights=!this.lights;this.lightsTouched=true}
    if(i.pressed.has('KeyG'))this.sound('horn')
    if(i.pressed.has('KeyZ'))this.signal=this.signal===-1?0:-1
    if(i.pressed.has('KeyX'))this.signal=this.signal===1?0:1
    const ascend=Number(i.keys.has('ShiftLeft')||i.keys.has('ShiftRight'))-Number(i.keys.has('ControlLeft')||i.keys.has('ControlRight'))
    const brake=i.keys.has('Space')
    this.drive.tick(car,this.pos,dt,x,y,brake,ascend,wet)
    this.facing=car.yaw
    this.speed=car.speed
    this.damage=car.damage
    this.drifting=this.drive.drift
    if(this.drive.hardHit>0){
      this.shake=.24
      this.sound('crash')
      if(this.drive.hardHit>19)this.takeHit((this.drive.hardHit-12)*.78)
    }
    if(this.drive.sinking){
      this.sound('splash')
      this.exit(true)
      this.swim=true
      return
    }
    if(this.lastLook<=0){
      this.yaw=steerTo(this.yaw,car.yaw,this.first?17:6.6,dt)
      this.pitch=damp(this.pitch,this.first?-.038:-.182,3.9,dt)
    }else if(this.first)this.yaw=car.yaw+clamp(angle(this.yaw-car.yaw),-1.26,1.26)
    this.drive.display(car,dt,this.lights,this.signal,this.first)
  }

  private placeActor(dt:number,firing:boolean){
    const root=this.actor.root
    const bike=this.car&&VEHICLES[this.car.id].kind==='bike'
    root.visible=!!this.dead||!this.first&&(!this.car||!!bike)
    root.position.copy(this.pos)
    if(this.swim&&!this.dead)root.position.y-=.24
    root.rotation.set(0,this.facing,0,'YXZ')
    if(bike&&this.car)root.rotation.z=this.car.rig.root.rotation.z
    this.actor.update(dt,{
      speed:this.speed,aim:this.aiming,weapon:this.car?0:this.weapon,
      dead:this.dead>0,fire:firing,reload:this.reloading>0,pitch:this.pitch,
      jump:!this.car&&!this.swim&&(this.pos.y>.07||this.vault>0),
      crouch:this.crouch,swim:this.swim&&!this.dead,seated:!!bike,outfit:this.outfit
    })
    if(!this.car&&!this.swim)this.effects.shadow(this.pos,this.dead?2.2:1.29,1.32,this.facing)
  }

  private view(dt:number){
    const c=this.camera,car=this.car,p=this.pos
    const first=this.first&&!this.dead
    const aim=this.aiming&&!this.dead
    this.mouseAim=damp(this.mouseAim,aim?1:0,16,dt)
    const shake=(Math.random()-.5)*this.shake*.15
    const pitch=clamp(this.pitch+this.recoil+shake,-1.35,1.31)
    const yaw=this.yaw+shake*.73
    const fov=first?(car?79:73):car?63+min(13,abs(this.speed)*.23):60
    const next=damp(c.fov,fov-(car?0:this.mouseAim*14),12,dt)
    if(abs(c.fov-next)>.0003){c.fov=next;c.updateProjectionMatrix()}
    c.rotation.set(pitch,yaw,0,'YXZ')
    const height=this.dead?.43:car?chaseHeight(car):this.crouch?1.16:this.swim?.64:aim?1.51:1.41
    this.camHeight=damp(this.camHeight,height,16,dt)
    const sway=sin(this.bob)*min(1,this.speed/3)
    if(first&&car){
      c.position.copy(car.rig.seat)
      if(VEHICLES[car.id].kind==='bike'){c.position.y-=.164;c.position.z+=.206}
      c.position.applyQuaternion(car.rig.root.quaternion).add(car.rig.root.position)
    }else if(first){
      const eye=this.swim?.49:this.crouch?1.24:1.68
      c.position.copy(p)
      c.position.y+=eye+.024*sway
    }else{
      const offset=car||this.dead?0:aim?.56:.73
      const length=this.dead?5.5:car?chaseDistance(car)+min(1.6,abs(this.speed)*.026):aim?2.14:4.3
      this.follow=damp(this.follow,length,13,dt)
      this.shoulder=damp(this.shoulder,offset,15,dt)
      pivot.copy(p)
      pivot.y+=this.camHeight+(car?0:sway*.009)
      dir.set(cos(yaw)*this.shoulder,0,-sin(yaw)*this.shoulder)
      forward.set(0,0,-1).applyQuaternion(c.quaternion)
      dir.addScaledVector(forward,-this.follow)
      const desired=dir.length()
      const distance=this.world.nearest(pivot,dir.normalize(),desired+.18)
      c.position.copy(pivot).addScaledVector(dir,max(.18,min(desired,distance-.18)))
      c.position.y=max(c.position.y,.26)
      if(!car&&!this.dead&&distance<.79)this.actor.root.visible=false
    }
    c.updateMatrixWorld()
    const gun=first&&!car&&!this.swim?this.weapon:0
    if(this.viewId!==gun){
      this.viewGun?.removeFromParent()
      this.viewId=gun
      this.viewGun=gun?armament(gun):null
      if(this.viewGun){
        this.viewGun.castShadow=false
        this.scene.add(this.viewGun)
      }
    }
    if(this.viewGun){
      const load=sin(this.reloading/duration[gun]*PI)
      this.viewGun.position.set(.187-.115*this.mouseAim,-.193+.076*this.mouseAim-.23*load+.009*sway,-.37+this.recoil*1.7)
        .applyQuaternion(c.quaternion).add(c.position)
      this.viewGun.quaternion.copy(c.quaternion)
      this.viewGun.rotateY(.059+.3*load)
      this.viewGun.rotateX(.041+.69*load+this.recoil)
    }
  }
  /** Resolve occlusion first, then choose the nearest target on the crosshair ray. */
  private fire(){
    const n=this.weapon
    this.fired=.18
    this.fireDelay=period[n]
    this.ammo[n]--
    this.sound(shots[n])
    this.recoil=min(.112,this.recoil+[0,.036,.022,.032,.082][n])
    this.shake=.044
    const cam=this.camera
    from.copy(cam.position)
    cam.getWorldDirection(dir)
    const spread=(this.aiming?.0028:.008)*[0,.9,1.9,.57,2.6][n]
    dir.x+=(Math.random()-.5)*spread
    dir.y+=(Math.random()-.5)*spread
    dir.normalize()
    ray.set(from,dir)
    const distance=range[n]
    let t=this.world.nearest(from,dir,distance)
    if(dir.y<-.001)t=min(t,-from.y/dir.y)
    let person:Walker|null=null,other:string|null=null,car:Car|null=null
    const test=(x:number,y:number,z:number,w:number,h:number,d:number)=>{
      box.min.set(x-w,y,z-d)
      box.max.set(x+w,y+h,z+d)
      if(ray.intersectBox(box,point)){
        const a=point.distanceTo(from)
        if(a<t&&a>(this.first?.06:this.follow-.66)){t=a;return true}
      }
      return false
    }
    for(const c of this.street.cars){
      const lateral=abs(sin(c.yaw))
      const w=(c.width+(c.length-c.width)*lateral)*.47
      const d=(c.length-(c.length-c.width)*lateral)*.47
      if(test(c.pos.x,c.pos.y,c.pos.z,w,c.height*.91,d))car=c
    }
    for(const w of this.street.people){
      if(w.hp>0&&test(w.pos.x,w.pos.y,w.pos.z,.37,1.88,.37)){person=w;car=null}
    }
    for(const [id,r] of this.peers.render){
      const peer=net.peers.get(id)
      if(!peer||peer.dead)continue
      const v=VEHICLES[peer.car]
      const radius=v?v.width*.61:.42
      if(test(r.pos.x,r.pos.y,r.pos.z,radius,v?.height??1.91,radius)){
        other=id
        car=null;person=null
      }
    }
    ray.at(t,impact)
    if(this.viewGun){
      muzzle.set(0,.077,-lengths[n]).applyQuaternion(this.viewGun.quaternion).add(this.viewGun.position)
    }else this.actor.muzzle.getWorldPosition(muzzle)
    this.effects.fire(muzzle,impact)
    if(t<distance)this.effects.burst(impact,6)
    if(net.active)net.shoot(other)
    if(person||car||other&&(net.ff||net.peers.get(other)?.team!==net.team)){
      this.hit=.15
      this.sound('hit')
    }
    if(person){
      const head=impact.y-person.pos.y>1.48
      person.hp-=power[n]*(head?1.6:1)
      if(person.hp<=0&&!net.active)this.kills++
      this.crime(person.cop?3:2)
    }else if(car){
      car.damage=clamp(car.damage+power[n]/212,0,1)
      if(car.damage>=1&&car.speed!==0){
        this.effects.burst(car.pos,48,.76,12)
        this.sound('explosion')
        car.speed=0
      }
      this.crime(car.id===26||car.id===27?3:1)
    }else if(!other&&(!net.active||net.mode!=='teams'))this.heat(max(1,this.wanted))
    this.street.react()
  }

  private weaponTick(dt:number,i:Input){
    if(this.car||this.swim||this.dead||!this.weapon)return false
    const n=this.weapon
    if(i.pressed.has('KeyR'))this.reload()
    if(this.reloading>0){
      this.reloading=max(0,this.reloading-dt)
      if(this.reloading===0){
        const amount=min(this.clip[n]-this.ammo[n],this.reserve[n])
        this.ammo[n]+=amount
        this.reserve[n]-=amount
      }
      return false
    }
    if(!i.shoot||this.fireDelay>0)return false
    if(this.ammo[n]===0){
      if(this.reserve[n]===0){
        this.sound('empty')
        this.fireDelay=.45
      }else this.reload()
      return false
    }
    return true
  }

  update(dt:number,i:Input,night:number,wet:number,quality:number){
    if(!this.loaded||!Number.isFinite(dt)||dt<=0)return
    dt=clamp(dt,.0001,.11)
    if(this.online!==net.active)this.restart()
    this.lastLook=max(0,this.lastLook-dt)
    this.invincible=max(0,this.invincible-dt)
    this.fireDelay=max(0,this.fireDelay-dt)
    this.fired=max(0,this.fired-dt)
    this.hit=max(0,this.hit-dt)
    this.recoil=damp(this.recoil,0,13,dt)
    this.shake=max(0,this.shake-dt)
    this.flash=max(0,this.flash-dt*2.3)
    if(net.active){
      if(net.spawn!==this.spawns){
        if(net.corrected){
          this.spawns=net.spawn
          this.unseat()
          this.pos.set(net.start.x,net.start.y,net.start.z)
          this.world.reset(this.pos)
        }else{this.restart();this.sound('respawn')}
      }
      if(net.myHp<this.health){this.flash=1;this.sound('hurt')}
      this.health=net.myHp
      this.kills=net.kills
    }
    if(this.health<=0||net.active&&net.dead)this.die()
    if(this.dead){
      this.dead=max(net.active?.01:0,this.dead-dt)
      if(!this.dead){this.restart();this.sound('respawn')}
    }
    this.effects.begin()
    const noInput=this.dead>0||net.modal
    if(!noInput){
      if(i.pressed.has('KeyC')){
        this.first=!this.first
        if(this.car)this.pitch=this.first?-.048:-.178
      }
      if(i.dx||i.dy){
        const sense=.00275*(this.aiming?.67:1)
        this.yaw=angle(this.yaw-i.dx*sense)
        this.pitch=clamp(this.pitch-i.dy*sense,-1.15,.94)
        this.lastLook=1.42
      }
      if(i.pressed.has('KeyF')){
        if(this.car)this.exit()
        else{
          const car=this.findCar()
          if(car)this.enter(car)
          else this.notify('Подойдите к машине ближе')
        }
      }
    }
    this.street.update(dt,{
      p:this.pos,moving:!!this.car,driven:this.car,velocity:this.speed,wanted:this.wanted,
      alive:!this.dead,night,quality:clamp(round(quality),0,5),inCover:this.cover&&this.crouch,
      hit:this.takeHit,crime:this.crime,fx:this.sound
    })
    if(this.wanted){
      this.crimeTime+=dt
      const escape=this.street.seen&&this.crimeTime<28
      this.cold-=dt*(escape?.18:1)
      if(this.cold<=0){
        this.wanted--
        this.cold=7+this.wanted
        if(!this.wanted)this.notify('Розыск снят')
      }
    }
    if(this.dead){
      this.world.fallen(this.pos,dt)
      this.yaw+=dt*.28
    }else{
      if(net.modal)i=idleInput
      const right=Number(i.keys.has('KeyD')||i.keys.has('ArrowRight'))
      const left=Number(i.keys.has('KeyA')||i.keys.has('ArrowLeft'))
      const up=Number(i.keys.has('KeyW')||i.keys.has('ArrowUp'))
      const down=Number(i.keys.has('KeyS')||i.keys.has('ArrowDown'))
      const x=clamp(i.moveX+right-left,-1,1),y=clamp(i.moveY+up-down,-1,1)
      if(this.car)this.pilot(dt,i,x,y,wet,night)
      else this.walk(dt,i,x,y)
      this.findCar()
      if(this.health<=0)this.die()
    }
    const shot=this.weaponTick(dt,i)
    this.placeActor(dt,shot)
    this.view(dt)
    this.peers.update(dt,this.camera,night,quality)
    if(net.active&&!this.dead){
      const {x,y,z}=this.pos
      net.update({x,y,z,yaw:angle(this.facing),car:this.carId,speed:this.speed,weapon:this.car?0:this.weapon,color:this.carColor})
    }
    if(shot)this.fire()
    this.effects.end(dt)
  }
}

const idleInput:Input={keys:new Set(),pressed:new Set(),dx:0,dy:0,shoot:false,aim:false,moveX:0,moveY:0}
