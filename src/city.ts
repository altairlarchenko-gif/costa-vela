import * as T from 'three'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {getBlock,rand, type Obstacle,type Block} from './cityData'
import {Geo,palmModel,street,trafficLights,lamps} from './cityGeo'
import {building,crane} from './cityLots'
export {POIS,district,isWater,obstaclesNear} from './cityData'

const white=0xffffff, concrete=0xcac2ba

// Soft contact shading remains visible even with realtime shadow maps disabled.
function contactShadows(data:Block) {
  const positions:number[]=[],rgba:number[]=[],idx:number[]=[]
  function halo(x:number,z:number,w:number,d:number,y:number,r:number,alpha:number){
    const off=positions.length/3
    for(let i=0;i<8;i++){
      const a=i*Math.PI*.25,dx=Math.cos(a),dz=Math.sin(a)
      const px=x+(Math.abs(dx)<.25?0:Math.sign(dx)*w*.5)
      const pz=z+(Math.abs(dz)<.25?0:Math.sign(dz)*d*.5)
      positions.push(px,y,pz,px+r*dx,y,pz+r*dz)
      rgba.push(.012,.006,.028,alpha,.012,.006,.028,0)
      const j=off+2*i,k=off+2*((i+1)%8)
      idx.push(j,k,k+1,j,k+1,j+1)
    }
    idx.push(off+2,off+14,off+10,off+10,off+6,off+2)
  }
  for(const palm of data.palms) {
    const y=data.zone==='beach' && palm.x>120?.022:.044
    halo(palm.x,palm.z,.3,.3,y,1.23,.59)
    halo(palm.x,palm.z,.46,.46,y,3.5,.17)
  }
  for(const c of data.cover)halo(c.x,c.z,c.w,c.d,.042,.91,.58)
  for(const l of data.lots){
    halo(l.x,l.z,l.w,l.d,.031,4.2,.36)
    halo(l.x,l.z,l.w,l.d,.032,.91,.42)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
  g.setIndex(idx)
  return g
}
function planter(g:Geo,o:Obstacle) {
  const {x,z,w,d}=o
  const seed=rand(34+Math.round(x+z))
  for(let i=0;i<22;i++){
    const tx=x+(seed()-.5)*(w-.3),tz=z+(seed()-.5)*(d-.3)
    const a=seed()*Math.PI*2,u=Math.sin(a),v=Math.cos(a)
    const h=1.19+seed()*.23
    const col=[0x65843c,0x91a040,0x42632e,0x294928][i%4]
    g.quad([tx-.11*u,.88,tz-.11*v],[tx+.11*u,.88,tz+.11*v],[tx+.27*v,h,tz-.27*u],[tx+.27*v,h,tz-.27*u],col,-1,0,1,1,.47)
  }
}
function cableBridge(g:Geo,x:number,z:number){
  const col=0xe4e0d9
  for(const s of [-1,1]){
    const y=z+s*8.4
    g.beam([x,0,y],[x,42,z+s*5.4],1.09,col,-1,0,6,.81)
    g.box(x,42,z+s*5.4,.32,.49,.32,0xff5f45,-1,4)
    for(const j of [-1,1]){
      for(let t=0;t<6;t++){
        g.beam([x,41-t*2.8,z+s*(5.45+t*.185)],[x+j*(55-t*7.95),.68,y],.073,0xe1dfda,-1,0,3)
      }
    }
  }
  g.box(x,10.7,z,1.83,1.42,15.88,col)
  g.box(x,35.7,z,1.54,1.13,11.73,col)
}

function causeway(g:Geo,x:number,z:number){
  g.box(x,-1.5,z,120,1.48,18,concrete)
  for(const s of [-1,1]) {
    g.box(x,.02,z+s*8.26,120,.7,.64,concrete)
    g.box(x,.89,z+s*8.26,120,.1,.21,0x45505c)
    for(let a=-54;a<=54;a+=12){
      g.box(x+a,.7,z+s*8.26,.17,.25,.16,0x4c585d)
      g.box(x+a,.85,z+s*8.11,.23,.12,.12,0xffbb61,-1,4)
    }
  }
}
function umbrellas(g:Geo,x:number,z:number,lod:number){
  for(let a=0;a<6;a++){
    const p=x+38+(a%2)*8,q=z+18+a*16
    const col=[0xf9ad4a,0x16a2bd,0xf65949][a%3]
    g.beam([p,0,q],[p,2.33,q],.036,0x79675e)
    const n=lod===0?12:6
    for(let k=0;k<n;k++){
      const u=k*Math.PI*2/n,v=(k+1)*Math.PI*2/n
      g.quad([p+Math.cos(v)*1.54,1.84,q+Math.sin(v)*1.54],[p+Math.cos(u)*1.54,1.84,q+Math.sin(u)*1.54],[p,2.35,q],[p,2.35,q],k%2?white:col)
    }
    g.slab(p+.73,.022,q+1.04,1.87,.74,col)
    g.slab(p-.47,.021,q-1.12,1.87,.74,0xfee3bd)
  }
}
function cover(g:Geo,o:Obstacle){
  const {x,z,w,h,d}=o
  if(h>3){
    for(const a of [-1,1])for(const b of [-1,1])g.box(x+a*1.51,0,z+b*1.51,.13,1.36,.13,0x539b9b)
    g.box(x,1.31,z,w,.17,d,0x5cb1ad)
    g.box(x,1.48,z,w-.56,1.12,d-.56,0xff977d,8)
    g.box(x,2.6,z,w-.58,.83,d-.58,0xa7dfe2,9,2)
    g.box(x,3.41,z,w+.68,.23,d+.64,0x64bdd0)
    g.beam([x,3.62,z],[x,5.42,z],.048,0xdcdbb7)
    g.box(x+.51,4.7,z,1,.69,.02,0xe84633)
    return
  }
  g.box(x,.01,z,w,.52,d,0xccb9a5,11)
  g.box(x,.52,z,w+.09,.11,d+.09,0xf4e6d2)
  g.box(x,.63,z,w-.14,.36,d-.14,white,13)
}

function blockMesh(i:number,j:number,lod:number) {
  const data=getBlock(i,j),g=new Geo(),x=i*120,z=j*120
  const beach=i===1,bridge=j===-4 && i>=1 && i<=3
  const glades=data.zone==='glades',sea=data.zone==='sea'
  const road=(!beach || bridge)
  if(sea&&!bridge)return
  if(!sea){
    if(i===4||i===5){
      // Island roads stop at the quay.
      g.slab(x+60,-.064,z+60,120,120,0xd6c7a1,2)
    }
    if(!beach){
      const grass=['country','res','villas','isle'].includes(data.zone)
      if(!glades){
        const count=lod===0?6:lod===1?3:1
        const m=104/count
        for(let a=0;a<count;a++)for(let b=0;b<count;b++){
          g.slab(x+8+(a+.5)*m,.012,z+8+(b+.5)*m,m,m,white,grass?3:1)
        }
      }
      if(lod<3||glades||grass){
        for(const side of [-1,1]){
          const t=60+side*49
          const n=lod<2?9:1
          for(let k=0;k<n;k++){
            const long=8+104*(k+.5)/n
            g.slab(x+t,.029,z+long,6,104/n,white,1)
            g.slab(x+long,.032,z+t,104/n,6,white,1)
          }
          if(lod<2){
            g.box(x+t+side*2.78,-.024,z+60,.36,.087,104,concrete)
            g.box(x+60,-.025,z+t+side*2.78,104,.087,.36,concrete)
          }
        }
      }
      if(i===-20||j===-20||j===19||i===5)g.slab(x+60,-.056,z+60,120,120,0x999999,0)
    } else{
      const start=bridge?9:0, end=j===-5?111:120
      const n=lod===0?7:3
      for(let a=0;a<n;a++){
        const s=(end-start)/n
        g.slab(x+14,.012,z+start+(a+.5)*s,12,s,white,1)
        for(let k=0;k<2;k++) {
          g.slab(x+31+k*22,.001,z+start+(a+.5)*s,22,s,white,2)
        }
      }
      g.slab(x+14+28,-.068,z+60,44,120,white,2)
      g.slab(x+14,-.035,z+60,12,120,white,1)
      if(bridge===false && j!==-5 && lod<2)umbrellas(g,x,z,lod)
    }
    g.slab(x,-.015,z,16,16,white,0,1)
    street(g,x,z,false,lod)
  }
  if(bridge){
    if(i>1)cableBridge(g,x+60,z)
    causeway(g,x+60,z)
    if(sea)g.slab(x,-.015,z,16,16,white,0,1)
  }
  if(road)street(g,x,z,true,lod,false,bridge)
  if(sea)return g.finish()
  for(const lot of data.lots)building(g,lot,lod)
  if(lod<3){
    for(const b of data.cover){
      cover(g,b)
      if(lod<2&&b.h<2)planter(g,b)
    }
    for(const a of [23.5,59.5,95.5]) {
      lamps(g,x+8.92,z+a,-1,lod)
      if(!beach)lamps(g,x+111.06,z+a,1,lod)
    }
    if(!beach && lod<2){
      trafficLights(g,x+111,z+9,-1)
      trafficLights(g,x+9,z+111,1)
    }
  }
  if(data.zone==='port' && i===0)crane(g,x+91,z+60,lod)
  if(data.zone==='airport' && i===-8){
    g.slab(x+60,.045,z+60,63,120,white,0)
    for(let n=0;n<6;n++)g.slab(x+60,.063,z+10+n*20,.56,10,white)
    for(const s of [-1,1])g.slab(x+60+s*29,.06,z+60,.28,120,white)
  }
  return g.finish()
}

type Tile={lod:number,i:number,j:number,mesh:T.Mesh,palms?:T.InstancedMesh,ao?:T.Mesh,box:T.Box3}
type Request={i:number,j:number,d:number,lod:number}

function material(clock:{value:number},rain:{value:number},night:{value:number},fast=false){
  const m = fast ? new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}) : new T.MeshStandardMaterial({vertexColors:true, side:T.DoubleSide, roughness:.84})
  m.onBeforeCompile=shader=>{
    shader.uniforms.cvClock=clock
    shader.uniforms.cvWet=rain
    shader.uniforms.cvNight=night
    shader.vertexShader='attribute float surface; varying float vSurface; uniform float cvClock;\n'+shader.vertexShader
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vSurface=surface;
      #ifdef USE_INSTANCING
        if (surface > 4.5) {
          float phase = instanceMatrix[3].x * 0.43 + instanceMatrix[3].z * 0.61;
          float weight=length(position.xz-vec2(.79,.24))*.043;
          transformed.x += weight*sin(cvClock*2.5 + phase+position.z*.32);
          transformed.y += weight*cos(cvClock*1.7 + phase+position.x*.55);
        }
      #endif
    `)
    shader.fragmentShader='varying float vSurface; uniform float cvWet,cvNight;\n'+shader.fragmentShader
    if(fast)shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      if(vSurface > 2.5 && vSurface < 4.5) totalEmissiveRadiance += diffuseColor.rgb * (.64 + cvNight*2.2);
      if(vSurface > .5 && vSurface < 1.5) diffuseColor.rgb*=1.-.4*cvWet;
      if(vSurface > 1.5 && vSurface < 2.5 && diffuseColor.r > diffuseColor.b*1.28 && diffuseColor.r>.29) totalEmissiveRadiance += diffuseColor.rgb*cvNight;
    `)
    else shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      bool road = vSurface > 0.5 && vSurface < 1.5;
      bool glass = vSurface > 1.5 && vSurface < 2.5;
      if(road){
        roughnessFactor = mix(.66,.13+min(.38,diffuseColor.r), cvWet);
        diffuseColor.rgb*=1.-.46*cvWet;
      } else if (glass && diffuseColor.r < .46) roughnessFactor = .18;
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      if(vSurface > 2.5 && vSurface < 4.5) totalEmissiveRadiance += diffuseColor.rgb * (.64 + cvNight*2.2);
      else if(glass && diffuseColor.r > diffuseColor.b*1.28 && diffuseColor.r>.29) totalEmissiveRadiance += diffuseColor.rgb*cvNight;
    `)
  }
  return m
}

export class City {
  private tiles=new Map<number,Tile>()
  private palmGeo=[palmModel(0),palmModel(1),palmModel(2)]
  private shade=new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,vertexColors:true,depthWrite:false,forceSinglePass:true})
  private clock={value:0}
  private rain={value:0}
  private night={value:0}
  private mat=material(this.clock,this.rain,this.night)
  private basic=material(this.clock,this.rain,this.night,true)
  private requests:Request[]=[]
  private lastX=Infinity
  private lastZ=Infinity
  private quality=-1
  private cancelled=false
  private cameraFrustum=new T.Frustum()
  private projection=new T.Matrix4()
  private visibilityTimer=0
  private blockers:T.Box3[]=[]
  private ray=new T.Ray()
  private point=new T.Vector3()
  private boxPoint=new T.Vector3()

  readonly ready:Promise<void>
  constructor(private scene:T.Scene,renderer?:T.WebGLRenderer) {
    this.ready=this.load(renderer)
  }
  private async load(renderer?:T.WebGLRenderer){
    const url=import.meta.env.BASE_URL+'assets/'
    let atlas:T.Texture|undefined
    if(renderer){
      const k=new KTX2Loader().setTranscoderPath(url).setWorkerLimit(1)
      try{
        k.detectSupport(renderer)
        atlas=await k.loadAsync(url+'city.ktx2')
      } catch {
        // JPEG fallback for unsupported compression, sandboxed workers and legacy GPUs.
      } finally { k.dispose() }
    }
    atlas??=await new T.TextureLoader().loadAsync(url+'city.jpg')
    if(this.cancelled){atlas.dispose();return}
    atlas.flipY=false
    atlas.colorSpace=T.SRGBColorSpace
    atlas.anisotropy=renderer?4:1
    atlas.needsUpdate=true
    this.basic.map=this.mat.map=atlas
    this.basic.needsUpdate=this.mat.needsUpdate=true
  }
  private remove(t:Tile){
    this.scene.remove(t.mesh)
    if(t.palms)t.palms.dispose()
    t.ao?.geometry.dispose()
    t.mesh.geometry.dispose()
    this.tiles.delete(t.i*100+t.j)
  }
  private add(req:Request){
    const {i,j,lod}=req,id=i*100+j
    const old=this.tiles.get(id)
    const geo=blockMesh(i,j,this.quality===0?Math.max(lod,1):lod)
    if (!geo)return
    const mesh=new T.Mesh(geo,this.quality<=1?this.basic:this.mat)
    mesh.name='Квартал '+i+', '+j
    mesh.receiveShadow=lod<3
    mesh.castShadow=lod<2
    const t:Tile={i,j,lod,mesh,box:geo.boundingBox!.clone()}
    const data=getBlock(i,j)
    const palms=data.palms
    if(lod<2 && palms.length && data.zone!=='glades'){
      t.ao=new T.Mesh(contactShadows(data),this.shade)
      mesh.add(t.ao)
    }
    if(palms.length && lod<4){
      const treeGeo=this.palmGeo[Math.min(lod+(this.quality<=1?1:0),2)]
      const cluster=new T.InstancedMesh(treeGeo,mesh.material,palms.length)
      const m=new T.Matrix4(),rng=rand(id*873)
      for(let a=0;a<palms.length;a++){
        const p=palms[a],scale=p.h*.1
        m.makeRotationY(rng()*Math.PI*2)
        m.scale(new T.Vector3(.92,scale,.92))
        m.setPosition(p.x,0,p.z)
        cluster.setMatrixAt(a,m)
      }
      cluster.computeBoundingBox()
      t.box.union(cluster.boundingBox!)
      cluster.castShadow=lod<2
      t.palms=cluster
      mesh.add(cluster)
    }
    if(old)this.remove(old)
    this.scene.add(mesh)
    this.tiles.set(id,t)
  }
  private schedule(x:number,z:number,q:number) {
    const range=[310,375,470,570,655,780][q]??475
    const retained=new Set<number>()
    const queue:Request[]=[]
    for(let i=Math.max(-20,Math.floor((x-range)/120));i<=Math.min(5,Math.floor((x+range)/120));i++){
      for(let j=Math.max(-20,Math.floor((z-range)/120));j<=Math.min(19,Math.floor((z+range)/120));j++){
        if(i>=2 && i<=3 && j!==-4 || i>=4 && j!==-4 && j!==-5)continue
        const dx=i*120+(i===1?30:57)-x,dz=j*120+58-z
        const d=Math.hypot(dx,dz)
        if(d>range+44)continue
        const id=i*100+j
        retained.add(id)
        const old=this.tiles.get(id)
        const cut=[q<=0?42:85+q*4,118+q*13,176+q*22,239+q*33]
        let lod=0
        for(let n=0;n<4;n++)if(d>cut[n]+(old&&old.lod<=n?13:0))lod++
        if(old?.lod!==lod || this.quality!==q)queue.push({i,j,d,lod})
      }
    }
    for(const [id,t] of this.tiles)if(!retained.has(id))this.remove(t)
    this.requests=queue.sort((a,b)=>b.d-a.d)
    this.lastX=x;this.lastZ=z;this.quality=q
    this.blockers=[]
    for(let i=Math.floor((x-105)/120);i<=Math.floor((x+105)/120);i++){
      for(let j=Math.floor((z-105)/120);j<=Math.floor((z+105)/120);j++){
        for(const lot of getBlock(i,j).lots){
          if(lot.poi!==-1||lot.h<17||lot.type==='containers')continue
          const {x:a,z:b,w,d,h}=lot
          this.blockers.push(new T.Box3(new T.Vector3(a-w*.32,.01,b-d*.32),new T.Vector3(a+w*.32,h-.34,b+d*.32)))
        }
      }
    }
  }
  private hidden(b:T.Box3,eye:T.Vector3) {
    // Conservative test: a single solid building must cover all eight corners.
    this.ray.origin.copy(eye)
    next:for(const obstruction of this.blockers){
      if(obstruction.intersectsBox(b)||obstruction.containsPoint(eye))continue
      for(let n=0;n<8;n++){
        this.point.set(n&1?b.min.x:b.max.x,n&2?b.min.y:b.max.y,n&4?b.min.z:b.max.z)
        this.ray.direction.subVectors(this.point,eye).normalize()
        if(!this.ray.intersectBox(obstruction,this.boxPoint)||this.boxPoint.distanceToSquared(eye)>=this.point.distanceToSquared(eye))continue next
      }
      return true
    }
    return false
  }
  update(x:number,z:number,time:number,quality:number,wet:number,night:number,camera?:T.Camera){
    this.clock.value=time
    this.rain.value=wet
    this.night.value=night
    if(Math.abs(this.lastX-x)>17||Math.abs(this.lastZ-z)>17||quality!==this.quality)this.schedule(x,z,quality)
    const start=performance.now()
    while(this.requests.length){
      if(this.requests.at(-1)!.d>153 && performance.now()-start>=2.3)break
      this.add(this.requests.pop()!)
    }
    if(camera && time>=this.visibilityTimer){
      camera.updateMatrixWorld()
      this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      this.cameraFrustum.setFromProjectionMatrix(this.projection)
      for(const t of this.tiles.values()){
        t.mesh.visible=t.lod<2 || !this.cameraFrustum.intersectsBox(t.box) || !this.hidden(t.box,camera.position)
      }
      this.visibilityTimer=time+.15
    }
  }
  dispose(){
    this.cancelled=true
    for(const t of this.tiles.values())this.remove(t)
    for(const g of this.palmGeo)g.dispose()
    this.mat.map?.dispose()
    this.mat.dispose()
    this.basic.dispose()
    this.shade.dispose()
  }
}
