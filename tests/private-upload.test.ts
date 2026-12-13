import { describe, expect, it } from "vitest";
import { readLimitedMultipart } from "@/server/http/handlers";
import { deletePrivateUpload, readPrivateUpload, savePrivateUpload } from "@/modules/factoring/private-storage";

const contentType = "multipart/form-data; boundary=test-boundary";

describe("lectura limitada de formularios multipart", () => {
  it("rechaza Content-Length superior al límite antes de leer el cuerpo", async () => {
    const request = new Request("http://localhost/upload", {
      method: "POST",
      headers: {
        "content-type": contentType,
        "content-length": String(11 * 1024 * 1024 + 1),
      },
      body: "cuerpo pequeño",
    });

    await expect(readLimitedMultipart(request)).rejects.toMatchObject({
      status: 413,
      code: "request_too_large",
    });
  });

  it("rechaza un cuerpo sobredimensionado aunque no declare Content-Length", async () => {
    const oversizedBody = new Blob([new Uint8Array(11 * 1024 * 1024 + 1)]);
    const request = new Request("http://localhost/upload", {
      method: "POST",
      headers: { "content-type": contentType },
      body: oversizedBody,
    });

    expect(request.headers.get("content-length")).toBeNull();
    await expect(readLimitedMultipart(request)).rejects.toMatchObject({
      status: 413,
      code: "request_too_large",
    });
  });

  it("procesa un multipart válido dentro del límite", async () => {
    const form = new FormData();
    form.set("description", "Documento de prueba");
    const request = new Request("http://localhost/upload", {
      method: "POST",
      body: form,
    });

    const parsed = await readLimitedMultipart(request);
    expect(parsed.get("description")).toBe("Documento de prueba");
  });

  it("rechaza un formulario multipart mal formado", async () => {
    const request = new Request("http://localhost/upload", {
      method: "POST",
      headers: { "content-type": contentType },
      body: "esto no es un multipart válido",
    });

    await expect(readLimitedMultipart(request)).rejects.toMatchObject({
      status: 400,
      code: "invalid_multipart",
    });
  });
});

describe("almacenamiento privado de documentos", () => {
  it("guarda, lee y elimina un PDF validado", async () => {
    const bytes = Buffer.from("%PDF-1.7\\ncontenido de prueba");
    const file = new File([bytes], "contrato.pdf", { type: "application/pdf" });
    const saved = await savePrivateUpload(file);
    try {
      expect(saved.originalName).toBe("contrato.pdf");
      expect(saved.mimeType).toBe("application/pdf");
      expect(saved.sizeBytes).toBe(bytes.length);
      expect(saved.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(await readPrivateUpload(saved.storageKey)).toEqual(bytes);
    } finally {
      await deletePrivateUpload(saved.storageKey);
    }
  });

  it("rechaza un MIME no permitido", async () => {
    const file = new File([Buffer.from("contenido")], "archivo.txt", { type: "text/plain" });
    await expect(savePrivateUpload(file)).rejects.toMatchObject({
      status: 415,
      code: "file_type",
    });
  });

  it("rechaza un contenido cuya firma no coincide con el MIME", async () => {
    const file = new File([Buffer.from("no es un PDF")], "falso.pdf", { type: "application/pdf" });
    await expect(savePrivateUpload(file)).rejects.toMatchObject({
      status: 415,
      code: "file_content",
    });
  });

  it("rechaza un archivo mayor de 10 MB", async () => {
    const file = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "grande.pdf", { type: "application/pdf" });
    await expect(savePrivateUpload(file)).rejects.toMatchObject({
      status: 413,
      code: "file_size",
    });
  });
});
