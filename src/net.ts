import './net.css'
import {POIS} from './cityData'

const external=import.meta.env.VITE_WS_URL?.trim()
const guestOnly=!external && (import.meta.env.VITE_GUEST_WS==='1'||location.hostname.endsWith('.vercel.app'))
type Point={x:number,y:number,z:number}
type Move=Point & {yaw:number,car:number,speed:number,weapon:number,color:number}
type Member={id:string,name:string,team:number,account:boolean,voice:boolean,online:boolean,kills:number,deaths:number,wins:number,credits:number,cp:number}
type Friend={uid:string,name:string,status:string,code?:string}
export type Peer=Move & {id:string,name:string,team:number,dead:boolean,shooting:boolean,hp:number}
type Goal={x:number,z:number,label:string}
const modes:Record<string,string>={
  free:'Свободная игра',race:'Уличная гонка',teams:'Командный бой',heist:'Совместный налёт'
}
const details:Record<string,string>={
  free:'Исследуйте город. Для дуэли включите огонь по своим.',
  race:'На наземном транспорте первым пройдите пять точек по GPS.',
  teams:'Две команды. Побеждает та, что первой наберёт десять убийств.',
  heist:'Вдвоём доберитесь до банка «Меридиан», затем уйдите к клубу «Люмен».'
}
const pane=document.createElement('div'), badge=document.createElement('button'), toast=document.createElement('div')
pane.id='cvLobby';badge.id='cvNetwork';toast.id='cvToast'
pane.hidden=badge.hidden=toast.hidden=true
document.body.append(pane,badge,toast)
const q=<T extends HTMLElement=HTMLElement>(sel:string)=>pane.querySelector<T>(sel)!
const field=(sel:string)=>q<HTMLInputElement>(sel)
const esc=(s:string)=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
let ws:WebSocket|null=null, session='', startGame:(()=>void)|null=null
let reconnect:number|undefined,timer:number|undefined, retryAt=0, lastMove=0
let players:Member[]=[], friends:Friend[]=[], scores=[0,0], chat:string[]=[]
let current:Move|undefined, activeTab='players', mic:MediaStream|null=null
const peers=new Map<string,Peer>()
const voice=new Map<string,{pc:RTCPeerConnection,audio:HTMLAudioElement,ice:RTCIceCandidateInit[]}>()
function send(data:object){if(ws?.readyState===1&&ws.bufferedAmount<128000)ws.send(JSON.stringify(data))}
function notice(message:string){
  toast.textContent=message; toast.hidden=false;clearTimeout(timer)
  timer=window.setTimeout(()=>toast.hidden=true,3900)
}
function changeCaption(){
  badge.hidden=!net.active
  if(!net.active)return
  const n=players.filter(p=>p.online).length
  const label=net.mode==='teams'?scores.join('  /  ')+'  •  10':net.goal?.label||modes[net.mode]
  badge.innerHTML=`<i></i><strong>${esc(net.code)}</strong> &nbsp; ${n} / 32 &nbsp; · &nbsp; ${esc(label)} &nbsp;<span>Y</span>`
}
function sendMove(m:Move){
  lastMove=performance.now()
  send({t:'move',x:+m.x.toFixed(3),z:+m.z.toFixed(3),y:+m.y.toFixed(3),yaw:+m.yaw.toFixed(3),
    car:m.car,weapon:m.weapon,color:m.color,speed:+m.speed.toFixed(2)})
}
export const net={
  active:false, code:'', owner:'', mode:'free', id:'', myHp:100, dead:false, ff:false, spawn:0, corrected:false,
  start:{x:123,y:0,z:62} as Point, goal:null as Goal|null, peers,
  get modal(){return !pane.hidden},
  get team(){return players.find(p=>p.id===this.id)?.team??0},
  get kills(){return players.find(p=>p.id===this.id)?.kills??0},
  update(m:Move){
    if(!net.active||net.dead)return
    current=m
    if(performance.now()-lastMove>60)sendMove(m)
  },
  shoot(id?:string|null){if(net.active&&!net.dead){if(current)sendMove(current);send({t:'fire',id})}},
  injure(value:number){if(net.active&&!net.dead&&value>0)send({t:'ouch',value})},
  teleport(p:{x:number,z:number,y?:number}){
    if(!net.active)return true
    if(net.dead)return false
    const d=(pos:{x:number,z:number})=>Math.hypot(pos.x-p.x,pos.z-p.z)
    const fast=net.mode==='free'&&(Math.abs(p.x-120)<8||POIS.some(o=>d(o)<20)||d({x:201,z:50})<20)
    if(!fast&&d(current||net.start)>=24)return false
    current=undefined
    send({t:'warp',x:p.x,z:p.z})
    return true
  },
  open(){if(net.active)showRoom()},
  close(){hide()},
  leave(){
    net.active=false
    clearTimeout(reconnect);clearTimeout(timer)
    if(ws){send({t:'leave'});ws.onclose=null;ws.close();ws=null}
    mute();pane.hidden=badge.hidden=toast.hidden=true
    pane.replaceChildren();players=[];friends=[];chat=[];peers.clear()
    session=net.id=net.code=net.owner='';startGame=null;net.goal=null;net.myHp=100;net.dead=false
    net.mode='free';net.ff=false;net.corrected=false;net.spawn=0;current=undefined
    retryAt=lastMove=0;activeTab='players'
  }
}
function hide(){
  pane.hidden=true;pane.replaceChildren()
  if(!net.active)net.leave()
}
function frame(html:string){
  pane.innerHTML=`<section role="dialog" aria-modal="true" aria-label="Сетевая игра">
    <button class="cvClose" aria-label="Закрыть" type="button">×</button>
    <div class="cvHead">COSTA VELA &nbsp; / &nbsp; ONLINE</div>${html}</section>`
  pane.hidden=false;document.exitPointerLock?.();q('.cvClose').onclick=hide
}
function info(msg:string){
  const out=q('#cvStatus')
  if(!out){notice(msg);return}
  out.textContent=msg
  q<HTMLButtonElement>('#cvConnect').disabled=false
}
export function openLobby(onStart:()=>void){
  if(net.active){showRoom();return}
  net.leave()
  startGame=onStart
  let name='Пилот'+Math.floor(100+Math.random()*900)
  try{name=localStorage.getItem('cvName')||name}catch{}
  frame(`<h2>Сетевая игра</h2>
    <form id="cvForm">
      <div class="cvRow">
        <label>Имя игрока<input id="cvName" autocomplete="username" required minlength="2" maxlength="18" value="${esc(name)}"></label>
        <label>Профиль<select id="cvAuth">
          <option value="guest">Гость</option><option value="login">Вход</option><option value="register">Регистрация</option>
        </select></label>
      </div>
      <label id="cvPassLabel" hidden>Пароль<input id="cvPass" type="password" autocomplete="current-password" placeholder="Минимум 8 символов" minlength="8" maxlength="128"></label>
      <div class="cvTabs"><button type="button" class="chosen" id="cvCreate">Создать комнату</button><button type="button" id="cvJoin">Войти по коду</button></div>
      <div id="cvHost">
        <label>Режим<select id="cvMode">${Object.entries(modes).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
        <p id="cvDesc">${details.free}</p>
        <label class="cvCheck"><input id="cvFF" type="checkbox">Огонь по своим</label>
      </div>
      <div id="cvGuest" hidden>
        <label>Код комнаты<input id="cvCode" autocapitalize="characters" placeholder="6 знаков" minlength="6" maxlength="6"></label>
        <p>Код отображается в верхней части экрана у создателя комнаты.</p>
      </div>
      <div id="cvStatus" role="status"></div>
      <button id="cvConnect" class="cvPrimary" type="submit">Создать и играть</button>
      <p id="cvHint">Гостевая статистика хранится до выхода из комнаты.</p>
    </form>`)
  if(guestOnly){
    field('#cvAuth').value='guest'
    field('#cvAuth').disabled=true
    q('#cvHint').textContent='Гостевая комната и статистика временные. Если код недоступен, создайте новую комнату.'
  }
  let join=false
  const select=(v:boolean)=>{
    join=v
    q('#cvHost').hidden=v;q('#cvGuest').hidden=!v
    field('#cvCode').required=v;field('#cvCode').disabled=!v
    q('#cvCreate').classList.toggle('chosen',!v);q('#cvJoin').classList.toggle('chosen',v)
    q('#cvConnect').textContent=v?'Войти в игру':'Создать и играть'
    if(v)field('#cvCode').focus()
  }
  q('#cvCreate').onclick=()=>select(false);q('#cvJoin').onclick=()=>select(true)
  q('#cvMode').onchange=()=>q('#cvDesc').textContent=details[field('#cvMode').value]
  q('#cvAuth').onchange=()=>{
    const action=field('#cvAuth').value
    const guest=action==='guest'
    q('#cvPassLabel').hidden=guest;field('#cvPass').disabled=guest;field('#cvPass').required=!guest
    field('#cvPass').setAttribute('autocomplete',action==='login'?'current-password':'new-password')
    q('#cvHint').textContent=guest?'Гостевая статистика хранится до выхода из комнаты.':'Аккаунт сохраняет друзей, сетевые награды и статистику.'
  }
  q('#cvForm').onsubmit=e=>{
    e.preventDefault()
    const name=field('#cvName').value.trim(),action=field('#cvAuth').value
    try{localStorage.setItem('cvName',name)}catch{}
    info('Подключение…');q<HTMLButtonElement>('#cvConnect').disabled=true
    connect({t:'hello',action,name,password:action==='guest'?undefined:field('#cvPass').value,code:join?field('#cvCode').value.trim():'',
      mode:field('#cvMode').value,ff:field('#cvFF').checked})
  }
}
function showRoom(){
  frame(`<h2>Комната <b id="cvRoomCode">${esc(net.code)}</b></h2>
    <div id="cvRules"></div>
    <div class="cvTabs"><button id="cvPlayers">Игроки</button><button id="cvFriends">Друзья</button><button id="cvChat">Чат</button></div>
    <div id="cvRoster"></div>
    <form id="cvSend" class="cvLine"><input autocomplete="off" id="cvText" placeholder="Сообщение в комнату" maxlength="200" aria-label="Сообщение"><button class="cvPrimary">Отправить</button></form>
    <div class="cvLine"><button id="cvMic"></button><button id="cvReturn">В игру</button></div>`)
  if(guestOnly)q('#cvFriends').style.display='none'
  q('#cvSend').onsubmit=e=>{
    e.preventDefault()
    const input=field('#cvText')
    if(input.value.trim()){send({t:'chat',text:input.value});input.value='';activeTab='chat';renderRoom();input.focus()}
  }
  q('#cvMic').onclick=toggleMic
  q('#cvReturn').onclick=hide
  q('#cvPlayers').onclick=()=>{activeTab='players';renderRoom()}
  q('#cvFriends').onclick=()=>{activeTab='friends';send({t:'contacts'});renderRoom()}
  q('#cvChat').onclick=()=>{activeTab='chat';renderRoom();field('#cvText').focus()}
  renderRoom()
  if(activeTab==='chat')field('#cvText').focus()
}
function renderRoom(){
  if(!net.active||!q('#cvRoster'))return
  const me=players.find(p=>p.id===net.id)
  const rule=net.ff?'Вкл':'Выкл'
  q('#cvRules').innerHTML=`<div class="cvLine"><strong>${modes[net.mode]}</strong>
    <button id="cvToggle" ${net.owner===net.id?'':'disabled'}>Огонь по своим · ${rule}</button></div>
    <p>${details[net.mode]}</p>`
  q('#cvToggle').onclick=()=>send({t:'ff',value:!net.ff})
  q('#cvMic').textContent=mic?'Отключить микрофон':'Включить голос'
  q('#cvMic').classList.toggle('chosen',!!mic)
  for(const t of ['Players','Friends','Chat'])q('#cv'+t).classList.toggle('chosen',t.toLowerCase()===activeTab)
  const roster=q('#cvRoster')
  if(activeTab==='players'){
    roster.innerHTML=`<div class="cvEntry"><small>Имя</small><small>Убийства · Смерти · Победы</small></div>`+
      players.map(p=>`<div class="cvEntry"><div>${net.mode==='teams'?`<b style="color:${p.team?'#70e9da':'#ff496e'}">● </b>`:''}
        ${esc(p.name)}${p.id===net.owner?' ★':''}${p.id===net.id?' (вы)':''}${p.voice?' ♫':''}${p.online?'':' · вне сети'}
        ${me?.account&&p.account&&p.id!==net.id&&!friends.some(f=>f.name===p.name)?`<button data-friend="${esc(p.name)}">+ Друг</button>`:''}</div>
        <strong>${p.kills} &nbsp;·&nbsp; ${p.deaths} &nbsp;·&nbsp; ${p.wins}</strong></div>`).join('')+`<p>Сетевые награды &nbsp; $ ${me?.credits||0}</p>`
  }else if(activeTab==='friends'){
    roster.innerHTML=me?.account?(friends.map(f=>`<div class="cvEntry">
      <span>${esc(f.name)} <small>${f.status==='received'?'Заявка':f.status==='sent'?'Отправлено':f.code?'В игре · '+esc(f.code):'Не в сети'}</small></span>
      <span>${f.status==='received'?`<button data-friend="${esc(f.name)}">Принять</button>`:''}
      <button data-remove="1" data-friend="${esc(f.name)}">Убрать</button></span></div>`).join('')||
        '<p>Добавляйте зарегистрированных игроков из списка участников комнаты.</p>'):'<p>Друзья доступны после регистрации.</p>'
  }else{
    roster.innerHTML=chat.map(line=>`<div class="cvMessage">${esc(line)}</div>`).join('')||'<p>Чат комнаты пуст.</p>'
    roster.scrollTop=roster.scrollHeight
  }
  roster.querySelectorAll<HTMLElement>('[data-friend]').forEach(b=>b.onclick=()=>send({t:'friend',name:b.dataset.friend,remove:!!b.dataset.remove}))
}
badge.onclick=()=>net.open()
window.addEventListener('keydown',ev=>{
  if(net.modal){
    ev.stopImmediatePropagation()
    if(ev.code==='Escape'){ev.preventDefault();hide()}
    return
  }
  if(net.active&&document.querySelector('#layer:not([hidden])')===null&&!ev.repeat&&['KeyY','Enter'].includes(ev.code)&&!(ev.target as HTMLElement)?.matches('input,textarea,select')){
    ev.stopImmediatePropagation();ev.preventDefault()
    activeTab=ev.code==='Enter'?'chat':'players';showRoom()
  }
},true)
window.addEventListener('pagehide',()=>net.leave())

function connect(greeting:Record<string,unknown>){
  clearTimeout(reconnect)
  if(ws){ws.onclose=null;ws.close();ws=null}
  const address=external || ((location.protocol==='https:'?'wss://':'ws://')+location.host+(guestOnly?'/api/ws':'/ws'))
  let socket:WebSocket
  try{socket=new WebSocket(address)}catch{info('Проверьте адрес сервера в VITE_WS_URL.');return}
  ws=socket
  const timeout=window.setTimeout(()=>{if(socket===ws)socket.close()},12000)
  socket.onopen=()=>{
    if(socket===ws)send(greeting)
    delete greeting.password
    delete greeting.token
  }
  socket.onmessage=e=>{
    if(socket!==ws)return
    let m
    try{m=JSON.parse(e.data)}catch{return}
    switch(m.t){
      case 'welcome':{
        clearTimeout(timeout)
        const resume=net.active,wasDead=net.dead
        session=m.token;net.id=m.id;net.active=true;net.myHp=m.hp;net.dead=m.hp<=0
        net.start=m.start;retryAt=0
        if(!resume){
          hide()
          const cb=startGame;startGame=null;cb?.()
        }else{
          if(!net.dead&&(wasDead||current&&Math.hypot(current.x-net.start.x,current.z-net.start.z)>24)){
            net.corrected=!wasDead;net.spawn++;current=undefined
          }
          notice('Соединение восстановлено')
          if(mic)send({t:'voice',value:true})
        }
        break
      }
      case 'room':
        players=m.players;scores=m.scores
        net.code=m.code;net.mode=m.mode;net.owner=m.owner;net.ff=m.ff;net.goal=m.goal
        updateVoice();changeCaption();renderRoom()
        break
      case 'state':{
        const seen=new Set<string>()
        for(const [id,x,y,z,yaw,car,speed,weapon,color,hp,shooting] of m.state){
          if(id===net.id)continue
          const p=players.find(q=>q.id===id)
          if(!p)continue
          peers.set(id,{id,name:p.name,team:p.team,x,y,z,yaw,car,speed,weapon,color,hp,dead:hp<=0,shooting})
          seen.add(id)
        }
        for(const id of peers.keys())if(!seen.has(id))peers.delete(id)
        break
      }
      case 'hp':net.myHp=m.hp;net.dead=m.hp<=0;break
      case 'respawn':
      case 'reset':
        net.corrected=m.t==='reset'
        if(!net.corrected){net.dead=false;net.myHp=100}
        net.start=m.start;net.spawn++;current=undefined;break
      case 'error':
        clearTimeout(timeout)
        if(!net.active){socket.onclose=null;socket.close();ws=null;info(m.message)}
        else if(greeting.action==='resume'&&retryAt){net.leave();notice(m.message)}
        else notice(m.message)
        break
      case 'contacts':friends=m.list;renderRoom();break
      case 'note':notice(m.text);break
      case 'chat':{
        const line=m.name+'  ›  '+m.text
        chat.push(line);if(chat.length>50)chat.shift()
        if(net.modal&&activeTab==='chat')renderRoom()
        else notice(line)
        break
      }
      case 'signal':receiveSignal(m.id,m.signal).catch(()=>dropVoice(m.id));break
    }
  }
  socket.onclose=()=>{
    clearTimeout(timeout)
    if(ws!==socket)return
    ws=null
    for(const id of voice.keys())dropVoice(id)
    if(!net.active){info('Сервер недоступен. Повторите попытку через минуту.');return}
    if(!retryAt)retryAt=Date.now()
    if(Date.now()-retryAt>90000){net.leave();notice('Сеанс истёк. Войдите через главное меню.');return}
    badge.textContent='Восстанавливаем связь…'
    reconnect=window.setTimeout(()=>connect({t:'hello',action:'resume',token:session}),1800)
  }
}
function dropVoice(id:string){
  const link=voice.get(id)
  if(!link)return
  voice.delete(id)
  link.pc.close();link.audio.pause();link.audio.srcObject=null;link.audio.remove()
}
function mute(){
  for(const id of voice.keys())dropVoice(id)
  mic?.getTracks().forEach(t=>t.stop());mic=null
  send({t:'voice',value:false});renderRoom()
}
async function toggleMic(){
  if(mic){mute();return}
  try{
    const before=net.id
    q<HTMLButtonElement>('#cvMic').disabled=true
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
    if(!net.active||net.id!==before){stream.getTracks().forEach(t=>t.stop());return}
    mic=stream
    send({t:'voice',value:true});renderRoom()
  }catch{notice('Нужны доступ к микрофону и HTTPS или localhost.')}
  finally{if(q('#cvMic'))q<HTMLButtonElement>('#cvMic').disabled=false}
}
function updateVoice(){
  if(!mic)return
  for(const id of voice.keys())if(!players.some(p=>p.id===id&&p.voice&&p.online))dropVoice(id)
  if(!players.find(p=>p.id===net.id)?.voice)return
  for(const p of players){
    if(p.id===net.id||!p.voice||!p.online||voice.has(p.id))continue
    const id=p.id
    try{
      const iceServers:RTCIceServer[]=import.meta.env.VITE_ICE_SERVERS?JSON.parse(import.meta.env.VITE_ICE_SERVERS):[{urls:'stun:stun.l.google.com:19302'}]
      const pc=new RTCPeerConnection({iceServers})
      const audio=document.createElement('audio');audio.autoplay=true;document.body.append(audio)
      voice.set(id,{pc,audio,ice:[]})
      pc.ontrack=e=>{audio.srcObject=e.streams[0];audio.play().catch(()=>notice('Откройте чат для активации звука'))}
      pc.onicecandidate=e=>{if(e.candidate)send({t:'signal',id,signal:{candidate:e.candidate.toJSON()}})}
      pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed'){dropVoice(id);notice('Голос недоступен для '+p.name)}}
      mic.getTracks().forEach(t=>pc.addTrack(t,mic!))
      if(net.id<id)pc.setLocalDescription().then(()=>send({t:'signal',id,signal:{sdp:pc.localDescription}})).catch(()=>dropVoice(id))
    }catch{dropVoice(id);notice('Проверьте доступность WebRTC и настройки ICE.')}
  }
}
async function receiveSignal(id:string,s:{sdp?:RTCSessionDescriptionInit,candidate?:RTCIceCandidateInit}){
  const link=voice.get(id)
  if(!link||!mic)return
  const {pc,ice}=link
  if(s.sdp){
    await pc.setRemoteDescription(s.sdp)
    for(const candidate of ice.splice(0))await pc.addIceCandidate(candidate)
    if(s.sdp.type==='offer'){
      await pc.setLocalDescription()
      send({t:'signal',id,signal:{sdp:pc.localDescription}})
    }
  }
  if(s.candidate){
    if(pc.remoteDescription)await pc.addIceCandidate(s.candidate)
    else if(ice.length<64)ice.push(s.candidate)
  }
}

