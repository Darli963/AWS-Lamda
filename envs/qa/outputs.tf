output "api_url" {
  description = "URL del API Gateway"
  value       = module.api_gateway.invoke_url
}

output "s3_bucket_name" {
  description = "Nombre del bucket S3"
  value       = module.s3.bucket_name
}

output "sqs_queue_url" {
  description = "URL de la cola SQS"
  value       = module.sqs.queue_url
}

output "lambda_upload_name" {
  value = module.lambda.upload_function_name
}

output "lambda_crop_name" {
  value = module.lambda.crop_function_name
}