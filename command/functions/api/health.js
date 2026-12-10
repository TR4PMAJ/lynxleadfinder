import {json} from "../_lib.js";
export async function onRequestGet({env}) {
 return json({service:"Lynx Command",version:"1.0.0",database:!!env.COMMAND_DB,admin_key_configured:!!env.COMMAND_ADMIN_KEY});
}