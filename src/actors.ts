import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type ActorKind = 'hero' | 'ped' | 'cop'
export type ActorState = {
  speed?: number
  crouch?: boolean
  swim?: boolean
  dead?: boolean
  jump?: boolean
  aim?: boolean
  weapon?: number
  fire?: boolean
  reload?: boolean
  pitch?: number
  outfit?: number
  seated?: boolean
}
const {sin, cos, abs, min, max, PI, sqrt, exp} = Math
const mix = T.MathUtils.lerp
const clamp = T.MathUtils.clamp
const DOWN = new T.Vector3(0,-1,0)
const TAU = 2*PI

const skins = [
  ['#131e24','#1e746e','#91c5b6','#ffa15d'],
  ['#80322c','#f79a67','#fff2cb','#ffd56b'],
  ['#eeeae1','#eeeae1','#eeeae1','#e9ae55'],
  ['#152e5b','#3975a1','#afe8df','#fa7646'],
  ['#383339','#383339','#383339','#c48534'],
  ['#eab872','#975345','#462c48','#fdeee1'],
  ['#212f43','#212f43','#212f43','#e8ca87']
]
const atlases = new Map<number,T.MeshStandardMaterial>()
// One textile atlas and one draw call per character, shared by outfit.
function clothing(style: number) {
  const cached = atlases.get(style)
  if (cached) return cached
  const [ground, frond, light, flower] = skins[style]
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const ctx=c.getContext('2d')!
  ctx.fillStyle=ground
  ctx.fillRect(0,0,1024,512)
  let seed=8279+style
  const rand=()=> (seed=seed*48271%2147483647)/2147483647
  if (frond !== ground) {
    // Layered hand-drawn palm print in alternating colours.
    for(let k=0;k<66;k++){
      ctx.save()
      ctx.translate((k%10)*93+rand()*50-25,Math.floor(k/10)*90+rand()*56-20)
      ctx.rotate(rand()*TAU)
      const s=.48+rand()*.79
      ctx.scale(s,s)
      ctx.strokeStyle=ctx.fillStyle=k%4?frond:light
      ctx.globalAlpha=k%4?.82:.62
      ctx.lineWidth=1.4
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.quadraticCurveTo(43,-34,126,-12)
      ctx.stroke()
      for(let j=0;j<15;j++) {
        const t=j/16+.04,x=86*t+40*t*t,y=-68*t+56*t*t
        for(const side of [-1,1]){
          const len=side*(14+30*sin(t*PI))*(.8+rand()*.4)
          const width=12+28*t
          ctx.beginPath()
          ctx.moveTo(x,y)
          ctx.quadraticCurveTo(x+4,y+len*.56,x+width,y+len)
          ctx.quadraticCurveTo(x+18,y+len*.48,x+4,y)
          ctx.fill()
        }
      }
      if(k%5===0) {
        ctx.fillStyle=flower
        ctx.globalAlpha=.88
        for(let j=0;j<8;j++){
          ctx.rotate(TAU/8)
          ctx.beginPath()
          ctx.ellipse(12,0,11,4,.32,0,TAU)
          ctx.fill()
        }
      }
      ctx.restore()
    }
  }
  if(style===6){
    ctx.save()
    ctx.translate(860,0)
    ctx.scale(-1,1)
    ctx.textAlign='center'
    ctx.font='bold 54px Arial'
    ctx.fillStyle='#f2f1da'
    ctx.fillText('POLICE',430,156)
    ctx.font='bold 17px Arial'
    ctx.fillText('C O S T A   V E L A',430,182)
    ctx.restore()
    ctx.fillStyle=flower
    ctx.beginPath()
    ctx.arc(774,140,19,0,TAU)
    ctx.fill()
  }
  ctx.fillStyle=style===2?'#c7a880':style===1?'#c3cfdb':'#ffffff'
  ctx.fillRect(860,0,38,512)
  ctx.fillStyle=style===4?'#877765':'#ffffff'
  ctx.fillRect(898,0,46,512)
  ctx.fillStyle=style===3?'#ffe0c7':style===5?'#b29580':'#ffffff'
  ctx.fillRect(944,0,56,512)
  ctx.fillStyle='white'
  ctx.fillRect(1000,0,24,512)
  const pixels=ctx.getImageData(0,0,1024,512)
  for(let k=0;k<pixels.data.length;k+=4) {
    const val=(rand()-.5)*15+((k&4)?2:-2)
    for(let j=0;j<3;j++) pixels.data[k+j]+=val
  }
  ctx.putImageData(pixels,0,0)
  const map=new T.CanvasTexture(c)
  map.flipY=false
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const result=new T.MeshStandardMaterial({
    map, vertexColors:true, roughness:.77, metalness:.025, side:T.DoubleSide
  })
  atlases.set(style,result)
  return result
}

const models:Partial<Record<'full'|'lite',Promise<T.Group>>>={}
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
function model(lite:boolean){
  const key=lite?'lite':'full'
  return models[key]??=loader.loadAsync(lite?'/assets/actors-lite.glb':'/assets/actors.glb').then(m=>m.scene)
}

const capMaterial = new T.MeshStandardMaterial({color:0x152033,roughness:.81})
const capShell = new T.SphereGeometry(1,24,12).scale(.094,.083,.124).translate(0,.213,-.022)
const capVisor = new T.SphereGeometry(1,24,8).scale(.094,.009,.093).rotateX(-.12).translate(0,.174,-.111)
const capGeometry = mergeGeometries([capShell,capVisor])

const arms: Array<T.Mesh|undefined>=[]
const reach=[0,.173,.345,.65,.79]
// Receiver, sights, grip, rails, muzzle, stock and magazine in a shared mesh.
export function armament(type: number) {
  const cached=arms[type]
  if(cached)return cached.clone()
  const metal=0x363a42, wood=0x794934, grip=0x1e2125, rail=0x525660
  const parts:T.BufferGeometry[]=[]
  const piece=(geometry:T.BufferGeometry,tint:number,x:number,y:number,z:number,rx=0)=>{
    const g=geometry.index?geometry.toNonIndexed():geometry
    const col=new T.Color(tint)
    const colors = new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<colors.length;i+=3)col.toArray(colors,i)
    g.setAttribute('color', new T.BufferAttribute(colors,3))
    parts.push(g.rotateX(rx).translate(x,y,z))
  }
  function soft(w:number,h:number,d:number,tint:number,y:number,z:number,rx=0) {
    piece(new RoundedBoxGeometry(w,h,d,1,.004),tint,0,y,z,rx)
  }
  function tube(r:number,d:number,tint:number,y:number,z:number){
    piece(new T.CylinderGeometry(r,r,d,12),tint,0,y,z,PI/2)
  }
  const pistol=type===1,short=type===2,shot=type===4
  const length=reach[type],action=pistol?.192:short?.298:.36
  soft(.036,.115,.047,grip,-.003,.002,-.24)
  soft(.041,.061,action,metal,.069,.049-action*.5)
  soft(.043,.015,action*.92,rail,.094,.043-action*.5)
  soft(.013,.012,.016,grip,.107,.022)
  soft(.01,.012,.015,metal,.107,pistol?-.121:.092-action)
  soft(.013,.009,.068,grip,.003,-.044)
  soft(.013,.041,.008,grip,.021,-.074)
  for(let j=0;j<7;j++)soft(.042,.028,.004,grip,.072,.032-j*.008)
  if(pistol){
    tube(.012,.056,grip,.079,-.145)
  }else{
    tube(.016,length-action+.085,grip,.075,-(length+action-.085)/2)
    tube(.021,.045,metal,.075,-length+.023)
    soft(.047,.129,.072,grip,-.018,-.117,.14)
    soft(.042,.102,.131,shot?wood:grip,.04,.164,.04)
    soft(.038,.058,.114,shot?wood:metal,.064,.086)
    if(!short) {
      soft(.054,.071,.211,shot?wood:grip,.064,-.36)
      for(let i=0;i<11;i++)soft(.057,.068,.006,shot?0x563429:metal,.058,-.293-.015*i)
      if(shot)tube(.016,.234,rail,.044,-.569)
      else {
        soft(.03,.04,.085,grip,.114,-.07)
        tube(.025,.161,rail,.145,-.07)
        tube(.029,.037,grip,.145,-.154)
      }
    }
  }
  const gun=new T.Mesh(mergeGeometries(parts),
    new T.MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:.66}))
  gun.castShadow=true
  arms[type]=gun
  return gun.clone()
}

type Side = {
  side:number, upper:T.Bone, lower:T.Bone, hand:T.Bone,
  thigh:T.Bone, calf:T.Bone, shoe:T.Bone
}
const direction=new T.Vector3(),elbow=new T.Vector3(),target=new T.Vector3()
const inverse=new T.Quaternion(),rotA=new T.Quaternion(),rotB=new T.Quaternion()

// Two-bone arm solve in spine coordinates. The elbow pole vector provides
// independent outward clearance for each wrist and the supporting forearm.
function hold(b:Side,point:T.Vector3,amount:number){
  direction.copy(point).sub(b.upper.position)
  const d=clamp(direction.length(),.087,.5668)
  direction.normalize()
  const x=(d*d+.287*.287-.28*.28)/(2*d)
  const h=sqrt(max(0,.287*.287-x*x))
  elbow.set(b.side*.8,-1,.25)
  elbow.addScaledVector(direction,-direction.dot(elbow)).normalize().multiplyScalar(h).addScaledVector(direction,x)
  direction.multiplyScalar(d).sub(elbow).normalize()
  rotA.setFromUnitVectors(DOWN,elbow.normalize())
  rotB.setFromUnitVectors(DOWN,direction).premultiply(inverse.copy(rotA).invert())
  b.upper.quaternion.slerp(rotA,amount)
  b.lower.quaternion.slerp(rotB,amount)
  inverse.copy(b.upper.quaternion).multiply(b.lower.quaternion).invert()
  b.hand.quaternion.slerp(inverse,amount*.98)
}

export function makeActor(kind:ActorKind='hero',variant=0){
  const root=new T.Group(),muzzle=new T.Object3D(),grip=new T.Group()
  const hero=kind==='hero',cop=kind==='cop'
  const seed=abs(variant|0)
  const shape=hero?1:.94+(seed*7%11)*.01
  root.scale.set(shape*(hero?1:.93+.05*(seed%4)),shape,shape)
  root.add(grip)
  grip.add(muzzle)
  let body:T.SkinnedMesh|undefined,hips:T.Bone,spine:T.Bone,head:T.Bone
  let gun:T.Mesh|undefined
  let style=cop?6:seed%6
  let weapon=0,phase=0,time=seed*.54,hidden=false
  let run=0,step=0,crouch=0,swim=0,fall=0,air=0,aim=0,armed=0,load=0,kick=0
  const sides:Side[]=[]
  const ready=model(!hero).then(source=>{
    if(hidden)return
    const instance=clone(source)
    const bone=(name:string)=>instance.getObjectByName(name) as T.Bone
    body=instance.getObjectByName('Body') as T.SkinnedMesh
    body.material=clothing(style)
    body.castShadow=hero||cop
    body.receiveShadow=true
    body.boundingSphere=new T.Sphere(new T.Vector3(0,.91,0),1.68)
    hips=bone('Hips')
    spine=bone('Spine')
    head=bone('Head')
    if(cop)head.add(new T.Mesh(capGeometry,capMaterial))
    for(const d of ['L','R']){
      sides.push({side:d==='L'?-1:1,upper:bone('UpperArm'+d),lower:bone('LowerArm'+d),
        hand:bone('Hand'+d),thigh:bone('Thigh'+d),calf:bone('Calf'+d),shoe:bone('Shoe'+d)})
    }
    spine.add(grip)
    root.add(instance)
    update(0,{weapon})
  })
  ready.catch(error=>console.error('Ошибка загрузки персонажа',error))
  function update(dt:number,state:ActorState={}){
    const speed=abs(state.speed||0)
    const pose=state.seated?1:0
    const k=1-exp(-dt*13),fast=1-exp(-dt*21)
    run=mix(run,clamp((speed-2.1)/3.7,0,1),k)
    step=mix(step,min(1,speed/.78),k)
    crouch=mix(crouch,state.crouch?1:0,k)
    swim=mix(swim,state.swim?1:0,k)
    air=mix(air,state.jump?1:0,k)
    fall=state.dead?min(1,fall+dt*1.65):0
    const dead=fall*fall*(3-2*fall)
    const pitch=clamp(state.pitch||0,-1.13,1.13)
    aim=mix(aim,state.aim?1:0,fast)
    load=state.reload?min(1,load+dt*.89):0
    const reloading=state.reload?.32+.68*sin(load*PI):0
    kick=state.fire?1:max(0,kick-dt*7.5)
    const requested=pose||state.swim||state.dead?0:clamp((state.weapon||0)|0,0,4)
    armed=mix(armed,requested?1:0,fast)
    if(weapon!==requested){
      if(gun)grip.remove(gun)
      weapon=requested
      gun=weapon?armament(weapon):undefined
      if(gun)grip.add(gun)
      muzzle.position.set(0,.077,-reach[weapon])
    }
    const fabric=cop?6:abs((state.outfit??seed)|0)%6
    if(style!==fabric){
      style=fabric
      if(body)body.material=clothing(style)
    }
    if(!body)return
    time+=dt
    const cadence=mix(min(1.18,.46+speed*.245),min(1.78,.97+speed*.113),run)
    phase=(phase+TAU*dt*cadence*step)%TAU
    const walk=step*(1-air)*(1-swim)*(1-pose)*(1-dead)
    const stride=sin(phase)*walk
    const lift=(1-cos(2*phase))*.5*walk
    const idle=sin(time*2.48)
    const height=.968+idle*.004-lift*mix(.034,.062,run)-.326*crouch-.063*air
    hips.position.set(.021*stride,.0,0)
    hips.position.y=mix(mix(mix(height,.85,pose),.021,swim),.125+.14*sin(dead*PI),dead)
    hips.position.z=.084*crouch+.124*dead
    hips.rotation.set(-1.49*swim+1.53*dead,.093*stride-.14*dead,.038*stride+.19*dead)
    const lean=-(.025+walk*(.065+.16*run)+.31*crouch+.26*pose+.12*air)
    spine.rotation.set(lean*(1-dead)+.016*idle+.17*swim-.105*dead+.32*pitch*aim,
      -.2*stride*(1-armed)+.12*armed-.2*dead,.025*stride-.16*dead)
    head.rotation.set(-lean*.78+.007*idle+.57*swim+.6*pitch*aim-.18*dead,
      .103*stride+.071*sin(time*.91)*(1-aim)-.1*armed+.59*dead,.035*cos(time*1.1))
    const pistol=weapon===1
    grip.rotation.set(mix(-.62,.015,aim)+pitch*aim*.68-lean+.18*kick+.66*reloading,-.12,.12*reloading+.59*reloading)
    grip.position.set(mix(.18,.128,aim),mix(.18,.376,aim)+.12*pitch*aim+.027*kick-.19*reloading,
      mix(-.316,pistol?-.532:-.389,aim)+.047*kick+.114*reloading)
    for(const b of sides){
      const s=b.side
      const swing=s*stride
      const swingPhase=phase+(s<0?PI:0)
      const recovery=max(0,cos(swingPhase))*walk
      const knee=.11+.088*walk+recovery*(.45+.92*run)
      let thigh=.06+swing*(.45+.41*run)+knee*.31
      let calf=-knee
      let foot=-(thigh+calf)*.72-.43*recovery*run
      thigh=mix(thigh,.92+.29*swing+.13*s,crouch)
      calf=mix(calf,-1.7-.16*s-.24*recovery,crouch)
      foot=mix(foot,.68+.12*s,crouch)
      thigh=mix(thigh,.56+.42*s,air)
      calf=mix(calf,-.94+.23*s,air)
      thigh=mix(thigh,.31*sin(time*6)*s,swim)
      calf=mix(calf,-.32-.29*cos(time*6)*s,swim)
      thigh=mix(thigh,1.39,pose)
      calf=mix(calf,-1.53,pose)
      foot=mix(foot,.11,pose)
      b.thigh.rotation.set(mix(thigh,.18+.13*s,dead),s*.035,s*(.024+.28*pose+.13*crouch+.19*dead))
      b.calf.rotation.x=mix(calf,-.25-.17*s,dead)
      b.shoe.rotation.set(mix(foot,.16,dead),-s*(.1+.37*dead),0)
      const armSwing=-swing*(.43+.36*run)
      const stroke=time*3.7+(s<0?PI:0)
      b.upper.rotation.set(mix(armSwing-.18-.31*run*walk+.27*crouch,-.19,dead),
        -.06*s,s*(.135+.15*walk+.43*air+dead*(1.02-.35*s)))
      if(swim>.01)b.upper.rotation.x=mix(b.upper.rotation.x,PI*.92+1.57*cos(stroke),swim)
      b.lower.rotation.set(mix(.33+walk*(.15+.83*run)+.48*air-.11*swing,.28+s*.16,dead),0,-s*.144)
      b.hand.rotation.set(-.083-.18*armed,0,s*.08)
      if(weapon){
        const left=s<0
        target.set(left?-.044:.024, left&&!pistol?.043:.061,left?(pistol?-.034:weapon===2?-.174:-.278):.006)
        if(left&&reloading)target.z+=.115*reloading
        target.applyQuaternion(grip.quaternion).add(grip.position)
        if(left)target.y-=(.15*reloading+.22*sin(PI*load))
        hold(b,target,armed)
      }else if(pose)hold(b,target.set(.275*s,.18,-.473),1)
    }
  }
  function dispose(){
    hidden=true
    body?.skeleton.dispose()
    root.removeFromParent()
    root.clear()
  }
  return {root,update,muzzle,dispose,ready}
}
