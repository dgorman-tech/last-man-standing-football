// Stands in for Clerk in the browser tests. It makes a throwaway signing key,
// saves a session signed with it, and serves the public half where the app
// looks for Clerk's keys. Works only for an app started with these settings.
import { createServer } from "node:http";
import { createSign, generateKeyPairSync } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const now = Math.floor(Date.now() / 1000);

function session(clerkId) {
  const body = `${part({ alg: "RS256", typ: "JWT", kid: "local" })}.${part({
    azp: "http://localhost:3100", sub: clerkId, sid: `sess_${clerkId}`, iss: "https://clerk.lms.test", iat: now - 10, nbf: now - 10, exp: now + 86_400,
  })}`;
  return { token: `${body}.${createSign("RSA-SHA256").update(body).sign(privateKey, "base64url")}`, since: String(now - 20) };
}

const dir = path.join(import.meta.dirname, ".auth");
mkdirSync(dir, { recursive: true });
writeFileSync(path.join(dir, "organiser.json"), JSON.stringify(session("user_e2e_organiser")));
writeFileSync(path.join(dir, "player.json"), JSON.stringify(session("user_e2e_player")));

const keys = JSON.stringify({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "local", alg: "RS256", use: "sig" }] });
createServer((request, response) => {
  const found = request.url?.includes("jwks") || request.url === "/";
  response.writeHead(found ? 200 : 404, { "content-type": "application/json" }).end(found ? keys : '{"errors":[]}');
}).listen(Number(process.env.PORT), "127.0.0.1");
