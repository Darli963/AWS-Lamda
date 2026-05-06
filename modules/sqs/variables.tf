variable "environment" {
  type = string
}

variable "visibility_timeout_seconds" {
  type    = number
  default = 360
}

variable "dlq_message_retention_seconds" {
  type    = number
  default = 1209600 # 14 days
}

variable "max_receive_count" {
  type    = number
  default = 5
}
