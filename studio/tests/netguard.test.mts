/**
 * The link guard (lib/netguard.ts): the address a user's link resolves to is checked at the moment the socket
 * connects, so a name that answers "public" to one lookup and "private" to the next can't reach the inside.
 * Run: npx tsx tests/netguard.test.mts   (no network needed)
 */
import http from "node:http";
import { Agent, fetch as uf } from "undici";
import { guardedLookup, safeFetch, UnsafeUrlError } from "../lib/netguard";
const ok = (c: boolean, m: string) => { console.log(c ? "PASS" : "FAIL", m); if (!c) process.exitCode = 1; };
const call = (lk: any, opts: any) => new Promise<any>((res) => lk("x.test", opts, (e: any, a: any, f: any) => res({ e, a, f })));
const answers = (...ips: string[]) => (h: string, cb: any) => cb(null, ips.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })));

// a name whose answer changes between lookups: the second (private) answer is refused
let n = 0;
const flip = guardedLookup((h, cb) => cb(null, [{ address: ++n === 1 ? "93.184.216.34" : "169.254.169.254", family: 4 }]));
const first = await call(flip, {}); const second = await call(flip, {});
ok(!first.e && first.a === "93.184.216.34", "a public answer goes through");
ok(second.e instanceof UnsafeUrlError, "the changed, private answer (169.254.169.254) is refused at connect time");
ok((await call(guardedLookup(answers("8.8.8.8", "10.0.0.5")), {})).e instanceof UnsafeUrlError, "any private address in the answer refuses");
ok((await call(guardedLookup(answers("::1")), {})).e instanceof UnsafeUrlError, "ipv6 loopback refused");
const all = await call(guardedLookup(answers("8.8.8.8")), { all: true });
ok(Array.isArray(all.a) && all.a[0].address === "8.8.8.8", "the all:true shape Node asks for works");

// a real socket: a name that resolves to this machine, through the guarded lookup, never connects
const srv = http.createServer((q, r) => r.end("INTERNAL")).listen(18766);
await new Promise((r) => srv.once("listening", r));
const guarded = new Agent({ connect: { lookup: guardedLookup(answers("127.0.0.1")) as any } });
try { await uf("http://inside.test:18766/", { dispatcher: guarded }); ok(false, "guarded agent connected to 127.0.0.1"); }
catch (e: any) { ok(e?.cause?.code === "EUNSAFEADDR", "the socket refuses a name that resolves to 127.0.0.1"); }
const plain = new Agent({ connect: { lookup: ((h: string, o: any, cb: any) => (o?.all ? cb(null, [{ address: "127.0.0.1", family: 4 }]) : cb(null, "127.0.0.1", 4))) as any } });
ok((await (await uf("http://inside.test:18766/", { dispatcher: plain })).text()) === "INTERNAL", "(control) the same request without the guard does get in");

// safeFetch: a literal private address is refused when the guard is on; allowed on a developer's machine
process.env.NETGUARD = "1";
try { await safeFetch("http://127.0.0.1:18766/"); ok(false, "literal private IP"); } catch (e) { ok(e instanceof UnsafeUrlError, "safeFetch refuses 127.0.0.1 on a server"); }
delete process.env.NETGUARD;
ok((await (await safeFetch("http://127.0.0.1:18766/")).text()) === "INTERNAL", "safeFetch still reaches local test servers in development");
srv.close(); await guarded.close(); await plain.close();
