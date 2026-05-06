
/**
 * upload-lambda
 * -------------
 * Recibe una imagen via HTTP POST y la guarda en S3 bajo uploads/
 *
 * Acepta dos formatos:
 *   1. multipart/form-data  (campo "image")
 *   2. application/json     { "image": "<base64>", "filename": "foto.jpg" }
 *
 * Responde con:
 *   { "message": "ok", "key": "uploads/<uuid>-foto.jpg" }
 */
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");
const Busboy = require("busboy");
const { v4: uuidv4 } = require("uuid");
 
// ─── Cliente S3 (la región la toma automáticamente del entorno Lambda) ────────
const s3 = new S3Client({});
 
// ─── Variables de entorno que Terraform inyecta ───────────────────────────────
const BUCKET = process.env.S3_BUCKET;         // ej: "image-processor-dev-images-abc"
const PREFIX = process.env.UPLOAD_PREFIX;     // ej: "uploads/"
 
// ─── Tipos de archivo permitidos ─────────────────────────────────────────────
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
 
// ─────────────────────────────────────────────────────────────────────────────
// HANDLER PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────────
exports.handler = async (event) => {
  console.log("Evento recibido:", JSON.stringify({
    method: event.requestContext?.http?.method,
    contentType: event.headers?.["content-type"],
    bodyLength: event.body?.length,
  }));
 
  try {
    const contentType = (event.headers?.["content-type"] || "").toLowerCase();
    let fileBuffer, fileName, mimeType;
 
    // ── Rama 1: multipart/form-data ──────────────────────────────────────────
    if (contentType.includes("multipart/form-data")) {
      ({ fileBuffer, fileName, mimeType } = await parseMultipart(event));
 
    // ── Rama 2: application/json con base64 ──────────────────────────────────
    } else if (contentType.includes("application/json")) {
      ({ fileBuffer, fileName, mimeType } = parseJson(event));
 
    } else {
      return response(415, { error: "Content-Type no soportado. Usa multipart/form-data o application/json" });
    }
 
    // ── Validaciones ─────────────────────────────────────────────────────────
    if (!ALLOWED_MIME.includes(mimeType)) {
      return response(400, { error: `Tipo de archivo no permitido: ${mimeType}` });
    }
    if (fileBuffer.length > MAX_BYTES) {
      return response(400, { error: "La imagen supera el límite de 10 MB" });
    }
 
    // ── Subir a S3 ────────────────────────────────────────────────────────────
    const key = `${PREFIX}${uuidv4()}-${sanitizeName(fileName)}`;
 
    await s3.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key:    key,
      Body:   fileBuffer,
      ContentType: mimeType,
      // Metadatos opcionales para trazabilidad
      Metadata: {
        "original-name": sanitizeName(fileName),
        "uploaded-at":   new Date().toISOString(),
      },
    }));
 
    console.log("Imagen subida correctamente:", key);
    return response(200, { message: "ok", key });
 
  } catch (err) {
    console.error("Error en upload-lambda:", err);
    return response(500, { error: "Error interno del servidor" });
  }
};
 
// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
 
/**
 * Parsea un body multipart/form-data usando Busboy.
 * Devuelve { fileBuffer, fileName, mimeType }
 */
function parseMultipart(event) {
  return new Promise((resolve, reject) => {
    const bb = Busboy({
      headers: { "content-type": event.headers["content-type"] },
      limits: { fileSize: MAX_BYTES },
    });
 
    let fileBuffer = null;
    let fileName   = "image.jpg";
    let mimeType   = "image/jpeg";
 
    bb.on("file", (_field, fileStream, info) => {
      fileName = info.filename || fileName;
      mimeType = info.mimeType || mimeType;
 
      const chunks = [];
      fileStream.on("data", (chunk) => chunks.push(chunk));
      fileStream.on("end",  () => { fileBuffer = Buffer.concat(chunks); });
      fileStream.on("error", reject);
    });
 
    bb.on("finish", () => {
      if (!fileBuffer) return reject(new Error("No se encontró el campo 'image' en el formulario"));
      resolve({ fileBuffer, fileName, mimeType });
    });
 
    bb.on("error", reject);
 
    // API Gateway v2 puede enviar el body en base64
    const bodyBuffer = event.isBase64Encoded
      ? Buffer.from(event.body, "base64")
      : Buffer.from(event.body || "");
 
    bb.write(bodyBuffer);
    bb.end();
  });
}
 
/**
 * Parsea un body JSON con imagen en base64.
 * Espera: { "image": "<base64>", "filename": "foto.jpg", "mimeType": "image/jpeg" }
 */
function parseJson(event) {
  const body = JSON.parse(event.body || "{}");
 
  if (!body.image) throw new Error("Falta el campo 'image' en el JSON");
 
  const fileBuffer = Buffer.from(body.image, "base64");
  const fileName   = body.filename || "image.jpg";
  const mimeType   = body.mimeType || guessMime(fileName);
 
  return { fileBuffer, fileName, mimeType };
}
 
/** Adivina el MIME type por extensión */
function guessMime(fileName) {
  const ext = (fileName.split(".").pop() || "").toLowerCase();
  const map = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp" };
  return map[ext] || "image/jpeg";
}
 
/** Elimina caracteres peligrosos del nombre de archivo */
function sanitizeName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").toLowerCase();
}
 
/** Construye una respuesta HTTP estándar para API Gateway v2 */
function response(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
    body: JSON.stringify(body),
  };
}