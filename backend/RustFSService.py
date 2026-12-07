import boto3
from botocore.exceptions import ClientError
from backend.config import settings

class RustFSService:
    def __init__(self):
        self.bucket = settings.rustfs_bucket
        self.client = boto3.client(
            "s3",
            endpoint_url=settings.rustfs_endpoint,
            aws_access_key_id=settings.rustfs_access_key,
            aws_secret_access_key=settings.rustfs_secret_key,
        )

        self._ensure_bucket()

    def _ensure_bucket(self):
        try:
            self.client.head_bucket(Bucket=self.bucket)
        except ClientError as error:
            error_code = error.response.get("Error", {}).get("Code")
            if error_code in {"404", "NoSuchBucket"}:
                self.client.create_bucket(Bucket=self.bucket)
            else:
                raise


    def upload_pdf(self, file_bytes: bytes, object_key: str):
        self.client.put_object(
            Bucket=self.bucket,
            Key=object_key,
            Body=file_bytes,
            ContentType="application/pdf",
        )


    def get_pdfs_from_session(self, session_id: str):
        documents = []
        session_prefix = f"{session_id}/"

        paginator = self.client.get_paginator("list_objects_v2")

        for page in paginator.paginate(Bucket=self.bucket, Prefix=session_prefix):
            for obj in page.get("Contents",[]):
                key = obj["Key"]

                parts = key.split("/",2)
                if len(parts) != 3:
                    continue

                _, document_hash, filename =parts
                documents.append({
                    "filename": filename,
                    "document_hash":document_hash,
                    "size": obj["Size"],
                    "last_modified": obj["LastModified"].isoformat(),
                })


        return sorted(documents, key=lambda document: document["last_modified"],reverse=True)


    def get_pdf_object(self, session_id: str, document_hash: str, filename: str):
        object_key = f"{session_id}/{document_hash}/{filename}"
        try:
            response = self.client.get_object(Bucket=self.bucket, Key=object_key)
            return response["Body"].read()
        except ClientError as error:
            if error.response.get("Error", {}).get("Code") == "NoSuchKey":
                return None
            else:
                raise


    def delete_pdf(self, session_id: str, document_hash: str, filename: str):
        object_key = f"{session_id}/{document_hash}/{filename}"
        try:
            self.client.delete_object(Bucket=self.bucket, Key=object_key)
        except ClientError as error:
            if error.response.get("Error", {}).get("Code") == "NoSuchKey":
                return False
            else:
                raise