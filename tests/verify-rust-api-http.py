"""Exercise the actual Rust HTTP executable against the live TypeScript oracle."""
import http.client
import json
import re
import select
import subprocess
import sys
from contextlib import contextmanager

binary, fixtures, *versions = sys.argv[1:]
assert len(versions) <= 1


def request(port, method, path):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    try:
        connection.request(method, path)
        response = connection.getresponse()
        return response.status, dict(response.getheaders()), response.read()
    finally:
        connection.close()


@contextmanager
def server(values):
    # Explicitly isolate the child from real machine credentials.
    env = {**values, "SHOOTNOTE_API_PORT": "0"}
    process = subprocess.Popen(
        [binary], env=env, stdout=subprocess.PIPE, text=True
    )
    try:
        assert select.select([process.stdout], [], [], 10)[0], "server startup timeout"
        line = process.stdout.readline().strip()
        match = re.fullmatch(r"ShootNote API listening on http://127\.0\.0\.1:(\d+)", line)
        assert match, line
        port = int(match[1])
        yield port
    finally:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
        process.stdout.close()


def verify(path, filename, count, cache_control):
    with open(filename, encoding="utf-8") as file:
        cases = [json.loads(line) for line in file]
    assert len(cases) == count
    for case in cases:
        with server(case["env"]) as port:
            for url in (path, path + "?probe=1"):
                status, headers, body = request(port, "GET", url)
                headers = {key.lower(): value for key, value in headers.items()}
                assert status == 200, (case["name"], status)
                assert headers["content-type"].startswith("application/json")
                assert headers["cache-control"] == cache_control
                actual = json.loads(body)
                assert actual == case["expected"], case["name"]
                if path == "/api/config":
                    assert all(type(value) is bool for value in actual.values())
            status, headers, body = request(port, "HEAD", path)
            assert status == 200 and body == b""
            assert {key.lower(): value for key, value in headers.items()}["cache-control"] == cache_control
            status, headers, _ = request(port, "POST", path)
            assert status == 405
            allow = {key.lower(): value for key, value in headers.items()}["allow"]
            assert {method.strip() for method in allow.split(",")} == {"GET", "HEAD"}
            assert request(port, "GET", "/api/missing")[0] == 404
    print(f"PASS: {len(cases)} real HTTP {path} cases (GET, query, HEAD, 405, 404)")


verify("/api/config", fixtures, 25, "no-store")
if versions:
    verify("/api/version", versions[0], 12, "no-store, no-cache, must-revalidate, max-age=0")
