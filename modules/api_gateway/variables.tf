variable "environment" {
  type = string
}

variable "lambda_upload_invoke_arn" {
  type = string
}

variable "lambda_upload_function_name" {
  type = string
}

variable "cors_allow_origins" {
  type    = list(string)
  default = ["*"]
}

variable "log_retention_days" {
  type    = number
  default = 14
}
