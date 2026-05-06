variable "environment"          { type = string }
variable "lambda_memory_upload" { type = number }
variable "lambda_memory_crop"   { type = number }
variable "log_retention_days"   { type = number }
variable "bucket_suffix"        { type = string }

data "aws_region" "current"        {}
data "aws_caller_identity" "current" {}

# ── Deterministic ARNs (break S3 ↔ SQS circular dependency) ──────────────────
locals {
  bucket_name = "${var.environment}-images-${var.bucket_suffix}"
  queue_name  = "${var.environment}-images-queue"

  bucket_arn = "arn:aws:s3:::${local.bucket_name}"
  queue_arn  = "arn:aws:sqs:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:${local.queue_name}"
}

# ── SQS (no longer needs s3_bucket_arn) ──────────────────────────────────────
module "sqs" {
  source      = "../../modules/sqs"
  environment = var.environment
}

# ── SQS policy (created here where both ARNs are known without a cycle) ───────
resource "aws_sqs_queue_policy" "allow_s3" {
  queue_url = module.sqs.queue_url

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowS3SendMessage"
      Effect    = "Allow"
      Principal = { Service = "s3.amazonaws.com" }
      Action    = "sqs:SendMessage"
      Resource  = local.queue_arn
      Condition = {
        ArnLike = { "aws:SourceArn" = local.bucket_arn }
      }
    }]
  })
}

# ── S3 ────────────────────────────────────────────────────────────────────────
module "s3" {
  source        = "../../modules/s3"
  environment   = var.environment
  bucket_suffix = var.bucket_suffix
  sqs_queue_arn = local.queue_arn
}

# ── S3 Notification (moved here to ensure proper dependency order) ─────────────
resource "aws_s3_bucket_notification" "sqs" {
  bucket = module.s3.bucket_id

  queue {
    queue_arn     = local.queue_arn
    events        = ["s3:ObjectCreated:*"]
    filter_prefix = "uploads/"
  }

  depends_on = [aws_sqs_queue_policy.allow_s3]
}

# ── Lambda ────────────────────────────────────────────────────────────────────
module "lambda" {
  source             = "../../modules/lambda"
  environment        = var.environment
  s3_bucket_name     = module.s3.bucket_name
  s3_bucket_arn      = module.s3.bucket_arn
  sqs_queue_arn      = module.sqs.queue_arn
  memory_upload      = var.lambda_memory_upload
  memory_crop        = var.lambda_memory_crop
  log_retention_days = var.log_retention_days
}

# ── API Gateway ───────────────────────────────────────────────────────────────
module "api_gateway" {
  source                      = "../../modules/api_gateway"
  environment                 = var.environment
  lambda_upload_invoke_arn    = module.lambda.upload_invoke_arn
  lambda_upload_function_name = module.lambda.upload_function_name
  log_retention_days          = var.log_retention_days
}
