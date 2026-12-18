import type {Game} from './game'
import {POIS} from './cityData'
import {net} from './net'
import type {Goal} from './nav'
import {$,pick,keep,notify,dollars,icon} from './dom'
import {audio} from './audio'
import {panel} from './ui'

const chapters=[
 ['Последний рейс','Сядьте в машину у набережной','Нико, я нашла запись последнего рейса твоего брата. Бери машину и приезжай к «Кораллу».'],
 ['Кассета № 7','Заберите запись у маркета «Коралл»','Смотри у входа. На плёнке голос начальника порта. Он заставил Рауля везти пустой сейф.'],
 ['На обратной стороне','Доставьте кассету в клуб «Люмен»','Мой пульт в «Люмене» ещё читает эти кассеты. Подъезжай к клубу, пока там тихо.'],
 ['Вторая дорожка','Заберите броневик у гаража','Вторую запись спрятали в банке. За любой другой машиной увяжется охрана. Я оставила тебе броневик в «Форсаже».'],
 ['Чужая смена','На Bastion SEC доберитесь до банка','Доставь броневик к «Меридиану». Если потерял его, закажи новый через телефон.'],
 ['Меридиан','Откройте хранилище банка клавишей E','Банк выдаёт чужой груз за наличные. Нам нужны документы на имя Рауля.'],
 ['Белая вода','Уйдите от погони и доберитесь до порта','Его подставили. В списках есть имя покупателя. Встречаемся у контейнеров, только без хвоста.'],
 ['Цена тишины','В порту нажмите E и решите судьбу архива','Газета обещает оправдать Рауля, если мы отдадим им бумаги. Начальник порта заплатит вдвое больше за наше молчание. Выбирай.']
]
const locations=['','shop','club','garage','bank','bank','port','port']
const route=[[120,240],[0,240],[-120,240],[-120,120],[0,120],[120,120],[120,360]]
const poi=(id:string)=>POIS.find(x=>x.id===id)!
const blank=()=>({saved:false,stage:0,ending:'',home:false,meds:2,money:2500,armor:35,outfit:0,kills:0,ammo:[0,12,30,30,8],reserve:[0,72,180,150,40],health:100,x:123,z:62,car:-1,tuned:{} as Record<number,[number,number]>,best:0})
export class Jobs{
 p=blank()
 private run='' // circuit or secured delivery
 private checkpoint=0
 private timer=0
 private cooldown:Record<string,number>={}
 constructor(private game:Game){}
 get sim(){return this.game.sim}
 get chapter(){return this.game.mode==='story'?chapters[this.p.stage]:undefined}
 start(){
  this.run='';this.cooldown={}
  const mode=this.game.mode,s=this.sim
  const p=this.p=mode==='net'?blank():pick(mode,blank())
  if(!p.saved){
   if(mode==='free')s.money=25000
   return
  }
  s.money=p.money;s.armor=p.armor;s.outfit=p.outfit;s.kills=p.kills
  s.ammo=p.ammo.slice();s.reserve=p.reserve.slice();s.health=Math.max(15,p.health)
  if(p.x!==123||p.z!==62)s.teleport(p.x,p.z)
  if(p.car>=0&&s.spawnCar(p.car,p.tuned[p.car]?.[0])&&p.tuned[p.car])s.tune(...p.tuned[p.car])
  if(p.stage===6&&mode==='story')s.heat(2)
 }
 save(){
  const s=this.sim
  if(net.active||this.game.mode==='net'||s.dead)return
  Object.assign(this.p,{saved:true,money:s.money,armor:s.armor,health:s.health,ammo:s.ammo,reserve:s.reserve,outfit:s.outfit,kills:s.kills,x:s.pos.x,z:s.pos.z,car:s.carId})
  keep(this.game.mode,this.p)
 }
 died(){
  this.run=''
  if(this.p.stage===6)this.p.stage=5
 }
 near(){
  const s=this.sim
  if(s.pos.y>5||s.dead)return undefined
  return POIS.find(p=>this.dist(p)<(s.driving?23:12))
 }
 private dist(p:{x:number,z:number}){return Math.hypot(p.x-this.sim.pos.x,p.z-this.sim.pos.z)}
 get goal():Goal|null{
  if(this.run==='race'){
   const [x,z]=route[this.checkpoint]
   return {x,z,label:'Точка '+(this.checkpoint+1)}
  }
  const id=this.run==='armored'?'bank':this.chapter?locations[this.p.stage]:''
  if(!id)return null
  const pt=poi(id)
  return {...pt,label:pt.name}
 }
 objective(){
  if(this.run)return [this.run==='race'?'Заезд · '+(this.checkpoint+1)+' / '+route.length:'Инкассация',Math.ceil(this.timer)+' с · '+(this.sim.driving?(this.run==='race'?'Проезжайте через метки':'Доставьте броневик в банк'):'Вернитесь в машину')]
  if(this.chapter)return [this.chapter[0],this.chapter[1]]
  return null
 }
 message(){
  if(this.run)return this.objective()![1]
  return this.chapter?.[2]||this.p.ending||'Если захочешь подзаработать, есть рейс инкассаторов и короткий заезд вдоль побережья.'
 }
 private reward(n:number,msg:string){
  this.sim.money+=n;audio.fx('success');notify(msg+(n?'  ·  +'+dollars(n):''));this.save()
 }
 private advance(n:number){
  this.p.stage++;this.game.nav.custom=null
  this.reward(n,this.chapter?.[0]||'История завершена')
 }
 tick(dt:number){
  const s=this.sim
  if(this.run){
   this.timer-=dt
   if(this.timer<=0){this.run='';audio.fx('fail');notify('Время вышло. Повторите попытку в телефоне.');return}
   if(!s.driving||this.dist(this.goal!)>(this.run==='race'?17:24))return
   if(this.run==='race'&&s.carId<28){
    if(++this.checkpoint===route.length){
     const score=+(85-this.timer).toFixed(2)
     this.p.best=Math.min(this.p.best||Infinity,score)
     this.run='';this.reward(2200,'Финиш за '+score+' с')
    }else audio.fx('gps')
   }else if(this.run==='armored'&&s.carId===22){this.run='';this.reward(3400,'Деньги доставлены')}
   return
  }
  if(!this.chapter)return
  if(!this.p.stage){if(s.driving)this.advance(0);return}
  if(this.dist(this.goal!)>(s.driving?23:12))return
  switch(this.p.stage){
   case 1:this.advance(250);break
   case 2:this.advance(600);break
   case 3:if(s.spawnCar(22))this.advance(0);break
   case 4:if(s.carId===22)this.advance(1200);break
   case 6:if(!s.wanted)this.advance(0);break
  }
 }
 pay(n:number){
  if(this.sim.money<n){notify('Недостаточно денег');return false}
  this.sim.money-=n;audio.fx('cash');return true
 }
 private actions(title:string,sub:string,items:[string,()=>void][],note='',exit=this.game.resume){
  panel(title,(note?'<p>'+note+'</p>':'')+items.map(([text],i)=>`<button class="${i?'choice':'primary'}" data-job="${i}">${text}</button>`).join(''),exit,sub)
  document.querySelectorAll<HTMLButtonElement>('[data-job]').forEach(b=>b.onclick=items[+b.dataset.job!][1])
 }
 journal(){
  const items:[string,()=>void][]=[]
  if(this.run)items.push(['Отменить задание',()=>{this.run='';this.game.resume()}])
  else if(!net.active){
   if(this.chapter)items.push(['Вернуться к сюжету',()=>{this.game.nav.custom=null;this.game.resume()}])
   items.push(['Прибрежный заезд · $2 200',()=>this.side('race')],['Инкассация · $3 400',()=>this.side('armored')])
   if(this.game.mode==='story')items.push(['Начать сюжет заново',()=>this.actions('Удалить прогресс?','Сюжетная игра',[['Подтвердить',()=>{this.p=blank();this.sim.reset();this.game.nav.custom=null;this.game.resume();this.save()}]],'Текущая история и покупки в ней будут сброшены.',()=>this.journal())])
  }else items.push(['Игроки и цели',()=>{this.game.resume();net.open()}])
  this.actions(this.objective()?.[0]||'Задания','Сообщение от Леи',items,this.message()+(this.p.best?' Личный рекорд — '+this.p.best+' с.':''),this.game.phone)
 }
 private side(kind:string){
  if(net.active)return notify('Сетевой режим выбирается в комнате')
  const race=kind==='race',s=this.sim
  this.actions(race?'Прибрежный заезд':'Инкассация','Контракт',[['Принять',()=>{
   s.teleport(123,race?360:1284);s.spawnCar(race?0:22)
   this.run=kind;this.checkpoint=0;this.timer=race?85:115;this.game.nav.custom=null;this.game.resume()
  }]],race?'Семь ворот и 85 секунд. Старт на Коста-Бич.':'Доставьте Bastion SEC из порта в банк за 115 секунд. Вам выдадут машину.')
 }
 housing(){
  const s=this.sim
  this.actions('Апартаменты «Лагуна»','Сан-Пальма',this.p.home?[
   ['Вернуться домой',()=>{if(s.wanted)return notify('Сначала уйдите от полиции');s.teleport(-14,84);s.health=100;this.game.resume()}],['Гардероб',this.game.clothes]
  ]:[['Купить · $8 000',()=>{if(this.pay(8000)){this.p.home=true;this.save();this.housing()}}]],'После покупки вы сможете возвращаться домой через телефон и восстанавливать здоровье.')
 }
 interact(){
  const p=this.near(),g=this.game,s=this.sim
  if(!p)return notify('Подойдите ко входу или откройте телефон клавишей P')
  if(p.id==='port'&&this.chapter&&this.p.stage===7){
   const finish=(good:boolean)=>{
    this.p.ending=good?'Рауля оправдали. Мы встретили рассвет на пирсе. Впервые за год он снова говорил о море.':'Рауль не вернулся. На следующей неделе в порт пришёл ещё один пустой сейф.'
    this.advance(good?9000:18000)
    this.actions(good?'Чистая вода':'Цена молчания','Финал',[['Остаться в городе',g.resume]],this.p.ending)
   }
   return this.actions('Цена тишины','Лея Мора',[['Передать бумаги в газету',()=>finish(true)],['Продать архив',()=>finish(false)]],this.message())
  }
  switch(p.id){
   case 'home':return net.active?g.clothes():this.housing()
   case 'garage':return g.garage()
   case 'dealer':return g.fleet()
   case 'club':return g.clothes()
   case 'race':return this.side('race')
   case 'airport':if(s.spawnCar(30))notify('Вертолёт · Shift вверх, Ctrl вниз');return
   case 'gas':if(!s.driving)return notify('Подъезжайте на машине');if(this.pay(100))s.tune(s.carColor,s.carBoost);return
   case 'port':return this.actions(p.name,'Порт Аврора',[['Арендовать катер',()=>{if(s.spawnCar(28))g.resume()}],['Инкассация',()=>this.side('armored')]])
   case 'police':return this.actions(p.name,'Городская служба',[['Оплатить штраф · '+dollars(s.wanted*450),()=>{if(this.pay(s.wanted*450)){s.heat(0);g.resume()}}]])
   case 'shop':return this.actions(p.name,dollars(s.money),[
    ['Аптечка · $80',()=>{if(this.pay(80)){this.p.meds++;g.resume();notify('Аптечка в рюкзаке')}}],
    ['Броня · $300',()=>{if(this.pay(300)){s.armor=100;g.resume()}}],
    ['Патроны · $150',()=>{if(this.pay(150)){s.reserve.forEach((v,k)=>s.reserve[k]=v+s.clip[k]*3);g.resume()}}],
    ['Ограбить кассу',()=>this.vault(false)]
   ])
   case 'bank':return this.vault(true)
  }
 }
 private vault(bank:boolean){
  const story=bank&&this.p.stage===5&&!!this.chapter&&!this.run
  const key=bank?'bank':'shop'
  if(!story&&this.cooldown[key]>this.game.world.time)return notify('Здесь усилена охрана. Вернитесь через минуту.')
  const size=bank?4:3
  const state=new Array(size**2).fill(true)
  const toggle=(i:number)=>{
   for(const j of [i,i-1,i+1,i-size,i+size])if(j>=0&&j<state.length&&Math.abs(j%size-i%size)<=1)state[j]=!state[j]
  }
  const moves=new Set<number>()
  while(moves.size<(bank?4:2))moves.add(Math.floor(Math.random()*state.length))
  moves.forEach(toggle)
  if(state.every(Boolean)){toggle(0);moves.has(0)?moves.delete(0):moves.add(0)}
  const target=Array.from(moves)
  panel(bank?'Хранилище':'Касса',`<p>Зажгите все ячейки. Кнопка меняет свой цвет и цвет соседей по вертикали и горизонтали.</p><div id="puzzle" style="grid-template-columns:repeat(${size},1fr)">${state.map((_,i)=>`<button aria-label="Ячейка ${i+1}">${icon('Plus',20)}</button>`).join('')}</div><button class="secondary" id="help">Подсказка</button>`,this.game.resume,story?'Меридиан · Досье Рауля':'Налёт · '+dollars(bank?4800:750))
  const tiles=Array.from(document.querySelectorAll<HTMLButtonElement>('#puzzle button'))
  const draw=()=>tiles.forEach((b,i)=>{b.className=state[i]?'on':'';b.setAttribute('aria-pressed',String(state[i]))})
  tiles.forEach((b,i)=>b.onclick=()=>{
   audio.fx('click');toggle(i);moves.has(i)?moves.delete(i):moves.add(i);draw()
   if(state.every(Boolean)){
    this.game.resume();this.cooldown[key]=this.game.world.time+75
    this.sim.heat(bank?3:1)
    if(story)this.advance(4800);else this.reward(bank?4800:750,'Деньги у вас. Уходите!')
   }
  })
  $('help').onclick=()=>{draw();const i=Array.from(moves)[0];if(i!=null)tiles[i].classList.add('tip')}
  draw()
 }
}
