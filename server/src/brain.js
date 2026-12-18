'use strict';
/**
 * Reneplane Salesman Brain — rule-based state machine with optional LLM upgrade.
 * States: disclosure -> discovery -> pain -> pitch -> objection/close -> booked|optout|ended
 * No invented testimonials/results. Only known Map Citation Sprint prices.
 */
const PRICES = 'Starter ₹4,999, Growth ₹9,999, and Monthly ₹14,999';
const GOALS = {
  'map-citation': {
    label: 'Map Citation Sprint',
    discovery: 'Are customers finding your business easily on Google Maps when they search nearby?',
    pain: 'Many good local businesses lose calls simply because their Maps listing and citations are incomplete or inconsistent — customers call the competitor they see first.',
    pitch: `Our Map Citation Sprint fixes and builds your local citations so your Google Business Profile looks consistent and trustworthy everywhere. Plans are ${PRICES}. The first step is a completely free audit — we check your listing and show you exactly what is missing, no payment needed.`,
  },
  website: {
    label: 'Website Development',
    discovery: 'Do you currently have a website that brings you enquiries, or is it mostly word of mouth?',
    pain: 'Without a fast, credible website, people who check you online before calling often drop off — even if your offline service is great.',
    pitch: 'Reneplane is a purely online web, AI and digital marketing agency in India. We build fast websites designed to turn visitors into calls and enquiries. The first step is a free audit of your current online presence, then we suggest only what you actually need.',
  },
  'digital-marketing': {
    label: 'Digital Marketing',
    discovery: 'How are most of your new customers finding you right now?',
    pain: 'Depending only on referrals makes growth unpredictable. A steady online presence brings enquiries even on slow days.',
    pitch: 'Reneplane is a purely online web, AI and digital marketing agency in India. We help businesses get found on Google and turn searches into enquiries. We start with a free audit so you see the gaps before spending anything.',
  },
  'follow-up': {
    label: 'Follow-up',
    discovery: 'Just following up — did you get a chance to think about improving how customers find you online?',
    pain: 'No pressure at all. Most owners are busy running the business, which is exactly why we start with a free audit and a short summary you can read in two minutes.',
    pitch: `Quick recap: our Map Citation Sprint plans are ${PRICES}, and the audit itself is free. Would you like us to run that free audit for your business?`,
  },
};
function norm(s){return String(s||'').toLowerCase();}
function has(t, words){return words.some(w=>t.includes(w));}
function firstName(lead){return (lead&&lead.name)?String(lead.name).trim().split(/\s+/)[0]:'there';}
function biz(lead){return (lead&&lead.business)?String(lead.business).trim():'your business';}
function hinglish(language){return norm(language).includes('hinglish')||norm(language)==='hi';}

function opening(lead, goal, language){
  const g = GOALS[goal]||GOALS['map-citation'];
  if(hinglish(language)){
    return `Namaste ${firstName(lead)} ji, main Reneplane ki AI calling assistant bol rahi hoon — ye ek AI call hai, human nahi. Hum India based purely online web, AI aur digital marketing agency hain. Kya main ${biz(lead)} ke baare mein sirf ek minute baat kar sakti hoon?`;
  }
  return `Hello ${firstName(lead)}, this is the AI calling assistant from Reneplane — I should be clear, I am an AI, not a human. We are a purely online web, AI and digital marketing agency in India. May I take just one minute about ${biz(lead)}?`;
}

function detectIntent(message){
  const t = norm(message);
  if(has(t,['stop calling','do not call',"don't call",'dont call','remove my number','remove me','unsubscribe','dnd','not interested','no interest','band karo','call mat karo','nahi chahiye'])) return 'optout';
  if(has(t,['busy','in a meeting','call later','later please','abhi busy','baad mein','driving'])) return 'busy';
  if(has(t,['price','cost','kitna','how much','expensive','mehenga','budget','charges','fees'])) return 'price';
  if(has(t,['already have','already working','our agency','agency hai','existing agency','someone handles','team hai'])) return 'already-have-agency';
  if(has(t,['send details','send me','whatsapp','email me','details bhejo','bhej do','brochure'])) return 'send-details';
  if(has(t,['book','audit','yes','okay','ok ','haan','theek hai','sure','go ahead','chalo','kar do'])) return 'yes';
  if(has(t,['who are you','kaun','reneplane'])) return 'who';
  if(has(t,['no thanks','no thank','nahi','no.','no ']) && t.trim().length<30) return 'no';
  return 'answer';
}

/**
 * nextReply({lead, goal, language, history, message, state})
 * history: [{role:'agent'|'user', text}] ; message: latest user utterance ('' for opening)
 * returns {reply, state, action} action: continue|booked|optout|callback|send-details|ended
 */
function nextReply(input={}){
  const lead = input.lead||{};
  const goal = GOALS[input.goal]?input.goal:'map-citation';
  const g = GOALS[goal];
  const language = input.language||'en';
  const history = Array.isArray(input.history)?input.history:[];
  const message = String(input.message||'').trim();
  const hi = hinglish(language);
  let state = input.state || (history.length===0 && !message ? 'disclosure' : 'discovery');

  if(!message){
    return {reply: opening(lead, goal, language), state:'discovery', action:'continue'};
  }
  const intent = detectIntent(message);

  if(intent==='optout'){
    return {reply: hi
      ? 'Bilkul samajh gayi, maafi chahti hoon. Maine aapka number opt-out list mein daal diya hai — hum dobara call nahi karenge. Dhanyavaad, aapka din shubh ho.'
      : 'Of course, I understand and I apologise for the interruption. I have added your number to our opt-out list and we will not call again. Thank you, and have a good day.',
      state:'optout', action:'optout'};
  }
  if(intent==='busy'){
    return {reply: hi
      ? 'Koi baat nahi, aap busy hain. Main sirf ek free audit ki jaankari bhej dun, ya kal isi time par ek chhoti si callback karun — kya theek rahega?'
      : 'No problem at all, I will not keep you. Shall I send the free audit details for you to read later, or call back tomorrow at a better time — which suits you?',
      state:'close', action:'callback'};
  }
  if(intent==='price'){
    const priceLine = goal==='map-citation'||goal==='follow-up'
      ? `Our Map Citation Sprint is ${PRICES}.`
      : 'Pricing depends on scope, so we never quote blindly.';
    return {reply: hi
      ? `${priceLine} Lekin pehla step bilkul free hai — hum ${biz(lead)} ka free audit karke dikhate hain ki kya missing hai. Uske baad aap decide kijiye, koi pressure nahi. Kya main free audit book kar dun?`
      : `${priceLine} But the first step is completely free: we audit ${biz(lead)} and show you exactly what is missing. After that you decide — no pressure. Shall I book that free audit for you?`,
      state:'close', action:'continue'};
  }
  if(intent==='already-have-agency'){
    return {reply: hi
      ? 'Bahut badhiya, matlab aap online growth ko seriously lete hain. Hum aapki agency ko replace karne nahi keh rahe — free audit se aapko ek second opinion mil jayega ki Maps citations mein koi gap toh nahi. Kya main woh free audit chala dun?'
      : 'That is great — it means you take online growth seriously. We are not asking you to replace anyone; the free audit simply gives you a second opinion on whether your Maps citations have any gaps. Shall I run that free audit for you?',
      state:'close', action:'continue'};
  }
  if(intent==='send-details'){
    return {reply: hi
      ? `Zaroor, main details bhej dungi. Saath mein agar aap haan kahein toh hum ${biz(lead)} ka free audit bhi shuru kar sakte hain, taaki details ke saath aapko apni report bhi mile. Kya main audit book kar dun?`
      : `Absolutely, I will send the details. If you like, we can also start the free audit for ${biz(lead)} so you get your own report along with the details. Shall I book that audit?`,
      state:'close', action:'send-details'};
  }
  if(intent==='who'){
    return {reply: hi
      ? 'Main Reneplane ki AI assistant hoon. Reneplane India ki purely online web, AI aur digital marketing agency hai — hum websites, digital marketing aur Google Maps citation services dete hain. Kya main aapko ek minute mein bataun hum aapke business ki kaise madad kar sakte hain?'
      : 'I am the AI assistant from Reneplane, a purely online web, AI and digital marketing agency in India. We help with websites, digital marketing and Google Maps citations. May I take one minute to explain how we could help your business?',
      state:'discovery', action:'continue'};
  }
  if(intent==='yes'){
    // A yes early (permission) advances; a yes at close books.
    if(state==='close' || state==='pitch' || history.length>=4){
      return {reply: hi
        ? `Perfect, dhanyavaad ${firstName(lead)} ji. Maine ${biz(lead)} ke liye free audit book kar diya hai. Hamari team audit karke aapko summary bhejegi. Kya yehi number sahi hai sampark ke liye?`
        : `Perfect, thank you ${firstName(lead)}. I have booked the free audit for ${biz(lead)}. Our team will run it and send you the summary. Is this the best number to reach you on?`,
        state:'booked', action:'booked'};
    }
    return {reply: hi ? `Dhanyavaad. ${g.discovery}` : `Thank you. ${g.discovery}`, state:'pain', action:'continue'};
  }
  if(intent==='no'){
    return {reply: hi
      ? 'Samajh gayi, koi pressure nahi. Sirf itna — free audit mein aapko kuch kharch nahi karna, aur report aapke paas rahegi. Agar phir bhi nahi, toh main yahin call band kar dungi. Kya aap chahenge main band kar dun?'
      : 'Understood, no pressure at all. Just so you know, the free audit costs nothing and the report is yours to keep. If you would still rather not, I will end the call here. Shall I close it?',
      state:'close', action:'continue'};
  }
  // Generic answer -> advance state machine
  if(state==='discovery'||state==='disclosure'){
    return {reply: hi ? `${g.pain} ${g.discovery}` : `${g.pain} ${g.discovery}`, state:'pain', action:'continue'};
  }
  if(state==='pain'){
    return {reply: g.pitch + (hi ? ' Kya main free audit book kar dun?' : ' Shall I book the free audit for you?'), state:'close', action:'continue'};
  }
  return {reply: hi
    ? 'Samajh gayi. Sabse aasan pehla step free audit hai — koi payment nahi, sirf ek saaf report. Kya main woh book kar dun?'
    : 'I understand. The easiest first step is the free audit — no payment, just a clear report. Shall I book that for you?',
    state:'close', action:'continue'};
}

/** Optional LLM upgrade: Ollama (local open-source) or OpenAI. Falls back to rules. */
async function llmReply(input, fallback){
  const system = 'You are Reneplane\'s AI calling assistant, a polite salesman for a purely online web/AI/digital marketing agency in India. Always disclose you are AI if asked. Never invent testimonials, results, or prices. Only known prices: Map Citation Sprint Starter ₹4,999 / Growth ₹9,999 / Monthly ₹14,999; free audit is the close. Respect opt-out immediately. Keep replies under 60 words, spoken style.';
  try{
    if(process.env.OLLAMA_URL){
      const r = await fetch(process.env.OLLAMA_URL.replace(/\/$/,'')+'/api/chat',{
        method:'POST', headers:{'content-type':'application/json'},
        body: JSON.stringify({model: process.env.OLLAMA_MODEL||'llama3.1', stream:false,
          messages:[{role:'system',content:system},...(input.history||[]).map(h=>({role:h.role==='agent'?'assistant':'user',content:h.text})),{role:'user',content:input.message||'Start the call.'}]})});
      if(!r.ok) throw new Error('ollama '+r.status);
      const j = await r.json();
      const text = j && j.message && j.message.content;
      if(text) return {...fallback, reply:String(text).trim(), engine:'ollama'};
    } else if(process.env.OPENAI_API_KEY){
      const r = await fetch('https://api.openai.com/v1/chat/completions',{
        method:'POST', headers:{'content-type':'application/json', authorization:'Bearer '+process.env.OPENAI_API_KEY},
        body: JSON.stringify({model: process.env.OPENAI_MODEL||'gpt-4o-mini',
          messages:[{role:'system',content:system},...(input.history||[]).map(h=>({role:h.role==='agent'?'assistant':'user',content:h.text})),{role:'user',content:input.message||'Start the call.'}]})});
      if(!r.ok) throw new Error('openai '+r.status);
      const j = await r.json();
      const text = j && j.choices && j.choices[0] && j.choices[0].message.content;
      if(text) return {...fallback, reply:String(text).trim(), engine:'openai'};
    }
  }catch(e){ /* fall through to rules */ }
  return {...fallback, engine:'rules'};
}

async function respond(input={}){
  const fallback = nextReply(input);
  // Opt-out / booked are safety-critical: always rule-based, never LLM.
  if(fallback.action==='optout' || fallback.action==='booked') return {...fallback, engine:'rules'};
  if(process.env.OLLAMA_URL || process.env.OPENAI_API_KEY) return llmReply(input, fallback);
  return {...fallback, engine:'rules'};
}


/**
 * scriptLibrary() — every line the agent can say, generated by actually
 * running the brain with placeholder lead details. The Agent Speech
 * Dashboard renders this, so what you see is exactly what the agent says.
 */
function scriptLibrary(){
  const lead={name:'{name}',business:'{business}'};
  const say=(message,state='close',goal='map-citation',language='en',history=[{role:'agent',text:'…'}])=>
    nextReply({lead,goal,language,history,message,state}).reply;
  const stages=[
    {id:'disclosure',title:'1 · Disclosure + permission (every call starts here)',lines:[
      {label:'Opening — English',text:opening(lead,'map-citation','en')},
      {label:'Opening — Hinglish',text:opening(lead,'map-citation','hinglish')},
      {label:'If client asks “Who are you?”',text:say('Who are you?','discovery')},
    ]},
    {id:'discovery',title:'2 · Discovery questions (by goal)',lines:Object.entries(GOALS).map(([id,g])=>({label:g.label,text:g.discovery}))},
    {id:'pain',title:'3 · Pain point (by goal)',lines:Object.entries(GOALS).map(([id,g])=>({label:g.label,text:g.pain}))},
    {id:'pitch',title:'4 · Pitch (by goal)',lines:Object.entries(GOALS).map(([id,g])=>({label:g.label,text:g.pitch}))},
    {id:'objections',title:'5 · Objection handling',lines:[
      {label:'“How much / price?”',text:say('How much does it cost?')},
      {label:'“I am busy”',text:say('I am busy right now')},
      {label:'“We already have an agency”',text:say('We already have an agency')},
      {label:'“Send me details”',text:say('Send me details')},
      {label:'Soft “No”',text:say('No thanks')},
    ]},
    {id:'close',title:'6 · Close — free audit booking',lines:[
      {label:'Client says yes at close',text:say('Yes, go ahead','close','map-citation','en',[{},{},{},{}])},
      {label:'Generic close nudge',text:say('Hmm, let me think','close')},
    ]},
    {id:'optout',title:'7 · Opt-out (immediate, no rebuttal)',lines:[
      {label:'“Not interested / stop calling”',text:say('Not interested, stop calling me')},
      {label:'Opt-out — Hinglish',text:say('Call mat karo','close','map-citation','hinglish')},
    ]},
  ];
  return {agent:'Reneplane Calling Agent',note:'Generated live from server/src/brain.js — {name} and {business} are replaced with the lead details on each call. If an LLM brain (Ollama/OpenAI) is enabled, wording may vary; opt-out and booking lines always stay rule-based.',prices:PRICES,stages};
}

module.exports = { nextReply, respond, opening, detectIntent, GOALS, PRICES, scriptLibrary };
