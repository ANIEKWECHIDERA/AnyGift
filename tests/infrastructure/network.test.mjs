import assert from "node:assert/strict";
import test from "node:test";
import { assertContainerBindings, assertDesktopLocalOnly, assertHostIsolation } from "../../scripts/supabase-network.mjs";

const ports = [54321, 54322, 54323, 54324];
function services(address = "127.0.0.1") {
  return [{ NetworkSettings: { Ports: Object.fromEntries(ports.map((port) => [`${port}/tcp`, [{ HostPort: String(port), HostIp: address }]])) } }];
}
function hostSnapshot() {
  return {
    listeners: ports.flatMap((port) => ["127.0.0.1", "::1"].map((address) => ({ port, address }))),
    nonLoopbackAddresses: ["192.0.2.10", "fe80::1%5"],
    probes: ports.flatMap((port) => ["127.0.0.1", "::1", "192.0.2.10", "fe80::1%5"].map((address) => ({ port, address, result: ["127.0.0.1", "::1"].includes(address) ? "connected" : "refused" }))),
    udpListeners: [],
  };
}

test("Desktop preflight accepts Localhost only, including the Windows settings key", () => {
  assert.doesNotThrow(() => assertDesktopLocalOnly({ PortBindingBehavior: "local-only-port-binding" }));
  assert.doesNotThrow(() => assertDesktopLocalOnly({ portBindingBehavior: "local-only-port-binding" }));
  for (const behavior of [undefined, "default-port-binding", "default-local-port-binding"]) {
    assert.throws(() => assertDesktopLocalOnly({ PortBindingBehavior: behavior }), /Localhost only/);
  }
});

test("all published ports must use TCP, the configured ports and actual loopback bindings", () => {
  assert.doesNotThrow(() => assertContainerBindings(services(), ports));
  assert.doesNotThrow(() => assertContainerBindings(services("::1"), ports));
  for (const address of ["0.0.0.0", "::", "", "192.0.2.10"]) {
    assert.throws(() => assertContainerBindings(services(address), ports), /non-loopback/);
  }
  assert.throws(() => assertContainerBindings(services(), ports.slice(1)), /unexpected port/);
  const udp = services();
  udp[0].NetworkSettings.Ports["54321/udp"] = [{ HostPort: "54321", HostIp: "127.0.0.1" }];
  assert.throws(() => assertContainerBindings(udp, ports), /protocol/);
  assert.throws(() => assertContainerBindings([], ports), /not published/);
});

test("host proof requires IPv4/IPv6 listeners, positive loopback and negative interface probes", () => {
  assert.doesNotThrow(() => assertHostIsolation(hostSnapshot(), ports));
  for (const field of ["listeners", "probes", "nonLoopbackAddresses", "udpListeners"]) {
    const incomplete = hostSnapshot();
    delete incomplete[field];
    assert.throws(() => assertHostIsolation(incomplete, ports), /incomplete report/);
  }
});

test("a firewall flag never excuses wildcard Windows listeners", () => {
  const report = hostSnapshot();
  report.firewallProtected = true;
  report.listeners.push({ port: 54323, address: "0.0.0.0" });
  assert.throws(() => assertHostIsolation(report, ports), /non-loopback Windows listener/);
});

test("missing or failing loopback connections do not pass isolation", () => {
  const report = hostSnapshot();
  report.probes[0].result = "refused";
  assert.throws(() => assertHostIsolation(report, ports), /loopback/);
  const missing = hostSnapshot();
  missing.listeners = missing.listeners.filter(({ address }) => address !== "::1");
  assert.throws(() => assertHostIsolation(missing, ports), /loopback/);
});

test("reachable or untested non-loopback interfaces fail isolation", () => {
  const reachable = hostSnapshot();
  reachable.probes.find(({ address }) => address === "192.0.2.10").result = "connected";
  assert.throws(() => assertHostIsolation(reachable, ports), /non-loopback interface/);
  const missing = hostSnapshot();
  missing.probes = missing.probes.filter(({ address }) => address !== "fe80::1%5");
  assert.throws(() => assertHostIsolation(missing, ports), /not tested/);
});

test("UDP listeners on the development ports fail isolation", () => {
  const report = hostSnapshot();
  report.udpListeners.push({ port: 54324, address: "::" });
  assert.throws(() => assertHostIsolation(report, ports), /UDP/);
});
