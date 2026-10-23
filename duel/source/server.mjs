import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { Game, CHARACTERS, CARDS } from './engine.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));
const data=JSON.parse(fs.readFileSync(path.join(root,'data/history.json'),'utf8'));
const rooms=new Map(), sessions=new Map(), streams=new Set();
const port=Number(process.env.CHART_DUEL_PORT||4186);
const host=process.env.CHART_DUEL_HOST||'0.0.0.0';
function json(res,status,data) { res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}); res.end(JSON.stringify(data)); }
function auth(req) { const token=(req.headers.authorization||'').replace(/^Bearer /,''); const session=sessions.get(token); if(!session) throw new Error('连接已失效，请返回大厅重新进入'); const room=rooms.get(session.room); if(!room) throw new Error('房间已过期'); return {token,...session,room}; }
async function body(req) { let result=''; for await(const chunk of req) { result+=chunk; if(result.length>8192) throw new Error('请求过大'); } return JSON.parse(result||'{}'); }
function roomView(s) { return {...s.room.game.view(s.player),roomCode:s.room.code,owner:s.room.owner===s.player}; }
function newRoom(practice) { if(rooms.size>=100) throw new Error('房间数量已达上限'); let code; do { code=randomBytes(3).toString('hex').toUpperCase(); } while(rooms.has(code)); const room={code,created:Date.now(),game:new Game(data.stocks,{seed:randomBytes(4).readUInt32LE()}),owner:null,practice}; rooms.set(code,room); return room; }
function originAllowed(req) { if(!req.headers.origin) return true; try { return new URL(req.headers.origin).host===req.headers.host; } catch { return false; } }
const server=http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    if(req.method==='POST'&&!originAllowed(req)) return json(res,403,{error:'来源不匹配'});
    if(req.method==='GET'&&url.pathname==='/api/info') return json(res,200,{appName:'chart-duel-demo',characters:CHARACTERS,cardDefs:CARDS,port,addresses:Object.values(os.networkInterfaces()).flat().filter(n=>n?.family==='IPv4'&&!n.internal).map(n=>`http://${n.address}:${port}`)});
    if(req.method==='POST'&&url.pathname==='/api/enter') {
      const a=await body(req); if(!['practice','create','join'].includes(a.mode)) throw new Error('请选择进入方式');
      let room=a.mode==='join'?rooms.get(String(a.code||'').trim().toUpperCase()):null;
      if(a.mode==='join'&&!room) throw new Error('找不到房间，请检查房间码');
      if(!room) room=newRoom(a.mode==='practice');
      const player=room.game.addPlayer(a.character); if(!room.owner) room.owner=player.id;
      const token=randomBytes(32).toString('hex'); sessions.set(token,{room:room.code,player:player.id});
      if(room.practice) room.game.start(Date.now(),true);
      return json(res,200,{token,state:roomView({room,player:player.id})});
    }
    if(req.method==='GET'&&url.pathname==='/api/state') return json(res,200,roomView(auth(req)));
    if(req.method==='GET'&&url.pathname==='/api/stream') {
      const s=auth(req); res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive'});
      const stream={res,s}; streams.add(stream); res.write(`data: ${JSON.stringify(roomView(s))}\n\n`);
      req.on('close',()=>streams.delete(stream)); return;
    }
    if(req.method==='POST'&&url.pathname==='/api/action') {
      const s=auth(req),a=await body(req);
      if(a.type==='start') { if(s.room.owner!==s.player) throw new Error('只有房主可以开盘'); s.room.game.start(Date.now(),a.fillBots!==false); }
      else s.room.game.action(s.player,a);
      return json(res,200,roomView(s));
    }
    if(req.method!=='GET') return json(res,405,{error:'不支持此请求'});
    const relative=url.pathname==='/'?'public/index.html':`public/${decodeURIComponent(url.pathname).replace(/^\//,'')}`;
    const target=path.resolve(root,relative), publicRoot=path.join(root,'public');
    if(!target.startsWith(publicRoot+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()) return json(res,404,{error:'未找到文件'});
    const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.json':'application/json'};
    res.writeHead(200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream','Cache-Control':'no-cache'}); fs.createReadStream(target).pipe(res);
  } catch(e) { if(!res.headersSent) json(res,400,{error:e.message}); else res.end(); }
});
setInterval(()=>{
  const now=Date.now(); for(const room of rooms.values()) room.game.tick(now);
  for(const stream of streams) { try { if(stream.res.writableLength>1024*1024) {stream.res.destroy(); streams.delete(stream);continue;} stream.res.write(`data: ${JSON.stringify(roomView(stream.s))}\n\n`); } catch { stream.res.end(); streams.delete(stream); } }
  for(const [code,room] of rooms) if(now-room.created>2*60*60*1000) { rooms.delete(code); for(const [t,s] of sessions) if(s.room===code) sessions.delete(t); }
},250).unref();
server.listen(port,host,()=>{ console.log(`盘上斗法 http://127.0.0.1:${port} (局域网监听 ${host})`); });
server.on('error',e=>{console.error(e.message);process.exitCode=1;});
