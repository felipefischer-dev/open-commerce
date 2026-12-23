import assert from "node:assert/strict";
import { test } from "node:test";
import { createIpThrottle, isPublicIp } from "./ip-throttle.js";

const WINDOW_MS = 60_000;
const REFUSED = { statusCode: 429, message: "Devagar" };

function throttle() {
  return createIpThrottle({ windowMs: WINDOW_MS, max: 2, message: "Devagar" });
}

test("separa endereço público de interno", () => {
  for (const ip of [
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.0.10",
    "169.254.1.1",
    "::1",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "fe80::1%eth0",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "",
    "sem-ip",
  ]) {
    assert.equal(isPublicIp(ip), false, ip);
  }
  for (const ip of [
    "203.0.113.9",
    "172.32.0.1",
    "172.15.0.1",
    "11.0.0.1",
    "2001:db8::1",
    "::ffff:203.0.113.9",
  ]) {
    assert.equal(isPublicIp(ip), true, ip);
  }
});

test("recusa acima do limite, por endereço, até a janela acabar", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const count = throttle();
  count("203.0.113.1");
  t.mock.timers.tick(WINDOW_MS / 2);
  count("203.0.113.1");
  assert.throws(() => count("203.0.113.1"), REFUSED);
  count("203.0.113.2");
  t.mock.timers.tick(WINDOW_MS / 2 - 1);
  assert.throws(() => count("203.0.113.1"), REFUSED);
  // A recusa não estendeu o bloqueio.
  t.mock.timers.tick(1);
  count("203.0.113.1");
});

test("endereço interno não tem limite", () => {
  const count = throttle();
  for (let i = 0; i < 10; i += 1) count("::ffff:172.18.0.4");
});
