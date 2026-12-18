'use strict';
/** Reneplane Calling Agent server — Node 20+, ZERO npm dependencies.
 * Run: node server/src/index.js   (PORT env, default 8787)
 * Production hardening: optional ADMIN_TOKEN auth, per-IP rate limiting,
 * CORS allowlist, security headers, body-size limit, structured JSON logs,
 * Twilio webhook signature verification, graceful shutdown. */
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const brain=require('./brain');
const compliance=require('./compliance');
const providers=require('./providers');
const voice=require('./voice');

const PORT=Number(process.env.PORT||8787);
const MAX_BODY=Number(process.env.MAX_BODY_BYTES||65536);
const RATE_LIMIT=Number(process.env.RATE_LIMIT_PER_MIN||60);

function log(level,event,fields={}){
  try{console.log(JSON.stringify({ts:new Date().toISOString(),level,event,...fields}));}catch(e){}
}
function envWarnings(env=process.env){
  const w=[]; const st=providers.providerStatus(env);
  if(!env.ADMIN_TOKEN) w.push('ADMIN_TOKEN not set: POST /api/calls and /api/optout are unauthenticated. Set ADMIN_TOKEN before exposing this server publicly.');
  if(!env.CORS_ORIGINS) w.push('CORS_ORIGINS not set: CORS allows any origin (*). Set CORS_ORIGINS=https://your-domain for production.');
  if(st.selected!=='simulation' && !st[st.selected]?.ready) w.push(`CALL_PROVIDER=${st.selected} but it is not fully configured (missing: ${(st[st.selected]?.missing||[]).join(', ')}). Real calls will fail with a clear error; no fake calls are made.`);
  if(st.selected!=='simulation' && env.PUBLIC_BASE_URL && !String(env.PUBLIC_BASE_URL).startsWith('https://')) w.push('PUBLIC_BASE_URL should be https:// for provider webhooks.');
  if(env.ENFORCE_CALLING_HOURS!=='true') w.push('ENFORCE_CALLING_HOURS is not true: calls outside 9:00-19:00 IST warn but are not blocked.');
  return w;
}
function isAuthorized(req,env=process.env){
  if(!env.ADMIN_TOKEN) return true; // demo mode; warning surfaced in /api/config
  const given=String(req.headers['x-admin-token']||'');
  const a=Buffer.from(given), b=Buffer.from(String(env.ADMIN_TOKEN));
  return a.length===b.length && crypto.timingSafeEqual(a,b);
}
const rateBuckets=new Map(); // ip -> [timestamps]
function rateLimitCheck(ip,now=Date.now(),limit=RATE_LIMIT){
  const cutoff=now-60000;
  const arr=(rateBuckets.get(ip)||[]).filter(t=>t>cutoff);
  if(arr.length>=limit){ rateBuckets.set(ip,arr); return false; }
  arr.push(now); rateBuckets.set(ip,arr); return true;
}
function clientIp(req){
  const fwd=String(req.headers['x-forwarded-for']||'').split(',')[0].trim();
  return fwd||req.socket?.remoteAddress||'unknown';
}
function corsOrigin(req,env=process.env){
  const allow=String(env.CORS_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);
  if(!allow.length) return '*';
  const origin=String(req.headers.origin||'');
  return allow.includes(origin)?origin:null;
}
function securityHeaders(req){
  const h={'x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer',
    'permissions-policy':'microphone=(self)','cache-control':'no-store'};
  const cors=corsOrigin(req);
  if(cors){ h['access-control-allow-origin']=cors; h['vary']='Origin'; }
  return h;
}
/** Twilio webhook signature: HMAC-SHA1(authToken, url + sorted POST params), base64. */
function verifyTwilioSignature({authToken,url,params,signature}){
  if(!authToken) return true; // not configured -> nothing to verify against
  if(!signature) return false;
  let data=String(url||'');
  for(const k of Object.keys(params||{}).sort()) data+=k+String(params[k]);
  const expected=crypto.createHmac('sha1',authToken).update(data,'utf8').digest('base64');
  const a=Buffer.from(String(signature)), b=Buffer.from(expected);
  return a.length===b.length && crypto.timingSafeEqual(a,b);
}
function twilioRequestUrl(req){
  const base=String(process.env.PUBLIC_BASE_URL||'').replace(/\/$/,'');
  if(base) return base+req.url;
  const proto=String(req.headers['x-forwarded-proto']||'http').split(',')[0];
  return proto+'://'+String(req.headers.host||'localhost')+req.url;
}
const calls=new Map();       // id -> call record
const optouts=new Set();     // E.164 numbers that must never be called
const sseClients=new Set();

function emit(type,data){
  const payload=`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for(const res of sseClients){ try{res.write(payload);}catch(e){} }
}
function publicCall(c){ return {...c}; }
function sendJson(res,status,obj,req){
  const body=JSON.stringify(obj);
  res.writeHead(status,{'content-type':'application/json',...(req?securityHeaders(req):{'access-control-allow-origin':'*'})});
  res.end(body);
}
function readBody(req){
  return new Promise((resolve,reject)=>{
    let raw=''; let tooBig=false;
    req.on('data',d=>{raw+=d; if(raw.length>MAX_BODY){tooBig=true;}});
    req.on('end',()=>{
      if(tooBig){ const e=new Error('Request body too large (limit '+MAX_BODY+' bytes)'); e.status=413; return reject(e); }
      const ct=String(req.headers['content-type']||'');
      try{
        if(ct.includes('application/json')) return resolve(raw?JSON.parse(raw):{});
        if(ct.includes('application/x-www-form-urlencoded')) return resolve(Object.fromEntries(new URLSearchParams(raw)));
        return resolve(raw?JSON.parse(raw):{});
      }catch(e){ return resolve({}); }
    });
  });
}
function summaryOf(call){
  const last=[...call.transcript].reverse().find(t=>t.role==='agent');
  return {outcome:call.outcome||call.status, turns:call.transcript.length,
    lastAgentLine:last?last.text:null,
    nextStep: call.outcome==='booked'?'Run the free audit and send the summary.'
      : call.outcome==='optout'?'Do not contact again (opt-out recorded).'
      : call.outcome==='callback'?'Call back at the agreed time / send details.'
      : call.outcome==='send-details'?'Send details, then follow up once.'
      : 'Review transcript and decide follow-up.'};
}

async function handleTurn(call, message){
  call.transcript.push({role:'user',text:message,at:new Date().toISOString()});
  emit('transcript',{callId:call.id,role:'user',text:message});
  const history=call.transcript.slice(0,-1).map(t=>({role:t.role,text:t.text}));
  const out=await brain.respond({lead:call.lead,goal:call.goal,language:call.language,history,message,state:call.state});
  call.state=out.state;
  if(['booked','optout','callback','send-details'].includes(out.action)) call.outcome=out.action;
  if(out.action==='optout'){ optouts.add(call.to); call.status='ended'; }
  if(out.action==='booked') call.status='ended';
  call.transcript.push({role:'agent',text:out.reply,at:new Date().toISOString()});
  emit('transcript',{callId:call.id,role:'agent',text:out.reply,action:out.action,state:out.state});
  emit('call',{call:publicCall(call),summary:summaryOf(call)});
  return out;
}

const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const p=url.pathname;
  const started=Date.now();
  res.on('finish',()=>log('info','http',{method:req.method,path:p,status:res.statusCode,ms:Date.now()-started,ip:clientIp(req)}));
  if(req.method==='OPTIONS'){res.writeHead(204,{...securityHeaders(req),'access-control-allow-headers':'content-type,x-admin-token','access-control-allow-methods':'GET,POST,OPTIONS'});return res.end();}
  if(req.method==='POST' && p.startsWith('/api/') && !rateLimitCheck(clientIp(req)))
    return sendJson(res,429,{ok:false,error:'Rate limit exceeded ('+RATE_LIMIT+'/min per IP). Slow down.'},req);
  try{
    if((req.method==='GET'||req.method==='HEAD')&&p==='/health') return sendJson(res,200,{ok:true,service:'reneplane-calling-agent',time:new Date().toISOString(),provider:providers.providerStatus().selected},req);
    if((req.method==='GET'||req.method==='HEAD')&&p==='/ready') return sendJson(res,200,{ok:true,ready:true,provider:providers.providerStatus().selected,warnings:envWarnings()},req);
    if(req.method==='GET'&&p==='/api/script') return sendJson(res,200,{ok:true,...brain.scriptLibrary()},req);
    if(req.method==='GET'&&p==='/api/config') return sendJson(res,200,{providers:providers.providerStatus(),callingHoursIST:'9:00-19:00',enforceHours:process.env.ENFORCE_CALLING_HOURS==='true',optoutCount:optouts.size,auth:{adminTokenRequired:Boolean(process.env.ADMIN_TOKEN)},warnings:envWarnings(),note:'Secrets are never returned by this endpoint.'},req);
    if(req.method==='GET'&&p==='/api/calls') return sendJson(res,200,{calls:[...calls.values()].map(c=>({...publicCall(c),summary:summaryOf(c)}))},req);
    if(req.method==='GET'&&p==='/api/events'){
      res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache',connection:'keep-alive',...securityHeaders(req)});
      res.write(`event: hello\ndata: ${JSON.stringify({ok:true})}\n\n`);
      sseClients.add(res); req.on('close',()=>sseClients.delete(res)); return;
    }
    if(req.method==='POST'&&p==='/api/optout'){
      if(!isAuthorized(req)) return sendJson(res,401,{ok:false,error:'Missing or wrong x-admin-token header.'},req);
      const b=await readBody(req); const to=String(b.to||b.number||'').trim();
      if(!compliance.E164.test(to)) return sendJson(res,400,{ok:false,error:'Number must be E.164, e.g. +91 followed by 10 digits'},req);
      optouts.add(to); emit('optout',{to}); return sendJson(res,200,{ok:true,to,optoutCount:optouts.size},req);
    }
    if(req.method==='POST'&&p==='/api/simulate/turn'){
      const b=await readBody(req);
      const out=await brain.respond({lead:b.lead||{name:b.name,business:b.business},goal:b.goal||'map-citation',language:b.language||'en',history:b.history||[],message:b.message||'',state:b.state});
      return sendJson(res,200,{ok:true,...out},req);
    }
    if(req.method==='POST'&&p==='/api/calls'){
      if(!isAuthorized(req)) return sendJson(res,401,{ok:false,error:'Missing or wrong x-admin-token header.'},req);
      const b=await readBody(req);
      const check=compliance.validateCall(b,optouts,{enforceHours:process.env.ENFORCE_CALLING_HOURS==='true'});
      if(!check.ok) return sendJson(res,422,{ok:false,errors:check.errors,warnings:check.warnings},req);
      const call={id:crypto.randomUUID(),to:String(b.to).trim(),
        lead:{name:b.name||'',business:b.business||''},goal:b.goal||'map-citation',
        language:b.language||'en',callType:b.callType||'promotional',consent:b.consent===true,
        provider:(process.env.CALL_PROVIDER||'simulation').toLowerCase(),
        status:'dialing',state:'disclosure',outcome:null,transcript:[],warnings:check.warnings,
        createdAt:new Date().toISOString()};
      calls.set(call.id,call); emit('call',{call:publicCall(call)});
      try{
        const r=await providers.dial(call);
        call.providerCallId=r.providerCallId; call.status=r.status||'ringing';
        emit('call',{call:publicCall(call)});
        if(r.simulated){
          setTimeout(()=>{ if(call.status==='ended')return; call.status='connected';
            const open=brain.nextReply({lead:call.lead,goal:call.goal,language:call.language,history:[],message:''});
            call.state=open.state;
            call.transcript.push({role:'agent',text:open.reply,at:new Date().toISOString()});
            emit('transcript',{callId:call.id,role:'agent',text:open.reply,action:'continue',state:open.state});
            emit('call',{call:publicCall(call),summary:summaryOf(call)});
          },1200);
        }
        return sendJson(res,201,{ok:true,call:publicCall(call),warnings:check.warnings,
          note:r.simulated?'SIMULATION: no real phone rang. Connect a provider (see README) for real calls.':'Real call queued via '+call.provider+'.'},req);
      }catch(e){
        call.status='failed'; call.error=e.message; emit('call',{call:publicCall(call)});
        return sendJson(res,502,{ok:false,error:e.message,call:publicCall(call)},req);
      }
    }
    const hangupMatch=p.match(/^\/api\/calls\/([^/]+)\/hangup$/);
    if(req.method==='POST'&&hangupMatch){
      const call=calls.get(hangupMatch[1]);
      if(!call) return sendJson(res,404,{ok:false,error:'Call not found'},req);
      call.status='ended'; if(!call.outcome) call.outcome='ended';
      emit('call',{call:publicCall(call),summary:summaryOf(call)});
      return sendJson(res,200,{ok:true,call:publicCall(call),summary:summaryOf(call),
        note:call.provider==='simulation'?'Simulation ended.':'Hangup recorded locally; provider-side hangup requires the provider call SID API (see README).'},req);
    }
    const turnMatch=p.match(/^\/api\/calls\/([^/]+)\/turn$/);
    if(req.method==='POST'&&turnMatch){
      const call=calls.get(turnMatch[1]);
      if(!call) return sendJson(res,404,{ok:false,error:'Call not found'},req);
      const b=await readBody(req);
      const out=await handleTurn(call,String(b.message||''));
      return sendJson(res,200,{ok:true,...out,call:publicCall(call),summary:summaryOf(call)},req);
    }
    // ---- Voice webhooks (real provider calls land here) ----
    if((req.method==='POST'||req.method==='GET')&&(p==='/voice/twilio'||p==='/voice/plivo'||p==='/voice/exotel')){
      const b=req.method==='POST'?await readBody(req):{};
      if(p==='/voice/twilio' && process.env.TWILIO_AUTH_TOKEN && !verifyTwilioSignature({authToken:process.env.TWILIO_AUTH_TOKEN,url:twilioRequestUrl(req),params:b,signature:req.headers['x-twilio-signature']}))
        return sendJson(res,403,{ok:false,error:'Invalid Twilio webhook signature.'},req);
      const callId=url.searchParams.get('callId')||b.callId;
      let call=calls.get(callId);
      if(!call){ call={id:callId||crypto.randomUUID(),to:b.To||b.to||'',lead:{},goal:'map-citation',language:'en',provider:p.split('/')[2],status:'connected',state:'disclosure',outcome:null,transcript:[],createdAt:new Date().toISOString()}; calls.set(call.id,call); }
      call.status='connected';
      const open=brain.nextReply({lead:call.lead,goal:call.goal,language:call.language,history:[],message:''});
      call.state=open.state;
      call.transcript.push({role:'agent',text:open.reply,at:new Date().toISOString()});
      emit('transcript',{callId:call.id,role:'agent',text:open.reply});
      const xml=p==='/voice/plivo'?voice.plivoXml({say:open.reply,callId:call.id}):voice.twiml({say:open.reply,callId:call.id});
      res.writeHead(200,{'content-type':'text/xml'}); return res.end(xml);
    }
    if(req.method==='POST'&&(p==='/voice/respond'||p==='/voice/plivo-respond')){
      const b=await readBody(req);
      if(p==='/voice/respond' && process.env.TWILIO_AUTH_TOKEN && !verifyTwilioSignature({authToken:process.env.TWILIO_AUTH_TOKEN,url:twilioRequestUrl(req),params:b,signature:req.headers['x-twilio-signature']}))
        return sendJson(res,403,{ok:false,error:'Invalid Twilio webhook signature.'},req);
      const callId=url.searchParams.get('callId')||b.callId;
      const call=calls.get(callId);
      const spoken=b.SpeechResult||b.speech||b.Speech||'';
      if(!call){ const xml=p.includes('plivo')?voice.plivoXml({say:'Thank you. Goodbye.',hangup:true}):voice.twiml({say:'Thank you. Goodbye.',hangup:true});
        res.writeHead(200,{'content-type':'text/xml'}); return res.end(xml); }
      const out=await handleTurn(call,String(spoken));
      const end=['optout','booked'].includes(out.action);
      const xml=p.includes('plivo')?voice.plivoXml({say:out.reply,callId:call.id,hangup:end}):voice.twiml({say:out.reply,callId:call.id,hangup:end});
      res.writeHead(200,{'content-type':'text/xml'}); return res.end(xml);
    }
    if(req.method==='POST'&&p==='/voice/status'){
      const b=await readBody(req);
      const call=calls.get(url.searchParams.get('callId')||b.callId);
      if(call){ call.status=b.CallStatus||b.Status||call.status; emit('call',{call:publicCall(call),summary:summaryOf(call)}); }
      return sendJson(res,200,{ok:true},req);
    }
    if(req.method==='GET'&&(p==='/'||p==='/index.html'||p==='/dashboard'||p==='/dashboard.html'||p==='/live-call'||p==='/live-call.html')){
      const page=p.startsWith('/dashboard')?'dashboard.html':(p.startsWith('/live-call')?'live-call.html':'index.html');
      const file=path.join(__dirname,'..','..','public',page);
      fs.readFile(file,(err,data)=>{
        if(err){res.writeHead(500,securityHeaders(req));return res.end('public page missing');}
        res.writeHead(200,{'content-type':'text/html; charset=utf-8',...securityHeaders(req)}); res.end(data);
      }); return;
    }
    return sendJson(res,404,{ok:false,error:'Not found: '+p},req);
  }catch(e){ log('error','request_failed',{path:p,error:e.message}); return sendJson(res,e.status||500,{ok:false,error:e.message},req); }
});
if(require.main===module){
  for(const w of envWarnings()) log('warn','env_warning',{warning:w});
  server.listen(PORT,()=>log('info','listening',{port:PORT,provider:process.env.CALL_PROVIDER||'simulation',dialer:'http://localhost:'+PORT+'/',dashboard:'http://localhost:'+PORT+'/dashboard',liveCall:'http://localhost:'+PORT+'/live-call',note:'simulation = no real calls'}));
  const shutdown=(sig)=>{ log('info','shutdown',{signal:sig});
    for(const res of sseClients){ try{res.end();}catch(e){} }
    server.close(()=>process.exit(0));
    setTimeout(()=>process.exit(0),5000).unref(); };
  process.on('SIGTERM',()=>shutdown('SIGTERM'));
  process.on('SIGINT',()=>shutdown('SIGINT'));
}
module.exports={server,calls,optouts,summaryOf,isAuthorized,rateLimitCheck,verifyTwilioSignature,envWarnings,corsOrigin};
