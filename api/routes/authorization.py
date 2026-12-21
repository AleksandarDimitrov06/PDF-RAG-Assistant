from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from api.schemas import LoginRequest, RegisterRequest, TokenResponse
from api.dependencies import get_database_session
from backend.authorization_service import create_access_token, hash_password, verify_password
from backend.database_models import User

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=201)
def register(
    data: RegisterRequest,
    database: Session = Depends(get_database_session),
) -> TokenResponse:
    email = str(data.email).strip().lower()

    existing_user = database.scalar(select(User).where(User.email == email))
    if existing_user:
        raise HTTPException(status_code=409, detail="Email is already registered")

    user = User(email=email, password_hash=hash_password(data.password))
    database.add(user)

    try:
        database.commit()
    except IntegrityError as exc:
        database.rollback()
        raise HTTPException(status_code=409, detail="Email is already registered") from exc

    database.refresh(user)
    return TokenResponse(access_token=create_access_token(user.id))




@router.post("/login", response_model=TokenResponse)
def login(
        data: LoginRequest,
        database: Session = Depends(get_database_session),
) -> TokenResponse:
    email = str(data.email).strip().lower()
    user = database.scalar(select(User).where(User.email==email))
    password = data.password

    if user is None or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return TokenResponse(access_token=create_access_token(user.id))



