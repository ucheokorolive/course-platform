// Storage implementation without the "server-only" guard so CLI scripts can use it too.
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl as presign } from "@aws-sdk/s3-request-presigner";
import { env, r2Configured } from "./env";

/**
 * File storage. Uses Cloudflare R2 when R2_* env vars are set; otherwise falls back to a
 * local `.storage/` folder served through a signed route, so everything works in development.
 */

let client: S3Client | null = null;
function r2() {
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${env.r2.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env.r2.accessKeyId, secretAccessKey: env.r2.secretAccessKey },
  });
  return client;
}

const LOCAL_ROOT = path.join(process.cwd(), ".storage");
function localPath(key: string) {
  const p = path.join(LOCAL_ROOT, key);
  if (!p.startsWith(LOCAL_ROOT + path.sep)) throw new Error("Invalid key");
  return p;
}

export async function putObject(key: string, body: Uint8Array, contentType: string) {
  if (r2Configured()) {
    await r2().send(new PutObjectCommand({ Bucket: env.r2.bucket, Key: key, Body: body, ContentType: contentType }));
    return;
  }
  const p = localPath(key);
  await mkdir(path.dirname(p), { recursive: true });
  await writeFile(p, body);
}

export async function getObjectText(key: string): Promise<string | null> {
  try {
    if (r2Configured()) {
      const res = await r2().send(new GetObjectCommand({ Bucket: env.r2.bucket, Key: key }));
      return (await res.Body?.transformToString()) ?? null;
    }
    return await readFile(localPath(key), "utf8");
  } catch {
    return null;
  }
}

export async function deletePrefix(prefix: string) {
  if (!r2Configured()) {
    await rm(localPath(prefix), { recursive: true, force: true });
    return;
  }
  let token: string | undefined;
  do {
    const list = await r2().send(
      new ListObjectsV2Command({ Bucket: env.r2.bucket, Prefix: prefix, ContinuationToken: token }),
    );
    const objects = (list.Contents ?? []).map((o) => ({ Key: o.Key! }));
    if (objects.length) await r2().send(new DeleteObjectsCommand({ Bucket: env.r2.bucket, Delete: { Objects: objects } }));
    token = list.IsTruncated ? list.NextContinuationToken : undefined;
  } while (token);
}

export const deleteObject = deletePrefix;

/** A short-lived URL the browser can fetch directly (R2 presigned GET, or signed local route). */
export async function signedUrl(key: string, expiresInSec = 3600, downloadName?: string) {
  if (r2Configured()) {
    return presign(
      r2(),
      new GetObjectCommand({
        Bucket: env.r2.bucket,
        Key: key,
        ResponseContentDisposition: downloadName
          ? `attachment; filename="${downloadName.replace(/"/g, "")}"`
          : undefined,
      }),
      { expiresIn: expiresInSec },
    );
  }
  const exp = Math.floor(Date.now() / 1000) + expiresInSec;
  const params = new URLSearchParams({ exp: String(exp), sig: signLocal(key, exp) });
  if (downloadName) params.set("dl", downloadName);
  return `${env.appUrl}/api/storage/${key.split("/").map(encodeURIComponent).join("/")}?${params}`;
}

function signLocal(key: string, exp: number) {
  return createHmac("sha256", env.signingSecret).update(`${key}:${exp}`).digest("base64url");
}

export function verifyLocalSignature(key: string, exp: number, sig: string) {
  if (!exp || exp < Date.now() / 1000) return false;
  const expected = Buffer.from(signLocal(key, exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function readLocal(key: string) {
  return readFile(localPath(key));
}
