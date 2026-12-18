import * as T from 'three'
import {World} from './world'
import {Sim} from './sim'
import {Nav,type Goal} from './nav'
import {Jobs} from './jobs'
import {net} from './net'
import {audio,STATIONS} from './audio'
import {district} from './cityData'
import {VEHICLES} from './vehicles'
import {cfg,close,layer,panel,settings} from './ui'
import type {Controller} from './input'
import {icon,$,html,notify,dollars,clock,safe} from './dom'
import './game.css'
const weapons=['Без оружия','Пистолет','Пистолет-пулемёт','Карабин','Дробовик']
const names=['Спринт','Песок','Полдень','Лагуна','Графит','Закат']
const paints=[0x3ebfc3,0xc0254c,0xeab843,0x456bbf,0x151619,0xe5e1d4,0x764b95,0x8d9c68]
const modes={story:'Сюжетная игра',free:'Свободный режим',net:'Сетевая игра'}
type Mode=keyof typeof modes
function gun(n:number){
 const paths=['M5 8h3V3h3v5h1V2h3v6h1V4h3v6l2-2 2 2-5 10H9l-6-9 2-2 3 4V6H5Z','M2 5H23V10H12L11 14H8L7 20H2L5 10H2ZM9 10L8 13H10L11 10Z','M2 6H18L20 8H24V10H17V18H14L13 11H10L8 18H4L6 11H2ZM8 3H15V5H8Z','M0 8H11L13 6H18V8H27V9H32V11H19L21 16L17 17L15 11H11L9 16H6L8 11H6L0 14ZM11 4H18V5H11Z','M0 8H12L14 7H33V9H22V11H12L10 14H8L9 11H7L0 15Z']
 return `<svg viewBox="0 0 ${n>2?34:25} 23" height="38" width="66" fill="currentColor"><path fill-rule="evenodd" d="${paths[n]}"/></svg>`
}
export class Game{
 world=new World()
 sim=new Sim(this.world.scene,this.world.camera,notify,n=>audio.fx(n))
 nav=new Nav()
 jobs=new Jobs(this)
 wheelOpen=false
 mode:Mode='story'
 private lastFrame=0
 private lastUI=0
 private lastSave=0
 private target=new T.Vector3()
 private idle={pressed:new Set<string>(),keys:new Set<string>(),dx:0,dy:0,aim:false,shoot:false,moveX:0,moveY:0}
 private radial?:AbortController
 private tool=0
 private live=false
 private wasDead=false
 private linked=false
 constructor(public input:Controller,public leave:()=>void){}
 async init(){await Promise.all([this.sim.init(),this.world.city.ready])}
 async start(mode:Mode){
  this.mode=mode
  const {sim:s,world:w}=this
  this.nav.custom=null;s.reset()
  this.jobs.start()
  this.live=true;w.time=0;w.hour=17.7;this.lastFrame=this.lastUI=0;this.wasDead=false;this.linked=net.active
  for(let j=0;j<2;j++)s.update(.016,this.idle,w.night,w.wet,w.quality)
  w.step(.016,s.pos)
  this.hud()
 }
 save(){if(this.live)this.jobs.save()}
 frame(dt:number,now:number,active:boolean){
  const s=this.sim,w=this.world,i=this.input
  if(this.linked&&!net.active){this.leave();return}
  $('touch').hidden=!i.touch||!active
  if(active||net.active){
   const delta=this.lastFrame?(now-this.lastFrame)*.001:dt
   w.monitor(delta)
   this.lastFrame=now
   s.update(dt,active?i:this.idle,w.night,w.wet,w.quality)
   if(s.dead&&!this.wasDead){this.jobs.died();if(!$('layer').hidden)this.resume()}
   this.wasDead=s.dead>0
   if(!s.dead&&active)this.jobs.tick(dt)
   w.step(dt,s.pos)
   if(now-this.lastUI>90){this.lastUI=now;this.hud()}
   if(now-this.lastSave>4500){this.save();this.lastSave=now}
   this.marker()
   $('impact').style.opacity=String(s.flash*.85)
   $('cross').className=(s.hit?'hit ':'')+(s.aiming?'aim':'')
   $('cross').hidden=s.driving||s.dead>0||(!s.weapon&&!s.aiming)
  }else this.lastFrame=0
  audio.update({paused:!active,speed:s.speed,vehicle:s.driving&&VEHICLES[s.carId]?.kind,
   rain:w.rain,wanted:s.wanted,night:w.night,beach:Math.max(0,1-Math.abs(s.pos.x-181)/130),running:i.keys.has('ShiftLeft'),swimming:s.swim,
   throttle:i.keys.has('KeyW')?1:Math.abs(i.moveY),drift:s.drifting})
 }
 get goal():Goal|null{return this.nav.custom||net.goal||this.jobs.goal}
 private marker(){
  const p=this.goal,el=$('gps'),s=this.sim
  if(!p||s.dead){el.hidden=true;return}
  const a=this.target.set(p.x,2.8,p.z).project(this.world.camera)
  const d=Math.round(Math.hypot(s.pos.x-p.x,s.pos.z-p.z))
  el.hidden=a.z<0||a.z>=1||d<5||Math.abs(a.x)>.97||Math.abs(a.y)>.89
  if(el.hidden)return
  el.style.left=50*(a.x+1)+'%';el.style.top=50*(1-a.y)+'%'
  html('gps','<i></i><b>'+d+' м</b>')
 }
 private hud(){
  const s=this.sim,w=this.world,g=this.goal
  const v=VEHICLES[s.carId]
  this.nav.update(s.pos,s.yaw,s.cops,Array.from(net.peers.values()),g)
  let objective=this.jobs.objective()
  if(net.goal)objective=['Сетевая игра',net.goal.label]
  html('objective',`<div class="eyebrow">${icon('MapPin',16)} ${district(s.pos.x,s.pos.z)} <span>${clock(w.hour)}</span></div>`+(objective?`<div class="job"><strong>${safe(objective[0])}</strong><small>${safe(objective[1])}</small></div>`:''))
  const stars=Array.from({length:5},(_,i)=>`<i class="${i<s.wanted?'lit':''}">${icon('Star',19,true)}</i>`).join('')
  html('stats',`<div class="cash">${dollars(s.money)}</div>${s.wanted?'<div class="stars">'+stars+'</div>':''}${net.active?'<small>Убийства · '+s.kills+'</small>':''}`)
  html('bars',`<div>${icon('Heart',15,true)}<i><b style="width:${s.health}%"></b></i></div><div>${icon('Shield',15,true)}<i><b style="width:${s.armor}%"></b></i></div>`)
  const km=Math.round(Math.abs(s.speed)*3.6)
  let dash=s.driving&&v?`<small>${s.signal===-1?'◀ ':''}${v.name} ${s.signal===1?'▶':''} ${s.lights?'☼':''}</small>
   <div class="speed">${String(km).padStart(3,'0')} <small>КМ/Ч</small></div>
   <div class="rpm"><i style="width:${Math.min(100,100*km/v.speed)}%"></i></div>
   <small>${icon('Radio',15)} ${STATIONS[audio.radio]}${s.damage>.08?' · '+Math.round(100-s.damage*100)+'%':''}</small>`:
   s.weapon?`<div class="rounds">${gun(s.weapon)}<b>${s.ammo[s.weapon]}</b> / ${s.reserve[s.weapon]}</div><small>${s.reloading?'Перезарядка…':weapons[s.weapon]}</small>`:''
  if(!this.input.touch)dash+=`<div class="hkeys"><kbd>M</kbd> Карта <kbd>P</kbd> Телефон <kbd>${s.driving?'N':'Tab'}</kbd> ${s.driving?'Радио':'Оружие'}</div>`
  html('dash',dash)
  const n=this.jobs.near()
  let hint=n?`<kbd>E</kbd> ${n.name}`:s.nearCar>=0?`<kbd>F</kbd> Сесть в ${VEHICLES[s.nearCar].name}`:s.cover?'<kbd>Q</kbd> Покинуть укрытие':this.world.time<12&&!s.driving&&!this.input.touch?'<kbd>WASD</kbd> Движение · Мышь для обзора':''
  $('hint').hidden=!hint||s.dead>0;html('hint',hint)
  $('death').hidden=!s.dead
  if(s.dead)html('death',`<div><div class="tag">Коста-Вела</div><h2>Вы выбыли</h2>Возрождение через ${Math.ceil(s.dead)} с</div>`)
 }
 key(code:string){
  const s=this.sim
  if(code==='Escape'){this.pause();return}
  if(s.dead)return
  if(code==='KeyM')this.map()
  if(code==='KeyP')this.phone()
  if(code==='KeyE')this.jobs.interact()
  if(code==='Tab')this.wheel()
  if(code==='KeyN'){notify(audio.nextRadio())}
  if(code==='KeyY'&&net.active&&this.input.touch)net.open()
  if(code==='NextWeapon'||code==='PrevWeapon')s.switchWeapon((s.weapon+(code==='NextWeapon'?1:4))%5)
  if(/^Digit[0-4]$/.test(code))s.switchWeapon(Number(code.at(-1)))
 }
 resume=()=>{
  if(this.wheelOpen){this.sim.switchWeapon(this.tool);this.wheelOpen=false;this.radial?.abort()}
  this.nav.close();close();this.input.clear()
 }
 pause=()=>{
  if(net.modal)return
  audio.fx('open');this.input.clear()
  panel('Пауза',`<button class="primary" id="cont">${icon('Play',18,true)} Продолжить</button>
   <button class="plain" id="chart">${icon('Map')} Карта города</button><button class="plain" id="cell">${icon('Smartphone')} Телефон</button>
   ${net.active?'<button class="plain" id="room">Игроки и чат</button>':''}
   <button class="plain" id="opts">${icon('Settings')} Настройки</button><button class="secondary" id="quit">Выйти в меню</button>
   <p class="fine">${net.active?'Игра на сервере продолжается.':'Прогресс сохраняется в этом браузере.'}</p>`,this.resume,modes[this.mode])
  $('cont').onclick=this.resume;$('chart').onclick=this.map;$('cell').onclick=this.phone
  $('opts').onclick=()=>settings(this.input,this.pause)
  if(net.active)$('room').onclick=()=>{this.resume();net.open()}
  $('quit').onclick=()=>{this.save();this.live=false;this.leave()}
 }
 map=()=>{
  layer('',this.resume,c=>{if(c==='KeyM')this.resume()})
  this.nav.open($('layer'),this.resume,this.mode==='free'?(x,z)=>this.sim.teleport(x,z):undefined)
 }
 phone=()=>{
  audio.fx('message')
  const s=this.sim
  const apps=['Карта','Транспорт','Задания','Рюкзак','Одежда','Радио','Гараж',net.active?'Комната':'Жильё','Настройки']
  layer(`<div class="phone"><div class="rowline"><span>Costa</span><span>${clock(this.world.hour)}</span><button id="end">${icon('X',17)}</button></div>
  <h3>Нико Вега</h3><p>${dollars(s.money)}</p>
  <div class="apps">${apps.map((a,i)=>`<button>${icon((['Map','CarFront','BriefcaseBusiness','Backpack','Shirt','Radio','KeyRound',net.active?'Users':'House','Settings'] as const)[i],27)}${a}</button>`).join('')}</div>
  <div class="msg"><strong>Лея Мора</strong><p>${this.jobs.message()}</p></div></div>`,this.resume,c=>{if(c==='KeyP')this.resume()})
  $('end').onclick=this.resume
  const actions=[this.map,this.fleet,()=>this.jobs.journal(),this.bag,this.clothes,()=>{notify(audio.nextRadio())},this.garage,()=>{if(net.active){this.resume();net.open()}else this.jobs.housing()},()=>settings(this.input,this.phone)]
  document.querySelectorAll<HTMLButtonElement>('.apps button').forEach((b,i)=>b.onclick=actions[i])
 }
 bag=()=>{
  const s=this.sim
  panel('Рюкзак',`<p>Здоровье ${s.health} / 100 · Броня ${s.armor} / 100</p><button class="choice" id="med">Аптечка × ${this.jobs.p.meds} · +50 здоровья</button>`+weapons.slice(1).map((v,i)=>`<button class="choice" data-w="${i+1}">${gun(i+1)} ${v} · ${s.ammo[i+1]+s.reserve[i+1]}</button>`).join(''),this.phone)
  $('med').onclick=()=>{if(net.active)return notify('В сети здоровье контролирует сервер');if(s.health>=100||!this.jobs.p.meds)return notify('Для пополнения запаса посетите маркет');this.jobs.p.meds--;s.health=Math.min(100,s.health+50);this.bag()}
  document.querySelectorAll<HTMLButtonElement>('[data-w]').forEach(b=>b.onclick=()=>{s.switchWeapon(+b.dataset.w!);this.resume()})
 }
 clothes=()=>{
  panel('Гардероб',names.map((n,i)=>`<button class="choice" data-dress="${i}">${icon('Shirt',19,i===this.sim.outfit)} ${n}</button>`).join(''),this.phone)
  document.querySelectorAll<HTMLButtonElement>('[data-dress]').forEach(b=>b.onclick=()=>{this.sim.outfit=+b.dataset.dress!;this.resume()})
 }
 fleet=()=>{
  const types={sport:'Спорткары',sedan:'Городские',suv:'Внедорожники',truck:'Грузовой транспорт',bike:'Мотоциклы',police:'Полиция',boat:'Катера',heli:'Вертолёты'}
  let out=''
  VEHICLES.forEach((v,i)=>{
   if(v.kind!==VEHICLES[i-1]?.kind)out+='<h4>'+types[v.kind]+'</h4>'
   out+=`<button class="choice" data-veh="${i}"><i style="background:#${v.color.toString(16).padStart(6,'0')}"></i>${v.name}<small>${v.speed} км/ч</small></button>`
  })
  panel('Вызвать транспорт','<div class="fleet">'+out+'</div>',this.resume,'Доставка · Бесплатно')
  document.querySelectorAll<HTMLButtonElement>('[data-veh]').forEach(b=>b.onclick=()=>{
   const id=+b.dataset.veh!,setup=this.jobs.p.tuned[id]
   if(this.sim.spawnCar(id,setup?.[0])){
    if(setup)this.sim.tune(...setup)
    this.resume();notify(VEHICLES[id].name+' · '+(id>29?'Набор высоты — Shift':id>=28?'У причала':'Транспорт доставлен'))
   }
  })
 }
 garage=()=>{
  const s=this.sim
  if(!s.driving){this.fleet();return}
  let color=s.carColor,boost=s.carBoost
  const charge=this.mode==='story'?450:0
  panel(VEHICLES[s.carId].name,`<p>Окраска кузова, ремонт и настройка двигателя</p><div class="colors">${paints.map((v,i)=>`<button aria-label="Цвет ${i+1}" style="background:#${v.toString(16).padStart(6,'0')}" data-color="${i}"></button>`).join('')}</div><label class="row">Мощность <select id="power">${[1,1.2,1.4,1.65,2].map(x=>`<option ${x===boost?'selected':''} value="${x}">${Math.round(x*100)}%</option>`)}</select></label><button id="paint" class="primary">Применить · ${dollars(charge)}</button>`,this.resume,'Гараж «Форсаж»')
  document.querySelectorAll<HTMLButtonElement>('[data-color]').forEach(b=>b.onclick=()=>{color=paints[+b.dataset.color!];document.querySelector('.colors .chosen')?.classList.remove('chosen');b.classList.add('chosen')})
  $('paint').onclick=()=>{
   boost=+($('power') as HTMLSelectElement).value
   if(this.jobs.pay(charge)&&s.tune(color,boost)){
    this.jobs.p.tuned[s.carId]=[color,boost];this.resume();notify('Машина готова')
   }
  }
 }
 private wheel(){
  this.wheelOpen=true
  this.tool=this.sim.weapon
  layer(`<div class="wheel">${weapons.map((name,n)=>`<button aria-label="${name}" style="--x:${Math.sin(n*1.2566)*37}%;--y:${-Math.cos(n*1.2566)*37}%">${gun(n)}<small>${n?this.sim.ammo[n]+' / '+this.sim.reserve[n]:'0'}</small></button>`).join('')}<div id="pick"></div></div>`,this.resume,c=>{
   if(c==='Enter'){this.resume();return}
   if(c==='ArrowRight'||c==='ArrowLeft')highlight((this.tool+(c==='ArrowRight'?1:4))%5)
   if(/^Digit[0-4]$/.test(c)){highlight(Number(c.at(-1)));this.resume()}
  })
  const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('.wheel button'))
  const highlight=(n:number)=>{this.tool=n;buttons.forEach((b,k)=>b.classList.toggle('chosen',k===n));$('pick').textContent=weapons[n]}
  buttons.forEach((b,k)=>{b.onpointerenter=()=>highlight(k);b.onclick=()=>{highlight(k);this.resume()}})
  this.radial=new AbortController()
  document.addEventListener('mousemove',e=>{
   const x=e.clientX-innerWidth/2,y=e.clientY-innerHeight/2
   if(Math.hypot(x,y)>40)highlight((Math.round(Math.atan2(x,-y)/1.2566)+5)%5)
  },{signal:this.radial.signal})
  highlight(this.tool)
 }
}
