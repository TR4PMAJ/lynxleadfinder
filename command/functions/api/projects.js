import {authorize,json} from "../_lib.js";
export async function onRequestGet({request,env}) {
 const a=await authorize(request,env);if(!a.ok)return a.response;
 const r=await env.COMMAND_DB.prepare("SELECT p.*,c.business_name AS client_name FROM projects p LEFT JOIN clients c ON c.id=p.client_id ORDER BY p.created_at DESC LIMIT 200").all();
 return json({projects:r.results||[]});
}