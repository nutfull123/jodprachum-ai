"""Exercise the actual Rust HTTP executable against the live TypeScript oracle."""
import http.client
import json
import re
import select
import subprocess
import sys

binary, fixtures = sys.argv[1:]


def request(port, method, path):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    try:
        connection.request(method, path)
        response = connection.getresponse()
        return response.status, dict(response.getheaders()), response.read()
    finally:
        connection.close()


with open(fixtures, encoding="utf-8") as file:
    cases = [json.loads(line) for line in file]
assert len(cases) == 25
for case in cases:
    # Explicitly isolate the child from real machine credentials.
    env = {**case["env"], "SHOOTNOTE_API_PORT": "0"}
    process = subprocess.Popen(
        [binary], env=env, stdout=subprocess.PIPE, text=True
    )
    try:
        assert select.select([process.stdout], [], [], 10)[0], "server startup timeout"
        line = process.stdout.readline().strip()
        match = re.fullmatch(r"ShootNote API listening on http://127\.0\.0\.1:(\d+)", line)
        assert match, line
        port = int(match[1])
        for path in ("/api/config", "/api/config?probe=1"):
            status, headers, body = request(port, "GET", path)
            headers = {key.lower(): value for key, value in headers.items()}
            assert status == 200, (case["name"], status)
            assert headers["content-type"].startswith("application/json")
            assert headers["cache-control"] == "no-store"
            assert json.loads(body) == case["expected"], case["name"]
            assert all(type(value) is bool for value in json.loads(body).values())
        status, headers, body = request(port, "HEAD", "/api/config")
        assert status == 200 and body == b""
        assert {key.lower(): value for key, value in headers.items()}["cache-control"] == "no-store"
        status, headers, _ = request(port, "POST", "/api/config")
        assert status == 405
        allow = {key.lower(): value for key, value in headers.items()}["allow"]
        assert {method.strip() for method in allow.split(",")} == {"GET", "HEAD"}
        assert request(port, "GET", "/api/missing")[0] == 404
    finally:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
        process.stdout.close()

print(f"PASS: {len(cases)} real HTTP config cases (GET, query, HEAD, 405, 404)")

