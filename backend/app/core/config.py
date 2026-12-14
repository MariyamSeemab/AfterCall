from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_ENV: str = "development"
    APP_SECRET_KEY: str = "change_me_in_production"

    DATABASE_URL: str = "postgresql+psycopg://user:password@localhost:5432/aftercall"

    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_PHONE_NUMBER: str = ""
    TWILIO_MESSAGING_SERVICE_SID: str = ""

    AI_API_KEY: str = ""
    AI_MODEL: str = "gpt-4o-mini"

    REDIS_URL: str = "redis://localhost:6379/0"

    BACKEND_PUBLIC_URL: str = "http://localhost:8000"
    FRONTEND_PUBLIC_URL: str = "http://localhost:5173"


settings = Settings()
