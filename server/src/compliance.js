'use strict';
/** India compliance gates. Promotional calling in India requires consent,
 * DND respect, DLT registration and a 140-series number (see README).
 * These checks are a floor, not legal advice. */
const E164 = /^\+[1-9]\d{7,14}$/;
function istHour(date=new Date()){
  const s = new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',hour12:false}).format(date);
  return parseInt(s,10)%24;
}
function withinCallingHours(date=new Date(), start=9, end=19){
  const h = istHour(date); return h>=start && h<end;
}
/**
 * validateCall(input, optouts:Set, opts) -> {ok, errors[], warnings[]}
 * opts: {enforceHours:bool, now:Date}
 */
function validateCall(input={}, optouts=new Set(), opts={}){
  const errors=[], warnings=[];
  const to = String(input.to||'').trim();
  const callType = input.callType||'promotional';
  if(!E164.test(to)) errors.push('Number must be in E.164 format, e.g. +91 followed by 10 digits');
  if(optouts.has(to)) errors.push('This number is on the opt-out / DND list. Do not call.');
  if(callType==='promotional' && input.consent!==true)
    errors.push('Promotional calls require recorded consent. Tick consent only if this person agreed to be contacted, or choose a transactional/service call type.');
  if(!['promotional','transactional','service'].includes(callType))
    errors.push('callType must be promotional, transactional or service.');
  const inHours = withinCallingHours(opts.now||new Date());
  if(!inHours){
    const msg='Outside recommended calling hours (9:00–19:00 IST).';
    if(opts.enforceHours) errors.push(msg+' Blocked by ENFORCE_CALLING_HOURS=true.');
    else warnings.push(msg+' Proceed only if the person expects this call.');
  }
  if(to.startsWith('+91') && callType==='promotional')
    warnings.push('India promotional call: use a DLT-registered 140-series caller ID and ensure DND scrubbing with your operator.');
  return {ok: errors.length===0, errors, warnings};
}
module.exports = { validateCall, withinCallingHours, istHour, E164 };
