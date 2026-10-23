import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
const port=19486;
test('two authenticated clients share one server room; owner, sessions and SSE validated',async()=>{
  const process=spawn(globalThis.process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...globalThis.process.env,CHART_DUEL_PORT:String(port),CHART_DUEL_HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
  try{
    await Promise.race([once(process.stdout,'data'),once(process,'exit').then(()=>{throw new Error('Server did not start');})]);
    const base=`http://127.0.0.1:${port}`;
    async function call(route,data,token){const r=await fetch(base+route,{method:data?'POST':'GET',headers:{...(data?{'Content-Type':'application/json'}:{}),...(token?{Authorization:`Bearer ${token}`}:{})},...(data?{body:JSON.stringify(data)}:{})});return {status:r.status,data:await r.json()};}
    const a=(await call('/api/enter',{mode:'create',character:0})).data;
    const b=(await call('/api/enter',{mode:'join',character:1,code:a.state.roomCode})).data;
    assert.equal(a.state.roomCode,b.state.roomCode);assert.equal((await call('/api/state',null,a.token)).data.players.length,2);
    assert.equal((await call('/api/action',{type:'start'},b.token)).status,400);
    assert.equal((await call('/api/state',null,'fake-token')).status,400);
    assert.equal((await call('/api/action',{type:'start',fillBots:false},a.token)).status,200);
    let sa=(await call('/api/state',null,a.token)).data;
    assert.equal((await call('/api/action',{type:'trade',stock:0,side:'buy',quantity:20,quote:sa.stocks[0].actualPrice},a.token)).status,200);
    await call('/api/action',{type:'scan',target:sa.me.id},b.token);
    const sb=(await call('/api/state',null,b.token)).data;assert.equal(sb.me.scan.holdings[0],20);assert.equal(sb.players.find(p=>p.id===sa.me.id).cash,undefined);
    const stream=await fetch(base+'/api/stream',{headers:{Authorization:`Bearer ${b.token}`}});assert.equal(stream.headers.get('content-type'),'text/event-stream');const reader=stream.body.getReader();const chunk=await reader.read();assert.match(new TextDecoder().decode(chunk.value),/"state":"playing"/);await reader.cancel();
    assert.equal((await call('/api/enter',{mode:'join',character:2,code:a.state.roomCode})).status,400);
    const f=await fetch(base+'/api/action',{method:'POST',headers:{Origin:'http://untrusted.example',Authorization:`Bearer ${a.token}`},body:'{}'});assert.equal(f.status,403);
  }finally{process.kill();await once(process,'exit');}
});
