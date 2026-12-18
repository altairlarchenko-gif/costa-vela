import './style.css'
import './ui.css'
import {icon,$,html,keep,pick,notify,safe} from './dom'
import {Controller} from './input'
import {audio,TRACKS} from './audio'
import {net,openLobby} from './net'
import {panel,close,settings,menuKey,applySettings,cfg} from './ui'
import type {Game} from './game'

let session:Game|undefined,playing=false,busy=false,selection=0,lastRadio=1
const modes=Array.from(document.querySelectorAll<HTMLButtonElement>('#modes button'))
const menu=() => !playing&&!busy&&$('layer').hidden&&!net.modal
const active=()=>playing&&!busy&&$('layer').hidden&&!net.modal
const controls=new Controller($('scene'),active,action)
applySettings(controls)
function select(i:number) {
 modes[selection].classList.remove('selected')
 selection=(i+modes.length)%modes.length
 modes[selection].classList.add('selected')
}
function refresh(){
 $('mute').innerHTML=icon(cfg.mute?'VolumeX':'Volume2')
 $('expand').innerHTML=icon(document.fullscreenElement?'Minimize':'Maximize')
 $('next').innerHTML=icon('SkipForward',18,true)
 const track=TRACKS[audio.radio||lastRadio]
 $('track').querySelector('span')!.innerHTML=track.title+'<small>'+track.artist+'</small>'
 $('track').classList.toggle('off',!audio.radio)
 $('track').title=audio.radio?'Поставить на паузу':'Слушать музыку'
}
$('mute').onclick=()=>{cfg.mute=!cfg.mute;applySettings(controls);refresh()}
$('expand').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notify('Полноэкранный режим недоступен в этом браузере')}}
document.addEventListener('fullscreenchange',refresh)
$('track').onclick=()=>{if(audio.radio){lastRadio=audio.radio;audio.radio=0}else audio.radio=lastRadio;refresh()}
$('next').onclick=()=>{audio.radio=(audio.radio||lastRadio)%3+1;refresh()}
refresh()
function status(){
 modes[0].querySelector('span')!.textContent=pick('story',{saved:false}).saved?'Продолжить сюжет':'Сюжетная игра'
}
status()
modes.forEach((b,i)=>{
 b.querySelector('i')!.innerHTML=icon((['Play','Map','Globe','Settings'] as const)[i],24,i===0)
 b.querySelector('b')!.innerHTML=icon('ChevronRight')
 b.onpointerenter=()=>{if(i!==selection&&menu()){select(i);audio.fx('hover')}}
 b.onclick=()=>{
  if(!menu())return
  select(i);audio.fx('click')
  if(i===0||i===1)start(i===0?'story':'free')
  if(i===2)openLobby(()=>start('net'))
  if(i===3)settings(controls,()=>{close();refresh()})
 }
})
function action(c:string){
 if(net.modal||busy)return
 if(playing&&c==='Tab'&&session?.wheelOpen){session.resume();return}
 if(!$('layer').hidden){menuKey(c);return}
 if(playing){session?.key(c);return}
 if(c==='ArrowUp'||c==='ArrowDown'){select(selection+(c==='ArrowUp'?-1:1));audio.fx('hover')}
 if(c==='Enter'||c==='Space')modes[selection].click()
}
function leave(){
 session?.save();playing=false;busy=false;net.leave()
 close();document.exitPointerLock?.();controls.clear()
 $('game').hidden=true;$('title').hidden=false
 status();refresh()
}
async function start(mode:'story'|'free'|'net'){
 busy=true;$('load').hidden=false
 try{
  if(mode!=='net')net.leave()
  const {Game}=await import('./game')
  if(!session){const g=new Game(controls,leave);await g.init();session=g}
  await session.start(mode)
  $('game').hidden=false;$('title').hidden=true
  playing=true
  controls.clear();audio.fx('start')
 }catch(e){
  console.error(e);leave()
  panel('Не удалось загрузить город',`<p>${safe(String(e))}</p><p>Включите аппаратное ускорение и WebGL 2 в браузере. Если соединение прервалось, обновите страницу.</p><button class="primary" id="retry">Обновить</button>`,close)
  $('retry').onclick=()=>location.reload()
 }finally{busy=false;$('load').hidden=true}
}
window.addEventListener('keyup',e=>{if(playing&&e.code==='Tab'&&session?.wheelOpen&&!controls.touch)session.resume()})
window.addEventListener('blur',()=>{if(active()&&!net.active)session?.pause()})
window.addEventListener('pagehide',()=>session?.save())
window.addEventListener('wheel',e=>{if(active())session?.key(e.deltaY>0?'NextWeapon':'PrevWeapon')},{passive:true})
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)controls.clear()})
// Individual points drift in depth past the title camera.
const lights=$('lights') as HTMLCanvasElement,ctx=lights.getContext('2d')!
const motes=Array.from({length:145},()=>[Math.random()-.5,Math.random(),Math.random(),Math.random()*6])
lights.width=1366;lights.height=768
function titleFx(t:number){
 ctx.clearRect(0,0,1366,768)
 const r=ctx.createRadialGradient(683,311,5,683,311,190)
 r.addColorStop(0,'rgba(255,171,100,'+(.21+.1*Math.sin(t))+')');r.addColorStop(1,'rgba(255,110,70,0)')
 ctx.fillStyle=r;ctx.fillRect(460,90,445,450)
 for(let [x,y,z,p] of motes){
  z=1.9-(z+t*.012)%1.5
  const u=683+(x*1520+t*1.7%140-70+Math.sin(t*.21+p)*30)/z
  const v=386+(y*1010-300-(t*7%330))/z
  ctx.fillStyle='rgba(255,195,137,'+(.24+.21*Math.sin(t*.7+p))+')'
  ctx.beginPath();ctx.arc(u,v,1/z,0,Math.PI*2);ctx.fill()
 }
}
let last=0,prev=0,failed=false
function frame(now:number){
 requestAnimationFrame(frame)
 const dt=Math.min(.09,(now-last)*.001);last=now
 if(document.hidden||busy||failed)return
 controls.poll(dt)
 try{
  if(playing)session?.frame(dt,now,active())
  else if(now-prev>42){titleFx(now*.001);prev=now;audio.update({menu:true})}
 }catch(e){failed=true;console.error(e);leave();failed=false;notify(String(e))}
 controls.end()
}
requestAnimationFrame(frame)
