import shutil
import os
import uuid
import boto3
from fastapi import UploadFile

UPLOAD_DIR = "uploads"
if not os.path.exists(UPLOAD_DIR):
    os.makedirs(UPLOAD_DIR)

S3_BUCKET = os.environ.get("S3_BUCKET_NAME")
AWS_KEY = os.environ.get("AWS_ACCESS_KEY_ID")
AWS_SECRET = os.environ.get("AWS_SECRET_ACCESS_KEY")
AWS_REGION = os.environ.get("AWS_REGION", "us-east-1")
S3_ENDPOINT = os.environ.get("S3_ENDPOINT_URL") 
S3_PUBLIC_DOMAIN = os.environ.get("S3_PUBLIC_DOMAIN")

s3_client = None
if S3_BUCKET and AWS_KEY and AWS_SECRET:
    try:
        s3_client = boto3.client(
            "s3",
            aws_access_key_id=AWS_KEY,
            aws_secret_access_key=AWS_SECRET,
            region_name=AWS_REGION,
            endpoint_url=S3_ENDPOINT
        )
        print(f"S3 Client initialized for bucket: {S3_BUCKET}")
    except Exception as e:
        print(f"Failed to init S3: {e}")

def is_remote_path(path: str) -> bool:
    return path.startswith("http://") or path.startswith("https://")

def save_upload_file(upload_file: UploadFile) -> str:
    """
    Saves file to S3 (if configured) or local disk.
    Returns: URL (if S3) or relative path (if local).
    """
    file_extension = os.path.splitext(upload_file.filename)[1]
    filename = f"{uuid.uuid4()}{file_extension}"
    
    if s3_client:
        try:
            # Upload to S3
            s3_client.upload_fileobj(
                upload_file.file,
                S3_BUCKET,
                filename,
                ExtraArgs={'ContentType': upload_file.content_type} # ACL='public-read' might be needed if bucket not public
            )
            # Return URL
            if S3_PUBLIC_DOMAIN:
                 return f"{S3_PUBLIC_DOMAIN}/{filename}"
            if S3_ENDPOINT:
                return f"{S3_ENDPOINT}/{S3_BUCKET}/{filename}"
            return f"https://{S3_BUCKET}.s3.{AWS_REGION}.amazonaws.com/{filename}"
        except Exception as e:
            print(f"S3 Upload Failed: {e}. Falling back to local.")
    
    # Local Fallback
    file_path = os.path.join(UPLOAD_DIR, filename)
    upload_file.file.seek(0) # Reset pointer if S3 failed
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(upload_file.file, buffer)
        
    return file_path
