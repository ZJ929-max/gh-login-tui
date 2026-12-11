import test from "node:test";
import assert from "node:assert/strict";
import { parseDeviceCode, parseDeviceUrl, classifyGhError } from "../src/gh.mjs";

test("认 gh 2.105 的新写法：One-time code (XXXX-XXXX)", () => {
  const raw = "! One-time code (A4F8-54DD) copied to clipboard\nOpen this URL to continue in your web browser: https://github.com/login/device";
  assert.equal(parseDeviceCode(raw), "A4F8-54DD");
  assert.equal(parseDeviceUrl(raw), "https://github.com/login/device");
});

test("也认老写法和小写", () => {
  assert.equal(parseDeviceCode("! First copy your one-time code: wdjb-4k9m"), "WDJB-4K9M");
  assert.equal(parseDeviceCode("One-time code: A4F8-54DD"), "A4F8-54DD");
});

test("没码的时候别瞎猜", () => {
  assert.equal(parseDeviceCode("error connecting to github.com: tls: handshake failure"), "");
  assert.equal(parseDeviceCode(""), "");
});

test("日志里夹着颜色也能认出设备码", () => {
  const raw = "\u001b[33m! One-time code (A4F8-54DD)\u001b[0m copied to clipboard";
  assert.equal(parseDeviceCode(raw), "A4F8-54DD");
});
test("断网（真机原话）：no such host 要认成网络问题", () => {
  const raw = [
    "- To re-authenticate, run: gh auth refresh -h github.com",
    "- To forget about this account, run: gh auth logout -h github.com -u ZJ929-max",
    "- Error: Get \"https://api.github.com/\": dial tcp: lookup api.github.com: no such host",
  ].join("\n");
  assert.equal(classifyGhError(raw), "dns");
});

test("错误知识库：常见网络/服务端/鉴权错误都能分到类", () => {
  const cases = [
    ["dial tcp 140.82.112.3:443: i/o timeout", "timeout"],
    ["dial tcp 140.82.112.3:443: connectex: No connection could be made because the target machine actively refused it.", "conn"],
    ["read tcp 10.0.0.2:5000->140.82.112.3:443: wsarecv: An existing connection was forcibly closed by the remote host.", "conn"],
    ["error connecting to github.com: tls: handshake failure", "tls"],
    ["x509: certificate signed by unknown authority", "tls"],
    ["proxyconnect tcp: dial tcp 127.0.0.1:7890: connect: connection refused", "proxy"],
    ["HTTP 502: Bad Gateway", "server"],
    ["HTTP 503: Service Unavailable", "server"],
    ["API rate limit exceeded for user ID 1", "ratelimit"],
    ["HTTP 401: Bad credentials", "auth"],
    ["unknown flag: --web", "oldgh"],
    ["network is unreachable", "dns"],
    ["something totally new happened", "unknown"],
  ];
  for (const [raw, expected] of cases) assert.equal(classifyGhError(raw), expected, raw);
});
test("网上的真实报错：MinTTY / 浏览器 / 凭证库 / GH_TOKEN / 旧凭证 / 权限 / 5xx", () => {
  const cases = [
    ["You appear to be running in MinTTY without pseudo terminal support.", "terminal"],
    ["failed to open browser: exec: \"xdg-open\": executable file not found in $PATH", "browser"],
    ["failed to store credentials: The system cannot find the file specified.", "storage"],
    ["The value of the GH_TOKEN environment variable is being used for authentication.", "envtoken"],
    ["The token in keyring for github.com account octocat is invalid. To re-authenticate, run gh auth refresh", "stale"],
    ["HTTP 403: Resource not accessible by personal access token", "permission"],
    ["HTTP 401: Bad credentials", "auth"],
    ["HTTP 400: Bad Request", "http"],
    ["exec: \"git\": executable file not found in %PATH%", "git"],
    ["ssh: connect to host github.com port 22: Connection timed out", "ssh"],
    ["failed to authenticate via web browser: Too many requests have been made in the same timeframe. (slow_down)", "ratelimit"],
    ["failed to authenticate via web browser: something odd", "network"],
    ["Post \"https://github.com/login/device/code\": dial tcp 20.205.243.166:443: connect: connection refused", "conn"],
    ["fatal: unable to access 'https://github.com/x/y.git/': Recv failure: Connection was reset", "conn"],
  ];
  for (const [raw, expected] of cases) assert.equal(classifyGhError(raw), expected, raw);
});
