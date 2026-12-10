export function json(data, status=200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type":"application/json; charset=utf-8", "cache-control":"no-store" } });
}
export async function authorize(request, env) {
  const expected = env.COMMAND_ADMIN_KEY;
  if (!expected) return { ok:false, response:json({error:"Founder access is not configured. Add COMMAND_ADMIN_KEY as an encrypted Pages secret."},503) };
  const supplied = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i,"");
  if (!supplied || supplied.length !== expected.length) return { ok:false, response:json({error:"Unauthorized. Connect with your founder API key."},401) };
  let diff=0; for(let i=0;i<expected.length;i++) diff |= expected.charCodeAt(i)^supplied.charCodeAt(i);
  if(diff!==0) return { ok:false, response:json({error:"Unauthorized. The founder API key is not valid."},401) };
  return {ok:true};
}
export function makeId(prefix="lc") { return prefix+"_"+crypto.randomUUID().replace(/-/g,""); }
export function log(db, action, entityType, entityId, details="") {
  return db.prepare("INSERT INTO activity_logs (id,actor,action,entity_type,entity_id,details) VALUES (?,?,?,?,?,?)")
    .bind(makeId("evt"),"Founder",action,entityType,entityId,details).run();
}