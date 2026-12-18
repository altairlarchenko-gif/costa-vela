import {Geo} from './cityGeo'
import {rand, type Lot} from './cityData'

const white=0xffffff,stone=0xe7dfd6, concrete=0xbab6af,steel=0x455359,
  lit=0xffdfad, charcoal=0x252837,glass=0xa8b8c8, teal=0x218884

function sign(g:Geo,x:number,y:number,z:number,w:number,id:number){
  const a=z+w/2,b=z-w/2,h=w/8
  g.box(x-.12,y-.09,z,.22,h+.18,w+.2,0x242436)
  g.quad([x,y,a],[x,y,b],[x,y+h,b],[x,y+h,a],white,14+id,3)
}

// Cut the street wall back to form a continuous lobby that can be entered on foot.
function lobby(g:Geo,l:Lot,style:number,lod:number){
  const {x,z,w,d,poi}=l
  const front=x+w/2, back=front-10
  const gap=12
  const color=[0xffbf46,0xdc3544,0xd1ac64,0x4ecdb2,0xff8e36,0x3867c3,0xa66870,0xe353a0,0x48a6b5,0x276ba5][poi]
  const garage=poi===1||poi===9, bank=poi===2,shop=poi===0, club=poi===7
  for(const side of [-1,1]){
    g.box(x,0,z+side*(gap+d)/4,w,4.6,(d-gap)/2,white,garage?8:9,garage?0:2)
    g.box(front+.13,0,z+side*6.11,.44,4.6,.45,style)
    if(lod<2) {
      for(let i=0;i<3;i++)g.box(front+.14,0,z+side*(6.74+i*4.5),.31,4.52,.18,steel)
      g.box(front+.31,3.29,z+side*11,.5,.135,10,color,-1,4)
    }
  }
  g.box(x-5,0,z,w-10,4.61,gap,bank?0x92918c:garage?0x575963:0x76695c,11)
  g.box(x,4.57,z,w+.4,.36,d+.4,style,11,0,concrete,1,true)
  g.box(front+.8,4.21,z,3.1,.37,d+.7,style,-1,0,style,1,true)
  g.box(front+2.36,4.24,z,.11,.117,d+.5,color,-1,4)
  sign(g,front+2.43,4.49,z,12.8,poi)
  if(lod>1)return
  g.slab(front-4.9,.02,z,10.3,11.99,garage?0x7f8490:club?0x695375:white,1)
  for(const a of [0,1,2]){
    g.box(front-1.5-a*3.2,4.46,z,.22,.14,10,club?0xff20bd:lit,-1,4,lit,1,true)
  }
  for(const side of [-1,1]){
    g.box(front-5,.24,z+side*5.9,9.95,4.25,.18,garage?0x8b7c76:0xb9ad98,11)
    g.box(front-5,.94,z+side*5.72,10,.29,.17,color)
    g.box(front-5,3.42,z+side*5.74,10,.11,.19,color,-1,4)
    if(shop||garage||club){
      const tz=z+side*5.36
      g.box(front-5,0,tz,7.9,2.56,.44,charcoal)
      for(let i=0;i<5;i++){
        g.box(front-5,.18+i*.47,tz,8,.095,1,steel)
        for(let a=0;a<19;a++)
          g.box(front-8.55+a*.393,.27+i*.47,tz-side*.28,.315,.18+(a%3)*.08,.26,
            [0xffde8f,0xd65542,0x679381,0xcdccdb,0x76a0bf][(a+i)%5])
      }
    }
  }
  if(bank){
    g.box(back+.15,0,z,.38,4.5,6.11,charcoal)
    g.beam([back+.2,2,z],[back+.72,2,z],1.95,concrete,-1,0,20)
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12
      g.box(back+.8,1.92+1.66*Math.sin(a),z+1.66*Math.cos(a),.26,.147,.147,steel)
    }
    for(const i of [-1,0,1])g.beam([back+1,2,z],[back+1,2+Math.sin(i*2.094)*.84,z+Math.cos(i*2.094)*.84],.083,concrete)
  } else sign(g,back+.39,2.83,z,6.8,poi)
  if(!garage){
    g.box(back+2.3,0,z+2,.89,1.15,4.6,club?charcoal:0x966e56,8)
    g.box(back+2.3,1.15,z+2,1.12,.08,4.83,steel)
    g.box(back+2.22,1.24,z+1.65,.31,.48,.77,charcoal)
    g.box(back+2.76,.27,z+2,.04,.087,4.6,color,-1,4)
  }
}

function villa(g:Geo,l:Lot,lod:number) {
  const {x,z,w,h,d}=l
  const a=x-w/2-1,b=x+w/2+1,c=z-d/2-1,e=z+d/2+1
  g.box(x,0,z,w,h,d,stone,4,2)
  const roof= h+2.75
  g.quad([a,h,e],[b,h,e],[b-6,roof,z],[a+6,roof,z],white,10)
  g.quad([b,h,c],[a,h,c],[a+6,roof,z],[b-6,roof,z],white,10)
  g.quad([a,h,c],[a,h,e],[a+6,roof,z],[a+6,roof,z],white,10)
  g.quad([b,h,e],[b,h,c],[b-6,roof,z],[b-6,roof,z],white,10)
  if(lod>1)return
  g.box(b-.6,0,z,.86,3.3,5,stone)
  g.box(b-.11,0,z,.26,2.62,1.47,0x554640)
  g.box(b-.54,3.1,z,2.69,.34,6.7,stone)
  for(const side of [-1,1]) {
    g.box(b-1.4,.19,z+side*(d/2+1),w*.6,1.45,1.6,white,13)
    g.box(b-.24,.17,z+side*5.8,1.26,.85,4.5,white,13)
  }
}
function warehouse(g:Geo,l:Lot,lod:number){
  const {x,z,w,h,d}=l
  const rnd=rand(l.seed),front=x+w/2
  if(l.type==='containers'){
    for(let n=0;n<3;n++) for(let a=0;a<5;a++)for(let i=0;i<(lod>2?1:2+rnd());i++){
      const col=[0xaa483a,0x406074,0x2d6a74,0x99493a,0xe4bd64,0xa3aaa8][Math.floor(rnd()*6)]
      g.box(x+(n-1)*12.45,i*2.86,z+(a-2)*6.9,12.22,2.82,2.62,col,8)
    }
    return
  }
  g.box(x,0,z,w,h,d,0xb4b6bc,8)
  g.box(x,h,z,w+.94,.53,d+.94,steel)
  g.box(front+.23,.07,z,.52,h*.65,d*.75,0x535e69,8)
  if(lod<2)for(const s of [-1,1]){
    g.box(front+.44,.03,z+s*d*.366,.29,h,.55,0xa44b34)
    g.beam([x,0,z+s*d*.38],[x,h+6,z+s*d*.38],1.38,0x86898b,-1,0,8,1.2)
    g.beam([x,h+6,z+s*d*.38],[x,h+7,z+s*d*.38],1.21,0xbb5441,-1,0,8,1.21)
  }
}

export function building(g:Geo,l:Lot,lod:number){
  if(l.type==='villa')return villa(g,l,lod)
  if(['shed','containers','hangar'].includes(l.type))return warehouse(g,l,lod)
  const {x,z,w,h,d,poi}=l, tower=l.type==='tower',deco=l.type==='deco', condo=l.type==='condo'
  const rnd=rand(l.seed)
  const style=deco?[0xffe0bd,0xf0f2ed,0xe6c8b3,0xffc2bd,0xaee4e3][rnd()*5|0]:[concrete,stone,0xdce6e9][rnd()*3|0]
  const accent=deco?[0xed8988,0x299c9e,0xec8668,0x6b94ac,0x26beb5][rnd()*5|0]:[0x7cb0bb,steel,glass][rnd()*3|0]
  const tint=[0xb9d5dc,0xe8e2e3,0x99c1db,0xddeadd][rnd()*4|0]
  const t=tower?5+(rnd()>.5?1:0):condo?7:4
  const front=x+w/2
  const led=deco?[0xff5083,0x47e9f4,0xffc786][l.seed%3]:0xa4e6fa
  const tall=h>54
  const layers=tall?3:condo?2:1
  if(lod===4) {
    g.box(x,0,z,w,h,d,tower?tint:style,t,2)
    return
  }
  if(poi>=0)lobby(g,l,style,lod)
  else {
    g.box(x,0,z,w,4.82,d,white,9,2)
    g.box(x,4.21,z,w+1.8,.64,d+1.8,style,-1,0,style,1,true)
    if(lod<2){
      g.box(x,4.48,z,w+1.94,.112,d+1.94,led,-1,4)
      const n=6
      for(let a=0;a<=n;a++){
        const p=a/n-.5
        for(const s of [-1,1]){
          g.box(x+s*w*.5,0,z+d*p,.74,4.45,.36,style)
          g.box(x+w*p,0,z+s*d*.5,.36,4.45,.74,style)
        }
      }
      if(deco) {
        sign(g,front+1.04,4.7,z,13.7,10+(l.seed%6))
        for(let a=0;a<3;a++){
          const dz=z+d*(a-1)/3
          g.quad([front+2.3,2.72,dz+4.3],[front+2.3,2.72,dz-4.3],[front,3.8,dz-4.3],[front,3.8,dz+4.3],accent)
          g.box(front+2.31,2.45,dz,.12,.3,8.6,accent)
        }
      }
    }
  }
  const dw=rnd()>.43?3.2:1.3
  for(let i=0;i<layers;i++){
    const W=w-dw*i,D=d-i*1.9,base=4.8+(h-4.8)*i/layers,height=(h-4.8)/layers
    const n=lod<3?Math.ceil(height/20.4):1
    for(let a=0;a<n;a++){
      const q=base+height*a/n, H=height/n
      // Keep window proportions stable across buildings of different heights.
      const repeatY=Math.min(1,Math.max(1,Math.round(H/3.4))/6)
      const surface=tower?tint:style
      const l=x-W/2, r=x+W/2, e=z-D/2,b=z+D/2
      g.quad([l,q,b],[r,q,b],[r,q+H,b],[l,q+H,b],surface,t,2,1,repeatY)
      g.quad([r,q,e],[l,q,e],[l,q+H,e],[r,q+H,e],surface,t,2,1,repeatY)
      g.quad([r,q,b],[r,q,e],[r,q+H,e],[r,q+H,b],surface,t,2,1,repeatY)
      g.quad([l,q,e],[l,q,b],[l,q+H,b],[l,q+H,e],surface,t,2,1,repeatY)
    }
    g.box(x,base+height-.47,z,W+1.34,.51,D+1.34,style,-1,0,concrete,1,true)
    if(lod<3){
      for(const s of [-1,1])for(const j of [-1,1]){
        g.box(x+s*W/2,base,z+j*D/2,.84,height,.84,style)
      }
      if(!tower&&lod<2){
        for(let p=base+3.4;p<base+height-.75;p+=3.4) {
          g.box(x,p-.2,z,W+(condo?2.32:.46),.21,D+(condo?2.32:.46),style,-1,0,concrete,1,true)
          if(condo){
            for(const side of [-1,1]){
              g.box(x,p+.92,z+side*(D*.5+1),W+2.2,.084,.1,steel)
              g.box(x+side*(W*.5+1),p+.92,z,.1,.084,D+2.2,steel)
            }
          }
        }
      }
      if(tower){
        for(let a=-2;a<=2;a++)for(const side of [-1,1]){
          g.box(x+side*W*.5,base,z+D*a*.16,.35,height,.46,accent)
          g.box(x+W*a*.16,base,z+side*D*.5,.46,height,.35,accent)
        }
      }
    }
  }
  if(deco&&lod<3){
    // Art Deco pilasters and a stepped central blade over the entrance.
    for(const side of [-1,1]){
      g.box(front+.23,4.8,z+side*3.52,1.13,h-3.72,.73,accent)
      g.box(front+.81,4.8,z+side*3.52,.085,h-3.72,.16,led,-1,4)
    }
    if(h>8){
      g.box(front+.22,5.43,z,.83,h-3.61,5.7,style)
      for(let k=0;k<3;k++)g.box(front+.71,6.48,z+(k-1)*1.07,.28,h-5.22,.32,accent)
    }
    g.box(x,h,z,w+.68,.27,d+.68,accent)
    g.box(x,h+.28,z,w+.88,.087,d+.88,led,-1,4)
    for(const s of [-1,1]){
      g.box(x+s*w*.27,h+.37,z+1.61,4.38,1.27,5.76,0x9a9999,8)
      g.box(x+s*w*.27,h+1.64,z+1.61,3.26,.16,4.34,0x5c656d)
      g.box(x+s*w*.494,h+.37,z,.26,.69,d-.1,stone)
      g.box(x,h+.37,z+s*d*.494,w-.13,.69,.29,stone)
    }
  }
  if(h>24){
    g.box(x,h,z,w*.5,3.63,d*.5,tower?steel:concrete,8)
    g.box(x,h+3.6,z,w*.52,.38,d*.52,accent)
    if(tall) {
      g.box(x,h+3.89,z,w*.45,1,d*.45,steel)
      g.beam([x,h+4,z],[x,h+14,z],.32,steel,-1,0,5,.128)
      g.box(x,h+14,z,.43,.46,.43,0xff3020,-1,4)
    }
  }
}

export function crane(g:Geo,x:number,z:number,lod:number){
  const red=0xb44128
  for (const s of [-1,1]){
    g.beam([x,0,z+9*s],[x,29,z+4*s],1.1,red)
    g.beam([x-12,0,z+9*s],[x,24,z+4*s],1.1,red)
    g.beam([x,26,z+4*s],[x+18,26,z+4*s],1,red)
    g.beam([x,26,z+4*s],[x,43,z+4*s],.64,red)
    g.beam([x-14,26,z+4*s],[x+47,26,z+4*s],.76,red)
    for(const a of [-14,23,46])g.beam([x,43,z+4*s],[x+a,26,z+4*s],.11,steel)
    if(lod<2)for(let i=0;i<5;i++)g.beam([x+i*5,26,z+4*s],[x+(i+1)*5,26,z+4*s],.3,white)
    g.beam([x+31,26,z+s],[x+31,11,z+s],.085,steel)
  }
  g.box(x+31,10,z,3,1,6,red)
  g.box(x,26,z,8,3,8,stone,8)
}
