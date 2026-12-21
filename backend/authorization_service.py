from datetime import datetime, timedelta, timezone
from uuid import UUID
import jwt
from jwt.exceptions import InvalidTokenError
from pwdlib import PasswordHash
from backend.config import settings

_password_hash = PasswordHash.recommended()
_ALGORITHM = "HS256"
_TOKEN_LIFETIME = timedelta(minutes=30)


def hash_password(password: str) -> str:
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return _password_hash.verify(password, password_hash)


def create_access_token(user_id: UUID) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {
            "sub": str(user_id),
            "iat": now,
            "exp": now + _TOKEN_LIFETIME,
        },
        settings.jwt_secret_key,
        algorithm=_ALGORITHM,
    )


def decode_access_token(token: str) -> UUID:
    payload = jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=[_ALGORITHM],
    )
    subject = payload.get("sub")
    if not isinstance(subject, str):
        raise InvalidTokenError("Token subject is missing")
    try:
        return UUID(subject)
    except ValueError as exc:
        raise InvalidTokenError("Token subject is invalid") from exc