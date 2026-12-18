// Coordinates in metres, +X east, -Z north. Shared by rendering and physics.
export const POIS = [
  { id: 'shop', name: 'Маркет «Коралл»', x: 106, z: 36 },
  { id: 'garage', name: 'Гараж «Форсаж»', x: 106, z: 84 },
  { id: 'bank', name: 'Банк «Меридиан»', x: 106, z: -75 },
  { id: 'home', name: 'Апартаменты «Лагуна»', x: -14, z: 84 },
  { id: 'gas', name: 'Заправка «Сол»', x: -14, z: -156 },
  { id: 'police', name: 'Участок полиции', x: -254, z: -36 },
  { id: 'dealer', name: 'Автосалон «Вольта»', x: 106, z: 204 },
  { id: 'club', name: 'Клуб «Люмен»', x: 106, z: -276 },
  { id: 'race', name: 'Старт заезда', x: 123, z: 360 },
  { id: 'airport', name: 'Аэропорт Коста-Вела', x: -854, z: 1044 },
  { id: 'port', name: 'Контейнерный порт', x: 106, z: 1284 }
]
export function rand(n: number) {
  return () => {
    n = n + 0x6D2B79F5 | 0
    let p = Math.imul(n ^ n >>> 15, 1 | n)
    p ^= p + Math.imul(p ^ p >>> 7, 61 | p)
    return ((p ^ p >>> 14) >>> 0) / 4294967296
  }
}
export function zone(x: number,z: number){
  if (x>476 && x<=720 && z>=-600 && z<=-360) return 'isle'
  if (x>184) return 'sea'
  if (x<-1800) return 'glades'
  if (x<-840 && x>=-1320 && z>=840 && z<1320) return 'airport'
  if (z>=1080 && z<1680 && x>=-240) return 'port'
  if (z>=840 && z<1680) return 'mills'
  if (x>=0) return 'beach'
  if (z<-720 && x>=-840) return 'villas'
  if (x<-1080 || z>=1680) return 'country'
  if (x>=-600 && z>=-480 && z<360) return 'center'
  return 'res'
}
const districts:Record<string,string>={
  isle:'Исла Бонита',sea:'Атлантика',glades:'Мангровые топи',airport:'Аэропорт',
  port:'Порт Аврора',mills:'Промзона',beach:'Коста-Бич',villas:'Коралловые холмы',
  country:'Пайн-Крик',center:'Даунтаун',res:'Сан-Пальма'
}
export function district(x:number,z:number){return districts[zone(x,z)]}
export function isWater(x:number,z:number){
  if (Math.abs(z)>2410 || x < -2410) return true
  if (x>184) return !(x<481 && Math.abs(z+480)<9 || x>=480&&x<=720 && z>=-600&&z<=-360)
  return x < -1800 && Math.abs(x-Math.round(x/120)*120)>14 && Math.abs(z-Math.round(z/120)*120)>14
}

export interface Obstacle {x:number,z:number,w:number,d:number,h:number}
export interface Lot extends Obstacle { type:string, seed:number, poi:number }
export interface Block {zone:string, lots:Lot[], palms:{x:number,z:number,h:number}[], cover:Obstacle[], obs:Obstacle[]}
const cache = new Map<number, Block>()
const blank:Block = {zone:'sea',lots:[],palms:[],cover:[],obs:[]}

export function getBlock(i:number,j:number):Block {
  if(i < -20 || i>5 || j < -20 || j>=20) return blank
  const k=i*100+j
  const old=cache.get(k)
  if(old) return old
  const ox=i*120, oz=j*120
  const area=zone(ox+60,oz+60)
  if (area==='sea') return blank
  const rnd=rand(k*97+37241)
  const block:Block = {zone:area,lots:[],palms:[],cover:[],obs:[]}
  const palm=(x:number,z:number,h:number)=>{
    block.palms.push({x,z,h})
    block.obs.push({x,z,w:0.48,d:0.48,h:h*.65})
  }
  const barrier=(x:number,z:number,w:number,d:number,h:number)=>{
    const ob={x,z,w,d,h}
    block.cover.push(ob); block.obs.push(ob)
  }
  if(i===1) {
    // Leave space for the causeway.
    for(let a=0;a<7;a++) {
      palm(ox+10.5,oz+14+a*15,7+rnd()*7)
      palm(ox+21+rnd()*7,oz+13+a*15,8+rnd()*6)
      if(a%2===0) barrier(ox+14,oz+14+a*15,1.1,5,.85)
    }
    if (j%2===0) barrier(ox+40,oz+70,3.8,3.8,3.4)
  } else {
    const sparse=['country','airport','mills','port'].includes(area)
    if (area==='glades') {
      for(let a=0;a<16;a++)palm(ox+15+rnd()*90,oz+15+rnd()*90,5+rnd()*9)
    } else {
      for(let a=0;a<(sparse?2:6);a++) {
        const t=15+a*(sparse?90:18)
        const h=8+rnd()*6
        palm(ox+109.5,oz+t,h)
        if(i!==0 || a%2===0) palm(ox+10.5,oz+t,h*.9)
        if (!sparse) {
          palm(ox+t,oz+10.5,h*.8)
          palm(ox+t,oz+109.5,h*.92)
        }
      }
      if (!sparse) {
        for(const t of [26,94]) barrier(ox+109.8,oz+t,1.0,3.6,.78)
        barrier(ox+61,oz+11.4,4.2,1.1,.86)
      }
      for (const ax of [36,84]) for(const az of [36,84]) {
        const seed=rnd()*1e9|0
        const poi=POIS.findIndex(p=>p.id!=='race' && Math.abs(p.x-(ox+ax+22))<1 && Math.abs(p.z-oz-az)<12)
        const x=ox+ax, z=poi>=0?POIS[poi].z:oz+az
        const h=(b:number,num:number)=>4.8+3.4*(b+Math.floor(rnd()*num))
        let height=0,w=40,d=39,type='deco'
        if(area==='beach' || area==='res') {
          if(ax===36 && rnd()>.38) {
            type='condo'; height=h(8,15); w=32;d=35
          } else {
            height=h(2,5)
          }
        } else if(area==='center'){
          type=rnd()<.23?'condo':'tower'; height=h(7,32); w=27+rnd()*13;d=27+rnd()*12
        } else if(area==='port'||area==='mills'){
          type=area==='port'&&rnd()<.65?'containers':'shed';height=8.5;d=34
        } else if(area==='airport'){
          if(i>=-9 && poi<0)continue
          type='hangar';height=13
        } else {
          if(area==='country'&&rnd()>.15&&poi<0)continue
          type='villa';height=h(0,2);w=23+rnd()*9;d=19+rnd()*11
        }
        if(poi>=0){
          w=42;d=32; type='deco'
          const id=POIS[poi].id
          height=id==='garage'||id==='gas'||id==='port'?6.6 : id==='home'? h(8,7) : id==='dealer'?9.5:h(2,3)
          block.obs.push({x:x-5,z,w:w-10,d,h:height})
          for(const side of [-1,1]) block.obs.push({x:x+w/2-5,z:z+side*(d/4+3),w:10,d:d/2-6,h:height})
        } else block.obs.push({x,z,w,d,h:height})
        block.lots.push({x,z,w,d,h:height,type,seed,poi})
      }
    }
  }
  if(cache.size>130)cache.delete(cache.keys().next().value!)
  cache.set(k,block)
  return block
}
export function obstaclesNear(x:number,z:number,r=60):Obstacle[]{
  const out:Obstacle[]=[]
  for(let i=Math.floor((x-r)/120); i<=Math.floor((x+r)/120);i++){
    for(let j=Math.floor((z-r)/120); j<=Math.floor((z+r)/120);j++){
      for(const o of getBlock(i,j).obs) {
        if (Math.abs(o.x-x)<r+o.w*.5 && Math.abs(o.z-z)<r+o.d*.5) out.push(o)
      }
    }
  }
  return out
}
