from pydantic import BaseModel, EmailStr, Field
from uuid import UUID
from datetime import datetime

class QueryRequest(BaseModel):
    session_id: UUID
    question: str


class QueryResponse(BaseModel):
    answer: str


class UploadResponse(BaseModel):
    session_id: UUID
    filename: str
    document_hash: str
    message: str


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class ChatSessionResponse(BaseModel):
    id: UUID
    created_at: datetime

class ChatMessageResponse(BaseModel):
    id: UUID
    role: str
    content: str
    created_at: datetime


class DeleteAccountRequest(BaseModel):
    password: str = Field(min_length=1, max_length=128)