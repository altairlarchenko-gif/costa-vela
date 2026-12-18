import * as T from 'three'
import {makeActor} from './actors'
import {createVehicle,VEHICLES} from './vehicles'
import {isWater,rand} from './cityData'
import type {Effects} from './simFx'
import type {Physics} from './simPhysics'

const V=T.Vector3
const {min,max,sin,cos,atan2,abs,round,hypot,PI,exp}=Math
const road=(p:number)=>round(p/120)*120
const damp=(a:number,b:number,c:number,dt:number)=>a+(b-a)*(1-exp(-c*dt))
export const steerTo=(a:number,b:number,c:number,dt:number)=>a+atan2(sin(b-a),cos(b-a))*(1-exp(-c*dt))
const forward=new V(),eye=new V(),to=new V()
type CarMode='idle'|'flow'|'chase'|'block'|'air'|'owned'
type Actor=ReturnType<typeof makeActor>
export class Car {
  pos=new V()
  speed=0
  rig:ReturnType<typeof createVehicle>
  color:number
  width:number
  length:number
  height:number
  damage=0
  boost=1
  door=0
  brake=false
  timer=0
  dismounted=false
  full:boolean
  constructor(public id:number,x:number,z:number,public yaw:number,public mode:CarMode,private scene:T.Scene,color?:number){
    const v=VEHICLES[id]
    this.color=color??v.color
    this.width=v.width
    this.height=v.height
    this.length=v.length
    this.pos.set(x,v.kind==='heli'&&mode==='air'?35:0,z)
    this.full=mode==='owned'
    this.rig=createVehicle(id,this.color,!this.full)
    this.rig.root.position.copy(this.pos)
    this.rig.root.rotation.y=yaw
    scene.add(this.rig.root)
  }
  upgrade(){
    if(this.full)return
    this.scene.remove(this.rig.root)
    this.rig.dispose()
    this.rig=createVehicle(this.id,this.color)
    this.scene.add(this.rig.root)
    this.full=true
  }
  dispose(){
    this.scene.remove(this.rig.root)
    this.rig.dispose()
  }
}

export type Walker={
  rig:Actor,pos:T.Vector3,yaw:number,cop:boolean,
  speed:number,hp:number,panic:number,timer:number,
  phase:number,deadTime:number,visible:boolean,shots:number
}

type Context={
  p:T.Vector3, moving:boolean, driven:Car|null, velocity:number, wanted:number,
  alive:boolean, night:number, quality:number, inCover:boolean,
  hit:(damage:number)=>void,crime:(level:number)=>void,fx:(code:string)=>void,
}

/** Traffic routes use the same 120 m blocks as the city generator. */
export class Street {
  cars:Car[]=[]
  people:Walker[]=[]
  seen=false
  police:{x:number,z:number}[]=[]
  private clock=0
  private gen=rand(57214)
  private alarm=0
  private blockade=0
  private nextFlow=0
  private nextPed=0
  private bumped=0
  private seed=0
  private starter=true
  private nextPolice=0
  private cold=0

  constructor(private scene:T.Scene,private world:Physics,private effects:Effects){}

  add(id:number,x:number,z:number,yaw:number,mode:CarMode,color?:number){
    const c=new Car(id,x,z,yaw,mode,this.scene,color)
    this.cars.push(c)
    return c
  }
  remove(c:Car){
    const i=this.cars.indexOf(c)
    if(i>=0){this.cars.splice(i,1);c.dispose()}
  }
  ped(x:number,z:number,yaw:number,cop=false){
    const rig=makeActor(cop?'cop':'ped',this.seed++%6)
    const human:Walker={rig,pos:rig.root.position,yaw,cop,speed:1.05+this.gen()*.56,
      hp:cop?84:55,panic:0,timer:1+this.gen(),phase:this.gen()*6,deadTime:0,visible:false,shots:0}
    human.pos.set(x,0,z)
    this.scene.add(rig.root)
    this.people.push(human)
    return human
  }

  private forget(w:Walker){
    this.scene.remove(w.rig.root)
    w.rig.dispose()
    const i=this.people.indexOf(w)
    if(i>=0)this.people.splice(i,1)
  }
  clear(){
    for(const c of this.cars)c.dispose()
    for(const w of this.people){this.scene.remove(w.rig.root); w.rig.dispose()}
    this.people=[]
    this.cars=[]
    this.alarm=this.nextPolice=this.blockade=this.nextPed=this.nextFlow=0
    this.police=[]
    this.starter=true
  }
  begin(p:T.Vector3){
    this.starter=false
    this.add(0,p.x+2.55,p.z-2.05,0,'owned')
    this.add(11,116.45,p.z-35,PI,'flow').speed=9.2
    this.add(12,123.4,p.z-78,0,'flow').speed=11.5
    this.ped(110.8,p.z-18,0)
    this.ped(129.35,p.z-23,PI)
    this.ped(108.1,p.z-27,PI)
  }
  react(){
    this.alarm=4
    this.cold=0
  }

  /** Return the nearest stopped or slow car. Distance is measured to the body. */
  near(p:T.Vector3){
    let dist=3.4, best:Car|null=null
    for(const c of this.cars){
      const dx=p.x-c.pos.x,dz=p.z-c.pos.z
      if(abs(c.pos.y-p.y)>2.8||abs(c.speed)>13||c.damage>=1||c.mode==='air')continue
      const side=max(0,abs(dx*cos(c.yaw)-dz*sin(c.yaw))-c.width*.5)
      const f=max(0,abs(dx*sin(c.yaw)+dz*cos(c.yaw))-c.length*.5)
      const d=hypot(f,side)
      if(d<dist){dist=d;best=c}
    }
    return best
  }

  private spawn(p:T.Vector3,walking:boolean){
    const s=this.gen()>.5?1:-1,vert=(p.x>100&&this.gen()<.74)||this.gen()>.5
    const lane=walking?(this.gen()<.5?9.24:12.25):(this.gen()<.68?3.1:6.05)
    const way=walking?(this.gen()>.5?-1:1)*s:s
    const offset=(this.gen()<.5?-1:1)*(walking?14+this.gen()*59:52+this.gen()*58)
    const x=vert?min(120,road(p.x))+s*lane:p.x+offset
    const z=vert?p.z+offset:road(p.z)+s*lane
    if(isWater(x,z)||abs(z)>2377||x>156||x< -2377||Math.hypot(x-p.x,z-p.z)>152)return
    if(!this.world.free(x,z,walking?.29:1))return
    const yaw=vert?(way>0?0:PI):(-way*PI*.5)
    if(walking){
      if(!this.people.some(w=>hypot(w.pos.x-x,w.pos.z-z)<2.4))this.ped(x,z,yaw)
    }else{
      if(!vert&&x>96&&way>0)return
      if(this.cars.some(c=>hypot(x-c.pos.x,z-c.pos.z)<10))return
      const fleet=[9,11,14,10,8,1,12,15,2,13,16,19,7,4,18,21]
      const id=fleet[Math.floor(this.gen()*fleet.length)]
      this.add(id,x,z,yaw,'flow').speed=8+this.gen()*6
    }
  }

  private drive(c:Car,dt:number,p:T.Vector3){
    const vel=forward.set(-sin(c.yaw),0,-cos(c.yaw))
    const vert=abs(vel.z)>.7
    const offset=vert?c.pos.z:c.pos.x
    const sign=vert?vel.z:vel.x
    const distToGrid=(road(offset)-offset)*sign
    const phase=this.clock%14
    const wait=vert?phase>=6.35:phase<7||phase>=13.35
    let goal=wait&&distToGrid>10&&distToGrid<29?max(0,distToGrid-14)*1.3:12+c.id%6
    if(this.alarm>0)goal=19
    if(c.damage>.86)goal=0
    if(p.y<2){
      const dx=p.x-c.pos.x,dz=p.z-c.pos.z
      const projected=dx*vel.x+dz*vel.z
      if(projected>0&&projected<16&&abs(dx*vel.z-dz*vel.x)<2.35)goal=min(goal,max(0,(projected-5)*1.65))
    }
    for(const o of this.cars){
      if(o===c||o.pos.y>2)continue
      const dx=o.pos.x-c.pos.x,dz=o.pos.z-c.pos.z
      const projected=dx*vel.x+dz*vel.z
      if(projected>0&&projected<21&&abs(dx*vel.z-dz*vel.x)<2.17){
        goal=min(goal,max(0,(projected-6)*1.5))
      }
    }
    c.brake=goal<c.speed-.45
    c.speed=damp(c.speed,goal,c.brake?4:1,dt)
    c.pos.addScaledVector(vel,c.speed*dt)
    if(!vert&&c.pos.x>119&&vel.x>0){
      c.pos.x=116.8
      c.yaw=PI
    }
  }

  private pursue(c:Car,dt:number,ctx:Context){
    const p=ctx.p,d=c.pos.distanceTo(p)
    const tx=min(120,road(p.x)),tz=road(p.z)
    const x=c.pos.x,z=c.pos.z
    let goalX=p.x,goalZ=p.z
    const vert=abs(x-min(120,road(x)))<abs(z-road(z))
    if(d>34){
      if(vert){
        if(abs(tx-road(x))>=80){goalZ=tz;goalX=abs(z-tz)<9?tx:min(120,road(x))}
        else goalX=tx
      }else{
        if(abs(tz-road(z))>=80){goalX=tx;goalZ=abs(x-tx)<9?tz:road(z)}
        else goalZ=tz
      }
    }
    let heading=atan2(x-goalX,z-goalZ)
    c.timer-=dt
    const headingError=abs(atan2(sin(heading-c.yaw),cos(heading-c.yaw)))
    const close=d<(ctx.moving?6:10)
    const speed=close?0:min(13+ctx.wanted*5.2+abs(ctx.velocity)*.44,d*.9+2)
    c.speed=damp(c.speed,speed*(headingError>1.25?.18:1),close?7:2,dt)
    c.yaw=steerTo(c.yaw,heading,6.5,dt)
    const nx=x-sin(c.yaw)*c.speed*dt,nz=z-cos(c.yaw)*c.speed*dt
    const blocked=!this.world.free(nx,nz,1.15)||isWater(nx,nz)
    if(!blocked&&d>3.6){c.pos.x=nx;c.pos.z=nz}
    else c.speed=0
    c.brake=blocked||close
    if(!c.dismounted&&(!ctx.moving||blocked||ctx.velocity<1)&&d<30&&(blocked||close)&&ctx.wanted){
      const side=this.world.free(x+2,z,.4)?2:-2
      this.ped(x+side,z,c.yaw,true)
      c.dismounted=true
      c.door=.7
    }
  }

  private line(a:T.Vector3,b:T.Vector3,source=1.5){
    const origin=eye.copy(a)
    origin.y+=source
    to.subVectors(b,origin)
    to.y+=1.27
    const len=to.length()
    return this.world.nearest(origin,to.normalize(),len)>=len-.08
  }
  private cops(ctx:Context,dt:number){
    const p=ctx.p,level=ctx.wanted
    this.cold+=dt
    if(!level)return
    this.nextPolice-=dt
    this.blockade-=dt
    const cars=this.cars.filter(c=>c.mode==='chase')
    if(this.nextPolice<=0&&cars.length<min(4,level)){
      const vertical=abs(road(p.x)-p.x)<abs(road(p.z)-p.z)
      const side=cars.length%2===0?1:-1
      const range=side*(41+this.gen()*23)
      const x=vertical?min(120,road(p.x))+side*2.3:p.x+range
      const z=vertical?p.z+range:road(p.z)-side*2.35
      if(!isWater(x,z)&&this.world.free(x,z,1.2)&&abs(x)<2385&&abs(z)<2385){
        this.add(26+(cars.length%2),x,z,atan2(x-p.x,z-p.z),'chase')
        ctx.fx('police')
        this.nextPolice=3.2
      }else this.nextPolice=.8
    }
    if(level>=3&&this.blockade<=0&&ctx.driven&&abs(ctx.velocity)>9&&!this.cars.some(c=>c.mode==='block')){
      const yaw=ctx.driven.yaw
      const v=abs(cos(yaw))>.74
      const x=v?min(120,road(p.x)):p.x-sin(yaw)*88
      const z=v?p.z-cos(yaw)*88:road(p.z)
      if(!isWater(x,z)&&x<130){
        for(const sign of [-1,1]){
          const c=this.add(26,v?x+sign*2.9:x,v?z:z+sign*2.9,v?PI/2:0,'block')
          c.timer=22
        }
        this.blockade=30
      }
    }
    if(level>=4&&!this.cars.some(c=>c.mode==='air'))this.add(31,p.x+37,p.z-36,0,'air')
  }

  private updatePeople(dt:number,ctx:Context){
    const p=ctx.p
    for(let j=this.people.length-1;j>=0;j--){
      const w=this.people[j]
      const d=p.distanceTo(w.pos)
      if(d>117||(!ctx.wanted&&w.cop&&d>36)||w.deadTime>10||isWater(w.pos.x,w.pos.z)){
        this.forget(w);continue
      }
      const dead=w.hp<=0
      let target=1.13+.24*sin(w.phase)
      let firing=false
      if(dead){
        w.deadTime+=dt
        target=0
      }else if(w.cop&&ctx.wanted){
        this.police.push(w.pos)
        const sees=d<68&&this.line(w.pos,p)
        if(sees)this.seen=true
        w.yaw=steerTo(w.yaw,atan2(w.pos.x-p.x,w.pos.z-p.z),9,dt)
        target=d<11?0:sees&&d<22?1.65:4.8
        w.timer-=dt
        if(sees&&w.timer<=0&&d<51&&ctx.alive){
          firing=true
          w.timer=.95+this.gen()*.85-.072*ctx.wanted
          const a=w.pos.clone().add(new V(-sin(w.yaw)*.48,1.42,-cos(w.yaw)*.48))
          const b=p.clone().add(new V(0,ctx.moving?.8:1.16,0))
          const chance=(ctx.inCover?.035:ctx.moving?.24:.52)*Math.max(.22,1-d/87)
          if(this.gen()<chance)ctx.hit(4+ctx.wanted+round(this.gen()*3))
          else {b.x+=this.gen()*4-2;b.y+=this.gen()*2-.5}
          this.effects.fire(a,b)
          ctx.fx('shot')
        }
      }else{
        if(this.alarm>0&&d<42&&w.panic<=0){
          w.panic=3+this.gen()*4
          w.yaw=atan2(p.x-w.pos.x,p.z-w.pos.z)
        }
        if(w.panic>0){target=4.9;w.panic-=dt}
        if(d<1.2&&!ctx.driven)target=0
      }
      if(!dead&&ctx.driven&&d<2.5&&abs(ctx.velocity)>6){
        w.hp=0
        ctx.fx('crash')
        ctx.crime(w.cop?3:2)
        this.react()
      }
      w.speed=damp(w.speed,target,5,dt)
      if(dead)w.speed=0
      const nx=w.pos.x-sin(w.yaw)*w.speed*dt,nz=w.pos.z-cos(w.yaw)*w.speed*dt
      if(this.world.free(nx,nz,.34)&&!isWater(nx,nz))w.pos.set(nx,0,nz)
      else if(w.cop){
        if(this.world.free(nx,w.pos.z,.32))w.pos.x=nx
        if(this.world.free(w.pos.x,nz,.32))w.pos.z=nz
      }else w.yaw+=PI*(.9+.2*this.gen())
      w.rig.root.rotation.y=w.yaw
      w.rig.root.visible=d<53+ctx.quality*11||w.cop
      if(w.rig.root.visible){
        w.phase+=dt
        w.shots+=dt
        if(d<26||firing||w.shots>.07){
          w.rig.update(w.shots,{speed:w.speed,dead,weapon:w.cop?1:0,aim:w.cop&&ctx.wanted>0,fire:firing})
          w.shots=0
        }
        this.effects.shadow(w.pos,dead?2.5:1.13,1.24,w.yaw)
      }
    }
  }

  update(dt:number,ctx:Context){
    const p=ctx.p
    this.clock+=dt
    this.nextFlow-=dt;this.nextPed-=dt;this.alarm-=dt
    this.bumped-=dt
    this.police.length=0
    this.seen=false
    const movingCar=ctx.driven
    const targetPeds=[4,6,8,11,14,17][ctx.quality]??7
    const targetCars=[4,5,7,9,12,15][ctx.quality]??6
    if(this.starter&&p.x>=110&&p.x<129)this.begin(p)
    if(this.nextFlow<=0&&this.cars.length<targetCars+(movingCar?1:0)){
      this.spawn(p,false);this.nextFlow=.26
    }
    if(this.nextPed<=0&&this.people.length<targetPeds){
      this.spawn(p,true);this.nextPed=.18
    }
    this.cops(ctx,dt)
    const contacts:Car[]=[]
    for(let n=this.cars.length-1;n>=0;n--){
      const c=this.cars[n]
      if(c===ctx.driven)continue
      const d=p.distanceTo(c.pos)
      const cop=c.mode==='chase'||c.mode==='block'||c.mode==='air'
      if(d>(c.mode==='owned'?500:cop?185:155)||c.mode==='flow'&&(isWater(c.pos.x,c.pos.z)||this.cars.length>targetCars+2&&d>68)||
        cop&&ctx.wanted===0&&d>35||c.mode==='air'&&ctx.wanted<4||
        c.mode==='block'&&(c.timer-=dt)<0){
        this.remove(c);continue
      }
      if(c.damage>=1)c.speed=0
      else if(c.mode==='flow')this.drive(c,dt,p)
      else if(c.mode==='chase'&&ctx.wanted)this.pursue(c,dt,ctx)
      else if(c.mode==='air'){
        const a=this.clock*.49
        c.pos.lerp(to.set(p.x+cos(a)*23,p.y+28+3*sin(a*3),p.z+sin(a)*23),1-exp(-1.45*dt))
        c.yaw=atan2(c.pos.x-p.x,c.pos.z-p.z)
        c.timer-=dt
        if(ctx.alive&&d<62&&c.timer<=0&&this.line(c.pos,p)){
          c.timer=1.9
          this.effects.fire(c.pos,p.clone().add(new V(0,.74,0)))
          if(this.gen()<.32&&!ctx.inCover)ctx.hit(8)
          ctx.fx('rifle')
        }
      }else c.speed=0
      if(cop&&ctx.wanted&&c.damage<1){
        this.police.push(c.pos)
        if(d<60&&this.line(c.pos,p))this.seen=true
      }
      if(d<17&&abs(c.pos.y-p.y)<4)contacts.push(c)
      if(c.mode==='flow'&&!ctx.moving&&this.bumped<=0&&d<1.67&&c.speed>5){
        ctx.hit(round(c.speed*1.5))
        this.bumped=2
        c.speed=0
      }
      const root=c.rig.root
      root.visible=d<89+ctx.quality*15||cop
      if(root.visible){
        root.position.copy(c.pos)
        root.rotation.set(c.mode==='air'?.12:0,c.yaw,0,'YXZ')
        if(VEHICLES[c.id].kind==='boat')root.position.y-=.35
        c.door=max(0,c.door-dt*1.6)
        c.rig.update(dt,{speed:c.speed,door:c.door,brake:c.brake,lights:ctx.night>.27||cop,siren:cop&&ctx.wanted>0,damage:c.damage})
        if(c.id<28)this.effects.shadow(c.pos,c.width*1.65,c.length*1.33,c.yaw)
      }
    }
    this.world.syncTraffic(contacts)
    this.updatePeople(dt,ctx)
  }
}
