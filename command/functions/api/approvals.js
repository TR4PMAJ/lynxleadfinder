import {authorize,json,log} from "../_lib.js";
export async function onRequestGet({request,env}) {
 const a=await authorize(request,env);if(!a.ok)return a.response;
 const r=await env.COMMAND_DB.prepare("SELECT * FROM approvals ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, requested_at DESC LIMIT 200").all();
 return json({approvals:r.results||[]});
}
export async function onRequestPatch({request,env}) {
 const a=await authorize(request,env);if(!a.ok)return a.response;
 const b=await request.json();if(!b.id||!["approved","rejected"].includes(b.status))return json({error:"Approval ID and decision are required."},400);
 const r=await env.COMMAND_DB.prepare("UPDATE approvals SET status=?,decided_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(b.status,b.id).run();
 if(!r.meta.changes)return json({error:"Pending approval not found."},404);
 await log(env.COMMAND_DB,"Approval "+b.status,"approval",b.id);
 return json({success:true});
}