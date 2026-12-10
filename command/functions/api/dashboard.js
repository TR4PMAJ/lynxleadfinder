import {authorize,json} from "../_lib.js";
export async function onRequestGet({request,env}) {
  const a=await authorize(request,env); if(!a.ok)return a.response;
  const db=env.COMMAND_DB;
  const [leads,projects,approvals,tasks,activity,finance]=await Promise.all([
    db.prepare("SELECT COUNT(*) AS n FROM leads").first(),
    db.prepare("SELECT COUNT(*) AS n FROM projects WHERE status NOT IN ('delivered','cancelled')").first(),
    db.prepare("SELECT COUNT(*) AS n FROM approvals WHERE status='pending'").first(),
    db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE status IN ('queued','in_progress')").first(),
    db.prepare("SELECT actor,action,created_at FROM activity_logs ORDER BY created_at DESC LIMIT 8").all(),
    db.prepare("SELECT COALESCE(SUM(CASE WHEN status='paid' THEN amount_cents ELSE 0 END),0) AS collected_cents, COALESCE(SUM(CASE WHEN status!='paid' THEN amount_cents ELSE 0 END),0) AS outstanding_cents FROM payments").first()
  ]);
  return json({leads_count:leads.n,active_projects:projects.n,pending_approvals:approvals.n,open_tasks:tasks.n,activity:activity.results||[],finance:{collected_cents:finance.collected_cents,outstanding_cents:finance.outstanding_cents,expenses_cents:0}});
}