import {before, after, test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import WebSocket from 'ws'

let child,url
const clients=[]
before(async()=>{
  child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0',DATABASE_URL:process.env.TEST_DATABASE_URL||'',SQLITE_PATH:':memory:',ALLOWED_ORIGINS:'https://game.example.test'}})
  child.stderr.pipe(process.stderr)
  const line=(await once(child.stdout,'data'))[0].toString()
  url='ws://127.0.0.1:'+line.match(/WS (\d+)/)[1]
})
after(async()=>{
  for(const c of clients)c.ws.terminate()
  child.kill('SIGTERM')
  await once(child,'exit')
})
async function open(payload){
  const ws=new WebSocket(url,{origin:'https://game.example.test'})
  const events=[]
  ws.on('message',msg=>events.push(JSON.parse(msg)))
  await once(ws,'open')
  const client={
    ws,events,
    send:m=>ws.send(JSON.stringify(m)),
    async wait(t,match=()=>true,timeout=2200){
      const end=Date.now()+timeout
      do{
        const index=events.findIndex(m=>m.t===t&&match(m))
        if(index>=0)return events.splice(index,1)[0]
        await sleep(12)
      }while(Date.now()<end)
      assert.fail('Timeout '+t+' '+JSON.stringify(events.slice(-3)))
    }
  }
  clients.push(client)
  client.send({t:'hello',action:'guest',...payload})
  return client
}
const pose=(x=123,z=62,car=-1)=>({t:'move',x,y:0,z,yaw:Math.PI/2,car,speed:0,weapon:4,color:14})

test('Cross-origin connections outside ALLOWED_ORIGINS are refused',async()=>{
  const ws=new WebSocket(url,{origin:'https://other.example.test'})
  const [err]=await once(ws,'error')
  assert.match(err.message,/401/)
})

test('Owner controls damage, server enforces fire rate and respawn, login restores stats and friends',async()=>{
  const a=await open({action:'register',name:'Алиса',password:'unit-test-1'})
  const {id}=await a.wait('welcome')
  const {code}=await a.wait('room')
  const b=await open({action:'register',name:'Борис',password:'unit-test-2',code})
  const bob=await b.wait('welcome')
  a.send(pose())
  b.send({t:'ff',value:true})
  assert.match((await b.wait('error')).message,/владелец/)
  a.send({t:'fire',id:bob.id})
  await b.wait('state',m=>m.state.some(row=>row[0]===id&&row[10]))
  assert.equal(b.events.some(m=>m.t==='hp'),false)
  a.send({t:'friend',name:'Борис'})
  await b.wait('contacts',m=>m.list[0]?.status==='received')
  b.send({t:'friend',name:'Алиса'})
  await a.wait('contacts',m=>m.list[0]?.status==='friends'&&m.list[0]?.code===code)
  b.send({t:'chat',text:'Привет!'})
  assert.equal((await a.wait('chat')).text,'Привет!')
  a.send({t:'ff',value:true})
  await b.wait('room',r=>r.ff)
  await sleep(800)
  a.send({t:'fire',id:bob.id})
  a.send({t:'fire',id:bob.id})
  assert.equal((await b.wait('hp')).hp,30)
  await sleep(800)
  assert.equal(b.events.some(m=>m.t==='hp'),false)
  const start=Date.now()
  a.send({t:'fire',id:bob.id})
  assert.equal((await b.wait('hp')).hp,0)
  await a.wait('room',r=>r.players[0]?.kills===1&&r.players[1]?.deaths===1)
  b.ws.terminate()
  const resumed=await open({action:'resume',token:bob.token})
  const fresh=await resumed.wait('welcome')
  assert.equal(fresh.hp,0)
  assert.notEqual(fresh.token,bob.token)
  const expired=await open({action:'resume',token:bob.token})
  assert.match((await expired.wait('error')).message,/истёк/)
  await resumed.wait('respawn',()=>true,8000)
  assert(Date.now()-start>=4950)
  a.send({t:'leave'})
  await once(a.ws,'close')
  const bad=await open({action:'login',name:'Алиса',password:'invalid-pass'})
  await bad.wait('error')
  const c=await open({action:'login',name:'Алиса',password:'unit-test-1',code})
  const stats=await c.wait('room')
  const alice=stats.players.find(p=>p.name==='Алиса')
  assert.equal(alice.kills,1)
  assert.equal(alice.credits,100)
  assert.equal((await c.wait('contacts')).list[0].status,'friends')
  assert.equal(stats.owner,bob.id)
})

test('32 guests fit and 33rd is refused. Team fire, speed limits, car sync, RTC relay',async()=>{
  const host=await open({name:'Гость0',mode:'teams'})
  const {id}=await host.wait('welcome')
  const {code}=await host.wait('room')
  const others=await Promise.all(Array.from({length:31},(_,i)=>open({name:'Гость'+(i+1),code})))
  const room=await host.wait('room',m=>m.players.length===32)
  const last=await open({name:'Лишний',code})
  assert.match((await last.wait('error')).message,/32/)
  const entries=await Promise.all(others.map(c=>c.wait('welcome')))
  const index=entries.findIndex(p=>p.id===room.players[1].id)
  const b=others[index]
  b.send(pose(1000,-1500))
  await b.wait('reset')
  host.send(pose(123,62,12))
  await b.wait('state',m=>m.state.some(row=>row[0]===id&&row[5]===12))
  host.send({t:'fire',id:entries[index].id})
  await b.wait('state',m=>m.state.some(row=>row[0]===id&&row[5]===12))
  assert(!b.events.some(m=>m.t==='hp'))
  host.send(pose())
  host.send({t:'fire',id:entries[index].id})
  assert.equal((await b.wait('hp')).hp,30)
  host.send({t:'voice',value:true})
  b.send({t:'voice',value:true})
  await host.wait('room',m=>m.players.filter(p=>p.voice).length===2)
  host.send({t:'signal',id:entries[index].id,signal:{sdp:{type:'offer',sdp:'sample'}}})
  assert.equal((await b.wait('signal')).signal.sdp.sdp,'sample')
  for(const c of [host,...others,last])c.ws.terminate()
})

test('Co-op needs two participants in both zones, rewards each',async()=>{
  const a=await open({name:'Ника',mode:'heist'})
  const {code,goal}=await a.wait('room')
  const b=await open({name:'Лев',code})
  await b.wait('room')
  async function drive(from,to){
    const steps=Math.ceil(Math.abs(to.z-from.z)/20)
    for(let i=1;i<=steps;i++){
      await sleep(175)
      for(const c of [a,b])c.send(pose(from.x+(to.x-from.x)*i/steps,from.z+(to.z-from.z)*i/steps,0))
    }
  }
  await drive({x:123,z:62},goal)
  const second=await a.wait('room',r=>r.goal.z===-276)
  await drive(goal,second.goal)
  await b.wait('room',r=>r.players.every(p=>p.wins===1&&p.credits===1500))
})


test('Race validates order and requires a ground vehicle',async()=>{
  const a=await open({name:'Гонщик',mode:'race'})
  let {goal}=await a.wait('room')
  let x=123,z=62
  for(let i=0;i<5;i++){
    assert.equal(goal.label,'Гонка • '+(i+1)+' / 5')
    const dx=goal.x-x,dz=goal.z-z,steps=Math.ceil(Math.hypot(dx,dz)/22)
    for(let j=1;j<=steps;j++){
      await sleep(190)
      a.send(pose(x+dx*j/steps,z+dz*j/steps,1))
    }
    x=goal.x;z=goal.z
    const m=await a.wait('room',r=>r.players[0].cp===i+1||r.players[0].wins===1)
    goal=m.goal
    if(i===4)assert.equal(m.players[0].credits,1500)
  }
})

