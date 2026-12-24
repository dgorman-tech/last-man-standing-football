// Guest PINs. Four digits are easy to guess once you hold the hash, so the hash
// also depends on GUEST_AUTH_SECRET, which never touches the database: a leaked
// database alone doesn't give up PINs. Online guessing is handled in throttle.ts.
import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (pw: Buffer, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const COST = { N: 16384, r: 8, p: 5, maxmem: 64 * 1024 * 1024 };

function secret(): string | null {
  const s = process.env.GUEST_AUTH_SECRET;
  return s && s.length >= 32 ? s : null;
}

/** Guest join is hidden until the server has a secret to protect PINs with. */
export const guestsEnabled = (): boolean => secret() !== null;

/** Keyed hash for values we only need to compare, such as network addresses. */
export function keyed(purpose: string, value: string): string {
  const s = secret();
  if (!s) throw new Error("GUEST_AUTH_SECRET is not set (32 characters or more)");
  return createHmac("sha256", s).update(`${purpose}:${value}`).digest("base64url");
}

export function pinProblem(pin: string): string | null {
  if (!/^\d{4}$/.test(pin)) return "Your PIN needs to be four numbers.";
  const step = Number(pin[1]) - Number(pin[0]);
  const run = [1, 2, 3].every((i) => Number(pin[i]) - Number(pin[i - 1]) === step);
  if (run && Math.abs(step) <= 1) return "That PIN is too easy to guess. Try another.";
  return null;
}

async function derive(pin: string, salt: Buffer): Promise<Buffer> {
  return scryptAsync(Buffer.from(keyed("pin", pin)), salt, 32, COST);
}

export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  return `v1$${salt.toString("base64url")}$${(await derive(pin, salt)).toString("base64url")}`;
}

/** Takes the same time whether or not there is a hash to check against. */
export async function verifyPin(pin: string, stored: string | null | undefined): Promise<boolean> {
  const [version, salt, hash] = (stored ?? "").split("$");
  const known = version === "v1" && salt && hash;
  const actual = await derive(pin, known ? Buffer.from(salt, "base64url") : Buffer.alloc(16));
  if (!known) return false;
  const expected = Buffer.from(hash, "base64url");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
