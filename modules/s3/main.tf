resource "aws_s3_bucket" "this" {
  bucket = "${var.environment}-images-${var.bucket_suffix}"

  tags = { Environment = var.environment }
}

resource "aws_s3_bucket_versioning" "this" {
  bucket = aws_s3_bucket.this.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "this" {
  bucket = aws_s3_bucket.this.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    id     = "expire-uploads"
    status = "Enabled"
    filter { prefix = "uploads/" }
    expiration { days = 30 }
  }

  rule {
    id     = "expire-processed"
    status = "Enabled"
    filter { prefix = "processed/" }
    expiration { days = 90 }
  }
}

# resource "aws_s3_bucket_notification" "sqs" {
#   bucket = aws_s3_bucket.this.id

#   queue {
#     queue_arn     = var.sqs_queue_arn
#     events        = ["s3:ObjectCreated:*"]
#     filter_prefix = "uploads/"
#   }
# }
