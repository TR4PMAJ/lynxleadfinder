import {authorize,json,makeId,log} from "../_lib.js";
export async function onRequestGet({request,env}) {
 const a=await authorize(request,env);if(!a.ok)return a.response;
 const r=await env.COMMAND_DB.prepare("SELECT * FROM leads ORDER BY created_at DESC LIMIT 500").all();
 return json({leads:r.results||[]});
}
export async function onRequestPost({request,env}) {
 const a=await authorize(request,env);if(!a.ok)return a.response;
 const body=await request.json();const list=Array.isArray(body.leads)?body.leads:[body];
 if(!list.length||list.length>1000)return json({error:"Import between 1 and 1,000 leads at a time."},400);
 const stmts=[];
 for(const l of list){
  if(!String(l.business_name||"").trim())continue;
  stmts.push(env.COMMAND_DB.prepare("INSERT INTO leads (id,business_name,category,city,state,website,phone,email,source,score,status,notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(makeId("lead"),String(l.business_name).trim(),l.category||null,l.city||null,l.state||null,l.website||null,l.phone||null,l.email||null,l.source||"lead_finder_import",Math.max(0,Math.min(100,Number(l.score)||0)),l.status||"new",l.notes||null));
 }
 if(!stmts.length)return json({error:"No valid leads found."},400);
 await env.COMMAND_DB.batch(stmts);
 await log(env.COMMAND_DB,"Imported "+stmts.length+" lead(s)","lead","", "Lead pipeline import");
 return json({created:stmts.length},201);
}
export async function onRequestPatch({request,env}) {
 const a=await authorize(request,env);if(!a.ok)return a.response;
 const b=await request.json();const allowed=["new","qualified","contacted","proposal","won","lost"];
 if(!b.id||!allowed.includes(b.status))return json({error:"A lead ID and valid status are required."},400);
 const r=await env.COMMAND_DB.prepare("UPDATE leads SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(b.status,b.id).run();
 if(!r.meta.changes)return json({error:"Lead not found."},404);
 await log(env.COMMAND_DB,"Lead status changed to "+b.status,"lead",b.id);
 return json({success:true});
}