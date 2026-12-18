import assert from 'node:assert/strict';
import test from 'node:test';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
import WebSocket from 'ws';
import server from '../api/ws.js';

test('Vercel adapter, single instance, two guest clients', async t=>{
  assert.equal(server.listening,false);
  const sockets=[];
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{
    for(const ws of sockets)ws.terminate();
    server.close();
  });
  const host='127.0.0.1:'+server.address().port;
  const url='ws://'+host+'/api/ws';
  const status=await fetch('http://'+host+'/api/ws');
  assert.equal((await status.json()).mode,'guest');
  const forbidden=new WebSocket(url,{origin:'https://unrelated.example'});
  assert.match((await once(forbidden,'error'))[0].message,/401/);
  async function open(payload) {
    const ws=new WebSocket(url,{origin:'https://'+host});
    sockets.push(ws);
    const events=[];
    ws.on('message',m=>events.push(JSON.parse(m)));
    await once(ws,'open');
    function send(m){ws.send(JSON.stringify(m))}
    async function wait(type,pred=()=>true,timeout=2500){
      const end=Date.now()+timeout;
      while(Date.now()<end){
        const index=events.findIndex(m=>m.t===type&&pred(m));
        if(index>=0)return events.splice(index,1)[0];
        await sleep(10);
      }
      throw new Error('Timeout '+type);
    }
    send({t:'hello',action:'guest',...payload});
    return {ws,events,send,wait};
  }
  const rejected=await open({name:'NoAccount',action:'login'});
  assert.match((await rejected.wait('error')).message,/гостевые/);
  const a=await open({name:'Пилот'});
  const {id}=await a.wait('welcome');
  const {code}=await a.wait('room');
  const b=await open({name:'Лагуна',code});
  const remote=await b.wait('welcome');
  const room=await a.wait('room',m=>m.players.length===2);
  assert.equal(room.owner,id);
  assert.ok(room.players.every(p=>!p.account));
  a.send({t:'move',x:123,y:0,z:62,yaw:Math.PI/2,weapon:4,car:-1,speed:0,color:0});
  b.send({t:'chat',text:'Салют'});
  assert.equal((await a.wait('chat')).text,'Салют');
  b.send({t:'ff',value:true});
  assert.match((await b.wait('error')).message,/владелец/);
  a.send({t:'fire',id:remote.id});
  await b.wait('state',m=>m.state.some(row=>row[0]===id&&row[10]));
  assert(!b.events.some(m=>m.t==='hp'));
  a.send({t:'ff',value:true});
  await b.wait('room',m=>m.ff);
  for(const hp of [30,0]){
    await sleep(810);
    a.send({t:'fire',id:remote.id});
    assert.equal((await b.wait('hp')).hp,hp);
  }
  const start=Date.now();
  await a.wait('room',m=>m.players[0].kills===1&&m.players[1].deaths===1);
  b.ws.terminate();
  const again=await open({action:'resume',token:remote.token});
  assert.equal((await again.wait('welcome')).hp,0);
  await again.wait('respawn',()=>true,8000);
  assert.ok(Date.now()-start>=4930);
});
