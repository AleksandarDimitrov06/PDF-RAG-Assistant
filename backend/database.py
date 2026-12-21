from sqlalchemy import URL, create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker, Session
from collections.abc import Iterator
from backend.config import settings

class Base(DeclarativeBase):
    pass


class DatabaseService:
    def __init__(self) -> None:
        database_url = URL.create(
            drivername="postgresql+psycopg",
            username=settings.postgres_user,
            password=settings.postgres_password,
            host=settings.postgres_host,
            port=settings.postgres_port,
            database=settings.postgres_db,
        )

        self.engine = create_engine(database_url, pool_pre_ping=True)
        self._session_factory = sessionmaker(
            bind=self.engine,
            autoflush=False,
        )


    @property
    def session_factory(self):
        return self._session_factory

    def get_session(self) -> Iterator[Session]:
        with self._session_factory() as session:
            yield session

    def dispose(self):
        self.engine.dispose()