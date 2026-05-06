output "upload_function_name" {
  value = aws_lambda_function.upload.function_name
}

output "upload_function_arn" {
  value = aws_lambda_function.upload.arn
}

output "upload_invoke_arn" {
  value = aws_lambda_function.upload.invoke_arn
}

output "crop_function_name" {
  value = aws_lambda_function.crop.function_name
}

output "crop_function_arn" {
  value = aws_lambda_function.crop.arn
}
