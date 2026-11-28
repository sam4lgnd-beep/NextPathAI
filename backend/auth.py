
import os
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field
from pwdlib import PasswordHash
from sqlalchemy import text

from backend.database import engine


router = APIRouter(prefix="/api/auth", tags=["Authentication"])

password_hash = PasswordHash.recommended()
security = HTTPBearer()

JWT_SECRET = os.getenv("JWT_SECRET")
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60


class StudentRegistration(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class StudentLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


def create_access_token(user_id: int):
    if not JWT_SECRET:
        raise HTTPException(
            status_code=500,
            detail="Authentication configuration is missing."
        )

    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(user_id),
        "exp": expires_at
    }

    return jwt.encode(
        payload,
        JWT_SECRET,
        algorithm=JWT_ALGORITHM
    )


def get_current_student(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    if not JWT_SECRET:
        raise HTTPException(
            status_code=500,
            detail="Authentication configuration is missing."
        )

    try:
        payload = jwt.decode(
            credentials.credentials,
            JWT_SECRET,
            algorithms=[JWT_ALGORITHM]
        )

        user_id = int(payload["sub"])

    except (jwt.InvalidTokenError, ValueError, KeyError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired access token."
        )

    with engine.connect() as connection:
        student = connection.execute(
            text("""
                SELECT
                    u.user_id,
                    u.email,
                    sp.student_id,
                    sp.full_name
                FROM public.users u
                JOIN public.student_profiles sp
                    ON sp.user_id = u.user_id
                WHERE u.user_id = :user_id
                  AND u.is_active = TRUE
                  AND u.role = 'student'
            """),
            {"user_id": user_id}
        ).mappings().first()

    if not student:
        raise HTTPException(
            status_code=401,
            detail="Student account not found or inactive."
        )

    return dict(student)


@router.post("/register", status_code=201)
def register_student(data: StudentRegistration):
    full_name = data.full_name.strip()
    email = str(data.email).strip().lower()

    if len(full_name) < 2:
        raise HTTPException(
            status_code=422,
            detail="Please enter your full name."
        )

    hashed_password = password_hash.hash(data.password)

    try:
        with engine.begin() as connection:

            existing_user = connection.execute(
                text("""
                    SELECT user_id
                    FROM public.users
                    WHERE LOWER(email) = :email
                """),
                {"email": email}
            ).first()

            if existing_user:
                raise HTTPException(
                    status_code=409,
                    detail="An account with this email already exists."
                )

            user_id = connection.execute(
                text("""
                    INSERT INTO public.users (email)
                    VALUES (:email)
                    RETURNING user_id
                """),
                {"email": email}
            ).scalar_one()

            connection.execute(
                text("""
                    INSERT INTO public.auth_identities (
                        user_id,
                        provider,
                        password_hash
                    )
                    VALUES (
                        :user_id,
                        'local',
                        :password_hash
                    )
                """),
                {
                    "user_id": user_id,
                    "password_hash": hashed_password
                }
            )

            student_id = connection.execute(
                text("""
                    INSERT INTO public.student_profiles (
                        user_id,
                        full_name
                    )
                    VALUES (
                        :user_id,
                        :full_name
                    )
                    RETURNING student_id
                """),
                {
                    "user_id": user_id,
                    "full_name": full_name
                }
            ).scalar_one()

        return {
            "message": "Student account created successfully.",
            "user_id": user_id,
            "student_id": student_id,
            "full_name": full_name,
            "email": email
        }

    except HTTPException:
        raise

    except Exception as exc:
        print("REGISTRATION ERROR:", repr(exc))
        raise HTTPException(
            status_code=500,
            detail="Unable to create student account."
        )


@router.post("/login")
def login_student(data: StudentLogin):
    email = str(data.email).strip().lower()

    with engine.connect() as connection:
        identity = connection.execute(
            text("""
                SELECT
                    u.user_id,
                    ai.password_hash
                FROM public.users u
                JOIN public.auth_identities ai
                    ON ai.user_id = u.user_id
                WHERE LOWER(u.email) = :email
                  AND ai.provider = 'local'
                  AND u.is_active = TRUE
                  AND u.role = 'student'
            """),
            {"email": email}
        ).mappings().first()

    if not identity or not identity["password_hash"]:
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password."
        )

    if not password_hash.verify(
        data.password,
        identity["password_hash"]
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password."
        )

    token = create_access_token(identity["user_id"])

    return {
        "message": "Login successful.",
        "access_token": token,
        "token_type": "bearer",
        "expires_in": ACCESS_TOKEN_EXPIRE_MINUTES * 60
    }


@router.get("/me")
def get_my_profile(
    student: dict = Depends(get_current_student)
):
    return student
@router.post("/reset-demo-password")
def reset_demo_password():
    new_password = "NextPath@2026"

    hashed_password = password_hash.hash(new_password)

    with engine.begin() as connection:
        result = connection.execute(
            text("""
                UPDATE public.auth_identities
                SET password_hash = :password_hash
                WHERE user_id = (
                    SELECT user_id
                    FROM public.users
                    WHERE email = 'demo.student.nextpath@example.com'
                )
                AND provider = 'local'
                RETURNING identity_id
            """),
            {"password_hash": hashed_password}
        ).first()

    if not result:
        raise HTTPException(
            status_code=404,
            detail="Demo Student account not found."
        )

    return {"message": "Demo password reset successfully."}