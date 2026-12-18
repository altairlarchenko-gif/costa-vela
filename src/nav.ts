import {createElement,ShoppingBag,Wrench,Landmark,House,Fuel,Shield,CarFront,Music2,Flag,Plane,Anchor,Plus,Minus,LocateFixed,Maximize2,MapPin,Navigation,ListFilter,X,ArrowRight,Trash2} from 'lucide'
import {district,getBlock,isWater,POIS,zone} from './cityData'
import './nav.css'
type Pt={x:number,z:number}
export interface Goal extends Pt {label:string}
type POI=(typeof POIS)[number]
const symbols:Record<string,typeof X>={
  shop:ShoppingBag,garage:Wrench,bank:Landmark,home:House,gas:Fuel,police:Shield,
  dealer:CarFront,club:Music2,race:Flag,airport:Plane,port:Anchor
}
const paint:Record<string,string>={
  shop:'#75f0b4',garage:'#8fe7ec',bank:'#fbc774',home:'#c2a6ff',gas:'#f6a17f',
  police:'#8eafff',dealer:'#8fe7ec',club:'#ffa0cb',race:'#ffda80',airport:'#a5eaff',port:'#a5eaff'
}
const districts=[
  [-300,-60],[-746,198],[60,506],[-391,-997],[-558,1197],[10,1367],
  [-1080,1104],[-1478,-260],[-2133,260],[600,-480],[739,235],[-650,2028]
]
const tones:Record<string,string>={beach:'#332e43',center:'#31344b',res:'#292d40',villas:'#253b41',airport:'#363b49',port:'#3e3845',mills:'#363441',country:'#213b3b',isle:'#294143',glades:'#184047'}
const hot='#ff4b79',mint='#6eeedf'
const gap=(a:Pt,b:Pt)=>Math.hypot(a.x-b.x,a.z-b.z)
const meters=(d:number)=>d<1000?Math.round(d)+' м':(d/1000).toFixed(1).replace('.',',')+' км'
const clamp=(lo:number,v:number,hi:number)=>Math.max(lo,Math.min(v,hi))
const font=(size:number,bold=700)=>bold+' '+size+'px "Onest Variable",sans-serif'
function glyph(sym:typeof X,size=19,color='currentColor'){
  const el=createElement(sym)
  el.setAttribute('width',String(size))
  el.setAttribute('height',String(size))
  el.setAttribute('stroke',color)
  return el.outerHTML
}
function circle(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,color:string){
  ctx.fillStyle=color
  ctx.beginPath()
  ctx.arc(x,y,r,0,2*Math.PI)
  ctx.fill()
}
const pair=(a:Pt,b:Pt)=>Math.abs(a.x-b.x)<.1&&Math.abs(a.z-b.z)<.1
function moveTo(p:Pt):Pt{return {x:p.x,z:p.z}}

export class Nav {
  custom:Goal|null=null
  private player:Pt={x:123,z:62}
  private yaw=0
  private cops:Pt[]=[]
  private peers:Pt[]=[]
  private mission:Goal|null=null
  private mini=document.querySelector<HTMLCanvasElement>('#mini')!
  private panel?:HTMLElement
  private map?:HTMLCanvasElement
  private center=moveTo(this.player)
  private zoom=1
  private worker?:Worker
  private route:Pt[]=[]
  private seq=0
  private prevFrom?:Pt
  private prevTo?:Pt
  private symbols:Record<string,HTMLImageElement>={}
  private observer?:ResizeObserver
  private listeners?:AbortController
  private hover?:POI
  private dirty=0
  private get goal(){return this.custom||this.mission}
  constructor(){
    for(const p of POIS){
      const image=new Image()
      image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(glyph(symbols[p.id],48,paint[p.id]))
      image.onload=()=>this.refresh()
      this.symbols[p.id]=image
    }
    try{
      this.worker=new Worker(new URL('./navWorker.ts',import.meta.url),{type:'module'})
      this.worker.onmessage=e=>{
        if(e.data.id!==this.seq)return
        this.route=e.data.path
        this.refresh()
      }
      this.worker.onerror=()=>{this.worker?.terminate();this.worker=undefined}
    }catch{ /* Straight bearing if this browser disables workers. */ }
  }
  update(player:Pt,yaw:number,cops:Pt[],peers:Pt[],goal:Goal|null){
    this.player=moveTo(player)
    this.yaw=yaw
    this.cops=cops
    this.peers=peers
    if(!this.custom||!goal||!pair(this.custom,goal))this.mission=goal
    if(this.custom&&gap(this.custom,this.player)<6)this.custom=null
    this.navigate()
    this.draw(this.mini,true)
    if(this.panel)this.refresh()
  }
  private navigate(){
    const goal=this.goal
    if(!goal){
      if(this.prevTo)this.seq++
      this.route=[]
      this.prevFrom=this.prevTo=undefined
      return
    }
    const changed=!this.prevTo||!pair(goal,this.prevTo)
    if(!changed&&this.prevFrom&&gap(this.prevFrom,this.player)<6)return
    if(changed)this.route=[]
    this.prevFrom=moveTo(this.player)
    this.prevTo=moveTo(goal)
    this.worker?.postMessage({id:++this.seq,from:this.prevFrom,to:this.prevTo})
  }
  private refresh(){
    if(!this.panel||this.dirty)return
    this.dirty=requestAnimationFrame(()=>{
      this.dirty=0
      if(!this.panel||!this.map)return
      this.draw(this.map,false)
      const goal=this.goal
      const label=goal?.label??district(this.player.x,this.player.z)
      const find=(id:string)=>this.panel!.querySelector<HTMLElement>('#'+id)!
      find('cvNavTarget').textContent=label
      find('cvNavInfo').textContent=!goal?'Выберите точку на карте':
        (this.custom?'Метка':'Задание')+'  ·  '+meters(gap(goal,this.player))
      find('cvNavClear').hidden=!this.custom
      find('cvNavWarp').hidden=!this.custom||!this.panel.dataset.warp||isWater(this.custom.x,this.custom.z)
      for(const p of POIS){
        const row=find('cvPoi-'+p.id)
        row.classList.toggle('picked',!!goal&&pair(goal,p))
        row.querySelector('small')!.textContent=meters(gap(p,this.player))
      }
    })
  }
  private draw(canvas:HTMLCanvasElement,mini:boolean){
    const w=mini?206:canvas.clientWidth,h=mini?206:canvas.clientHeight
    if(!w||!h)return
    const ratio=mini?2:Math.min(2,window.devicePixelRatio||1)
    const cw=Math.round(w*ratio),ch=Math.round(h*ratio)
    if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
    const ctx=canvas.getContext('2d')!
    const center=mini?this.player:this.center,angle=mini?this.yaw:0
    const sin=Math.sin(angle),cos=Math.cos(angle)
    const scale=mini?.71:this.zoom
    const px=w/2,py=h/2
    const project=({x,z}:Pt):[number,number]=>[
      px+((x-center.x)*cos-(z-center.z)*sin)*scale,
      py+((z-center.z)*cos+(x-center.x)*sin)*scale
    ]
    ctx.setTransform(ratio,0,0,ratio,0,0)
    const sea=ctx.createLinearGradient(0,0,w,h)
    sea.addColorStop(0,'#143747');sea.addColorStop(1,'#0b1f32')
    ctx.fillStyle=sea
    ctx.fillRect(0,0,w,h)
    ctx.lineJoin='round'
    ctx.lineCap='round'
    ctx.save()
    ctx.translate(px,py)
    ctx.rotate(angle)
    ctx.scale(scale,scale)
    ctx.translate(-center.x,-center.z)
    const rw=(mini?150:px)/scale,rh=(mini?150:py)/scale
    const west=Math.max(-20,Math.floor((center.x-rw)/120)),east=Math.min(0,Math.floor((center.x+rw)/120))
    const north=Math.max(-20,Math.floor((center.z-rh)/120)),south=Math.min(19,Math.floor((center.z+rh)/120))
    const fill=(x:number,z:number,b:number,d:number,t:string)=>{ctx.fillStyle=t;ctx.fillRect(x,z,b,d)}
    // The same blocks and footprints as the streaming city.
    fill(-2408,-2408,2592,4816,'#50566a')
    fill(128,-2400,56,4800,'#39534e')
    fill(150,-2400,34,4800,'#77695e')
    fill(184,-2400,12,4800,'#40ddca40')
    fill(196,-2400,23,4800,'#40ddca19')
    fill(480,-600,240,240,'#50566a')
    fill(120,-489,370,18,'#636c82')
    function block(i:number,j:number){
      const x=i*120,z=j*120,area=zone(x+60,z+60)
      fill(x+8,z+8,104,104,tones[area]||'#353348')
      if(area==='glades')fill(x+14,z+14,92,92,'#122d40')
      if(scale<.49)return
      const b=getBlock(i,j)
      for(const lot of b.lots){
        const lx=lot.x-lot.w/2,lz=lot.z-lot.d/2
        fill(lx+1,lz+2,lot.w,lot.d,'#11142566')
        fill(lx,lz,lot.w,lot.d,lot.poi>=0?'#775272':lot.h>40?'#4c4d67':'#414456')
      }
      if(!mini&&scale>1.42)for(const p of b.palms)circle(ctx,p.x,p.z,1.45,'#48726b')
    }
    for(let i=west;i<=east;i++)for(let j=north;j<=south;j++)block(i,j)
    for(let i=4;i<6;i++)for(let j=-5;j<-3;j++)block(i,j)
    if(!mini){
      ctx.beginPath()
      for(let i=-2400;i<=120;i+=120){ctx.moveTo(i,-2400);ctx.lineTo(i,2400)}
      for(let j=-2400;j<=2400;j+=120){ctx.moveTo(-2400,j);ctx.lineTo(120,j)}
      ctx.moveTo(120,-480);ctx.lineTo(720,-480)
      ctx.strokeStyle='#c7d8eb27';ctx.lineWidth=Math.min(2,1.4/scale);ctx.stroke()
      ctx.beginPath()
      for(let i=-2400;i<=2400;i+=480){
        ctx.moveTo(i,-2400);ctx.lineTo(i,2400);ctx.moveTo(-2400,i);ctx.lineTo(2400,i)
      }
      ctx.lineWidth=1/scale;ctx.strokeStyle='#cadfff0d';ctx.stroke()
    }
    ctx.restore()
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    if(!mini)for(const [x,z] of districts){
      const [u,v]=project({x,z})
      const text=district(x,z).toUpperCase().split('').join('\u200a')
      ctx.font=font(clamp(10,scale*17,27))
      ctx.fillStyle='#0d0e2066'
      ctx.fillText(text,u,v+1.5)
      ctx.fillStyle='#e7e9f588'
      ctx.fillText(text,u,v)
    }
    const goal=this.goal
    if(goal){
      ctx.beginPath()
      ctx.moveTo(...project(this.player))
      for(const pt of this.route)ctx.lineTo(...project(pt))
      ctx.lineTo(...project(goal))
      ctx.strokeStyle='#270c2fc7';ctx.lineWidth=mini?5:9;ctx.stroke()
      ctx.strokeStyle=hot;ctx.lineWidth=mini?3:5;ctx.stroke()
    }
    for(const p of this.peers){
      const [x,y]=project(p)
      circle(ctx,x,y,mini?4:6,'#0f303f')
      circle(ctx,x,y,mini?3:4.5,mint)
    }
    for(const p of this.cops){
      const [x,y]=project(p)
      circle(ctx,x,y,mini?4:6,'#fff9f5')
      circle(ctx,x,y,mini?3:4.5,Math.sin(performance.now()/130)>0?'#557bff':'#e54854')
    }
    for(const p of POIS){
      const [x,y]=project(p)
      if(x< -20||y< -20||x>w+20||y>h+20)continue
      const selected=!!goal&&pair(goal,p)
      const radius=mini?7:this.hover===p?20:clamp(8,scale*25,15.5)
      circle(ctx,x,y,radius+1.5,selected?hot:paint[p.id]+'bd')
      circle(ctx,x,y,radius,'#131726')
      const img=this.symbols[p.id]
      if(img.complete&&img.naturalWidth){
        const size=radius*1.22
        ctx.drawImage(img,x-size/2,y-size/2,size,size)
      }else circle(ctx,x,y,2,paint[p.id])
      if(!mini&&scale>1.33&&!this.hover&&!selected){
        ctx.font=font(12)
        ctx.fillStyle='#faf9ff'
        ctx.textAlign='left'
        ctx.strokeStyle='#181a2be3'
        ctx.lineWidth=4;ctx.strokeText(p.name,x+21,y)
        ctx.fillText(p.name,x+21,y)
        ctx.textAlign='center'
      }
    }
    if(goal){
      let [x,y]=project(goal)
      const dist=Math.hypot(x-px,y-py)
      if(mini&&dist>88){x=px+(x-px)*88/dist;y=py+(y-py)*88/dist}
      const poi=POIS.some(p=>pair(p,goal))
      if(!poi||(mini&&dist>88)){
        circle(ctx,x,y,mini?7:10,'#f9f5f9')
        circle(ctx,x,y,mini?5.3:8,hot)
        circle(ctx,x,y,mini?1.6:3,'#f9f5f9')
      }else{
        ctx.beginPath();ctx.arc(x,y,mini?10:20,0,2*Math.PI)
        ctx.lineWidth=mini?2:3;ctx.strokeStyle=hot;ctx.stroke()
      }
    }
    const [x,y]=project(this.player)
    ctx.save()
    ctx.translate(x,y);ctx.rotate(angle-this.yaw)
    const size=mini?1:1.33
    ctx.scale(size,size)
    circle(ctx,0,0,16,'#61ffe52b')
    ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(7.4,8.2);ctx.lineTo(0,5);ctx.lineTo(-7.4,8.2);ctx.closePath()
    ctx.lineWidth=3;ctx.strokeStyle='#10232c';ctx.stroke()
    ctx.lineWidth=1;ctx.strokeStyle='#fff';ctx.stroke()
    ctx.fillStyle=mint;ctx.fill()
    ctx.restore()
    if(mini){
      const nx=px+sin*90,ny=py-cos*90
      circle(ctx,nx,ny,8,'#080e1edb')
      ctx.font=font(10);ctx.fillStyle='#fff';ctx.fillText('С',nx,ny+.6)
    }else{
      const len=[10,25,50,100,200,500,1000,2000].find(d=>d*scale>=50)||2000
      const at=22,bt=at+len*scale,yt=33
      ctx.lineWidth=1.5;ctx.strokeStyle='#fefaffaa'
      ctx.beginPath();ctx.moveTo(at,yt-4);ctx.lineTo(at,yt);ctx.lineTo(bt,yt);ctx.lineTo(bt,yt-4);ctx.stroke()
      ctx.font=font(11);ctx.fillStyle='#fff';ctx.fillText(meters(len),(at+bt)/2,yt-12)
      if(this.hover){
        const [u,v]=project(this.hover)
        ctx.font=font(13)
        const width=ctx.measureText(this.hover.name).width+26
        const cx=clamp(width/2+6,u,w-width/2-6),cy=v<65?v+47:v-43
        ctx.fillStyle='#111521f5';ctx.beginPath();ctx.roundRect(cx-width/2,cy-16,width,32,8);ctx.fill()
        ctx.fillStyle='#fff';ctx.fillText(this.hover.name,cx,cy)
      }
    }
  }
  open(container:HTMLElement,close:()=>void,fastTravel?:(x:number,z:number)=>void){
    this.close()
    const panel=document.createElement('section')
    this.panel=panel
    if(fastTravel)panel.dataset.warp='1'
    panel.className='cv-nav'
    const button=(id:string,sym:typeof X,label:string)=>'<button id="'+id+'" title="'+label+'" aria-label="'+label+'">'+glyph(sym)+'</button>'
    panel.innerHTML=`
      <aside>
        <header><span class="tag">Costa Vela</span><h2>Карта города</h2></header>
        <div class="cv-pois">${POIS.map(p=>
          '<button id="cvPoi-'+p.id+'">'+glyph(symbols[p.id],18,paint[p.id])+'<span>'+p.name+'</span><small></small></button>'
        ).join('')}</div>
        <footer><span>${glyph(Navigation,14,mint)} Вы</span><span><i></i> Игроки</span><span><i></i> Полиция</span></footer>
      </aside>
      <div class="cv-view">
        <canvas aria-label="Карта Коста-Велы"></canvas>
        <div class="cv-north">С${glyph(Navigation,17)}</div>
        ${button('cvNavClose',X,'Закрыть карту')}
        ${button('cvNavList',ListFilter,'Места')}
        <nav>
          ${button('cvNavLocate',LocateFixed,'Моё положение')}
          ${button('cvNavAll',Maximize2,'Весь город')}
          ${button('cvNavPlus',Plus,'Приблизить')}
          ${button('cvNavMinus',Minus,'Отдалить')}
        </nav>
        <div class="cv-destination">
          ${glyph(MapPin,22,hot)}
          <div><strong id="cvNavTarget"></strong><small id="cvNavInfo"></small></div>
          ${button('cvNavClear',Trash2,'Удалить метку')}
          <button id="cvNavWarp" title="Быстрое перемещение">Переместиться ${glyph(ArrowRight,16)}</button>
        </div>
      </div>`
    container.replaceChildren(panel)
    const find=(id:string)=>panel.querySelector<HTMLButtonElement>('#'+id)!
    const map=this.map=panel.querySelector('canvas')!
    this.listeners=new AbortController()
    const signal=this.listeners.signal
    this.center={x:this.player.x-69,z:this.player.z}
    this.zoom=clamp(.82,Math.min(map.clientWidth/770,map.clientHeight/643),1.58)
    this.observer=new ResizeObserver(()=>this.refresh())
    this.observer.observe(map)
    const choose=(goal:Goal|null)=>{
      this.custom=goal
      panel.classList.remove('cv-list-on')
      this.navigate()
      this.refresh()
    }
    const min=()=>Math.min(.24,map.clientWidth/5100,map.clientHeight/5100)
    const move=(x:number,z:number)=>{
      this.center={x:clamp(-2400,x,2400),z:clamp(-2400,z,2400)}
      this.refresh()
    }
    const zoom=(factor:number,x=0,z=0)=>{
      const old=this.zoom
      this.zoom=clamp(min(),old*factor,5)
      move(this.center.x+x*(1/old-1/this.zoom),this.center.z+z*(1/old-1/this.zoom))
    }
    const aim=(p:POI)=>{
      choose({x:p.x,z:p.z,label:p.name})
      const dx=p.x-this.player.x,dz=p.z-this.player.z
      this.zoom=clamp(min(),Math.min((map.clientWidth-124)/(Math.abs(dx)+70),(map.clientHeight-190)/(Math.abs(dz)+70)),1.72)
      move(this.player.x+dx*.5,this.player.z+dz*.5+18/this.zoom)
    }
    for(const p of POIS)find('cvPoi-'+p.id).onclick=()=>aim(p)
    find('cvNavList').onclick=()=>panel.classList.toggle('cv-list-on')
    find('cvNavClose').onclick=close
    find('cvNavClear').onclick=()=>choose(null)
    find('cvNavPlus').onclick=()=>zoom(1.45)
    find('cvNavMinus').onclick=()=>zoom(1/1.45)
    find('cvNavLocate').onclick=()=>{this.zoom=1.35;move(this.player.x,this.player.z)}
    find('cvNavAll').onclick=()=>{
      this.zoom=Math.max(min(),Math.min((map.clientWidth-60)/3340,(map.clientHeight-95)/4860))
      move(-840,25/this.zoom)
    }
    find('cvNavWarp').onclick=()=>{
      const p=this.custom
      if(!fastTravel||!p)return
      const {x,z}=p
      if(isWater(x,z))return
      choose(null)
      fastTravel(x,z)
      close()
    }
    function relative(e:MouseEvent):Pt{
      const r=map.getBoundingClientRect()
      return {x:e.clientX-r.left-r.width/2,z:e.clientY-r.top-r.height/2}
    }
    const world=(p:Pt):Pt=>({x:this.center.x+p.x/this.zoom,z:this.center.z+p.z/this.zoom})
    const closest=(p:Pt)=>{
      let best=19/this.zoom,found:POI|undefined
      for(const poi of POIS){
        const d=gap(p,poi)
        if(d<best){best=d;found=poi}
      }
      return found
    }
    const down=new Map<number,Pt>()
    let dragged=false,origin:Pt={x:0,z:0}
    map.onpointerdown=e=>{
      panel.classList.remove('cv-list-on')
      if(e.button!==0)return
      const p=relative(e)
      map.setPointerCapture(e.pointerId)
      down.set(e.pointerId,p)
      dragged=down.size>1
      origin=p
      this.hover=undefined
    }
    map.onpointermove=e=>{
      const p=relative(e),prev=down.get(e.pointerId)
      if(!prev){
        const hovered=closest(world(p))
        if(this.hover!==hovered){this.hover=hovered;this.refresh()}
        map.style.cursor=hovered?'pointer':'crosshair'
        return
      }
      const other=[...down.entries()].find(([k])=>k!==e.pointerId)?.[1]
      if(other){
        const before=gap(prev,other)
        if(before>5)zoom(gap(p,other)/before,other.x,other.z)
      }else{
        if(gap(origin,p)>4)dragged=true
        if(dragged){
          map.style.cursor='grabbing'
          move(this.center.x+(prev.x-p.x)/this.zoom,this.center.z+(prev.z-p.z)/this.zoom)
        }
      }
      down.set(e.pointerId,p)
    }
    map.onpointerup=e=>{
      if(!down.delete(e.pointerId)||dragged)return
      const pt=world(relative(e)),poi=closest(pt)
      if(poi){choose({x:poi.x,z:poi.z,label:poi.name});return}
      if(Math.max(Math.abs(pt.x),Math.abs(pt.z))>2400)return
      choose({x:pt.x,z:pt.z,label:district(pt.x,pt.z)})
    }
    map.onlostpointercapture=map.onpointercancel=e=>{down.delete(e.pointerId)}
    map.onpointerleave=()=>{this.hover=undefined;this.refresh()}
    map.oncontextmenu=e=>{e.preventDefault();choose(null)}
    map.onwheel=e=>{
      e.preventDefault()
      const p=relative(e)
      const n=e.deltaMode===0?e.deltaY:e.deltaY*28
      zoom(Math.exp(-clamp(-.45,n*.0018,.45)),p.x,p.z)
    }
    window.addEventListener('keydown',e=>{
      const actions:Record<string,()=>void>={
        Equal:()=>zoom(1.25),Minus:()=>zoom(.8),Delete:()=>choose(null),
        ArrowLeft:()=>move(this.center.x-42/this.zoom,this.center.z),
        ArrowRight:()=>move(this.center.x+42/this.zoom,this.center.z),
        ArrowUp:()=>move(this.center.x,this.center.z-42/this.zoom),
        ArrowDown:()=>move(this.center.x,this.center.z+42/this.zoom)
      }
      if(actions[e.code]){e.preventDefault();actions[e.code]()}
    },{signal})
    this.refresh()
  }
  close(){
    this.listeners?.abort()
    this.observer?.disconnect()
    this.panel?.remove()
    this.panel=this.map=this.hover=undefined
    cancelAnimationFrame(this.dirty)
    this.dirty=0
  }
}
