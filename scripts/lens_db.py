import os
import sys
import subprocess


def run_sql(sql: str) -> int:
    env = dict(os.environ)
    env["PGPASSWORD"] = "paperclip2026"
    return subprocess.call([
        "psql",
        "-h", "localhost",
        "-U", "dmnly",
        "-d", "paperclip",
        "-v", "ON_ERROR_STOP=1",
        "-c", sql,
    ], env=env)


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("usage: lens_db.py <sql>", file=sys.stderr)
        sys.exit(1)
    sys.exit(run_sql(sys.argv[1]))
