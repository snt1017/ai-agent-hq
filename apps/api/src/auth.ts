import {
  createHash,
  randomBytes,
  scrypt as derive,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { Fault, required } from "@ai-hq/core";
import { db, env, matches } from "@ai-hq/platform";
const scrypt = promisify(derive);
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export async function session(cookie?: string) {
  const token = /(?:^|;\s*)hq_session=([a-f0-9]{64})(?:;|$)/.exec(
    cookie ?? "",
  )?.[1];
  if (!token) return null;
  return db.session.findFirst({
    where: { digest: digest(token), expiresAt: { gt: new Date() } },
  });
}
export async function login(password: string, setupToken?: string) {
  required(password, "invalid_credentials", 1024);
  const director = await db.director.findUnique({ where: { id: 1 } });
  if (!director) {
    if (!matches(setupToken ?? "", env("SETUP_TOKEN")))
      throw new Fault("invalid_credentials", 401);
    if (password.length < 12) throw new Fault("weak_password");
    const salt = randomBytes(16).toString("hex");
    const hash = (await scrypt(password, salt, 64)) as Buffer;
    await db.director.create({
      data: { id: 1, passwordHash: salt + "." + hash.toString("hex") },
    });
  } else {
    const [salt, hash] = director.passwordHash.split(".");
    const actual = (await scrypt(password, salt, 64)) as Buffer;
    if (!timingSafeEqual(actual, Buffer.from(hash, "hex")))
      throw new Fault("invalid_credentials", 401);
  }
  const token = randomBytes(32).toString("hex");
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.session.create({
    data: { digest: digest(token), expiresAt: new Date(Date.now() + 86400000) },
  });
  return token;
}
