'use strict';
/**
 * Telephony provider adapters. Real PSTN dialing is coded end-to-end but
 * GATED: without provider keys + caller ID + PUBLIC_BASE_URL it errors clearly
 * and never silently "pretends" a real call happened. Default = simulation.
 */
function providerStatus(env=process.env){
  const has=(...ks)=>ks.every(k=>Boolean(env[k]));
  return {
    selected: env.CALL_PROVIDER||'simulation',
    simulation: {ready:true, note:'Zero-key demo. No real phone rings.'},
    twilio: {ready: has('TWILIO_ACCOUNT_SID','TWILIO_AUTH_TOKEN','TWILIO_FROM_NUMBER','PUBLIC_BASE_URL'),
      missing:['TWILIO_ACCOUNT_SID','TWILIO_AUTH_TOKEN','TWILIO_FROM_NUMBER','PUBLIC_BASE_URL'].filter(k=>!env[k])},
    plivo: {ready: has('PLIVO_AUTH_ID','PLIVO_AUTH_TOKEN','PLIVO_FROM_NUMBER','PUBLIC_BASE_URL'),
      missing:['PLIVO_AUTH_ID','PLIVO_AUTH_TOKEN','PLIVO_FROM_NUMBER','PUBLIC_BASE_URL'].filter(k=>!env[k])},
    exotel: {ready: has('EXOTEL_API_KEY','EXOTEL_API_TOKEN','EXOTEL_ACCOUNT_SID','EXOTEL_CALLER_ID','PUBLIC_BASE_URL'),
      missing:['EXOTEL_API_KEY','EXOTEL_API_TOKEN','EXOTEL_ACCOUNT_SID','EXOTEL_CALLER_ID','PUBLIC_BASE_URL'].filter(k=>!env[k])},
    llm: env.OLLAMA_URL ? 'ollama (local open-source)' : (env.OPENAI_API_KEY ? 'openai' : 'rule-based (built-in)'),
  };
}
function base(env){return String(env.PUBLIC_BASE_URL||'').replace(/\/$/,'');}
function basic(u,p){return 'Basic '+Buffer.from(u+':'+p).toString('base64');}

async function dialTwilio(call, env=process.env){
  const st=providerStatus(env).twilio;
  if(!st.ready) throw new Error('Twilio not configured. Missing: '+st.missing.join(', ')+'. No real call was placed.');
  const url=`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Calls.json`;
  const form=new URLSearchParams({To:call.to, From:env.TWILIO_FROM_NUMBER,
    Url:`${base(env)}/voice/twilio?callId=${encodeURIComponent(call.id)}`,
    StatusCallback:`${base(env)}/voice/status?callId=${encodeURIComponent(call.id)}`});
  const r=await fetch(url,{method:'POST',headers:{authorization:basic(env.TWILIO_ACCOUNT_SID,env.TWILIO_AUTH_TOKEN),'content-type':'application/x-www-form-urlencoded'},body:form});
  const j=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error('Twilio error '+r.status+': '+(j.message||'unknown'));
  return {providerCallId:j.sid, status:j.status||'queued'};
}
async function dialPlivo(call, env=process.env){
  const st=providerStatus(env).plivo;
  if(!st.ready) throw new Error('Plivo not configured. Missing: '+st.missing.join(', ')+'. No real call was placed.');
  const url=`https://api.plivo.com/v1/Account/${env.PLIVO_AUTH_ID}/Call/`;
  const r=await fetch(url,{method:'POST',headers:{authorization:basic(env.PLIVO_AUTH_ID,env.PLIVO_AUTH_TOKEN),'content-type':'application/json'},
    body:JSON.stringify({from:env.PLIVO_FROM_NUMBER,to:call.to.replace(/^\+/,''),
      answer_url:`${base(env)}/voice/plivo?callId=${encodeURIComponent(call.id)}`,answer_method:'POST',
      hangup_url:`${base(env)}/voice/status?callId=${encodeURIComponent(call.id)}`})});
  const j=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error('Plivo error '+r.status+': '+(j.error||'unknown'));
  return {providerCallId:j.request_uuid, status:'queued'};
}
async function dialExotel(call, env=process.env){
  const st=providerStatus(env).exotel;
  if(!st.ready) throw new Error('Exotel not configured. Missing: '+st.missing.join(', ')+'. No real call was placed.');
  // Exotel "connect" API: calls the customer and connects them to your applet/flow URL.
  // For AI voice, point Url at an Exotel applet (e.g. a Voicebot/stream applet) or use
  // Exotel's streaming; the webhook below serves the same disclosure script for testing.
  const host=env.EXOTEL_API_HOST||'api.exotel.com';
  const url=`https://${host}/v1/Accounts/${env.EXOTEL_ACCOUNT_SID}/Calls/connect.json`;
  const form=new URLSearchParams({From:call.to, CallerId:env.EXOTEL_CALLER_ID,
    Url:`${base(env)}/voice/exotel?callId=${encodeURIComponent(call.id)}`,
    StatusCallback:`${base(env)}/voice/status?callId=${encodeURIComponent(call.id)}`});
  const r=await fetch(url,{method:'POST',headers:{authorization:basic(env.EXOTEL_API_KEY,env.EXOTEL_API_TOKEN),'content-type':'application/x-www-form-urlencoded'},body:form});
  const j=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error('Exotel error '+r.status+': '+JSON.stringify(j).slice(0,300));
  return {providerCallId:(j.Call&&j.Call.Sid)||null, status:(j.Call&&j.Call.Status)||'queued'};
}
async function dial(call, env=process.env){
  const p=(env.CALL_PROVIDER||'simulation').toLowerCase();
  if(p==='simulation') return {providerCallId:'sim-'+call.id, status:'ringing', simulated:true};
  if(p==='twilio') return dialTwilio(call,env);
  if(p==='plivo') return dialPlivo(call,env);
  if(p==='exotel') return dialExotel(call,env);
  throw new Error('Unknown CALL_PROVIDER "'+p+'". Use simulation | twilio | plivo | exotel.');
}
module.exports={providerStatus,dial,dialTwilio,dialPlivo,dialExotel};
