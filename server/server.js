import http from 'node:http';
import {randomBytes,randomInt} from 'node:crypto';
import {WebSocketServer} from 'ws';
import {authenticate,award,contact,contacts,close} from './store.js';

const rooms=new Map(), sessions=new Map(), accounts=new Map(), attempts=new Map();
const origins=(process.env.ALLOWED_ORIGINS || '').split(',').map(v=>v.trim()).filter(Boolean);
const server=http.createServer((req,res)=>{
  res.setHeader('Content-Type','application/json');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.end(JSON.stringify({status:'ok',rooms:rooms.size,players:sessions.size}));
});
// In production a separate frontend must be authorized explicitly.
function allowed({origin,req}){
  if(origins.length)return origins.includes(origin);
  if(process.env.NODE_ENV!=='production')return true;
  return !!req.headers.host&&origin==='https://'+req.headers.host;
}
const wss=new WebSocketServer({server,maxPayload:16384,perMessageDeflate:false,
  verifyClient:allowed});
const send=(ws,m)=>{if(ws?.readyState===1&&ws.bufferedAmount<512*1024)ws.send(JSON.stringify(m))};
const error=(ws,message)=>send(ws,{t:'error',message});
const all=(r,m,skip)=>{for(const p of r.people.values())if(p!==skip)send(p.ws,m)};
const notify=(room,text)=>all(room,{t:'note',text});
const text=(s,n)=>typeof s==='string'?s.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,n):'';
const validName=/^[А-Яа-яЁёA-Za-z0-9_-]{2,18}$/;
const dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z,p.y-q.y);
const spawn=slot=>({x:123-3*(slot%4),z:62-3*Math.floor(slot/4),y:0,yaw:0,car:-1,speed:0,weapon:0,color:0});
const race=[[120,-120],[-120,-120],[-120,120],[120,120],[120,47]];
const coop=[[106,-75],[106,-276]];
const points=[[106,36],[106,84],[106,-75],[-14,84],[-14,-156],[-254,-36],[106,204],[106,-276],[123,360],[-854,1044],[106,1284],[201,50]];
const modes=['free','race','teams','heist'];
const guns=[null,[26,225,85],[13,72,95],[23,114,175],[70,725,30]];
const call=f=>f.catch(e=>console.error('DB',e.message));

function makeRoom(mode,ff) {
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {code=Array.from({length:6},()=>chars[randomInt(chars.length)]).join('')} while(rooms.has(code));
  const r={code,mode:modes.includes(mode)?mode:'free',ff:!!ff,people:new Map(),owner:'',scores:[0,0],stage:0,unlock:0};
  rooms.set(code,r);
  return r;
}
function goal(p) {
  const r=p.room;
  if(r.unlock)return null;
  let coords,label;
  if(r.mode==='heist'){
    coords=coop[r.stage];
    label=r.stage?'Скройтесь вдвоём':'Вдвоём к банку';
  }
  if(r.mode==='race'){
    coords=race[p.cp];
    label='Гонка • '+(p.cp+1)+' / '+race.length;
  }
  return coords?{x:coords[0],z:coords[1],label}:null;
}
function roster(r){
  const players=[...r.people.values()].map(p=>({
    id:p.id,name:p.name,team:p.team,account:!!p.uid,voice:p.voice,online:!!p.ws,
    kills:p.kills,deaths:p.deaths,wins:p.wins,credits:p.credits,cp:p.cp
  }));
  for(const p of r.people.values()){
    send(p.ws,{t:'room',players,code:r.code,mode:r.mode,ff:r.ff,owner:r.owner,scores:r.scores,goal:goal(p)});
  }
}
function reward(p,kills,deaths,wins,credits) {
  p.kills+=kills; p.deaths+=deaths; p.wins+=wins; p.credits+=credits;
  call(award(p.uid,kills,deaths,wins,credits));
}
function finish(r,winners,message){
  if(r.unlock)return;
  for(const w of winners)reward(w,0,0,1,1500);
  notify(r,message+'  •  +1 500 $');
  r.unlock=Date.now()+8000;
  roster(r);
}
function tasks(p){
  const r=p.room,g=goal(p);
  if(!g||p.hp<=0||Math.hypot(p.x-g.x,p.z-g.z)>17||Math.abs(p.y)>5)return;
  if(r.mode==='race'&&p.car>=0&&p.car<28){
    if(p.cp+1>=race.length)finish(r,[p],p.name+' выигрывает гонку!');
    else{p.cp++;roster(r)}
  }
  if(r.mode==='heist'){
    const crew=[...r.people.values()].filter(q=>q.ws&&q.hp>0&&Math.hypot(q.x-g.x,q.z-g.z)<17&&Math.abs(q.y)<5&&(!r.stage||q.looted));
    if(crew.length<2)return;
    if(!r.stage){
      for(const q of crew)q.looted=true;
      r.stage=1;notify(r,'Касса взята! Экипаж, уходите к точке сбора');roster(r);
    }else finish(r,crew,'Налёт удался! '+crew.map(q=>q.name).join(', '));
  }
}
function damage(q,value,p) {
  if(q.hp<=0)return;
  const r=q.room;
  q.hp=Math.max(0,q.hp-value);
  send(q.ws,{t:'hp',hp:q.hp});
  if(q.hp)return;
  q.deadUntil=Date.now()+5000;
  reward(q,0,1,0,0);
  if(p){
    reward(p,1,0,0,100);
    notify(r,p.name+'  ✕  '+q.name);
    if(r.mode==='teams'&&p.team!==q.team&&!r.unlock){
      if(++r.scores[p.team]>=10)finish(r,[...r.people.values()].filter(u=>u.team===p.team),
        (p.team?'Бирюзовые':'Коралловые')+' побеждают');
    }
  }else notify(r,q.name+' выбыл');
  roster(r);
}
function fire(p,id,now) {
  const r=p.room,weapon=guns[p.weapon];
  if(!weapon||p.hp<=0||p.car>=0||p.nextShot>now)return;
  const [amount,interval,range]=weapon;
  p.nextShot=now+interval;p.flash=now+125;
  const q=r.people.get(id);
  if(!q||!q.ws||q===p||!q.hp||(!r.ff&&q.team===p.team))return;
  const d=dist(p,q);
  const aim=-(q.x-p.x)*Math.sin(p.yaw)-(q.z-p.z)*Math.cos(p.yaw);
  if(d>range||(d>4&&aim<d*0.28))return;
  damage(q,amount,p);
}
function movement(p,m,now){
  if(!p.hp||![m.x,m.y,m.z,m.yaw,m.car,m.speed,m.weapon,m.color].every(Number.isFinite))return;
  if(Math.abs(m.x)>2550||Math.abs(m.z)>2550||m.y< -35||m.y>450||Math.abs(m.speed)>150||
     Math.abs(m.yaw)>6.284||!Number.isInteger(m.color)||m.color<0||m.color>0xffffff||
     !Number.isInteger(m.car)||m.car< -1||m.car>31||!Number.isInteger(m.weapon)||m.weapon<0||m.weapon>4)return;
  const pace=m.car>=0||p.car>=0?127:23;
  p.allowance=Math.min(30,p.allowance+(now-p.last)*pace/1000);
  p.last=now;
  const delta=dist(p,m);
  if(delta>p.allowance){
    if(now-p.warn>1500){send(p.ws,{t:'reset',start:{x:p.x,y:p.y,z:p.z}});p.warn=now}
    return;
  }
  p.allowance-=delta;
  for(const k of ['x','y','z','yaw','car','weapon','speed','color'])p[k]=m[k];
  tasks(p);
}
async function social(p){
  if(!p.uid)return;
  const list=await contacts(p.uid);
  for(const entry of list){
    const friend=accounts.get(entry.uid);
    if(entry.status==='friends'&&friend?.ws)entry.code=friend.room.code;
  }
  send(p.ws,{t:'contacts',list});
}
function depart(p) {
  if(!sessions.delete(p.token))return;
  if(p.uid)accounts.delete(p.uid);
  if(p.ws)p.ws.player=null;
  const r=p.room;
  r.people.delete(p.id);
  if(!r.people.size){rooms.delete(r.code);return}
  if(r.owner===p.id)r.owner=([ ...r.people.values()].find(q=>q.ws)||r.people.values().next().value).id;
  if(r.mode==='heist'&&r.stage&&[...r.people.values()].filter(q=>q.looted).length<2){
    r.stage=0;for(const q of r.people.values())q.looted=false;
  }
  roster(r);
}
function welcome(ws,p,resumed=false){
  p.ws=ws;ws.player=p;p.expires=0;
  send(ws,{t:'welcome',id:p.id,token:p.token,start:resumed?{x:p.x,y:p.y,z:p.z}:spawn(p.slot),hp:p.hp});
  roster(p.room);
  call(social(p));
}
async function hello(ws,m){
  const {action}=m;
  if(action==='resume'){
    const p=sessions.get(m.token);
    if(!p)return error(ws,'Сеанс истёк. Войдите заново.');
    if(p.ws){p.ws.player=null;p.ws.close(4000)}
    sessions.delete(p.token);
    p.token=randomBytes(32).toString('hex');
    sessions.set(p.token,p);
    p.allowance=30;
    return welcome(ws,p,true);
  }
  const code=text(m.code,6).toUpperCase();
  if(code&&!rooms.has(code))return error(ws,'Комната не найдена. Проверьте код.');
  if(code&&rooms.get(code).people.size>=32)return error(ws,'В комнате уже 32 игрока.');
  const name=text(m.name,18);
  if(!validName.test(name))return error(ws,'Имя от 2 до 18 знаков. Допустимы буквы, цифры, _ и -.');
  let profile;
  if(action!=='guest'){
    if(!['login','register'].includes(action)||typeof m.password!=='string'||m.password.length<8||m.password.length>128)
      return error(ws,'Укажите пароль от 8 до 128 знаков.');
    const key=ws.ip;
    let bucket=attempts.get(key);
    if(!bucket||bucket.end<Date.now())attempts.set(key,bucket={end:Date.now()+60000,n:0});
    if(++bucket.n>40)return error(ws,'Слишком много попыток. Подождите минуту.');
    profile=await authenticate(action,name,m.password);
    if(!profile)return error(ws,action==='register'?'Это имя уже занято.':'Проверьте имя и пароль.');
    if(ws.readyState!==1)return;
    const old=accounts.get(profile.uid);
    if(old?.ws)return error(ws,'Аккаунт уже в игре.');
    if(old)depart(old);
  }
  const room=code?rooms.get(code):makeRoom(m.mode,m.ff);
  if(!room)return error(ws,'Комната не найдена. Проверьте код.');
  const others=[...room.people.values()];
  if(others.length>=32)return error(ws,'В комнате уже 32 игрока.');
  if(others.some(p=>p.name.toLowerCase()===name.toLowerCase()))return error(ws,'Это имя уже в комнате.');
  let slot=0;
  while(others.some(q=>q.slot===slot))slot++;
  const team=room.mode==='teams'&&others.filter(p=>p.team===0).length>others.length/2?1:0;
  const p={...spawn(slot),slot,id:randomBytes(8).toString('hex'),token:randomBytes(32).toString('hex'),
    name:profile?.name||name,uid:profile?.uid,room,team,hp:100,deadUntil:0,cp:0,nextShot:0,flash:0,voice:false,
    kills:profile?.kills||0,deaths:profile?.deaths||0,wins:profile?.wins||0,credits:profile?.credits||0,
    last:Date.now(),allowance:20,warn:0,chatAt:0};
  if(!room.owner)room.owner=p.id;
  sessions.set(p.token,p);
  room.people.set(p.id,p);
  if(p.uid)accounts.set(p.uid,p);
  welcome(ws,p);
  notify(room,p.name+' в игре');
}
async function message(ws,m){
  if(!ws.player){
    if(ws.busy||m.t!=='hello')return;
    ws.busy=true;
    try{await hello(ws,m)}finally{ws.busy=false}
    return;
  }
  const p=ws.player,r=p.room,now=Date.now();
  switch(m.t){
    case 'warp': {
      if(!p.hp||![m.x,m.z].every(Number.isFinite)||Math.abs(m.x)>2500||Math.abs(m.z)>2500)break;
      const nearby=Math.hypot(p.x-m.x,p.z-m.z)<24;
      const fast=r.mode==='free'&&(Math.abs(m.x-120)<8||points.some(([x,z])=>Math.hypot(x-m.x,z-m.z)<20));
      if(fast||nearby&&now>(p.lastWarp||0)+1000){
        p.x=m.x;p.z=m.z;p.y=0;p.allowance=25;p.lastWarp=now;
      }
      break;
    }
    case 'move': movement(p,m,now);break;
    case 'fire':fire(p,m.id,now);break;
    case 'ouch':if(Number.isFinite(m.value)&&m.value>0)damage(p,Math.min(100,Math.ceil(m.value)));break;
    case 'ff':
      if(r.owner!==p.id)return error(ws,'Только владелец меняет правила.');
      if(typeof m.value!=='boolean'||m.value===r.ff||now<p.ruleAt)break;
      p.ruleAt=now+250;
      r.ff=!!m.value;roster(r);notify(r,'Огонь по своим '+(r.ff?'включён':'выключен'));break;
    case 'chat':{
      const body=text(m.text,200);
      if(now>=p.chatAt&&body){p.chatAt=now+450;all(r,{t:'chat',name:p.name,text:body})}
      break;
    }
    case 'voice':
      if(typeof m.value!=='boolean'||p.voice===m.value)break;
      p.voice=m.value;roster(r);break;
    case 'signal':{
      const q=r.people.get(m.id);
      if(!p.voice||!q?.voice||p===q)break;
      const {sdp,candidate}=m.signal||{};
      if(sdp&&['offer','answer'].includes(sdp.type)&&typeof sdp.sdp==='string'){
        send(q.ws,{t:'signal',id:p.id,signal:{sdp:{type:sdp.type,sdp:sdp.sdp}}});
      }else if(typeof candidate?.candidate==='string'&&candidate.candidate.length<2048){
        const {sdpMid,sdpMLineIndex,usernameFragment}=candidate;
        if(sdpMid!=null&&typeof sdpMid!=='string'||sdpMLineIndex!=null&&!Number.isInteger(sdpMLineIndex)||
           usernameFragment!=null&&typeof usernameFragment!=='string')break;
        send(q.ws,{t:'signal',id:p.id,signal:{candidate:{candidate:candidate.candidate,sdpMid,sdpMLineIndex,usernameFragment}}});
      }
      break;
    }
    case 'contacts':if(!p.socialAt||now>p.socialAt){p.socialAt=now+1500;await social(p)}break;
    case 'friend':{
      if(!p.uid||p.friendAt>now)break;
      p.friendAt=now+500;
      const uid=text(m.name,18).toLowerCase();
      if(!validName.test(uid)||uid===p.uid)break;
      await contact(p.uid,uid,m.remove);
      await social(p);
      const q=accounts.get(uid);
      if(q)await social(q);
      break;
    }
    case 'leave':depart(p);ws.close();break;
  }
}
wss.on('connection',(ws,req)=>{
  ws.ip=req.socket.remoteAddress;
  ws.budget=80;ws.alive=true;ws.until=Date.now()+30000;
  ws.on('pong',()=>ws.alive=true);
  ws.on('error',()=>ws.terminate());
  ws.on('message',data=>{
    if(ws.readyState!==1)return;
    if(--ws.budget<0)return ws.close(1008);
    let m;
    try{m=JSON.parse(data.toString())}catch{return}
    if(m&&typeof m.t==='string')message(ws,m).catch(e=>{console.error(e.message);error(ws,'Ошибка сервера. Повторите позже.')});
  });
  ws.on('close',()=>{
    const p=ws.player;
    if(!p)return;
    p.ws=null;p.voice=false;p.expires=Date.now()+90000;roster(p.room);
  });
});
const interval=setInterval(()=>{
  const now=Date.now();
  for(const ws of wss.clients)ws.budget=Math.min(ws.budget+4,80);
  for(const [ip,b] of attempts)if(b.end<now)attempts.delete(ip);
  for(const p of sessions.values()){
    if(p.expires&&now>=p.expires)depart(p);
    else if(p.deadUntil&&now>=p.deadUntil){
      Object.assign(p,spawn(p.slot),{hp:100,deadUntil:0,allowance:20});
      send(p.ws,{t:'respawn',start:spawn(p.slot)});
    }
  }
  for(const r of rooms.values()){
    if(r.unlock&&now>=r.unlock){
      r.unlock=r.stage=0;r.scores=[0,0];
      for(const p of r.people.values()){p.cp=0;p.looted=false}
      roster(r);
    }
    const state=[];
    for(const p of r.people.values()){
      if(p.ws)state.push([p.id,p.x,p.y,p.z,p.yaw,p.car,p.speed,p.weapon,p.color,p.hp,now<p.flash]);
    }
    all(r,{t:'state',state});
  }
},80);
const heart=setInterval(()=>{
  for(const ws of wss.clients){
    if(!ws.alive||(!ws.player&&Date.now()>ws.until)){ws.terminate();continue}
    ws.alive=false;ws.ping();
  }
},15000);
server.listen(Number(process.env.PORT||8787),'0.0.0.0',()=>console.log('Costa Vela WS',server.address().port));
async function stop(){
  clearInterval(interval);clearInterval(heart);
  for(const ws of wss.clients)ws.terminate();
  server.close();wss.close();
  await close();
}
process.once('SIGTERM',stop);
process.once('SIGINT',stop);
