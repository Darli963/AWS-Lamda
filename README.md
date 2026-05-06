Pipeline serverless de carga y procesamiento de imágenes en AWS desplegado con Terraform.

![Terraform](https://img.shields.io/badge/Terraform-1.3+-7B42BC?logo=terraform)
![AWS](https://img.shields.io/badge/AWS-Lambda-FF9900?logo=amazonaws)
![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=nodedotjs)

---

## Paso 1 — Clonar el repositorio

`git clone https://github.com/Darli963/AWS-Lamda.git`

`cd AWS-Lamda`

---

## Paso 2 — Configurar credenciales AWS

`aws configure`

Ingresar cuando se solicite:

| Campo | Valor |
|---|---|
| AWS Access Key ID | tu access key |
| AWS Secret Access Key | tu secret key |
| Default region | us-east-1 |
| Default output format | json |

Verificar que funciona: `aws sts get-caller-identity`

---

## Paso 3 — Desplegar entornos

### 🟡 DEV
`cd envs/dev` → `terraform init` → `terraform apply`

### 🔵 QA
`cd envs/qa` → `terraform init` → `terraform apply`

### 🟢 PROD
`cd envs/prod` → `terraform init` → `terraform apply`

> Terraform pedirá confirmación, escribe `yes` y presiona Enter.

---

## Paso 4 — Verificar outputs

Después de cada `terraform apply` se muestran los endpoints:

| Output | Descripción |
|---|---|
| `api_url` | URL del API Gateway |
| `lambda_upload_name` | Nombre de la Lambda Upload |
| `lambda_crop_name` | Nombre de la Lambda Crop |
| `s3_bucket_name` | Nombre del bucket S3 |
| `sqs_queue_url` | URL de la cola SQS |

---

## Paso 5 — Probar el API

### DEV
`curl -X POST https://vzhy4mr0x9.execute-api.us-east-1.amazonaws.com/upload -H "Content-Type: application/json" -d '{"image": "aG9sYQo=", "filename": "test.jpg"}'`

### QA
`curl -X POST https://d8bwcab3b2.execute-api.us-east-1.amazonaws.com/upload -H "Content-Type: application/json" -d '{"image": "aG9sYQo=", "filename": "test.jpg"}'`

### PROD
`curl -X POST https://lptd2f22b1.execute-api.us-east-1.amazonaws.com/upload -H "Content-Type: application/json" -d '{"image": "aG9sYQo=", "filename": "test.jpg"}'`

Respuesta esperada: `{"message": "Upload successful"}`

---

## Paso 6 — Destruir recursos

>  Irreversible. Elimina todos los recursos incluyendo el bucket S3.

`cd envs/dev` → `terraform destroy`  
`cd envs/qa` → `terraform destroy`  
`cd envs/prod` → `terraform destroy`

---

## Entornos

| | DEV | QA | PROD |
|---|---|---|---|
| Lambda Upload | 256 MB | 256 MB | 512 MB |
| Lambda Crop | 512 MB | 512 MB | 1024 MB |
| Logs | 7 días | 14 días | 30 días |

---

## Notas

- S3 con cifrado AES-256 y versionado activado
- `uploads/` expira en 30 días, `processed/` en 90 días
- DLQ retiene mensajes fallidos 14 días
- IAM con mínimo privilegio por función
