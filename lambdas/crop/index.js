/**
 * crop-lambda
 * -----------
 * Se dispara automáticamente cuando llega un mensaje a SQS.
 * El mensaje viene de S3 (notificación de ObjectCreated en uploads/).
 *
 * Lo que hace:
 *   1. Lee el nombre del archivo del mensaje SQS
 *   2. Descarga la imagen original desde S3 (uploads/)
 *   3. La recorta en forma circular de 40x40 px con fondo transparente
 *   4. Guarda el resultado en S3 (processed/) con sufijo _circular.png
 *   5. Si todo sale bien, el mensaje se elimina de SQS automáticamente
 *   6. Si falla, reporta el fallo para que SQS reintente (hasta 3 veces → DLQ)
 */
 
const { S3Client, GetObjectCommand, PutObjectCommand } = require("@aws-sdk/client-s3");
const sharp = require("sharp");
 
// ─── Cliente S3 ───────────────────────────────────────────────────────────────
const s3 = new S3Client({});
 
// ─── Variables de entorno que Terraform inyecta ───────────────────────────────
const BUCKET           = process.env.S3_BUCKET;         // mismo bucket para todo
const PROCESSED_PREFIX = process.env.PROCESSED_PREFIX;  // ej: "processed/"
 
// ─── Tamaño final del círculo ─────────────────────────────────────────────────
const SIZE = 40;
 
// ─── SVG que actúa como máscara circular ─────────────────────────────────────
// Crea un círculo perfecto del mismo tamaño que la imagen
const CIRCLE_MASK = Buffer.from(
  `<svg viewBox="0 0 ${SIZE} ${SIZE}" xmlns="http://www.w3.org/2000/svg">
     <circle cx="${SIZE / 2}" cy="${SIZE / 2}" r="${SIZE / 2}" fill="white"/>
   </svg>`
);
 
// ─────────────────────────────────────────────────────────────────────────────
// HANDLER PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────────
exports.handler = async (event) => {
  console.log(`Procesando batch de ${event.Records.length} mensaje(s)`);
 
  // ReportBatchItemFailures: permite reportar fallos individuales
  // sin descartar mensajes que sí se procesaron correctamente
  const batchItemFailures = [];
 
  for (const record of event.Records) {
    const messageId = record.messageId;
 
    try {
      await processRecord(record);
      console.log(`✓ Mensaje procesado correctamente: ${messageId}`);
 
    } catch (err) {
      console.error(`✗ Error procesando mensaje ${messageId}:`, err);
      // Reportar fallo → SQS reintentará este mensaje específico
      batchItemFailures.push({ itemIdentifier: messageId });
    }
  }
 
  return { batchItemFailures };
};
 
// ─────────────────────────────────────────────────────────────────────────────
// PROCESAR UN SOLO REGISTRO
// ─────────────────────────────────────────────────────────────────────────────
async function processRecord(record) {
  // ── 1. Extraer el key del archivo desde el mensaje SQS ───────────────────
  //    SQS recibe la notificación de S3 como un JSON anidado
  const s3Event = parseS3Event(record.body);
  const sourceKey = s3Event.key;
 
  console.log("Archivo a procesar:", sourceKey);
 
  // ── 2. Descargar imagen original desde S3 ────────────────────────────────
  const originalBuffer = await downloadFromS3(sourceKey);
  console.log(`Imagen descargada: ${originalBuffer.length} bytes`);
 
  // ── 3. Procesar: resize + máscara circular ────────────────────────────────
  const circularBuffer = await makeCircular(originalBuffer);
  console.log(`Imagen procesada: ${circularBuffer.length} bytes`);
 
  // ── 4. Construir el key de destino ────────────────────────────────────────
  //    Ejemplo: uploads/abc-foto.jpg → processed/abc-foto_circular.png
  const destKey = buildDestinationKey(sourceKey);
  console.log("Guardando en:", destKey);
 
  // ── 5. Subir imagen circular a S3 ────────────────────────────────────────
  await uploadToS3(destKey, circularBuffer);
  console.log("Imagen circular guardada exitosamente");
}
 
// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
 
/**
 * Parsea el body del mensaje SQS.
 * S3 envía la notificación como JSON dentro del campo body de SQS.
 */
function parseS3Event(body) {
  try {
    const parsed = JSON.parse(body);
 
    // Notificación directa de S3 → SQS
    if (parsed.Records && parsed.Records[0]?.s3) {
      const s3Record = parsed.Records[0].s3;
      return {
        key:    decodeURIComponent(s3Record.object.key.replace(/\+/g, " ")),
        bucket: s3Record.bucket.name,
      };
    }
 
    // Algunos setups envuelven el evento en un Message de SNS
    if (parsed.Message) {
      const inner = JSON.parse(parsed.Message);
      if (inner.Records && inner.Records[0]?.s3) {
        const s3Record = inner.Records[0].s3;
        return {
          key:    decodeURIComponent(s3Record.object.key.replace(/\+/g, " ")),
          bucket: s3Record.bucket.name,
        };
      }
    }
 
    throw new Error("Formato de mensaje S3 no reconocido");
  } catch (err) {
    throw new Error(`Error parseando evento S3: ${err.message}`);
  }
}
 
/**
 * Descarga un objeto de S3 y lo devuelve como Buffer.
 */
async function downloadFromS3(key) {
  const command = new GetObjectCommand({ Bucket: BUCKET, Key: key });
  const response = await s3.send(command);
 
  // El body de S3 es un stream → lo convertimos a Buffer
  return streamToBuffer(response.Body);
}
 
/**
 * Convierte un stream de Node.js a Buffer.
 */
function streamToBuffer(stream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("end",  () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
}
 
/**
 * Aplica el recorte circular usando sharp:
 *   1. Redimensiona a 40x40 con "cover" (recorta sin deformar)
 *   2. Aplica la máscara SVG circular
 *   3. Exporta como PNG para mantener el canal alpha (transparencia)
 */
async function makeCircular(inputBuffer) {
  return sharp(inputBuffer)
    .resize(SIZE, SIZE, {
      fit: "cover",          // recorta y centra sin deformar la imagen
      position: "centre",
    })
    .composite([{
      input: CIRCLE_MASK,
      blend: "dest-in",      // aplica la máscara: fuera del círculo = transparente
    }])
    .png()                   // PNG para soportar transparencia (alpha channel)
    .toBuffer();
}
 
/**
 * Construye el key de destino a partir del key de origen.
 * Ejemplo:
 *   uploads/550e8400-foto_de_perfil.jpg
 *   → processed/550e8400-foto_de_perfil_circular.png
 */
function buildDestinationKey(sourceKey) {
  // Extraer solo el nombre del archivo (sin el prefijo "uploads/")
  const fileName = sourceKey.split("/").pop();
 
  // Quitar la extensión original y agregar sufijo + extensión .png
  const baseName = fileName.replace(/\.[^.]+$/, "");
  const newName  = `${baseName}_circular.png`;
 
  return `${PROCESSED_PREFIX}${newName}`;
}
 
/**
 * Sube un Buffer a S3.
 */
async function uploadToS3(key, buffer) {
  await s3.send(new PutObjectCommand({
    Bucket:      BUCKET,
    Key:         key,
    Body:        buffer,
    ContentType: "image/png",
    Metadata: {
      "processed-at": new Date().toISOString(),
      "processor":    "crop-lambda-v1",
    },
  }));
}
