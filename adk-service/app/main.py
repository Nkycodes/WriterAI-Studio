from contextlib import asynccontextmanager
import hmac
from typing import Any, Dict, List, Literal, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, status
from pydantic import BaseModel, Field

from .adk_agents import run_novel_assist_workflow, run_workspace_workflow
from .config import EnvValidationError, get_settings

CategoryType = Literal["novel_writing", "script_writing", "video_prompt", "writing_improver"]
NovelActionType = Literal["continue_story", "improve_paragraph", "generate_dialogue", "rewrite_scene"]


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    settings.validate_startup()
    yield


app = FastAPI(
    title="WriterAI Studio - Google ADK Service",
    version="1.0.0",
    description="Internal multi-agent AI execution microservice powered by Google ADK.",
    lifespan=lifespan,
)


def verify_service_token(x_adk_service_token: Optional[str] = Header(default=None)) -> None:
    """Protect internal ADK endpoints with constant-time service-to-service token verification."""
    settings = get_settings()
    if not settings.adk_service_token:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="ADK service token is not configured.",
        )
    if not x_adk_service_token or not hmac.compare_digest(
        x_adk_service_token, settings.adk_service_token
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized internal ADK request.",
        )


class InternalWorkspaceRunRequest(BaseModel):
    category: CategoryType
    prompt: str = Field(min_length=1, max_length=20000)
    input_params: Dict[str, Any] = Field(default_factory=dict)
    project: Optional[Dict[str, Any]] = None
    attachment_name: Optional[str] = None
    attachment_text: Optional[str] = None


class InternalNovelAssistRequest(BaseModel):
    action: NovelActionType
    project: Dict[str, Any]
    chapters: List[Dict[str, Any]] = Field(default_factory=list)
    current_chapter: Optional[Dict[str, Any]] = None
    current_chapter_content: str = ""
    selected_text: str = ""
    instruction: str = ""
    tone_override: str = ""


@app.get("/health")
def health():
    settings = get_settings()
    try:
        settings.validate_startup()
        configured = True
        validation_error = None
    except EnvValidationError as exc:
        configured = False
        validation_error = str(exc)

    return {
        "status": "ok" if configured else "misconfigured",
        "google_api_key_configured": bool(settings.google_api_key),
        "supabase_configured": bool(settings.supabase_url and settings.supabase_service_role_key),
        "adk_service_token_configured": bool(settings.adk_service_token),
        "vertex_ai_enabled": settings.google_genai_use_vertexai != "FALSE",
        "gemini_model": settings.gemini_model,
        "validation_error": validation_error,
    }


@app.post("/internal/adk/workspace/run", dependencies=[Depends(verify_service_token)])
async def internal_workspace_run(payload: InternalWorkspaceRunRequest) -> Dict[str, Any]:
    try:
        return await run_workspace_workflow(
            category=payload.category,
            prompt=payload.prompt,
            input_params=payload.input_params,
            project=payload.project,
            attachment_name=payload.attachment_name,
            attachment_text=payload.attachment_text,
        )
    except EnvValidationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Google ADK execution error: {exc}",
        ) from exc


@app.post("/internal/adk/novels/assist", dependencies=[Depends(verify_service_token)])
async def internal_novel_assist(payload: InternalNovelAssistRequest) -> Dict[str, Any]:
    try:
        return await run_novel_assist_workflow(
            action=payload.action,
            project=payload.project,
            chapters=payload.chapters,
            current_chapter=payload.current_chapter,
            current_chapter_content=payload.current_chapter_content,
            selected_text=payload.selected_text,
            instruction=payload.instruction,
            tone_override=payload.tone_override,
        )
    except EnvValidationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Google ADK execution error: {exc}",
        ) from exc
