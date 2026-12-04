export function assertDesktopLocalOnly(settings) {
  const behavior = settings.PortBindingBehavior ?? settings.portBindingBehavior;
  if (behavior !== "local-only-port-binding") {
    throw new Error("Select Docker Desktop Settings > Resources > Network > Port binding behavior > Localhost only, then Apply & restart. No firewall changes are required.");
  }
}

export function assertContainerBindings(services, expectedPorts) {
  const expected = new Set(expectedPorts.map(String));
  const found = new Set();
  for (const service of services) {
    for (const [containerPort, bindings] of Object.entries(service.NetworkSettings.Ports ?? {})) {
      for (const binding of bindings ?? []) {
        if (!containerPort.endsWith("/tcp") || !expected.has(binding.HostPort)) {
          throw new Error("Supabase published an unexpected port or protocol.");
        }
        if (!["127.0.0.1", "::1"].includes(binding.HostIp)) {
          throw new Error("A local service has a non-loopback published port. The stack must remain stopped.");
        }
        found.add(binding.HostPort);
      }
    }
  }
  if (found.size !== expected.size) throw new Error("An expected local development port was not published.");
}

export function assertHostIsolation(snapshot, expectedPorts) {
  const expected = new Set(expectedPorts.map(Number));
  if (!Array.isArray(snapshot.listeners) || !Array.isArray(snapshot.probes) || !Array.isArray(snapshot.nonLoopbackAddresses) || !Array.isArray(snapshot.udpListeners)) {
    throw new Error("Host network inspection returned an incomplete report.");
  }
  if (snapshot.udpListeners.length) throw new Error("Unexpected UDP listeners exist on the development ports.");
  for (const listener of snapshot.listeners) {
    if (!expected.has(listener.port) || !["127.0.0.1", "::1"].includes(listener.address)) {
      throw new Error("A development port has a non-loopback Windows listener.");
    }
  }
  for (const port of expected) {
    for (const address of ["127.0.0.1", "::1"]) {
      if (!snapshot.listeners.some((listener) => listener.port === port && listener.address === address) || !snapshot.probes.some((probe) => probe.port === port && probe.address === address && probe.result === "connected")) {
        throw new Error("IPv4 and IPv6 loopback listeners and connectivity must both be verified.");
      }
    }
    for (const address of snapshot.nonLoopbackAddresses) {
      const probe = snapshot.probes.find((probe) => probe.port === port && probe.address === address);
      if (!probe || !["refused", "timeout"].includes(probe.result)) {
        throw new Error("A development service is reachable through a non-loopback interface, or the interface was not tested.");
      }
    }
  }
  if (snapshot.probes.some((probe) => !expected.has(probe.port) || (probe.result === "connected" && !["127.0.0.1", "::1"].includes(probe.address)))) {
    throw new Error("Host network probes found unexpected connectivity.");
  }
}
