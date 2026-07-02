import os
import sys
import urllib.request
import urllib.error
import json


def main() -> int:
    base = os.environ.get("PAPERCLIP_API_URL")
    api_key = os.environ.get("PAPERCLIP_API_KEY")
    agent_id = os.environ.get("PAPERCLIP_AGENT_ID")
    company_id = os.environ.get("PAPERCLIP_COMPANY_ID")
    run_id = os.environ.get("PAPERCLIP_RUN_ID")
    task_id = os.environ.get("PAPERCLIP_TASK_ID")
    wake_reason = os.environ.get("PAPERCLIP_WAKE_REASON")
    wake_comment_id = os.environ.get("PAPERCLIP_WAKE_COMMENT_ID")

    print(json.dumps({
        "base": base,
        "agent_id": agent_id,
        "company_id": company_id,
        "run_id": run_id,
        "task_id": task_id,
        "wake_reason": wake_reason,
        "wake_comment_id": wake_comment_id,
        "has_api_key": bool(api_key),
    }, indent=2))

    if not (base and api_key and agent_id and company_id):
        print("missing required env vars", file=sys.stderr)
        return 1

    url = f"{base}/api/companies/{company_id}/issues?assigneeAgentId={agent_id}&status=todo,in_progress,blocked"
    req = urllib.request.Request(url, headers={
        "Authorization": f"Bearer {api_key}",
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = resp.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        print(f"HTTP {e.code}: {e.read().decode('utf-8', 'replace')}", file=sys.stderr)
        return 2

    print("--- inbox ---")
    parsed = json.loads(data)
    issues = parsed if isinstance(parsed, list) else parsed.get("data") or parsed.get("issues") or parsed
    if isinstance(issues, list):
        for it in issues:
            print(f"{it.get('identifier')}\t{it.get('status')}\t{it.get('priority')}\t{it.get('title')}")
        print(f"total: {len(issues)}")
    else:
        print(json.dumps(parsed, indent=2)[:2000])
    return 0


if __name__ == "__main__":
    sys.exit(main())
