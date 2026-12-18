import * as T from 'three'
import {rand} from './cityData'

type Point=[number,number,number]
const color = new T.Color()
const A = new T.Vector3(), B = new T.Vector3()
const white=0xffffff

// Atlas entries 0..13 are repeating tiles. 14..29 are individual signs.
export class Geo {
  p:number[]=[]; c:number[]=[]; n:number[]=[]; t:number[]=[]; f:number[]=[]; idx:number[]=[]
  quad(a:Point,b:Point,c:Point,d:Point,col:number,t=-1,fx=0,u=1,v=1,shade=1) {
    if(t===9)v=.25
    const off=this.f.length
    A.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    B.set(c[0]-a[0],c[1]-a[1],c[2]-a[2])
    A.cross(B).normalize()
    color.setHex(col)
    for(const p of [a,b,c,d]){
      this.p.push(...p)
      this.n.push(A.x,A.y,A.z)
      const m=p===a||p===b ? shade:1
      this.c.push(color.r*m,color.g*m,color.b*m)
      this.f.push(fx)
    }
    const sign=t>=14, tile=sign?14+Math.floor((t-14)/8):t<0?11:t
    const tx=tile%4*.25,ty=Math.floor(tile/4)*.25+(sign?((t-14)%8)/32:0)
    const minX=tx+.001,minY=ty+.001,maxX=tx+u*.248,maxY=ty+v*(sign?.029:.248)
    if(t<0)for(let i=0;i<4;i++)this.t.push(.84375,.64)
    else this.t.push(minX,maxY,maxX,maxY,maxX,minY,minX,minY)
    this.idx.push(off,off+1,off+2,off+2,off+3,off)
  }
  // Coordinates are absolute. Heights are measured from the underside.
  slab(x:number,y:number,z:number,w:number,d:number,col:number,t=-1,fx=0){
    const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2
    this.quad([a,y,e],[b,y,e],[b,y,c],[a,y,c],col,t,fx)
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,col:number,t=-1,fx=0,cap=col,shade=.83,bottom=false){
    const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,q=y+h
    this.quad([a,y,e],[b,y,e],[b,q,e],[a,q,e],col,t,fx,1,1,shade)
    this.quad([b,y,c],[a,y,c],[a,q,c],[b,q,c],col,t,fx,1,1,shade)
    this.quad([a,y,c],[a,y,e],[a,q,e],[a,q,c],col,t,fx,1,1,shade)
    this.quad([b,y,e],[b,y,c],[b,q,c],[b,q,e],col,t,fx,1,1,shade)
    this.slab(x,q,z,w,d,fx===4 && Math.min(w,d)>2 ? 0xb4ada6 : cap,-1,fx===4&&Math.min(w,d)<=2?fx:0)
    if(bottom)this.quad([a,y,c],[b,y,c],[b,y,e],[a,y,e],col,t,fx)
  }
  beam(a:Point,b:Point,r:number,col:number,t=-1,fx=0,segments=5,end=r){
    const delta=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
    const right=delta.clone().cross(Math.abs(delta.y)>.8 ? new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize()
    const front=right.clone().cross(delta)
    const edge=(i:number,pos:Point,s:number):Point=>{
      const theta=i*2*Math.PI/segments
      const p=right.clone().multiplyScalar(s*Math.cos(theta)).addScaledVector(front,s*Math.sin(theta))
      return [pos[0]+p.x,pos[1]+p.y,pos[2]+p.z]
    }
    for(let i=0;i<segments;i++)this.quad(edge(i+1,a,r),edge(i,a,r),edge(i,b,end),edge(i+1,b,end),col,t,fx,1,1,.8)
  }
  finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.t,2))
    g.setAttribute('surface',new T.Float32BufferAttribute(this.f,1))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}
export function palmModel(lod:number){
  const g = new Geo()
  let last:Point=[0,-.2,0]
  const sections=lod===0?5:lod===1?3:1
  for(let k=1;k<=sections;k++){
    let s=k/sections,t=(k-1)/sections
    const next:Point=[s*s*.79,s*9.3,s*.24]
    g.beam(last,next,.26-.11*t,k===sections?0x90874a:white,12,0,lod>1?4:8,.26-.11*s)
    last=next
  }
  const rnd=rand(685)
  for(let j=0;j<(lod===0?20:lod===1?16:11);j++){
    const a=j*2.39996,dx=Math.cos(a),dz=Math.sin(a)
    const layer=j%3
    const radius=layer===0?2+rnd()*1.3:3.2+rnd()*1.4
    const end=layer===0?1.8+rnd()*1.2:layer===1?-.6+rnd()*1.8:-3+rnd()*1.9
    const curve=1.6+1.4*rnd()
    const green=layer===2 ? [0x566726,0x385021,0x574e1f,0x736434][j%4] : [0x6c8732,0x455c19,0x5d8b23,0x3f6022][j%4]
    const pt=(s:number,spread=0,down=0):Point=>[
      dx*radius*s+.79-dz*spread,9.23+end*s+curve*4*s*(1-s)*.71-down,dz*radius*s+.24+dx*spread]
    const n=lod===0?13:lod===1?5:3
    const width=(s:number)=>Math.sin(s*Math.PI)**.75*.46+.04
    for(let i=0;i<n;i++){
      const s=i/n,e=(i+1)/n
      const sw=width(s),ew=width(e)
      if(lod===0){
        g.quad(pt(s,-.036),pt(s,.036),pt(e,.02),pt(e,-.02),0x9c8e43,-1,5)
        for(const side of [-1,1]){
          const tip=s+(.12+.1*rnd())*(1-s)
          const len=side*sw*(1+rnd()*.31)
          const drop=sw*(.48+rnd()*.61)
          g.quad(pt(s),pt(tip,len,drop),pt(tip+.025,len*.97,drop+.018),pt(e),green,-1,5,1,1,.68)
        }
      } else g.quad(pt(s,-sw),pt(s,sw),pt(e,ew),pt(e,-ew),green,-1,5,1,1,.9)
    }
  }
  return g.finish()
}

export function street(g:Geo,ox:number,oz:number,xAxis:boolean,lod:number,beach=false,bridge=false){
  function rect(s:number,r:number,w:number,d:number,y:number,col:number,t=-1,fx=0) {
    g.slab(ox+(xAxis?s:r),y,oz+(xAxis?r:s),xAxis?d:w,xAxis?w:d,col,t,fx)
  }
  const len=beach&&!bridge?21:104
  const n=lod<3?Math.round(len/15):1
  for(let i=0;i<n;i++)rect(8+len*(i+.5)/n,0,16,len/n,-.015,white,0,1)
  if(lod>3)return
  const line=0xeadfc1
  for(const side of [-1,1]){
    rect(8+len/2,side*.144,.117,len,-.004,0xf9b442)
    rect(8+len/2,side*7.55,.16,len,-.004,line)
    if(lod<3){
      for(let s=17;s<8+len-6;s+=9)rect(s,side*3.95,.133,3,-.004,line)
      // shoulder drainage and inset reflectors
      if(lod===0){
        for(let s=15;s<8+len-2;s+=6){
          rect(s,side*.15,.16,.09,.005,0xffcf58,-1,4)
          if(s%30===15) rect(s,side*7.82,.35,1.15,.002,0x25282e)
        }
      }
    }
  }
  if(lod<3){
    for(const s of len===104?[10.5,109.5]:[10.5]){
      for(let a=-7;a<=7;a++)rect(s,a,.53,3.4,-.001,line)
      rect(s<60?13.3:106.7,s<60?-4:4,7.1,.43,-.001,line)
    }
  }
}
export function trafficLights(g:Geo,x:number,z:number,side:number){
  g.beam([x,0,z],[x,6,z],.14,0x586572,-1,0,7,.095)
  g.beam([x,5.8,z],[x+side*7,5.8,z],.09,0x56626c)
  for(const a of [3.5,6.4]){
    const p=x+side*a
    g.box(p,4.49,z,.48,1.38,.4,0x29303a)
    for(let j=0;j<3;j++){
      g.box(p,4.65+j*.4,z-side*.224,.26,.26,.1,[0x52ffc4,0x493517,0x3c1a15][j],-1,j===0?4:0)
      g.box(p,4.93+j*.4,z-side*.24,.4,.045,.38,0x242735)
    }
  }
}
export function lamps(g:Geo,x:number,z:number,side:number,lod:number){
  if(lod>2)return
  const col=0x30404a
  if(lod===0)g.beam([x,.035,z],[x,.94,z],.19,col,-1,0,8,.14)
  g.beam([x,0,z],[x,7.5,z],.122,col,-1,0,5,.07)
  g.beam([x,7.45,z],[x+1.24*side,8.18,z],.072,col)
  g.beam([x+1.24*side,8.18,z],[x+2.78*side,8.25,z],.063,col)
  g.box(x+2.78*side,8.11,z,1.39,.16,.55,col)
  g.box(x+2.78*side,8.06,z,1.27,.07,.41,0xffd299,-1,4,0xffd299,1,true)
}
