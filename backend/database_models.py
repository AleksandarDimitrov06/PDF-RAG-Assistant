import uuid
import enum
from datetime import datetime
from sqlalchemy import String, Uuid, ForeignKey, DateTime, Enum as SQLEnum, func, Text
from sqlalchemy.orm import Mapped, mapped_column
from backend.database import Base

class User(Base):
    __tablename__ = "users"


    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )
    email: Mapped[str] = mapped_column(
        String(320),
        unique=True,
        nullable=False,
    )
    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )



class ChatSession(Base):
    __tablename__ = "chat_sessions"


    id: Mapped[uuid.UUID] = mapped_column(
            Uuid,
            primary_key=True,
            default=uuid.uuid4,
        )
    user_id: Mapped[uuid.UUID] = mapped_column(
            Uuid,
            ForeignKey("users.id",ondelete="CASCADE"),
            nullable=False,
        )
    created_at: Mapped[datetime] = mapped_column(
            DateTime(timezone=True),
            nullable=False,
            server_default=func.now(),
        )






class MessageRole(str, enum.Enum):
    USER = "user"
    ASSISTANT = "assistant"



class ChatMessage(Base):
    __tablename__ = "chat_messages"


    id: Mapped[uuid.UUID] = mapped_column(
            Uuid,
            primary_key=True,
            default=uuid.uuid4,
        )
    session_id: Mapped[uuid.UUID] = mapped_column(
            Uuid,
            ForeignKey("chat_sessions.id",ondelete="CASCADE"),
            nullable=False,
            index=True,
        )
    role:Mapped[MessageRole] = mapped_column(
        SQLEnum(
            MessageRole,
            name="message_role",
            values_callable=lambda roles: [role.value for role in roles],
        ),
        nullable= False,
    )
    content: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )