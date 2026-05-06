import json
import base64
import boto3
import os

s3 = boto3.client('s3')

def lambda_handler(event, context):
    try:
        body = json.loads(event.get("body", "{}"))

        image_base64 = body["image"]
        filename = body["filename"]

        bucket = os.environ["S3_BUCKET"]

        file_bytes = base64.b64decode(image_base64)

        s3.put_object(
            Bucket=bucket,
            Key=f"uploads/{filename}",
            Body=file_bytes
        )

        return {
            "statusCode": 200,
            "body": json.dumps({"message": "Upload successful"})
        }

    except Exception as e:
        return {
            "statusCode": 500,
            "body": json.dumps({"error": str(e)})
        }