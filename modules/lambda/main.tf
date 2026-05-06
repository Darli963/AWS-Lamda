# ── IAM ──────────────────────────────────────────────────────────────────────

data "aws_iam_policy_document" "lambda_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

# Upload Lambda role
resource "aws_iam_role" "upload" {
  name               = "${var.environment}-lambda-upload-role"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}

resource "aws_iam_role_policy" "upload_s3" {
  name = "s3-put"
  role = aws_iam_role.upload.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["s3:PutObject"]
      Resource = "${var.s3_bucket_arn}/uploads/*"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "upload_logs" {
  role       = aws_iam_role.upload.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

# Crop Lambda role
resource "aws_iam_role" "crop" {
  name               = "${var.environment}-lambda-crop-role"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}

resource "aws_iam_role_policy" "crop_s3_sqs" {
  name = "s3-get-put-sqs"
  role = aws_iam_role.crop.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject"]
        Resource = "${var.s3_bucket_arn}/*"
      },
      {
        Effect   = "Allow"
        Action   = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes"]
        Resource = var.sqs_queue_arn
      }
    ]
  })
}

resource "aws_iam_role_policy_attachment" "crop_logs" {
  role       = aws_iam_role.crop.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

# ── CloudWatch Log Groups ─────────────────────────────────────────────────────

resource "aws_cloudwatch_log_group" "upload" {
  name              = "/aws/lambda/${var.environment}-upload"
  retention_in_days = var.log_retention_days
}

resource "aws_cloudwatch_log_group" "crop" {
  name              = "/aws/lambda/${var.environment}-crop"
  retention_in_days = var.log_retention_days
}

# ── Placeholder zip packages (referencial) ────────────────────────────────────

data "archive_file" "upload_placeholder" {
  type        = "zip"
  output_path = "${path.module}/upload_placeholder.zip"

  source {
    content  = "# placeholder"
    filename = "handler.py"
  }
}

data "archive_file" "crop_placeholder" {
  type        = "zip"
  output_path = "${path.module}/crop_placeholder.zip"

  source {
    content  = "# placeholder"
    filename = "handler.py"
  }
}

# ── Lambda Functions ──────────────────────────────────────────────────────────

resource "aws_lambda_function" "upload" {
  function_name    = "${var.environment}-upload"
  role             = aws_iam_role.upload.arn
  runtime          = var.lambda_runtime
  handler          = "upload.lambda_handler"
  filename         = "${path.module}/upload.zip"
  source_code_hash = filebase64sha256("${path.module}/upload.zip")
  timeout          = var.lambda_timeout
  memory_size      = var.memory_upload

  environment {
    variables = {
      S3_BUCKET = var.s3_bucket_name
      PREFIXES  = var.upload_prefixes
    }
  }

  depends_on = [aws_cloudwatch_log_group.upload]
}

resource "aws_lambda_function" "crop" {
  function_name    = "${var.environment}-crop"
  role             = aws_iam_role.crop.arn
  runtime          = var.lambda_runtime
  handler          = "handler.lambda_handler"
  filename         = data.archive_file.crop_placeholder.output_path
  source_code_hash = data.archive_file.crop_placeholder.output_base64sha256
  timeout          = var.lambda_timeout
  memory_size      = var.memory_crop

  environment {
    variables = {
      S3_BUCKET = var.s3_bucket_name
      PREFIXES  = var.crop_prefixes
    }
  }

  depends_on = [aws_cloudwatch_log_group.crop]
}

# ── SQS Trigger for crop Lambda ───────────────────────────────────────────────

resource "aws_lambda_event_source_mapping" "crop_sqs" {
  event_source_arn = var.sqs_queue_arn
  function_name    = aws_lambda_function.crop.arn
  batch_size       = 10
}
