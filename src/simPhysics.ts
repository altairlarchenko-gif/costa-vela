import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { obstaclesNear } from './cityData'

export type Obstacle = ReturnType<typeof obstaclesNear>[number]
type ContactCar = { pos:T.Vector3, yaw:number, width:number, height:number, length:number }
const V=T.Vector3
const axis=new V(0,1,0)
const rot=new T.Quaternion()

/** Moving window of fixed architecture, kinematic traffic and a single controlled body. */
export class Physics {
  private world!: R.World
  private body!: R.RigidBody
  private local:R.Collider[]=[]
  private traffic:R.Collider[]=[]
  private bodies:R.RigidBody[]=[]
  private center=new V(Infinity,0,Infinity)
  private lift=.88
  boxes:Obstacle[]=[]
  vel=new V()
  private point=new V()
  private box=new T.Box3()
  private ray=new T.Ray()

  async init(){
    await R.init()
    this.world=new R.World({x:0,y:-18,z:0})
    this.world.maxCcdSubsteps=3
    this.world.createCollider(R.ColliderDesc.cuboid(2550,.5,2550).setTranslation(0,-.5,0).setFriction(0))
  }

  /** Rebuild only on teleport, entering/exiting a vehicle, death, or respawn. */
  reset(pos:T.Vector3, car?:{width:number,height:number,length:number}){
    if(!this.world) return
    if(this.body && this.body.isValid()) this.world.removeRigidBody(this.body)
    for(const b of this.bodies)if(b.isValid())this.world.removeRigidBody(b)
    this.bodies=[]
    this.vel.set(0,0,0)
    this.lift=car? Math.min(1,car.height*.416):.88
    const body=R.RigidBodyDesc.dynamic().lockRotations().setCcdEnabled(true)
      .setTranslation(pos.x, Math.max(0,pos.y)+this.lift, pos.z)
    this.body=this.world.createRigidBody(body)
    const shape=car
      ? R.ColliderDesc.roundCuboid(Math.max(.14,car.width*.48-.09),Math.max(.1,this.lift-.09),car.length*.44-.09,.09)
      : R.ColliderDesc.capsule(.56,.32)
    this.world.createCollider(shape.setMass(car?1400:78).setFriction(0).setRestitution(car?.075:0),this.body)
    this.sync(pos)
  }

  sync(pos:T.Vector3){
    if(Math.abs(this.center.x-pos.x)<27 && Math.abs(this.center.z-pos.z)<27)return
    this.center.copy(pos)
    for(const c of this.local)this.world.removeCollider(c,false)
    this.local=[]
    this.boxes=obstaclesNear(pos.x,pos.z,130)
    for(const o of this.boxes){
      if(Math.abs(o.x-pos.x)>61+o.w*.5 || Math.abs(o.z-pos.z)>61+o.d*.5)continue
      const shape=R.ColliderDesc.cuboid(o.w*.5,o.h*.5,o.d*.5)
        .setTranslation(o.x,o.h*.5,o.z).setFriction(0)
      this.local.push(this.world.createCollider(shape))
    }
  }

  syncTraffic(cars:ContactCar[]){
    for(let i=0;i<cars.length;i++){
      const car=cars[i], p=car.pos
      if(!this.traffic[i])this.traffic.push(this.world.createCollider(R.ColliderDesc.cuboid(1,.6,2).setFriction(.05)))
      const c=this.traffic[i]
      c.setHalfExtents({x:car.width*.45,y:car.height*.4,z:car.length*.44})
      c.setTranslation({x:p.x,y:p.y+car.height*.4+.08,z:p.z})
      c.setRotation(rot.setFromAxisAngle(axis,car.yaw))
    }
    while(this.traffic.length>cars.length)this.world.removeCollider(this.traffic.pop()!,false)
  }

  free(x:number,z:number,r:number,h=0){
    for(const o of this.boxes)if(o.h>h+.08 && Math.abs(o.x-x)<o.w*.5+r && Math.abs(o.z-z)<o.d*.5+r)return false
    return true
  }

  nearest(a:T.Vector3,dir:T.Vector3,dist:number){
    this.ray.set(a,dir)
    for(const o of this.boxes){
      const w=o.w*.5,d=o.d*.5
      if(Math.abs(o.x-a.x)>dist+w||Math.abs(o.z-a.z)>dist+d)continue
      this.box.min.set(o.x-w,0,o.z-d)
      this.box.max.set(o.x+w,o.h,o.z+d)
      if(this.ray.intersectBox(this.box,this.point))dist=Math.min(dist,this.point.distanceTo(a))
    }
    return dist
  }

  /** Small substeps keep impacts and jumping stable when rendering slows down. */
  step(pos:T.Vector3,dt:number,yaw:number,flying:boolean){
    this.sync(pos)
    this.body.setGravityScale(flying?0:1,true)
    this.body.setRotation(rot.setFromAxisAngle(axis,yaw),true)
    this.body.setLinvel(this.vel,true)
    const n=Math.max(1,Math.ceil(dt*60))
    this.world.timestep=dt/n
    for(let j=0;j<n;j++)this.world.step()
    const p=this.body.translation(),v=this.body.linvel()
    pos.set(p.x,Math.max(0,p.y-this.lift),p.z)
    this.vel.set(v.x,v.y,v.z)
    if(Math.max(Math.abs(p.x),Math.abs(p.z))>2390||p.y>155){
      pos.clamp(new V(-2390,0,-2390),new V(2390,150,2390))
      this.body.setTranslation({x:pos.x,y:pos.y+this.lift,z:pos.z},true)
      this.vel.set(0,0,0)
    }
  }

  /** Pelvis with five linked masses. The actor blends to a prone pose over the physical fall. */
  fall(pos:T.Vector3,yaw:number){
    const init=this.vel.clone().multiplyScalar(.55)
    this.world.removeRigidBody(this.body)
    const make=(x:number,y:number,z:number,len:number,r:number,mass:number)=>{
      const b=this.world.createRigidBody(R.RigidBodyDesc.dynamic()
        .setTranslation(pos.x+x,pos.y+y,pos.z+z)
        .setLinvel(init.x+Math.sin(yaw)*2.4,init.y+1.8,init.z+Math.cos(yaw)*2.4)
        .setAngularDamping(1).setLinearDamping(.3).setCcdEnabled(true))
      this.world.createCollider(R.ColliderDesc.capsule(len*.5,r).setMass(mass).setFriction(.95),b)
      this.bodies.push(b)
      return b
    }
    const pelvis=make(0,.92,0,.09,.18,19)
    const torso=make(0,1.35,0,.36,.18,29)
    const join=(a:R.RigidBody,b:R.RigidBody,p1:T.Vector3,p2:T.Vector3)=>{
      this.world.createImpulseJoint(R.JointData.spherical(p1,p2),a,b,true).setContactsEnabled(false)
    }
    join(pelvis,torso,new V(0,.15,0),new V(0,-.28,0))
    torso.setAngvel({x:Math.cos(yaw)*5,y:1.2,z:-Math.sin(yaw)*5},true)
    for(const s of [-1,1]){
      join(pelvis,make(.12*s,.47,0,.53,.09,10),new V(.12*s,-.12,0),new V(0,.33,0))
      join(torso,make(.28*s,1.26,0,.42,.075,5),new V(.25*s,.17,0),new V(0,.26,0))
    }
  }
  fallen(pos:T.Vector3,dt:number){
    if(!this.bodies.length)return
    const n=Math.ceil(dt*60)
    this.world.timestep=dt/n
    for(let j=0;j<n;j++)this.world.step()
    const p=this.bodies[0].translation()
    pos.set(p.x,Math.max(0,p.y-.5),p.z)
  }
  dispose(){this.world?.free()}
}
