from contextlib import asynccontextmanager
from fastapi import FastAPI
from api.router import router
from api.dependencies import AppDependencies
from backend.database import Base
from backend import database_models # for registering the models with SQLAlchemy's metadata

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.dependencies = AppDependencies()
    try:
        Base.metadata.create_all(
            bind=app.state.dependencies.database_service.engine
        )
        yield
    finally:
        app.state.dependencies.database_service.dispose()
        app.state.dependencies = None

app = FastAPI(lifespan=lifespan)
app.include_router(router)

@app.get("/")
def root():
    return {"status": "ok", "message": "FastAPI server is running!"}