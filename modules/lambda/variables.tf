variable "environment" {
  type = string
}

variable "s3_bucket_name" {
  type = string
}

variable "s3_bucket_arn" {
  type = string
}

variable "sqs_queue_arn" {
  type = string
}

variable "upload_prefixes" {
  type    = string
  default = "uploads/"
}

variable "crop_prefixes" {
  type    = string
  default = "processed/"
}

variable "lambda_runtime" {
  type    = string
  default = "python3.11"
}

variable "lambda_timeout" {
  type    = number
  default = 30
}

variable "memory_upload" {
  type    = number
  default = 256
}

variable "memory_crop" {
  type    = number
  default = 512
}

variable "log_retention_days" {
  type    = number
  default = 14
}
