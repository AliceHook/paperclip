import os
import sys
import json
import urllib.request
import urllib.error


def get(path: str) -> str:
    base = os.environ["PAPERCLIP_API_URL"]
    api_key = os.environ["PAPERCLIP_API_KEY"]
    req = urllib.request.Request(base + path, headers={
        "Authorization": f"Bearer {api_key}",
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        return json.dumps({
            "error": True,
            "status": e.code,
            "body": e.read().decode("utf-8", "replace"),
            "path": path,
        })


def main() -> int:
    task_id = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("PAPERCLIP_TASK_ID")
    if not task_id:
        print("task id required", file=sys.stderr)
        return 1
    issue = get(f"/api/issues/{task_id}")
    comments = get(f"/api/issues/{task_id}/comments")
    print("--- ISSUE ---")
    print(issue)
    print("--- COMMENTS ---")
    print(comments)
    return 0


if __name__ == "__main__":
    sys.exit(main())
