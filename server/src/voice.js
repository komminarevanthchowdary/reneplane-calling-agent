'use strict';
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
/** TwiML: Say + Gather(speech) loop. hangup=true ends politely. */
function twiml({say, callId, hangup=false, language='en-IN'}){
  if(hangup) return `<?xml version="1.0" encoding="UTF-8"?><Response><Say language="${language}">${esc(say)}</Say><Hangup/></Response>`;
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Gather input="speech" speechTimeout="auto" language="${language}" action="/voice/respond?callId=${encodeURIComponent(callId||'')}" method="POST"><Say language="${language}">${esc(say)}</Say></Gather><Say language="${language}">I did not hear anything. Thank you for your time. Goodbye.</Say><Hangup/></Response>`;
}
/** Plivo XML equivalent. */
function plivoXml({say, callId, hangup=false, language='en-IN'}){
  if(hangup) return `<?xml version="1.0" encoding="UTF-8"?><Response><Speak language="${language}">${esc(say)}</Speak><Hangup/></Response>`;
  return `<?xml version="1.0" encoding="UTF-8"?><Response><GetInput inputType="speech" language="${language}" action="/voice/plivo-respond?callId=${encodeURIComponent(callId||'')}" method="POST"><Speak language="${language}">${esc(say)}</Speak></GetInput><Speak language="${language}">I did not hear anything. Thank you for your time. Goodbye.</Speak><Hangup/></Response>`;
}
module.exports={twiml,plivoXml,esc};
