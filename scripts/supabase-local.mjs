import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { validateContextSecret } from "../src/lib/invitation-context.ts";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateSupabaseConfig } from "../src/lib/supabase/env.ts";
import { validateAppBaseUrl } from "../src/lib/app-env.ts";
import { verifyLocalAuthSettings } from "./supabase-auth.mjs";
import { assertContainerBindings, assertDesktopLocalOnly, assertHostIsolation } from "./supabase-network.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const networkName = "anygift-local";
const bindingOption = "com.docker.network.bridge.host_binding_ipv4";
const config = JSON.parse(readFileSync(join(root, "supabase/config.jsonc"), "utf8"));
const developmentPorts = [config.api.port, config.db.port, config.studio.port, config.local_smtp.port];

function assertNativeDesktopSetting() {
  if (process.platform !== "win32") return;
  if (!process.env.APPDATA) throw new Error("Docker Desktop settings could not be located.");
  const settings = JSON.parse(readFileSync(join(process.env.APPDATA, "Docker/settings-store.json"), "utf8"));
  assertDesktopLocalOnly(settings);
}

function inspectHostIsolation(ports) {
  if (process.platform !== "win32") return null;
  const report = JSON.parse(run("powershell.exe", ["-NoProfile", "-NonInteractive", "-File", join(root, "scripts/Inspect-LocalSupabaseNetwork.ps1"), "-Ports", ports.join(",")]));
  assertHostIsolation(report, ports);
  console.log(`Host isolation: IPv4/IPv6 loopback connectivity verified; ${report.nonLoopbackAddresses.length} non-loopback addresses checked per port, none connected; no non-loopback TCP or UDP listeners.`);
  return report;
}

async function networkPreflight() {
  assertNativeDesktopSetting();
  const network = ensureNetwork();
  if (Object.keys(network.Containers ?? {}).length) {
    inspectServices();
    inspectHostIsolation(developmentPorts);
    return;
  }
  // Verify the live Desktop forwarding path before starting anything with
  // credentials. This empty Mailpit probe sends no messages and is removed
  // automatically when stopped. A settings file alone is never the proof.
  const probePort = config.studio.port;
  const id = run("docker", ["run", "--detach", "--rm", "--name", "anygift-network-preflight", "--network", networkName, "--label", "com.anygift.project=anygift-network-preflight", "--publish", `${probePort}:8025`, "public.ecr.aws/supabase/mailpit:v1.31.3"]).trim();
  try {
    const services = JSON.parse(run("docker", ["inspect", id]));
    assertContainerBindings(services, [probePort]);
    inspectHostIsolation([probePort]);
    const response = await fetch(`http://127.0.0.1:${probePort}`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error("The empty preflight HTTP service is unavailable on localhost.");
  } finally {
    run("docker", ["stop", id]);
  }
}

// Never forward raw CLI status/start output: it includes privileged local keys.
function run(executable, args, allowFailure = false) {
  const result = spawnSync(executable, args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.error || result.status !== 0) {
    if (allowFailure) return null;
    throw new Error(`Local command failed (${result.error?.code ?? result.status}): ${executable === "docker" ? "Docker" : "Supabase CLI"}. Check Docker Desktop, available ports and the README troubleshooting steps.`);
  }
  return result.stdout;
}

export function cli(args) {
  // npm supplies its CLI path. Invoke the sibling npx entry without a shell,
  // so paths with spaces work on Windows and no global CLI is used.
  if (!process.env.npm_execpath) throw new Error("Run this helper through its npm script.");
  if (process.env.SUPABASE_STACK) throw new Error("Unset SUPABASE_STACK to use this checkout's local project.");
  const npx = join(dirname(process.env.npm_execpath), "npx-cli.js");
  return run(process.execPath, [npx, "--no-install", "supabase", ...args, "--workdir", root, "--agent", "no"]);
}

export function status() {
  const result = JSON.parse(cli(["status", "--output-format", "json"]));
  return result.env ?? result;
}

function localUrl(value) {
  const url = new URL(value);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || url.protocol !== "http:") {
    throw new Error("Expected an HTTP loopback URL from the local CLI.");
  }
  return url;
}

function ensureNetwork() {
  run("docker", ["info", "--format", "{{.ServerVersion}}"]);
  let output = run("docker", ["network", "inspect", networkName], true);
  if (!output) {
    run("docker", ["network", "create", "--driver", "bridge", "--opt", `${bindingOption}=127.0.0.1`, "--label", "com.anygift.project=anygift", networkName]);
    output = run("docker", ["network", "inspect", networkName]);
  }
  const [network] = JSON.parse(output);
  if (network.Driver !== "bridge" || network.Options?.[bindingOption] !== "127.0.0.1" || network.Labels?.["com.anygift.project"] !== "anygift") {
    throw new Error("The existing anygift-local network does not match this project's loopback configuration. It was left unchanged.");
  }
  return network;
}

function inspectServices() {
  const network = ensureNetwork();
  const ids = Object.keys(network.Containers ?? {});
  if (ids.length === 0) throw new Error("No services are running on anygift-local.");
  const services = JSON.parse(run("docker", ["inspect", ...ids]));
  assertContainerBindings(services, developmentPorts);
  for (const service of services) {
    if (!service.State.Running || (service.State.Health && service.State.Health.Status !== "healthy")) {
      throw new Error("A local Supabase container is not healthy.");
    }
  }
  return services;
}

function writeEnv() {
  const values = status();
  const url = localUrl(values.API_URL).origin;
  const { publishableKey: key } = validateSupabaseConfig(url, values.PUBLISHABLE_KEY || values.ANON_KEY);
  const path = join(root, ".env.local");
  let content = existsSync(path) ? readFileSync(path, "utf8") : "# Local development values generated from the local Supabase CLI.\n";
  for (const [name, value] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key })) {
    const line = `${name}=${value}`;
    const expression = new RegExp(`^${name}=.*$`, "m");
    content = expression.test(content) ? content.replace(expression, () => line) : `${content.trimEnd()}\n${line}\n`;
  }
  if (!/^APP_BASE_URL=/m.test(content)) content = `${content.trimEnd()}\nAPP_BASE_URL=http://127.0.0.1:3000\n`;
  if (!/^INVITATION_CONTEXT_SECRET=/m.test(content)) content = `${content.trimEnd()}\nINVITATION_CONTEXT_SECRET=${randomBytes(32).toString("base64url")}\n`;
  writeFileSync(path, content, { mode: 0o600 });
  console.log(`Updated .env.local with the local URL and ${values.PUBLISHABLE_KEY ? "publishable key" : "legacy anon key compatibility mapping"}. No key values printed.`);
}

export async function health() {
  let services;
  try {
    assertNativeDesktopSetting();
    services = inspectServices();
    inspectHostIsolation(developmentPorts);
  } catch (error) {
    cli(["stop", "--project-id", "anygift"]);
    throw error;
  }
  const database = services.find((service) => service.Name === "/supabase_db_anygift");
  if (!database) throw new Error("The anygift database container was not found.");
  run("docker", ["exec", database.Id, "pg_isready", "-U", "postgres", "-d", "postgres"]);
  const tables = run("docker", ["exec", database.Id, "psql", "-U", "postgres", "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1", "-c", "select coalesce(string_agg(table_name, ',' order by table_name), '') from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE';"]).trim();
  if (tables !== "contact_preferences,event_members,events,gift_profiles,invitations,join_requests,profiles,wishlist_items") throw new Error("Expected exactly the eight approved identity, event, membership, invitation and gifting tables.");
  const rls = run("docker", ["exec", database.Id, "psql", "-U", "postgres", "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1", "-c", "select bool_and(relrowsecurity) from pg_class where oid in ('public.profiles'::regclass, 'public.contact_preferences'::regclass, 'public.events'::regclass, 'public.event_members'::regclass, 'public.invitations'::regclass, 'public.join_requests'::regclass, 'public.gift_profiles'::regclass, 'public.wishlist_items'::regclass);"]).trim();
  if (rls !== "t") throw new Error("Application-table row-level security is not enabled.");
  const values = status();
  const localEnv = readFileSync(join(root, ".env.local"), "utf8");
  const envValue = (name) => localEnv.match(new RegExp(`^${name}=(.*)$`, "m"))?.[1].trim();
  validateAppBaseUrl(envValue("APP_BASE_URL"));
  validateContextSecret(envValue("INVITATION_CONTEXT_SECRET"));
  const environment = validateSupabaseConfig(envValue("NEXT_PUBLIC_SUPABASE_URL"), envValue("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"));
  if (environment.url !== localUrl(values.API_URL).origin || environment.publishableKey !== (values.PUBLISHABLE_KEY || values.ANON_KEY)) {
    throw new Error("Local environment values do not match the running CLI configuration. Run npm run supabase:env.");
  }
  run("git", ["check-ignore", ".env.local"]);
  console.log("Environment: public configuration matches the running local CLI; .env.local is Git-ignored.");
  const api = localUrl(values.API_URL);
  const headers = { apikey: values.PUBLISHABLE_KEY || values.ANON_KEY };
  for (const [name, url] of [
    ["Data API", new URL("/rest/v1/", api)],
    ["Auth", new URL("/auth/v1/health", api)],
    ["Studio", localUrl(values.STUDIO_URL)],
    ["Local email inbox", localUrl(values.MAILPIT_URL ?? values.INBUCKET_URL)],
  ]) {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`${name} health check failed (HTTP ${response.status}).`);
    console.log(`${name}: available`);
  }
  const settingsResponse = await fetch(new URL("/auth/v1/settings", api), { headers, signal: AbortSignal.timeout(15_000) });
  if (!settingsResponse.ok) throw new Error("Auth settings are unavailable.");
  const settings = await settingsResponse.json();
  if (!settings.external?.email || settings.external?.phone || settings.mailer_autoconfirm) {
    throw new Error("Auth settings must require email verification and disable phone authentication.");
  }
  console.log("PostgreSQL: ready; application tables: 8 with RLS enabled; containers: healthy; published ports: loopback only");
  console.log("Auth configuration: email verification required; phone authentication disabled");
  const auth = services.find((service) => service.Name === "/supabase_auth_anygift");
  const { hourlyEmailLimit } = verifyLocalAuthSettings(auth?.Config.Env);
  console.log(`Auth runtime: six digits / 600 seconds; resend 60 seconds; OTP requests and verification 30 per five minutes/IP; email hourly limit ${hourlyEmailLimit}${hourlyEmailLimit === 360000 ? " (CLI built-in Mailpit override; see README)" : ""}.`);
}

async function main() {
  switch (process.argv[2]) {
    case "start":
      try {
        await networkPreflight();
        console.log("Starting the local Supabase stack. The first run may need to download Docker images.");
        cli(["start", "--network-id", networkName]);
        inspectServices();
        inspectHostIsolation(developmentPorts);
      } catch (error) {
        cli(["stop", "--project-id", "anygift"]);
        throw error;
      }
      console.log("Supabase started with local network restrictions verified. Run npm run supabase:env, then npm run supabase:health.");
      break;
    case "stop":
      cli(["stop", "--project-id", "anygift"]);
      console.log("Stopped the anygift local stack; data volumes retained.");
      break;
    case "env": writeEnv(); break;
    case "health": await health(); break;
    case "db-test":
      console.log(cli(["test", "db", "--network-id", networkName]));
      break;
    case "types": {
      // Preserve generated types verbatim apart from line endings/trailing
      // whitespace emitted by this CLI version; no schema is hand-authored.
      const types = cli(["gen", "types", "--lang", "typescript", "--schema", "public"])
        .replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "");
      if (!types.includes("export type Database") || !types.includes("export type Json")) {
        throw new Error("Type generation did not return TypeScript; existing types were left unchanged.");
      }
      const destination = join(root, "src/lib/supabase/database.types.ts");
      const temporary = `${destination}.tmp`;
      writeFileSync(temporary, types, "utf8");
      renameSync(temporary, destination);
      console.log("Regenerated src/lib/supabase/database.types.ts from the local public schema.");
      break;
    }
    default: throw new Error("Use an npm script: supabase:start, supabase:stop, supabase:env, supabase:health or db:types.");
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Local Supabase operation failed.");
    process.exitCode = 1;
  });
}
