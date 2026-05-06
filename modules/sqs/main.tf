resource "aws_sqs_queue" "dlq" {
  name                      = "${var.environment}-images-dlq"
  message_retention_seconds = var.dlq_message_retention_seconds

  tags = { Environment = var.environment }
}

resource "aws_sqs_queue" "main" {
  name                       = "${var.environment}-images-queue"
  visibility_timeout_seconds = var.visibility_timeout_seconds

  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dlq.arn
    maxReceiveCount     = var.max_receive_count
  })

  tags = { Environment = var.environment }
}
