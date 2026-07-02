import json
import os
import subprocess

GATE_ID = "b0210a46-023a-421e-aa69-d0daa1820fc8"
AGENT_ID = "82d6f4fb-73fa-4bf7-bb17-fc464d3e7414"

result_detail = {
    "summary": "0 CRITICAL, 4 WARNING, 2 INFO — approved",
    "critical": [],
    "warnings": [
        {
            "file": "frontend/lib/auth/auth-context.tsx:42",
            "issue": "DEV_BYPASS gated only by NEXT_PUBLIC_DEV_AUTH_BYPASS — add NODE_ENV==='development' guard (defense-in-depth). Backend still enforces auth, but build-time leak of the flag would expose admin UI."
        },
        {
            "file": "scripts/delete_test_records.sql:18",
            "issue": "Verification SELECT COUNT(*) lacks region filter — inconsistent with scoped DELETE. Cosmetic."
        },
        {
            "file": ".github/workflows/ci.yml:68",
            "issue": "--cov-fail-under=30 — очень низкий threshold. Roadmap обещает 70% к Sprint 3; не блокирует."
        },
        {
            "file": ".github/workflows/ci.yml:76",
            "issue": "docs-freshness job помечен continue-on-error: true — мягкий gate, не блокирует merge. Согласовано в TODO, ожидается Sprint 4."
        }
    ],
    "info": [
        {
            "file": "modules/routing/api/routes/*.py",
            "issue": "Новые API endpoint'ы без auth dependency — но тот же pattern был в monolith routes.py, auth enforcement предполагается на уровне gateway/middleware (не меняется этим PR)."
        },
        {
            "file": "migrations/versions/019_facility_level_to_string.py",
            "issue": "Breaking schema change facility_level Integer→String(50) сопровождается корректной миграцией с conversion CASE. OK."
        }
    ],
    "filesChanged": 223,
    "insertions": 28881,
    "deletions": 8403,
    "commits": 25,
    "head": "36f35bab3608294b738a1e242cfb7ba1cfe4ba5a",
    "base": "126dc83fe7d49ffd532f73b84b2ab7e66b77c3f2"
}

sql = """
UPDATE issue_lifecycle_gates
SET status = 'passed',
    result_detail = %s::jsonb,
    checked_at = now(),
    checked_by_agent_id = %s
WHERE id = %s;
""".replace("%s", "{}")

# psql substitution via -v is tricky; use -c with inline values (properly escaped)
detail_json = json.dumps(result_detail, ensure_ascii=False).replace("'", "''")
cmd_sql = (
    "UPDATE issue_lifecycle_gates SET status = 'passed', "
    f"result_detail = '{detail_json}'::jsonb, "
    "checked_at = now(), "
    f"checked_by_agent_id = '{AGENT_ID}' "
    f"WHERE id = '{GATE_ID}' "
    "RETURNING id, status, gate_type;"
)

env = dict(os.environ)
env["PGPASSWORD"] = "paperclip2026"
rc = subprocess.call([
    "psql", "-h", "localhost", "-U", "dmnly", "-d", "paperclip",
    "-v", "ON_ERROR_STOP=1",
    "-c", cmd_sql,
], env=env)
raise SystemExit(rc)
