import { randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

const options = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

let dummyHash: string | null = null;

export function hashPassword(password: string): Promise<string> {
  return hash(password, options);
}

export function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return verify(passwordHash, password, options);
}

export async function dummyPasswordHash(): Promise<string> {
  if (!dummyHash) {
    dummyHash = await hashPassword(randomBytes(32).toString("hex"));
  }
  return dummyHash;
}
