import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'

export type VehicleKind = 'sport'|'sedan'|'suv'|'truck'|'bike'|'police'|'boat'|'heli'
export type VehicleOpts = {speed?:number, steer?:number, door?:number, lights?:boolean, brake?:boolean, signal?:number, siren?:boolean, damage?:number, interior?:boolean}
type VehicleData = {
  name:string, kind:VehicleKind, color:number, width:number, length:number, height:number, speed:number,
  nose:number, rear:number, belt:number, wind:number, brow:number, roof:number, tail:number,
  wheel:number, track:number, style:string
}
// Longitudinal stations measured as fractions of half-length. Heights in metres.
function model(name:string,kind:VehicleKind,color:number,speed:number,
  width:number,length:number,height:number,nose=0,rear=0,belt=0,
  wind=0,brow=0,roof=0,tail=0,wheel=0,track=0,style=''):VehicleData {
  return {name,kind,color,speed,width,length,height,nose,rear,belt,wind,brow,roof,tail,wheel,track,style}
}
export const VEHICLES: VehicleData[] = [
  model('Sierra V12','sport',0x77cfcd,328,2.04,4.62,1.25,.55,.85,.825,-.48,-.076,.23,.72,.36,.615,'blade'),
  model('Arcano SE','sport',0xfc4c31,314,2.01,4.52,1.22,.59,.88,.84,-.52,-.12,.25,.54,.36,.6,'wing'),
  model('Lumen GT','sport',0xd8cebb,301,1.96,4.78,1.34,.72,.79,.89,-.34,.023,.37,.69,.37,.599,'grand'),
  model('Ciclone R','sport',0xa8c429,345,2.08,4.81,1.19,.525,.826,.81,-.48,-.1,.181,.61,.35,.588,'track'),
  model('Marina 280','sport',0x213862,264,1.86,4.23,1.29,.656,.80,.838,-.405,-.105,.177,.67,.335,.594,'open'),
  model('Tempest 70','sport',0x972528,251,1.98,4.92,1.418,.816,.902,.94,-.299,-.046,.34,.62,.35,.579,'muscle'),
  model('Riva 6S','sport',0xffca52,289,1.9,4.48,1.323,.58,.764,.82,-.422,-.068,.245,.823,.355,.609,'curve'),
  model('Vega SL','sport',0xb0b7bd,283,1.958,4.57,1.263,.626,.852,.873,-.415,-.04,.205,.58,.343,.59,'open'),
  model('Vento LX','sedan',0x34495b,230,1.875,4.78,1.435,.773,.931,.962,-.48,-.13,.385,.70,.338,.608),
  model('Avenue X','sedan',0xebecdf,243,1.956,5.28,1.525,.84,.97,1.013,-.446,-.184,.46,.736,.372,.639,'luxe'),
  model('Dahlia','sedan',0x9b2f4b,210,1.793,4.29,1.488,.732,.98,.937,-.569,-.217,.43,.812,.326,.605,'hatch'),
  model('Palma Taxi','sedan',0xffb71a,211,1.91,4.921,1.504,.81,.896,.94,-.425,-.197,.392,.665,.36,.6,'taxi'),
  model('Fresco 4','sedan',0x96b6b8,185,1.764,4.014,1.542,.799,1.04,.984,-.555,-.22,.63,.94,.327,.626,'hatch'),
  model('Imperia','sedan',0x1d2129,254,2.01,5.59,1.532,.87,.92,1,-.38,-.155,.486,.687,.374,.628,'luxe'),
  model('Bahia AWD','suv',0x868c75,212,1.936,4.736,1.73,.966,1.098,1.1,-.476,-.179,.65,.898,.395,.624,'cross'),
  model('Sendero X','suv',0x585448,216,2.034,4.86,1.964,1.185,1.195,1.221,-.41,-.247,.777,.947,.45,.65,'expedition'),
  model('Cove Sport','suv',0xf7f4f0,255,2.062,4.965,1.702,.883,1.14,1.12,-.504,-.15,.44,.83,.412,.615,'cross'),
  model('Glacier XL','suv',0x211d23,203,2.154,5.672,1.943,1.08,1.21,1.22,-.49,-.286,.737,.944,.425,.622,'rail'),
  model('Mesa 4x4','suv',0xd08038,184,1.888,4.075,1.907,1.12,1.153,1.168,-.406,-.257,.726,.945,.434,.642,'expedition'),
  model('Cabral 250','truck',0x883738,195,2.103,5.813,1.952,1.12,1.196,1.211,-.478,-.268,.189,.25,.454,.634,'pickup'),
  model('Grande HD','truck',0xa5a5a3,187,2.228,6.096,2.08,1.235,1.31,1.315,-.428,-.232,.147,.213,.486,.631,'pickup'),
  model('Courier V','truck',0xdedbd1,146,2.153,6.39,2.614,1.037,1.28,1.302,-.711,-.531,-.261,-.206,.421,.637,'freight'),
  model('Bastion SEC','truck',0x4c696e,153,2.387,6.862,2.743,1.347,1.415,1.441,-.562,-.445,-.224,-.162,.489,.663,'armor'),
  model('Saetta 9','bike',0xb93422,285,.72,2.12,1.17),
  model('Iron 830','bike',0x2f3338,208,.87,2.45,1.32),
  model('Arena 450','bike',0xf5c042,192,.82,2.21,1.3),
  model('CVPD Interceptor','police',0x141d29,268,1.993,5.033,1.485,.8,.949,.962,-.451,-.129,.37,.691,.365,.614,'patrol'),
  model('CVPD Atlas','police',0x151c24,232,2.118,5.381,1.902,1.112,1.166,1.186,-.465,-.27,.695,.903,.435,.622,'patrol'),
  model('Scia 28','boat',0xe1d7b1,119,2.48,8.46,1.486),
  model('Onda 36','boat',0x4d91ac,96,3.143,10.7,2.77),
  model('Pelican H3','heli',0xd9aa52,245,2.19,9.234,3.44),
  model('CVPD Falcon','heli',0x192639,270,2.48,10.1,3.68)
]
type V=[number,number,number]
const PI=Math.PI, TAU=2*PI, {sin,cos,abs,min,max,sqrt}=Math
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const clamp=(x:number)=>min(1,max(0,x))
const ease=(x:number)=>x*x*(3-2*x)
const col=new T.Color()
const quat=new T.Quaternion(),vec=new T.Vector3()
const cacheColors=new Map<number,number[]>()
const tire=0x15171a, black=0x0a0d12, carbon=0x252730, silver=0xa2aaaf, steel=0x59606b, ivory=0xecf5ed, red=0xcf2621
const shift=(v:V,d:V):V=>[v[0]+d[0],v[1]+d[1],v[2]+d[2]]
const along=(a:V,b:V,f:number):V=>[lerp(a[0],b[0],f),lerp(a[1],b[1],f),lerp(a[2],b[2],f)]

class Part {
  positions:number[]=[]
  indices:number[]=[]
  colors:number[]=[]
  tint:boolean
  constructor(tint=true){this.tint=tint}
  grid(nx:number,ny:number,fn:(u:number,v:number,i:number,j:number)=>V,c=ivory) {
    const base=this.positions.length/3
    if(!cacheColors.has(c))cacheColors.set(c,col.setHex(c).toArray())
    const color=cacheColors.get(c)!
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const a=base+j*(nx+1)+i
      this.positions.push(...fn(i/nx,j/ny,i,j))
      if(this.tint)this.colors.push(...color)
      if(i<nx&&j<ny)this.indices.push(a,a+1,a+nx+1,a+nx+1,a+1,a+nx+2)
    }
  }
  rect(center:V,size:V,c:number,rotation?:V) {
    const [w,h,l]=size
    if(rotation)quat.setFromEuler(new T.Euler(...rotation))
    const point=(x:number,y:number,z:number):V=>{
      vec.set((x-.5)*w,(y-.5)*h,(z-.5)*l)
      if(rotation)vec.applyQuaternion(quat)
      return [center[0]+vec.x,center[1]+vec.y,center[2]+vec.z]
    }
    for(let a=0;a<=1;a++){
      this.grid(1,1,(u,v)=>point(u,v,a),c)
      this.grid(1,1,(u,v)=>point(a,u,v),c)
      this.grid(1,1,(u,v)=>point(u,a,v),c)
    }
  }
  oval([x,y,z]:V,[w,h,l]:V,c:number,n=10){
    this.grid(n,Math.ceil(n*.57),(u,v)=>[x+w*cos(u*TAU)*sin(v*PI),y+h*cos(v*PI),z+l*sin(u*TAU)*sin(v*PI)],c)
  }
  pipe(a:V,b:V,r:number,c:number,n=6,rb=r,cap=false){
    const dir=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
    quat.setFromUnitVectors(vec.set(0,0,1),dir)
    this.grid(n,cap?3:1,(u,v,i,j)=>{
      const t=cap?+(j>1):v
      const R=cap&&(j===0||j===3)?0:lerp(r,rb,t)
      vec.set(cos(u*TAU)*R,sin(u*TAU)*R,0).applyQuaternion(quat)
      return [lerp(a[0],b[0],t)+vec.x,lerp(a[1],b[1],t)+vec.y,lerp(a[2],b[2],t)+vec.z]
    },c)
  }
  path(pts:V[],r:number,c:number,n=5) {
    for(let i=1;i<pts.length;i++)this.pipe(pts[i-1],pts[i],r,c,n)
  }
  geometry() {
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    if(this.tint)geo.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    return geo
  }
}
class Batch {
  parts = new Map<string,Part>()
  pivots = new Map<string,V>()
  seat = new T.Vector3()
  part(label:string) {
    if(!this.parts.has(label))this.parts.set(label,new Part(label.includes('trim')))
    return this.parts.get(label)!
  }
  wheel(side:number,front:number,x:number,y:number,z:number) {
    const name='wheel'+(front<0?'F':'R')+(side<0?'L':'R')
    this.pivots.set(name,[x,y,z])
    return this.part(name+' trim')
  }
}
function wheel(p:Part,s:number,r:number,b:number,id:number,low:boolean){
  const spokes=5+(id%5)
  const rr=r*([15,18,19,20,24,25,27].includes(id)?.584:.748),N=low?12:28
  // Lathe both bead and shoulder, recessed wheel face and brake rotor.
  const profile=[[0,-b],[rr,-b],[r*.928,-b],[r,-b*.72],[r,b*.71],[r*.945,b*.963],[r*.833,b],[rr,b*.949],[rr,b*.51]] as const
  p.grid(N,profile.length-1,(u,v,i,j)=>[s*profile[j][1],cos(u*TAU)*profile[j][0],sin(u*TAU)*profile[j][0]],tire)
  p.pipe([s*b*.479,0,0],[s*b*.554,0,0],rr,low?steel:0x34383e,N,rr,true)
  if(low)return
  p.pipe([s*b*.994,0,0],[s*b*.975,0,0],rr*1.057,silver,N,rr*.946)
  p.pipe([s*b*.545,0,0],[s*b*.994,0,0],rr*.955,steel,N)
  const spokeColor=[0,1,3,6,26,27].includes(id)?steel:silver
  p.pipe([s*b*.618,0,0],[s*b*.985,0,0],rr*.25,spokeColor,14,rr*.21,true)
  p.pipe([s*b*.978,0,0],[s*b*1.012,0,0],rr*.135,black,12,rr*.135,true)
  p.rect([s*b*.644,rr*.054,rr*.606],[.023,.176,.069],red)
  for(let k=0;k<spokes;k++){
    const a=TAU*k/spokes
    for(const dir of [-1,1])p.grid(2,2,(u,v)=>{
      const d=rr*(.16+v*.804),t=a+dir*v*.187+(u-.5)*(.43-v*.32)
      return [s*b*(.882+.088*sin(u*PI)+.022*v),d*cos(t),d*sin(t)]
    },spokeColor)
    p.pipe([s*b*.998,rr*.173*cos(a),rr*.173*sin(a)],[s*b*1.02,rr*.173*cos(a),rr*.173*sin(a)],.01,silver,5,.009,true)
  }
  for(const t of [-.46,0,.46])p.pipe([s*b*(t-.045),0,0],[s*b*(t+.045),0,0],r*1.002,black,N)
}

function cabin(q:Batch,id:number,x:number,y:number,z:number,low:boolean){
  const p=q.part('body trim'), B=q.part('body paint')
  // Driver eye point, dashboard, leather buckets, cluster & tachometer.
  q.seat.set(-x,y,z+.078)
  for(const side of [-1,1]){
    p.oval([side*x,y-.501,z+.12],[.251,.315,.11],carbon)
    p.oval([side*x,y-.128,z+.258],[.146,.133,.079],tire)
    if(!low){
      p.oval([side*x,y-.703,z-.119],[.238,.09,.298],tire)
      for(const k of [-1,1]){
        p.pipe([side*x+k*.199,y-.669,z+.061],[side*x+k*.173,y-.271,z+.119],.072,tire,8,.048,true)
        p.pipe([side*x+k*.099,y-.303,z+.149],[side*x+k*.099,y-.166,z+.149],.012,steel)
      }
    }
  }
  if(!low){
    z-=.171
    p.oval([0,y-.435,z-.68],[x*2.14,.206,.263],carbon,20)
    p.oval([-x,y-.271,z-.568],[.218,.099,.196],black,16)
    p.rect([0,y-.461,z-.488],[.335,.237,.073],black,[-.178,0,0])
    p.rect([0,y-.438,z-.448],[.283,.144,.01],0x235064,[-.178,0,0])
    for(let j=0;j<7;j++)p.rect([-.103+j*.036,y-.441,z-.439],[.009,.011+abs(cos(j))*.048,.008],j%2?0x6cdedc:ivory)
    for(let j=0;j<2;j++){
      const cx=-x-.069+j*.135
      p.pipe([cx,y-.306,z-.426],[cx,y-.306,z-.357],.059,steel,18,.058,true)
      p.pipe([cx,y-.306,z-.357],[cx,y-.306,z-.355],.053,black,18,.053,true)
      p.pipe([cx,y-.306,z-.349],[cx+(j?.029:-.029),y-.272,z-.349],.003,red)
      for(let k=0;k<12;k++){
        let a=k*TAU/12
        p.rect([cx+.044*cos(a),y-.306+.044*sin(a),z-.352],[.005,.005,.008],ivory)
      }
    }
    const mid:V=[-x,y-.346,z-.274]
    for(let i=0;i<26;i++){
      const pt=(n:number):V=>shift(mid,[cos(TAU*n/26)*.167,sin(TAU*n/26)*.167,-sin(TAU*n/26)*.04])
      p.pipe(pt(i),pt(i+1),.018,tire,7)
      if([0,13,19].includes(i))p.pipe(mid,pt(i),.027,steel,6,.022,true)
    }
    p.oval(mid,[.075,.057,.037],black)
    B.rect(shift(mid,[0,0,.039]),[.023,.008,.004],ivory)
    p.rect([0,y-.706,z-.143],[.226,.301,.652],carbon)
    p.pipe([0,y-.559,z-.24],[0,y-.446,z-.19],.022,silver)
    p.oval([0,y-.438,z-.19],[.039,.04,.042],black)
  }
}

function car(q:Batch,id:number,low:boolean){
  const spec=VEHICLES[id]
  const {kind,height:H,style:S,wheel:r,wind:a,brow:b,roof:c,tail:d,belt:h,track:t}=spec
  const D=spec.length/2,W=spec.width/2
  const P=q.part('body paint'),C=q.part('body trim'),G=q.part('body glass')
  const sport=kind==='sport', patrol=kind==='police', cabrio=S==='open'
  const wide=H>1.6, box=S==='armor'||S==='freight', pickup=S==='pickup'
  const base=r*(wide?.658:.413), profile=wide?.855:sport?.714:.775
  const pillar=sport?.88:.926
  const windowBottom=h+.006
  const x=(z:number)=>W*(.978+.026*cos((abs(z)-t)*PI*1.5) - (sport?.111:.079)*clamp((abs(z)-.79)/.21)**2)
  const belt=(z:number)=>h-.059*clamp((-z-.43)/.57)+.027*Math.sin((z+.12)*2)
  const drop=(z:number)=>z<a?ease(clamp((a-z)/(1+a))):ease(clamp((z-d)/(1-d)))
  const deck=(z:number)=>lerp(windowBottom,z<0?spec.nose:spec.rear,drop(z))
  const shoulder=(z:number)=>max(deck(z),belt(z)-(h-spec.nose)*drop(z)*(z<0?.939:.45),r*2.19-.63*abs(abs(z)-t))
  const arch=(z:number)=>{
    const dz=abs(abs(z)-t)*D, R=r*1.087
    return dz>R?base:r+sqrt(max(0,R*R-dz*dz))
  }
  const hinge=max(a,-t+r*1.13/D), cut=min(t-r*1.14/D,box?d-.008:pickup?d-.025:sport?.237:.092)
  const eyeZ=box?(b+c)*.5*D:pickup?-.13*D:.089*D
  const sideAt=(z:number,v:number,s:number):V=>{
    const top=shoulder(z), bottom=arch(z)
    const y=lerp(bottom,top,v)
    return [s*x(z)*(1-.045*(1-v)**3+.024*sin(PI*v)-.023*sin(2*PI*v)),y,z*D]
  }
  const upper=(z:number,u:number):V=>{
    const e=abs(u),height=shoulder(z),center=deck(z),recess=z>=a&&z<=d
    return [x(z)*u,(recess?lerp(h,height,clamp((e-pillar)/(1-pillar))):lerp(center,height,e**3)+.022*sin(PI*e))+.029*sin(PI*clamp((e-.67)/.33)),z*D]
  }
  const roofAt=(z:number,u:number):V=>[u*W*profile*(1-.045*(z-.1)**2),H-.053*u**4-.033*(z*1.38)**2,z*D]
  const windowAt=(z:number,s:number):V=>[x(z)*s*pillar,h+.007,z*D]
  const stops=[-1,a,hinge,cut,d,1]
  for(const sign of [-1,1]){
    stops.push(sign*t+r*1.097/D,sign*t-r*1.097/D)
    for(let j=0;j<=(low?7:14);j++)stops.push(sign*t+r*1.087/D*cos(j*PI/(low?7:14)))
  }
  for(let j=0;j<=(low?12:29);j++)stops.push(-1+j*2/(low?12:29))
  const zs=Array.from(new Set(stops.filter(n=>n>=-1&&n<=1))).sort((m,n)=>m-n)
  // Continuous fender strips conform to the wheel cutouts.
  for(const s of [-1,1]){
    const moving=s===-1&&!low
    const pp=moving?q.part('door paint'):P, cc=moving?q.part('door trim'):C, gg=moving?q.part('door glass'):G
    if(moving)q.pivots.set('door',sideAt(hinge,1,s))
    for(const [zStart,zEnd] of [[-1,hinge],[hinge,cut],[cut,1]]){
      const points=zs.filter(z=>z>=zStart&&z<=zEnd)
      const inDoor=zStart===hinge
      const surface=inDoor?(patrol?cc:pp):P
      surface.grid(points.length-1,low?2:7,(u,v,i)=>sideAt(points[i],v,s),ivory)
      surface.grid(points.length-1,low?1:5,(u,v,i)=>upper(points[i],s*(1-v*(1-pillar))),ivory)
      if(!low){
        const trim=inDoor?cc:C
        trim.grid(points.length-1,1,(u,v,i)=>shift(sideAt(points[i],0,s),[-s*.214*v,.002,0]),black)
        if(wide||sport)trim.grid(points.length-1,1,(u,v,i)=>shift(sideAt(points[i],v*(wide?.056:.033),s),[s*.008,0,0]),carbon)
        if(inDoor)for(const z of [hinge,cut]){
          const line=Array.from({length:8},(_,i)=>shift(sideAt(z,i/7,s),[s*.003,0,0]))
          cc.path([...line,windowAt(z,s)],.006,black,4)
        }
        if(patrol&&inDoor)trim.grid(points.length-1,1,(u,v,i)=>shift(sideAt(points[i],.527+v*.14,s),[s*.006,0,0]),0x28416a)
      }
    }
    const wheelB=sport?.143:wide?.147:.114
    for(const front of [-1,1]){
      const wx=s*(W-wheelB-.004),wz=front*t*D
      const p=low?C:q.wheel(s,front,wx,r,wz),start=p.positions.length
      wheel(p,s,r,wheelB,id,low)
      if(low)for(let k=start;k<p.positions.length;k+=3){
        p.positions[k]+=wx;p.positions[k+1]+=r;p.positions[k+2]+=wz
      }
      if(!low)C.pipe([s*(W-.36),r,wz],[s*(W-.246),r,wz],r*1.067,black,16,r*1.067,true)
    }
    const pillarTop=clamp((cut-b)/(c-b))*(c-b)+b
    const topL=roofAt(b,s), topR=roofAt(c,s), B=roofAt(pillarTop,s)
    if(!cabrio){
      gg.grid(3,2,(u,v)=>along(windowAt(lerp(a,cut,u),s),along(topL,B,u),v))
      G.grid(3,2,(u,v)=>along(windowAt(lerp(cut,d,u),s),along(B,topR,u),v))
      const rear=windowAt(d,s)
      C.pipe(windowAt(cut,s),B,.029,black)
      P.pipe(rear,topR,sport?.075:.057,ivory)
      if(sport&&!low)P.grid(4,5,(u,v)=>along(windowAt(lerp(cut+.023,d,u),s),along(B,topR,u),v*clamp(u*2.5)))
      if(wide)P.pipe(windowAt(d-.121,s),roofAt(c-.069,s),.027,black)
      C.pipe(topL,topR,.021,black)
      C.pipe(windowAt(cut,s),rear,.014,silver)
    }
    P.pipe(windowAt(a,s),topL,.034,black,6)
    cc.pipe(windowAt(a,s),windowAt(cut,s),.014,silver)
    if(!low){
      const hdl=sideAt(cut-.069,.864,s)
      cc.rect(shift(hdl,[.015*s,0,0]),[.037,.028,.157],steel)
      const mount=windowAt(hinge+.04,s),mirror=shift(mount,[.198*s,.092,.059])
      cc.pipe(mount,mirror,.021,black,7,.042)
      pp.oval(mirror,[.113,.056,.086],black)
      cc.oval(shift(mirror,[0,0,.062]),[.099,.044,.028],steel)
      if(sport){
        C.rect([s*W*.982,base+.029,0],[.106,.067,D*2*t-2*r],[0x202228,black][id%2])
        if([0,1,3,7].includes(id)){
          const z0=t-r*1.113/D
          C.grid(4,6,(u,v)=>shift(sideAt(z0-.138*(1-u)*v,.18+.65*v,s),[s*.012,0,0]),black)
        }
      }
    }
  }
  cabin(q,id,W*.423,H-.166,eyeZ,low)
  if(!low){
    C.grid(12,2,(u,v)=>[x(a)*pillar*(u*2-1),lerp(h+.008,H-.437,v)+.012*sin(u*PI),lerp(a*D-.037,eyeZ-.667,v)],carbon)
    if(!box)C.grid(8,1,(u,v)=>[x(d)*pillar*(u*2-1),h-.025,lerp(d*D+.012,eyeZ+.318,v)],tire)
  }
  C.rect([0,base+.034,0],[1.71*W,.074,D*1.84],black)
  // Hood, rocker rails and rear deck
  for(const front of [true,false]){
    const points=zs.filter(z=>front?z<=a:z>=d)
    P.grid(points.length-1,low?6:18,(u,v,i)=>upper(points[i],(2*v-1)*pillar))
    if(!low&&sport)for(const s of [-1,1]){
      const line=points.map(z=>shift(upper(z,s*(front?.644:.656)),[0,.005,0]))
      C.path(line,.005,carbon,4)
    }
    if(cabrio&&!front)continue
    const z1=front?a:d,z2=front?b:c
    G.grid(12,4,(u,v)=>shift(along(windowAt(z1,u*2-1),roofAt(z2,u*2-1),v),[0,(.017+sin(v*PI)*.039)*sin(PI*u),0]))
    C.pipe(windowAt(z1,-1),windowAt(z1,1),.017,black)
  }
  if(!cabrio){
    P.grid(10,6,(u,v)=>roofAt(lerp(b,c,v),u*2-1))
    for(const s of [-1,1])P.pipe(roofAt(b,s),roofAt(c,s),.028,silver)
  }
  if(pickup||box){
    const end=d*D+.034,length=D-end-.05
    if(box){
      P.rect([0,H*.747,end+length*.5],[W*1.958,H*.509,length],ivory)
      for(const s of [-1,1]){
        C.rect([s*W*.464,H*.535,D-.027],[W*.903,H*.734,.073],steel)
        C.rect([s*W*.132,H*.531,D+.012],[.036,H*.649,.041],silver)
        for(let j=0;j<5;j++)C.rect([s*W*.982,H*(.348+j*.12),end+length*.5],[.023,.037,length*.94],silver)
      }
    }else{
      C.rect([0,h+.017,end+length*.5],[W*1.748,.031,length*.947],tire)
      for(const s of [-1,1])P.rect([s*W*.894,h+.061,end+length*.5],[.113,.128,length],silver)
      P.rect([0,h+.058,D-.083],[W*1.739,.114,.135],silver)
    }
  }
  if(wide&&!pickup&&!box)for(const s of [-1,1]){
    const f=roofAt(b+.03,s*.852),g=roofAt(c-.035,s*.852)
    C.path([f,shift(f,[0,.08,.13]),shift(g,[0,.08,-.13]),g],.022,steel)
  }
  if(S==='taxi')C.rect([0,H+.083,.065],[.48,.167,.207],0xffc323)
  if(patrol){
    C.rect([0,H+.057,-.115],[1.276,.077,.245],black)
    for(const s of [-1,1])q.part(s<0?'body red':'body blue').rect([s*.339,H+.126,-.115],[.571,.098,.221],ivory)
  }
  const head=q.part('body head'),taillight=q.part('body tail')
  for(const s of [-1,1]){
    const front=s<0, height=front?spec.nose:spec.rear
    const end=x(s), z0=D*s
    P.grid(28,8,(u,v)=>along([(u*2-1)*x(s)*.955,base,z0],upper(s,u*2-1),v))
    for(const k of [-1,1])P.grid(5,7,(u,v)=>along(sideAt(s,v,k),along([k*end*.955,base,z0],upper(s,k),v),u))
    const top=height-.083, span=height-base
    C.grid(20,1,(u,v)=>[(u*2-1)*end*.982,base+.062*v,z0+s*.049],black)
    C.grid(20,1,(u,v)=>[(u*2-1)*end*.982,base,z0+s*(.049-.17*v)],black)
    const inset=(y:number)=>.936+.056*(y-base)/span
    const fascia=(width:number,y:number,h0:number,col:number,depth=.011,mid=0)=>{
      C.grid(8,1,(u,v)=>[(mid+(u*2-1)*width)*inset(y)*end,y+(v-.5)*h0,z0+s*depth],col)
    }
    if(front){
      fascia(wide?.558:.477,base+span*.466,span*(wide?.757:.55),black)
      if(!low)for(let i=0;i<5;i++)fascia(wide?.546:.435,base+span*(.254+.094*i),.018,wide?steel:carbon,.019)
      if(sport){
        fascia(.929,top+.001,.109,carbon,.013)
        C.rect([0,top-.022,-D-.028],[.075,.045,.018],silver)
        C.rect([0,top-.026,-D-.042],[.044,.024,.009],black)
      }
      if(!low&&sport)for(let i=0;i<2;i++)for(const k of [-1,1]){
        const z=-.757+i*.046
        C.grid(2,1,(u,v)=>shift(upper(z+.018*v,k*(.369+u*.169)),[0,.012,0]),carbon)
      }
    }else{
      fascia(.893,top-.03,wide?.201:.152,black)
      fascia(.766,base+.084,.182,carbon)
      if(sport&&id%2===0)taillight.grid(14,1,(u,v)=>[(u*2-1)*.741*end,top-.021+.02*v,z0+.036],ivory)
      if(sport)for(const k of [-1,1]){
        C.grid(6,4,(u,v)=>[k*(.477+.423*u)*end,base+.046+(.22+.11*u)*v,z0+.02],black)
        for(let i=0;i<3;i++)C.rect([k*end*.696,base+.204+i*.039,z0+.031],[.306,.013,.013],carbon)
      }
      if(!low){
        for(let n=-3;n<=3;n++)C.rect([n*.132,base+.047,z0+.049],[.023,.115,.142],black)
        C.rect([0,top-.066,z0+.036],[.096,.023,.013],silver)
      }
    }
    if(!low&&!front){
      const y=top-.188
      C.rect([0,y,z0+.019],[.366,.165,.019],black)
      C.rect([0,y,z0+.033],[.333,.136,.015],ivory)
      stamp(C,'CV'+String(397+id),-.136,y,z0+.043,.058,0x1d3034)
    }
    for(const k of [-1,1]){
      const lx=.723*k*end
      const depth=front?.043:.036
      if(front){
        fascia(.191,top-.005,.124,black,.029,k*.726)
        fascia(.179,base+.219*span,span*.287,black,.023,k*.752)
      }
      const lamp=front?head:taillight
      const layers=front?1:(id%3===0?2:1)
      for(let n=0;n<layers;n++){
        const y=top-n*.05
        if(!front&&[2,5,6,10].includes(id)){
          for(const t of [-1,1])lamp.pipe([lx+t*.075,y-.014,z0+.027],[lx+t*.075,y-.014,z0+.047],.054,ivory,12,.051,true)
        }else{
          lamp.grid(8,2,(u,v)=>[lx+k*(u-.5)*.307*end,y+.038*(v-.5)+(sport?.036:.014)*(u-.5),z0+depth*s],ivory)
          if(!low)lamp.rect([lx+k*.136*end,y-.026,z0+(depth+.004)*s],[.036,.084,.019],ivory)
        }
      }
      if(!low){
        q.part(k<0?'body left':'body right').rect([k*.896*end,top-.029,z0+.049*s],[.047,.079,.026],ivory)
        if(!front){
          const cp:V=[k*end*.678,base+.09,D+.011]
          C.pipe(cp,shift(cp,[0,0,.096]),.073,silver,12,.067,true)
          C.pipe(cp,shift(cp,[0,0,.1]),.056,black,12,.056,true)
        }
      }
    }
  }
  if(['blade','wing','track','curve','muscle'].includes(S)){
    const wing=S==='wing'||S==='track', y=spec.rear+(wing?.242:.058)
    for(const k of [-1,1])C.pipe([k*.564,spec.rear-.025,D-.166],[k*.564,y,D-.136],.021,black)
    const p=wing?C:P
    p.grid(16,3,(u,v)=>[(2*u-1)*W*.87,y+.024*sin(PI*v)+.024*v,D-.195+.195*v-.114*(u*2-1)**2],carbon)
    if(wing)for(const k of [-1,1])C.rect([k*W*.87,y,D-.207],[.02,.103,.239],carbon)
  }
  if(S==='expedition'){
    C.pipe([0,1.16,D],[0,1.16,D+.241],r,tire,22,r,true)
    C.pipe([0,1.16,D],[0,1.16,D+.243],r*.647,steel,22,r*.637,true)
  }
  if(!low&&sport)for(const s of [-1,1]){
    for(let i=0;i<5;i++){
      const z=d+(1-d)*(.162+i*.084)
      C.grid(4,2,(u,v)=>shift(upper(z+.016*v,s*(.136+.371*u)),[0,.008,0]),black)
    }
  }
  // Cambered bumpers, projecting splitters and tapered upper corners.
  for(const [name,part] of q.parts){
    if(!name.startsWith('body'))continue
    const p=part.positions
    for(let i=0;i<p.length;i+=3){
      const X=abs(p[i])/W, Y=p[i+1], Z=p[i+2], end=clamp((abs(Z)/D-.763)/.237)
      if(!end)continue
      const sculpt=(sport?.261:.171)*X**3 - .028*(Y/h)
      const nose=(Z<0&&sport)?.13*clamp((Y-.278)/.32):0
      p[i+2]-=Math.sign(Z)*(sculpt+nose)*ease(end)
    }
  }
}

function stamp(p:Part,txt:string,x:number,y:number,z:number,h:number,color:number){
  const data:Record<string,string>={C:'adef',V:'bcdef','0':'abcdef','1':'bc','2':'abged','3':'abcdg','4':'fgbc','5':'afgcd','6':'acdefg','7':'abc','8':'abcdefg','9':'abcdfg'}
  for(const char of txt){
    const pieces=data[char]||'abcdefg'
    for(const ch of pieces){
      const i='abcdefg'.indexOf(ch),left=i===4||i===5
      const hor=i===0||i===3||i===6
      p.rect([x+h*(hor?.24:left?0:.48),y+h*([.5,.25,-.25,-.5,-.25,.25,0][i]),z],[h*(hor?.48:.108),h*(hor?.11:.5),.004],color)
    }
    x+=h*.796
  }
}

function bike(q:Batch,id:number,low:boolean){
  const P=q.part('body paint'),C=q.part('body trim'),D=VEHICLES[id].length/2,trail=id===25,r=trail?.347:.315
  const front=-D+r,rear=D-r
  for(const side of [-1,1]){
    const z=side===1?rear:front,w=q.wheel(1,side,0,r,z)
    const half=side<0?.081:.115
    wheel(w,1,r,half,id,low)
    w.pipe([-half,r*.001,0],[-half*1.01,0,0],r*.59,steel,18,r*.59,true)
    P.grid(6,12,(u,v)=>[(u*2-1)*half,r+(r+.041)*sin(.64+v*1.91)-.033*(u*2-1)**2,z+(r+.041)*cos(.64+v*1.91)],ivory)
    C.pipe([side*.122,r,rear],[side*.11,.415,-.202],.041,steel)
    C.pipe([side*.093,r,front],[side*.168,1.003,-.418],.024,silver)
    C.path([[side*.106,.363,.208],[side*.157,.439,-.124],[side*.081,.818,-.432],[side*.113,.701,.308],[side*.106,.363,.208]],.03,carbon)
    C.path([[side*.117,.394,-.182],[side*.209,.226,-.136],[side*.237,.333,.261]],.034,silver)
    C.pipe([side*.221,.327,.274],[side*.201,.537,.599],.062,carbon,10,.075,true)
    C.pipe([side*.202,.523,.58],[side*.201,.546,.613],.05,black,10,.051,true)
    C.pipe([0,1.027,-.421],[side*.341,1.045,-.278],.023,silver)
    C.pipe([side*.214,1.04,-.331],[side*.354,1.045,-.276],.029,black)
    C.pipe([side*.227,1.035,-.318],[side*.292,1.169,-.401],.011,carbon)
    C.oval([side*.292,1.169,-.402],[.061,.044,.029],silver)
    if(trail)P.rect([side*.154,.658,.36],[.074,.176,.345],ivory,[.317,0,0])
  }
  C.oval([0,.47,-.045],[.202,.215,.218],carbon)
  for(let j=0;j<6;j++)C.rect([0,.394+j*.034,-.127],[.374,.015,.198],steel)
  P.oval([0,.774,-.23],[.197,.15,.275],ivory,14)
  P.oval([0,.715,.388],[.166,.107,.302],ivory)
  C.oval([0,.773,.168],[.145,.067,.257],tire)
  const head=q.part('body head')
  if(id===23){
    P.oval([0,.88,-.536],[.238,.168,.205],ivory)
    q.part('body glass').oval([0,1.028,-.534],[.18,.151,.104],black)
    head.oval([0,.884,-.716],[.128,.041,.037],ivory)
    P.oval([0,.422,-.188],[.229,.184,.228],ivory)
  }else{
    C.pipe([0,.875,-.526],[0,.875,-.665],.108,carbon,12,.106,true)
    head.oval([0,.88,-.662],[.093,.092,.032],ivory)
  }
  q.part('body tail').oval([0,.731,.679],[.083,.038,.044],red)
  q.seat.set(0,1.534,-.157)
}

function boat(q:Batch,id:number,low:boolean){
  const P=q.part('body paint'),C=q.part('body trim'),G=q.part('body glass')
  const D=VEHICLES[id].length/2,W=VEHICLES[id].width/2,cruiser=id===29
  const top=(v:number)=>.837+.421*(1-v)**2
  const beam=(v:number)=>W*sqrt(max(.001,1-(1-v)**3.8))*(1-.094*v**3)
  for(const s of [-1,1]){
    const face=(u:number,v:number):V=>[beam(v)*s*(1-(1-u)**3),lerp(-.685+.767*(1-v)**4,top(v),u),lerp(-D,D,v)+(1-u)**2*.677*(1-v)]
    P.grid(10,25,face)
    C.grid(1,25,(u,v)=>shift(face(.599+.123*u,v),[s*.008,0,0]),ivory)
    C.grid(1,25,(u,v)=>shift(face(.917+.054*u,v),[s*.008,0,0]),carbon)
    C.grid(1,25,(u,v)=>shift(face(1,v),[-s*.089*u,.021,0]),silver)
    C.rect([s*.717,.007,D+.187],[.477,1.237,.462],carbon,[.09,0,0])
    C.oval([s*.717,.664,D+.215],[.245,.131,.23],tire)
    C.oval([s*W*.742,.942,1.358],[.2,.229,.871],ivory)
    G.grid(3,6,(u,v)=>[s*W*(.859-.078*v),.87+.463*v,-.893+.319*v+1.281*u-.877*u*v])
    const post=shift([s*W*.859,.87,-.893],[0,0,0])
    C.pipe(post,[s*W*.781,1.335,-.574],.025,silver)
    if(cruiser) {
      C.path([[s*W*.832,.84,2],[s*W*.781,2.576,2],[s*W*.781,2.576,-.332],[s*W*.781,.84,-.463]],.04,silver)
      for(let j=0;j<8;j++)C.pipe(face(1,.1+j*.053),shift(face(1,.1+j*.053),[0,.404,0]),.018,silver)
      C.path(Array.from({length:19},(_,j)=>shift(face(1,.1+j*.022),[0,.404,0])),.018,silver)
    }
  }
  C.grid(8,22,(u,v)=>[(u*2-1)*beam(v),top(v)-(v>.414?.267:0),lerp(-D,D,v)],ivory)
  C.rect([0,.34,D],[W*1.801,.974,.073],silver)
  if(cruiser)P.oval([0,2.576,.863],[W*.918,.126,1.614],ivory,18)
  G.grid(12,4,(u,v)=>[(u*2-1)*W*(.859-.078*v),.87+.463*v,-.893+.319*v-.125*sin(u*PI)])
  q.part('body head').rect([0,1.018,-D+.146],[.193,.083,.095],ivory)
  q.part('body tail').rect([0,.742,D+.052],[.261,.064,.052],red)
  cabin(q,id,.48,1.57,.031,low)
}

function heli(q:Batch,id:number,low:boolean){
  const P=q.part('body paint'),C=q.part('body trim'),G=q.part('body glass')
  const H=VEHICLES[id].height,W=VEHICLES[id].width/2,L=VEHICLES[id].length
  const rotor=q.part('rotor trim'),tail=q.part('tailRotor trim')
  q.pivots.set('rotor',[0,H-.147,0])
  const t:V=[.197,H*.788,L*.707]
  q.pivots.set('tailRotor',t)
  P.oval([0,H*.414,.242],[W,1.163,1.924],ivory,18)
  P.oval([0,H*.565,.688],[W*.802,.891,1.467],ivory)
  G.oval([0,H*.463,-1.025],[W*.962,.961,1.36],black,20)
  P.oval([0,H*.301,-.837],[W*.858,.598,1.285],ivory)
  P.pipe([0,H*.483,.925],[0,H*.779,L*.719],.496,ivory,12,.132,true)
  P.rect([0,H*.76,L*.702],[.134,1.697,.456],ivory,[.51,0,0])
  C.rect([0,H*.719,L*.573],[1.904,.089,.404],carbon)
  C.pipe([0,H*.742,0],[0,H-.102,0],.12,steel,10,.087,true)
  C.path([[0,H*.309,-2.219],[0,H*.432,-2.416],[0,H*.582,-2.24],[0,H*.735,-1.481]],.046,carbon)
  for(const s of [-1,1]){
    P.pipe([W*.46*s,H*.719,.071],[W*.434*s,H*.703,1.924],.237,steel,12,.171,true)
    C.pipe([W*.434*s,H*.707,1.929],[W*.434*s,H*.709,1.994],.132,black,10,.131,true)
    C.path([[s*.876,.211,-1.876],[s*.876,.075,-1.526],[s*.876,.075,1.808]],.058,black,10)
    for(const z of [-.887,.807])C.pipe([s*.876,.079,z],[s*.512,.823,z],.051,steel)
    G.oval([s*W*.841,H*.47,.379],[.172,.506,.792],black)
    C.pipe([s*W*.979,H*.31,-.627],[s*W*.846,H*.615,-.681],.043,carbon)
    C.pipe([s*W*.974,H*.31,.167],[s*W*.974,H*.618,.131],.031,black)
    C.pipe([s*W*.4,.974,-2.052],[s*W*.796,H*.606,-1.457],.041,carbon)
    rotor.rect([s*L*.262,H-.147,0],[L*.49,.056,.198],tire)
    rotor.rect([s*L*.49,H-.147,0],[.142,.058,.201],0xffc844)
    if(id===31)rotor.rect([0,H-.147,s*L*.252],[.191,.056,L*.488],tire)
  }
  tail.rect(t,[.043,1.741,.13],black)
  tail.rect(t,[.043,.13,1.741],black)
  q.part('body head').oval([0,.885,-2.019],[.106,.106,.101],ivory)
  q.part('body tail').oval([0,H*.76+.702,L*.736],[.075,.066,.073],red)
  if(id===31){
    q.part('body red').oval([-.968,.921,-.361],[.123,.111,.13],red)
    q.part('body blue').oval([.968,.921,-.361],[.123,.111,.13],red)
  }
  cabin(q,id,.37,H*.543,-1.145,low)
}

type Template={meshes:{name:string,mat:string,geo:T.BufferGeometry}[],pivots:Map<string,V>,seat:T.Vector3,refs:number}
const templates=new Map<number,Template>()
function build(id:number,low:boolean){
  const key=id+(low?128:0)
  if(templates.has(key))return templates.get(key)!
  const q=new Batch(),k=VEHICLES[id].kind
  if(k==='bike')bike(q,id,low)
  else if(k==='boat')boat(q,id,low)
  else if(k==='heli')heli(q,id,low)
  else car(q,id,low)
  const template:Template={meshes:[],pivots:q.pivots,seat:q.seat,refs:0}
  for(const [label,part] of q.parts){
    const [name,mat]=label.split(' ')
    if(!part.positions.length)continue
    const geo=part.geometry()
    const pivot=q.pivots.get(name)
    if(pivot&&!name.startsWith('wheel'))geo.translate(-pivot[0],-pivot[1],-pivot[2])
    template.meshes.push({name,mat,geo})
  }
  templates.set(key,template)
  return template
}
const std=(color:number,m:number,r:number,vertexColors=false)=>new T.MeshStandardMaterial({color,metalness:m,roughness:r,side:T.DoubleSide,vertexColors})
const trim=std(0xffffff,.32,.415,true)
const glass=std(0x2d485e,.47,.083)
glass.transparent=true;glass.opacity=.865;glass.depthWrite=false;glass.forceSinglePass=true
const staticGlass=std(0x23323f,.556,.108)
let environment:T.Texture|undefined
// Software rasterizers can use a single equirectangular sample without a PMREM preprocessing pass.
function specular(mat:T.MeshStandardMaterial){
 if(!environment)return
 const map=environment
 mat.onBeforeCompile=shader=>{
  shader.uniforms.cvEnv={value:map}
  shader.fragmentShader='uniform sampler2D cvEnv;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
  vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
  vec2 envUv=vec2(atan(reflected.z,reflected.x)*.159155+.5,asin(clamp(reflected.y,-1.,1.))*.31831+.5);
  vec3 env=texture2D(cvEnv,envUv).rgb;
  float fres=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.);
  outgoingLight+=env*(.105+fres*.46+diffuseColor.rgb*.35);
  #include <opaque_fragment>`)
 }
}
export function vehicleReflections(map:T.Texture){
 environment=map
 map.mapping=T.UVMapping
 for(const m of [glass,staticGlass,trim])specular(m)
}
const glow=(color:number,power:number)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(power),side:T.DoubleSide})
const on={head:glow(0xe7f8ff,3.12),tail:glow(0xff1832,2.801),left:glow(0xff8b11,2.33),right:glow(0xff8b11,2.33),red:glow(0xff0022,4.5),blue:glow(0x146eff,4.85)}
const off={head:glow(0xb7d0d8,.577),tail:glow(0xed1531,1.08),left:glow(0xbc5921,.52),right:glow(0xbc5921,.52),red:glow(0x991424,.973),blue:glow(0x064b96,.947)}
type Lamp=keyof typeof on
export type VehicleModel=ReturnType<typeof createVehicle>
export function createVehicle(id:number, color?:T.ColorRepresentation, low=false){
  if(!VEHICLES[id])id=0
  const spec=VEHICLES[id], template=build(id,low)
  template.refs++
  const root=new T.Group(), body=new T.Group(), paintMat=std(spec.color,.583,.215)
  specular(paintMat)
  root.name=spec.name
  root.add(body)
  const nodes=new Map<string,T.Group>([['body',body]])
  const lights=new Map<Lamp,T.Mesh>(),windows:T.Mesh[]=[],wheels:{node:T.Group,front:boolean}[]=[]
  for(const [key,pivot] of template.pivots){
    const group=new T.Group()
    nodes.set(key,group)
    group.position.set(...pivot)
    const isWheel=key.startsWith('wheel')
    if(isWheel)wheels.push({node:group,front:key.startsWith('wheelF')})
    ;(isWheel?root:body).add(group)
  }
  for(const {name,mat,geo} of template.meshes){
    const material=mat==='trim'?trim:mat==='paint'?paintMat:mat==='glass'?(low?staticGlass:glass):off[mat as Lamp]
    const mesh=new T.Mesh(geo,material)
    mesh.name=name+'_'+mat
    if(mat==='glass')windows.push(mesh)
    if(mat in off)lights.set(mat as Lamp,mesh)
    else mesh.castShadow=mat!=='glass'&&!low
    nodes.get(name)!.add(mesh)
  }
  const tint=new T.Color(color??spec.color)
  paintMat.color.copy(tint)
  const door=nodes.get('door'),rotor=nodes.get('rotor'),tailRotor=nodes.get('tailRotor')
  let wheelAngle=0, elapsed=0,wear=0,oldSpeed=0,disposed=false
  const dented=new Map<T.Mesh,T.BufferGeometry>()
  // Work on private buffers only after a crash. Deform fascia, lamps and
  // body panels together while keeping wheel pivots and cabin rigid.
  function crumple(){
    if(low||spec.wheel===0){
      body.scale.set(1+wear*.023,1-wear*.062,1-wear*.073)
      body.position.z=wear*spec.length*.027
      return
    }
    for(const child of body.children){
      if(!(child instanceof T.Mesh)||child.name==='body_glass')continue
      if(!dented.has(child)){
        dented.set(child,child.geometry)
        child.geometry=child.geometry.clone()
      }
      const original=dented.get(child)!, dst=child.geometry.attributes.position
      if(!wear){
        child.geometry.dispose()
        child.geometry=original
        dented.delete(child)
        continue
      }
      const src=original.attributes.position
      for(let i=0;i<src.count;i++){
        const x=src.getX(i),y=src.getY(i),z=src.getZ(i)
        const compression=wear*ease(clamp((abs(z)/spec.length-.371)/.129))*(z<0?1:.42)
        if(!compression)continue
        const buckle=sin(x*11+z*9)*.044+.036*cos(x*16-y*5)
        dst.setXYZ(i,x+compression*(.043*y+buckle*.66),y+(buckle+.104*y)*compression,z-Math.sign(z)*compression*(.267+.088*x+buckle))
      }
      dst.needsUpdate=true
      child.geometry.computeVertexNormals()
    }
  }
  function paint(c:T.ColorRepresentation){tint.set(c);paintMat.color.copy(tint).multiplyScalar(1-wear*.457)}
  function update(dt:number, options:VehicleOpts={}){
    const {speed=0,steer=0,door:open=0,lights:head=false,brake=false,signal=0,siren=false,damage=0,interior=false}=options
    elapsed+=dt
    wheelAngle=(wheelAngle-dt*speed/(spec.wheel||.32))%TAU
    for(const {node,front} of wheels)node.rotation.set(wheelAngle,front?steer*.506:0,0,'YXZ')
    if(door)door.rotation.y=-clamp(open)*1.17
    if(rotor)rotor.rotation.y+=dt*32
    if(tailRotor)tailRotor.rotation.x+=dt*51
    if(wheels.length){
      const velocity=clamp(abs(speed)*.067)
      const accel=Math.max(-1,Math.min(1,(speed-oldSpeed)/max(.01,dt)/11))
      body.rotation.x=lerp(body.rotation.x,accel*.026,min(1,dt*5))
      body.rotation.z=lerp(body.rotation.z,steer*velocity*(spec.kind==='bike'?.404:-.041),min(1,dt*6))
      body.position.y=velocity*.007*sin(elapsed*27)
      oldSpeed=speed
    }
    const flash=elapsed%.767<.363,police=elapsed%.362<.181
    for(const [key,mesh] of lights){
      const active=key==='head'?head:key==='tail'?brake:key==='left'?flash&&(signal===-1||signal===2):key==='right'?flash&&(signal===1||signal===2):siren&&(key==='red'?police:!police)
      mesh.material=active?on[key]:off[key]
    }
    for(const mesh of windows)mesh.visible=!interior
    if(wear!==clamp(damage)){
      wear=clamp(damage);paint(tint);paintMat.roughness=.215+wear*.581
      crumple()
    }
  }
  function dispose(){
    if(disposed)return
    disposed=true
    root.removeFromParent()
    paintMat.dispose()
    for(const mesh of dented.keys())mesh.geometry.dispose()
    if(--template.refs===0&&templates.size>12){
      for(const m of template.meshes)m.geo.dispose()
      templates.delete(id+(low?128:0))
    }
  }
  return {root,seat:template.seat.clone(),paint,update,dispose}
}

// Prime one full-detail model as the player walks up to it. If the request
// is late or fails, the same parametric definitions can be built offline.
const loading=new Map<number,Promise<void>>()
const failed=new Set<number>()
const vehicleLoader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
export async function prefetchVehicle(id:number){
  if(templates.has(id)||!VEHICLES[id]||failed.has(id))return
  if(loading.has(id))return loading.get(id)
  const task=loadVehicle(id).catch(()=>{failed.add(id)}).finally(()=>loading.delete(id))
  loading.set(id,task)
  return task
}
async function loadVehicle(id:number){
  const url='/assets/vehicles/'+String(id).padStart(2,'0')+'.glb'
  const response=await fetch(url,{signal:AbortSignal.timeout(5200)})
  if(!response.ok)throw new Error('vehicle '+id)
  const buffer=await response.arrayBuffer()
  if(templates.has(id))return
  const model=await vehicleLoader.parseAsync(buffer,'')
  const slot:Template={meshes:[],pivots:new Map(),seat:new T.Vector3().fromArray(model.scene.userData.seat),refs:0}
  model.scene.traverse(obj=>{
    if(!(obj instanceof T.Mesh))return
    const [name,mat]=obj.name.split('_')
    if(name!=='body')slot.pivots.set(name,obj.position.toArray())
    slot.meshes.push({name,mat,geo:obj.geometry})
    obj.material.dispose()
  })
  if(templates.has(id)||!slot.meshes.length) {
    for(const mesh of slot.meshes)mesh.geo.dispose()
    return
  }
  if(templates.size>=14)for(const [i,temp] of templates){
    if(temp.refs===0){
      for(const mesh of temp.meshes)mesh.geo.dispose()
      templates.delete(i)
      break
    }
  }
  templates.set(id,slot)
}
