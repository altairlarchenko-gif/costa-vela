import * as T from 'three'
import {net,type Peer} from './net'
import {makeActor} from './actors'
import {createVehicle,VEHICLES} from './vehicles'
import {isWater} from './cityData'
import {steerTo} from './simStreet'
import type {Effects} from './simFx'
import type {Physics} from './simPhysics'
const point=new T.Vector3(),dir=new T.Vector3(),a=new T.Vector3()
const travel=new T.Vector3()
const clamp=T.MathUtils.clamp
type Remote={
  actor:ReturnType<typeof makeActor>|null, car:ReturnType<typeof createVehicle>|null,
  id:number, color:number, label:HTMLDivElement, pos:T.Vector3, yaw:number, fire:number
}

/** Smoothing is local. Team assignment, health and respawn originate on the server. */
export class Peers {
  render=new Map<string,Remote>()
  private layer=document.createElement('div')
  constructor(private scene:T.Scene,private world:Physics,private effects:Effects){
    this.layer.style.cssText='position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:2'
    ;(document.getElementById('game')??document.body).append(this.layer)
  }
  private add(p:Peer){
    const label=document.createElement('div')
    label.style.cssText='position:absolute;transform:translate(-50%,-100%);padding:4px 8px;background:#100f1fbb;border-radius:5px;color:#fff;font:600 12px Onest,system-ui;white-space:nowrap'
    this.layer.append(label)
    const entry:Remote={actor:null,car:null,id:-1,color:p.color,label,pos:new T.Vector3(p.x,p.y,p.z),yaw:p.yaw,fire:0}
    this.render.set(p.id,entry)
    return entry
  }
  private drop(r:Remote){
    if(r.actor){
      this.scene.remove(r.actor.root)
      r.actor.dispose()
      r.actor=null
    }
    if(r.car){
      this.scene.remove(r.car.root)
      r.car.dispose()
      r.car=null
    }
    r.label.remove()
  }
  clear(){
    for(const r of this.render.values())this.drop(r)
    this.render.clear()
  }
  dispose(){this.clear();this.layer.remove()}
  update(dt:number,camera:T.PerspectiveCamera,night:number,quality:number){
    this.layer.hidden=!net.active
    if(!net.active&&!this.render.size)return
    for(const [id,r] of this.render){
      const p=net.peers.get(id)
      if(!p||!net.active||camera.position.distanceTo(point.set(p.x,p.y,p.z))>165+quality*22){
        this.drop(r)
        this.render.delete(id)
      }
    }
    if(!net.active)return
    for(const p of net.peers.values()){
      if(p.id===net.id)continue
      point.set(p.x,p.y,p.z)
      const dist=camera.position.distanceTo(point)
      if(dist>162+quality*22)continue
      const r=this.render.get(p.id)??this.add(p)
      if(r.pos.distanceToSquared(point)>140)r.pos.copy(point)
      else r.pos.lerp(point,1-Math.exp(-dt*19))
      r.yaw=steerTo(r.yaw,p.yaw,22,dt)
      const id=p.dead||!VEHICLES[p.car]?-1:p.car
      const kind=VEHICLES[id]?.kind
      if(r.id!==id){
        if(r.car){this.scene.remove(r.car.root);r.car.dispose();r.car=null}
        r.id=id
        if(id>=0){
          r.car=createVehicle(id,p.color,true)
          r.color=p.color
          this.scene.add(r.car.root)
        }
      }
      if(r.car){
        if(r.color!==p.color){r.car.paint(p.color);r.color=p.color}
        r.car.root.position.copy(r.pos)
        if(kind==='boat')r.car.root.position.y-=.31
        r.car.root.rotation.y=r.yaw
        r.car.update(dt,{speed:p.speed,lights:night>.35,siren:kind==='police'})
        const v=VEHICLES[id]
        if(id<28)this.effects.shadow(r.pos,v.width*1.5,v.length*1.35,r.yaw)
      }
      const show=id<0||kind==='bike'
      r.fire=Math.max(0,r.fire-dt)
      if(show){
        if(!r.actor){
          r.actor=makeActor('hero',this.render.size%6)
          this.scene.add(r.actor.root)
        }
        const swim=id<0&&isWater(r.pos.x,r.pos.z)
        const root=r.actor.root
        root.visible=true
        root.position.copy(r.pos)
        if(swim)root.position.y-=.24
        root.rotation.y=r.yaw
        r.actor.update(dt,{speed:Math.abs(p.speed),dead:p.dead,swim,seated:kind==='bike',weapon:p.weapon,aim:p.weapon>0,fire:p.shooting})
        if(!swim&&id<0)this.effects.shadow(r.pos,1.2,1.2,r.yaw)
        if(p.shooting&&r.fire<=0&&p.weapon>0&&!p.dead){
          r.fire=[0,.25,.09,.135,.76][p.weapon]??.25
          r.actor.muzzle.getWorldPosition(a)
          dir.set(-Math.sin(r.yaw),0,-Math.cos(r.yaw))
          const len=this.world.nearest(a,dir,44)
          this.effects.fire(a,travel.copy(a).addScaledVector(dir,len))
        }
      }else if(r.actor)r.actor.root.visible=false
      point.copy(r.pos)
      point.y+=id<0?(p.dead?.82:2.16):VEHICLES[id].height+.54
      dir.subVectors(point,camera.position)
      const len=dir.length()
      const visible=dist<72&&this.world.nearest(camera.position,dir.normalize(),len)>=len-.03
      point.project(camera)
      const label=r.label
      label.hidden=!visible||point.z< -1||point.z>1||Math.abs(point.x)>1||Math.abs(point.y)>1
      if(!label.hidden){
        const line=p.name+'  ·  '+(p.dead?'×':clamp(Math.round(p.hp),0,100))
        if(label.textContent!==line)label.textContent=line
        label.style.left=(point.x+1)*50+'%'
        label.style.top=(1-point.y)*50+'%'
        label.style.borderBottom='2px solid '+(p.team===net.team?'#41decf':'#ff496e')
      }
    }
  }
}
