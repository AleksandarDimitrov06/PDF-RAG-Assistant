import os
from dotenv import load_dotenv

load_dotenv(override=True)

class Settings:
    
    @property
    def llm_model(self) -> str:
        return os.getenv("LLM_MODEL")

    @property
    def question_rewrite_model(self) -> str:
        return os.getenv("QUESTION_REWRITE_MODEL")

    @property
    def llm_provider(self) -> str:
        return os.getenv("LLM_PROVIDER")

    @property
    def embedding_model(self) -> str:
        return os.getenv("EMBEDDING_MODEL")

    @property
    def qdrant_url(self) -> str:
        return os.getenv("QDRANT_URL", "http://localhost:6333")

    @property
    def collection_name(self) -> str:
        return "pdf_documents"

    @property
    def rustfs_endpoint(self) -> str:
        return os.getenv("RUSTFS_ENDPOINT", "http://localhost:9000")

    @property
    def rustfs_bucket(self) -> str:
        return os.getenv("RUSTFS_BUCKET", "documents")

    @property
    def rustfs_access_key(self) -> str:
        return os.getenv("RUSTFS_ACCESS_KEY", "")

    @property
    def rustfs_secret_key(self) -> str:
        return os.getenv("RUSTFS_SECRET_KEY", "")

    @property
    def postgres_host(self) -> str:
        return os.getenv("POSTGRES_HOST", "localhost")

    @property
    def postgres_port(self) -> int:
        return int(os.getenv("POSTGRES_PORT", "5432"))

    @property
    def postgres_db(self) -> str:
        return os.getenv("POSTGRES_DB", "pdf_rag")

    @property
    def postgres_user(self) -> str:
        return os.getenv("POSTGRES_USER", "pdf_user")

    @property
    def postgres_password(self) -> str:
        password = os.getenv("POSTGRES_PASSWORD")
        if not password:
            raise RuntimeError("POSTGRES_PASSWORD must be set")
        return password

    @property
    def jwt_secret_key(self):
        secret = os.getenv("JWT_SECRET_KEY")
        if not secret:
            raise RuntimeError("JWT_SECRET_KEY must be set")
        return secret

settings = Settings()