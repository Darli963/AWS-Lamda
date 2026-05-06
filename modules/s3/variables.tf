variable "environment" {
  type = string
}

variable "bucket_suffix" {
  type        = string
  description = "Unique suffix to avoid global name collisions"
}

variable "sqs_queue_arn" {
  type        = string
  description = "ARN of the SQS queue to receive S3 event notifications"
}
