import os
import json
import urllib.request
import urllib.error

body = """## Code Review — Lens

**Diff:** 223 files, +28881 / -8403 (25 commits, `origin/main...origin/feature/docs-portal-d1`)

### CRITICAL (0)
— не найдено.

### WARNING (4)
- `frontend/lib/auth/auth-context.tsx:42` — `DEV_BYPASS` управляется только `NEXT_PUBLIC_DEV_AUTH_BYPASS`. Backend авторизацию по-прежнему проверяет (token `"dev-bypass-token"` будет отвергнут), но случайная установка флага в prod build откроет admin UI. Рекомендация: дополнительно гардить `process.env.NODE_ENV === 'development'`.
- `scripts/delete_test_records.sql:18` — verification `SELECT COUNT(*)` без фильтра по `region_code`, в отличие от scoped DELETE. Косметика.
- `.github/workflows/ci.yml:68` — `--cov-fail-under=30` заниженный порог; roadmap обещает 70% к Sprint 3.
- `.github/workflows/ci.yml:76` — `docs-freshness` job с `continue-on-error: true`, мягкий gate. Согласовано, Sprint 4.

### INFO (2)
- Новые `modules/routing/api/routes/*.py` — без явных auth dependency, но это тот же pattern, что был в monolith `routes.py` (auth предполагается на gateway/middleware; PR не меняет boundary).
- Breaking schema change `facility_level` Integer→String(50) сопровождён миграцией `migrations/versions/019_facility_level_to_string.py` с корректной CASE-конверсией. ✅

### Audit
- SQL injection: не найдено (везде SQLAlchemy ORM / параметризация).
- Hardcoded secrets: не найдено.
- Data loss: DELETE-скрипт имеет WHERE (`region_code='60' AND inn IS NULL AND frmo_id IS NULL`), ограничен тестовыми записями.
- Breaking API change: schema-level change покрыт миграцией 019.

### Verdict
✅ **APPROVED** — gate `review_approved` → `passed`. Замечания — follow-up, не блокеры.
"""

env = os.environ
base = env["PAPERCLIP_API_URL"]
api_key = env["PAPERCLIP_API_KEY"]
issue_id = "de339fd3-cd8c-446d-96eb-29b8bccbefd1"
run_id = env["PAPERCLIP_RUN_ID"]

data = json.dumps({"body": body}).encode("utf-8")
req = urllib.request.Request(
    f"{base}/api/issues/{issue_id}/comments",
    data=data,
    headers={
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "X-Paperclip-Run-Id": run_id,
    },
    method="POST",
)
try:
    with urllib.request.urlopen(req, timeout=30) as resp:
        print(resp.status, resp.read().decode("utf-8")[:400])
except urllib.error.HTTPError as e:
    print("HTTPError", e.code, e.read().decode("utf-8", "replace"))
