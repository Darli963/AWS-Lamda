## Despliegue

# DEV
cd envs/dev && terraform init && terraform apply

# QA
cd envs/qa && terraform init && terraform apply

# PROD
cd envs/prod && terraform init && terraform apply

## Probar el API

# DEV
curl -X POST https://vzhy4mr0x9.execute-api.us-east-1.amazonaws.com/upload \
  -H "Content-Type: application/json" \
  -d '{"image": "aG9sYQo=", "filename": "test.jpg"}'

# QA
curl -X POST https://d8bwcab3b2.execute-api.us-east-1.amazonaws.com/upload \
  -H "Content-Type: application/json" \
  -d '{"image": "aG9sYQo=", "filename": "test.jpg"}'

# PROD
curl -X POST https://lptd2f22b1.execute-api.us-east-1.amazonaws.com/upload \
  -H "Content-Type: application/json" \
  -d '{"image": "aG9sYQo=", "filename": "test.jpg"}'

Respuesta esperada:
{"message": "Upload successful"}


## Destruir recursos
cd envs/dev && terraform destroy
cd envs/qa && terraform destroy
cd envs/prod && terraform destroy

