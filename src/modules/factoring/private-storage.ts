import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { chmod, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { getConfig } from "@/server/config";
import { AppError } from "@/server/http/errors";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = new Map<string, { extension: string; signature: (bytes: Buffer) => boolean }>([
  ["application/pdf", { extension: ".pdf", signature: (b) => b.subarray(0, 5).toString("ascii") === "%PDF-" }],
  ["image/jpeg", { extension: ".jpg", signature: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff }],
  ["image/png", { extension: ".png", signature: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) }],
]);

function storageRoot(): string {
  return path.resolve(process.cwd(), getConfig().FILE_STORAGE_PATH);
}

function filePath(storageKey: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(storageKey)) throw new AppError(400, "invalid_file_key", "La referencia del archivo no es válida.");
  const root = storageRoot();
  const resolved = path.resolve(root, storageKey);
  if (!resolved.startsWith(root + path.sep)) throw new AppError(400, "invalid_file_key", "La referencia del archivo no es válida.");
  return resolved;
}

export async function savePrivateUpload(file: File) {
  if (file.size < 1 || file.size > MAX_BYTES) {
    throw new AppError(413, "file_size", "El archivo debe tener un tamaño máximo de 10 MB.");
  }
  const type = TYPES.get(file.type);
  if (!type) throw new AppError(415, "file_type", "Formato no permitido. Adjunte PDF, JPG o PNG.");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length !== file.size || !type.signature(bytes)) {
    throw new AppError(415, "file_content", "El contenido del archivo no coincide con un PDF, JPG o PNG válido.");
  }
  const storageKey = randomUUID();
  const root = storageRoot();
  await mkdir(root, { recursive: true, mode: 0o700 });
  await chmod(root, 0o700);
  await writeFile(filePath(storageKey), bytes, { flag: "wx", mode: 0o600 });
  const baseName = path.parse(path.basename(file.name)).name.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 100) || "documento";
  const originalName = `${baseName}${type.extension}`;
  return {
    storageKey,
    originalName,
    mimeType: file.type,
    sizeBytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

export async function readPrivateUpload(storageKey: string): Promise<Buffer> {
  try {
    return await readFile(filePath(storageKey));
  } catch {
    throw new AppError(404, "file_missing", "El archivo no está disponible en el almacenamiento privado.");
  }
}

export async function deletePrivateUpload(storageKey: string): Promise<void> {
  try {
    await unlink(filePath(storageKey));
  } catch {
    // La limpieza es compensatoria; no debe ocultar el error original.
  }
}
