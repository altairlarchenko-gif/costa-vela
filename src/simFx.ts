import * as T from 'three'
const V=T.Vector3
const axis=new V(0,1,0)
const matrix=new T.Matrix4(),q=new T.Quaternion(),scale=new V(),at=new V(),along=new V(),color=new T.Color()
type Spark={p:T.Vector3,v:T.Vector3,time:number,max:number}
function alphaMap(radial:boolean){
  const cvs=document.createElement('canvas')
  cvs.width=cvs.height=64
  const ctx=cvs.getContext('2d')!
  const gradient=radial?ctx.createRadialGradient(32,32,3,32,32,32):ctx.createLinearGradient(0,0,64,0)
  gradient.addColorStop(0,radial?'#ffffff':'#ffffff00')
  gradient.addColorStop(radial?.46:.13,'#ffffffdb')
  gradient.addColorStop(radial?.75:.87,'#ffffff8b')
  gradient.addColorStop(1,'#ffffff00')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,64,64)
  return new T.CanvasTexture(cvs)
}

/** Each batch has a hard limit so long sessions and gunfights don't accumulate draw calls. */
export class Effects {
  private contacts:T.InstancedMesh
  private sparks:Spark[]=[]
  private hot:T.InstancedMesh
  private streak:T.InstancedMesh
  private tracks:T.InstancedMesh
  private track=0
  private lastL=new V(Infinity,0,0)
  private lastR=new V()
  private rays:{a:T.Vector3,b:T.Vector3,t:number}[]=[]
  light=new T.SpotLight(0xfff6dc,0,48,.54,.63,1.72)
  constructor(private scene:T.Scene){
    const batch=(geometry:T.BufferGeometry,material:T.Material,n:number)=>{
      const m=new T.InstancedMesh(geometry,material,n)
      m.count=0
      m.frustumCulled=false
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      scene.add(m)
      return m
    }
    const flat=()=>new T.PlaneGeometry(1,1).rotateX(-Math.PI*.5)
    const mat=(opacity:number,map:T.Texture)=>new T.MeshBasicMaterial({map,color:0x0b0912,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
    this.contacts=batch(flat(),mat(.54,alphaMap(true)),144)
    this.tracks=batch(flat(),mat(.54,alphaMap(false)),160)
    const glow=()=>new T.MeshBasicMaterial({color:0xffffff,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false})
    this.hot=batch(new T.OctahedronGeometry(1),glow(),125)
    this.streak=batch(new T.CylinderGeometry(.6,1,1,4),glow(),18)
    scene.add(this.light,this.light.target)
  }
  begin(){
    this.contacts.count=0
    this.light.intensity=0
  }
  shadow(pos:T.Vector3,width:number,length:number,yaw:number){
    if(this.contacts.count>=144||pos.y>2)return
    matrix.compose(at.set(pos.x,.056,pos.z),q.setFromAxisAngle(axis,yaw),scale.set(width,1,length))
    this.contacts.setMatrixAt(this.contacts.count++,matrix)
    this.contacts.instanceMatrix.needsUpdate=true
  }
  skid(p:T.Vector3,yaw:number,width:number,length:number,drift:boolean){
    if(!drift){this.lastL.x=Infinity;return}
    if(Math.hypot(p.x-this.lastL.x,p.z-this.lastL.z)>10){
      this.lastL.set(p.x+Math.sin(yaw)*length*.32-Math.cos(yaw)*width*.39,.049,p.z+Math.cos(yaw)*length*.32+Math.sin(yaw)*width*.39)
      this.lastR.set(p.x+Math.sin(yaw)*length*.32+Math.cos(yaw)*width*.39,.049,p.z+Math.cos(yaw)*length*.32-Math.sin(yaw)*width*.39)
      return
    }
    for(const s of [-1,1]){
      const start=s<0?this.lastL:this.lastR
      const end=at.set(p.x+Math.sin(yaw)*length*.32+s*Math.cos(yaw)*width*.39,.049,p.z+Math.cos(yaw)*length*.32-s*Math.sin(yaw)*width*.39)
      const d=start.distanceTo(end)
      if(d<.26)continue
      const angle=Math.atan2(end.x-start.x,end.z-start.z)
      along.lerpVectors(start,end,.5)
      matrix.compose(along,q.setFromAxisAngle(axis,angle),scale.set(.31,1,d+.07))
      this.tracks.setMatrixAt(this.track++%160,matrix)
      this.tracks.count=Math.min(160,this.track)
      this.tracks.instanceMatrix.needsUpdate=true
      start.copy(end)
    }
  }
  fire(a:T.Vector3,b:T.Vector3){
    if(this.rays.length<18)this.rays.push({a:a.clone(),b:b.clone(),t:.078})
    this.burst(a,4,.093,1.8)
  }
  burst(p:T.Vector3,n=12,life=.38,speed=6){
    for(let k=0;k<n&&this.sparks.length<125;k++){
      const max=(.55+Math.random()*.8)*life
      this.sparks.push({p:p.clone(),v:new V(Math.random()-.5,Math.random()*.85,Math.random()-.5).multiplyScalar(speed),time:max,max})
    }
  }
  end(dt:number){
    this.hot.count=0
    this.streak.count=0
    for(let k=this.sparks.length-1;k>=0;k--){
      const s=this.sparks[k]
      const t=s.time/s.max
      const size=(s.max<.13?.092:.039)*t
      q.setFromUnitVectors(axis,along.copy(s.v).normalize())
      matrix.compose(s.p,q,scale.set(size,size*2.3,size))
      this.hot.setMatrixAt(this.hot.count,matrix)
      this.hot.setColorAt(this.hot.count++,color.setRGB(1.5*t,t*.67,t*t*.21))
      s.v.y-=dt*12
      s.p.addScaledVector(s.v,dt)
      s.time-=dt
      if(s.time<=0)this.sparks.splice(k,1)
    }
    for(let k=this.rays.length-1;k>=0;k--){
      const r=this.rays[k]
      const d=along.subVectors(r.b,r.a).length()
      if(d>0){
        const w=.007
        q.setFromUnitVectors(axis,along.normalize())
        matrix.compose(at.lerpVectors(r.a,r.b,.5),q,scale.set(w,d,w))
        this.streak.setMatrixAt(this.streak.count,matrix)
        this.streak.setColorAt(this.streak.count++,color.setRGB(.9,.65,.31).multiplyScalar(r.t*10))
      }
      r.t-=dt
      if(r.t<=0)this.rays.splice(k,1)
    }
    for(const m of [this.hot,this.streak]){
      m.instanceMatrix.needsUpdate=true
      if(m.instanceColor)m.instanceColor.needsUpdate=true
    }
  }
  dispose(){
    for(const mesh of [this.hot,this.contacts,this.streak,this.tracks]){
      this.scene.remove(mesh)
      const mat=mesh.material as T.MeshBasicMaterial
      mat.map?.dispose()
      mat.dispose()
      mesh.geometry.dispose()
      mesh.dispose()
    }
    this.scene.remove(this.light,this.light.target)
    this.light.dispose()
  }
}
