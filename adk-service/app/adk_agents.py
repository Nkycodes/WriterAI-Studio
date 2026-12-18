from __future__ import annotations

import asyncio
from dataclasses import dataclass
import html
import os
import re
import time
from typing import Any, Dict, List, Optional
import uuid

from google.adk.agents import LlmAgent, SequentialAgent
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types

from .config import get_settings


def html_to_plain_text(content: str) -> str:
    if not content:
        return ""
    text = re.sub(r"<(br|BR)\s*/?>", "\n", content)
    text = re.sub(r"</(p|div|h1|h2|h3|h4|li|blockquote)>", "\n", text)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text)
    lines = [line.strip() for line in text.splitlines()]
    return "\n".join(line for line in lines if line).strip()


@dataclass
class AgentSpec:
    name: str
    role: str
    instruction: str
    output_key: str


_adk_env_lock = asyncio.Lock()


def _build_workspace_specs(category: str, input_params: Dict[str, Any]) -> tuple[str, List[AgentSpec]]:
    if category == "novel_writing":
        genre = input_params.get("genre") or "Literary / Speculative Fiction"
        tone = input_params.get("tone") or "Immersive, atmospheric"
        pov = input_params.get("pov") or "Third-person limited"
        word_target = input_params.get("word_target") or "600-900 words"
        return (
            "Novel Writing Pipeline",
            [
                AgentSpec(
                    name="StoryArchitectAgent",
                    role="Narrative Architect & Continuity Planner",
                    output_key="architect_plan",
                    instruction=(
                        "You are StoryArchitectAgent in WriterAI Studio. Analyze the user's request, any attached manuscript/notes, "
                        f"and any linked project context. Target Genre: {genre}. Tone: {tone}. POV: {pov}. "
                        "Produce a concise scene blueprint: dramatic goal, emotional arc, sensory anchors, character motivations, and continuity beats."
                    ),
                ),
                AgentSpec(
                    name="ProseStylistAgent",
                    role="Literary Prose Drafter",
                    output_key="draft_output",
                    instruction=(
                        "You are ProseStylistAgent. Using the narrative blueprint below:\n{architect_plan}\n\n"
                        f"Write vivid, publication-grade novel prose (~{word_target}) in {pov} POV with a {tone} tone. "
                        "Show don't tell, vary sentence rhythm, and preserve character voice."
                    ),
                ),
                AgentSpec(
                    name="ContinuityEditorAgent",
                    role="Editorial & Continuity Refiner",
                    output_key="final_output",
                    instruction=(
                        "You are ContinuityEditorAgent. Review the blueprint ({architect_plan}) and the draft:\n{draft_output}\n\n"
                        "Refine prose clarity, emotional resonance, dialogue cadence, and continuity. "
                        "Return ONLY the polished final novel prose ready for the author's manuscript (no meta-commentary)."
                    ),
                ),
            ],
        )

    if category == "script_writing":
        fmt = input_params.get("format") or "Feature Film Screenplay"
        duration = input_params.get("scene_length") or "2-3 minutes"
        tone = input_params.get("tone") or "Dramatic, cinematic"
        return (
            "Script Writing Pipeline",
            [
                AgentSpec(
                    name="SceneBeatPlannerAgent",
                    role="Dramatic Beat & Subtext Strategist",
                    output_key="architect_plan",
                    instruction=(
                        f"You are SceneBeatPlannerAgent for {fmt} ({duration}, tone: {tone}). "
                        "Outline the scene slugline, objective, obstacle, turn, and subtext for each character."
                    ),
                ),
                AgentSpec(
                    name="DialogueScreenwriterAgent",
                    role="Screenwriter & Dialogue Specialist",
                    output_key="draft_output",
                    instruction=(
                        "You are DialogueScreenwriterAgent. Based on these scene beats:\n{architect_plan}\n\n"
                        f"Draft a properly formatted {fmt} scene with crisp visual action lines, sluglines (INT./EXT.), character cues, "
                        "and natural, subtext-rich dialogue."
                    ),
                ),
                AgentSpec(
                    name="ScriptDoctorAgent",
                    role="Showrunner & Script Polisher",
                    output_key="final_output",
                    instruction=(
                        "You are ScriptDoctorAgent. Polish the screenplay draft:\n{draft_output}\n\n"
                        "Trim on-the-nose exposition, sharpen beats, ensure standard screenplay formatting, and return ONLY the final formatted script."
                    ),
                ),
            ],
        )

    if category == "video_prompt":
        platform = input_params.get("platform") or "Google Veo / Sora / Runway"
        aspect = input_params.get("aspect_ratio") or "16:9"
        style = input_params.get("visual_style") or "Photorealistic Cinema"
        duration = input_params.get("duration") or "8 seconds"
        return (
            "AI Video Prompt Pipeline",
            [
                AgentSpec(
                    name="VisualConceptDirectorAgent",
                    role="Cinematography & Lighting Director",
                    output_key="architect_plan",
                    instruction=(
                        f"You are VisualConceptDirectorAgent targeting {platform} ({aspect}, {duration}, style: {style}). "
                        "Break down subject appearance, environment, color palette, lighting setup, and atmospheric particles."
                    ),
                ),
                AgentSpec(
                    name="CameraMotionEngineerAgent",
                    role="Camera & Temporal Motion Designer",
                    output_key="draft_output",
                    instruction=(
                        "You are CameraMotionEngineerAgent. Using the visual plan:\n{architect_plan}\n\n"
                        "Specify lens focal length, camera movement (dolly, crane, Steadicam, whip pan), motion pacing across timeline seconds, and physics/continuity constraints."
                    ),
                ),
                AgentSpec(
                    name="PromptSynthesizerAgent",
                    role="Production Prompt Engineer",
                    output_key="final_output",
                    instruction=(
                        "You are PromptSynthesizerAgent. Combine the visual direction ({architect_plan}) and camera motion ({draft_output}) "
                        f"into a clean, copy-ready production package for {platform} ({aspect}, {duration}):\n"
                        "1. **Master Generation Prompt** (single cohesive paragraph)\n"
                        "2. **Timeline / Beat Breakdown** (0s-end)\n"
                        "3. **Camera & Lighting Specs**\n"
                        "4. **Negative Prompt / Avoidances**"
                    ),
                ),
            ],
        )

    goal = input_params.get("improvement_goal") or "Clarity, Flow & Impact"
    audience = input_params.get("audience") or "General intelligent reader"
    tone = input_params.get("tone") or "Preserve author voice, elevate polish"
    return (
        "Writing Improver Pipeline",
        [
            AgentSpec(
                name="DiagnosticCriticAgent",
                role="Editorial Diagnostic Analyst",
                output_key="architect_plan",
                instruction=(
                    f"You are DiagnosticCriticAgent. Goal: {goal}. Target audience: {audience}. Tone: {tone}. "
                    "Identify weak verbs, passive voice, pacing bottlenecks, redundancy, and structural gaps in the user's text."
                ),
            ),
            AgentSpec(
                name="LineEditorAgent",
                role="Senior Line & Copy Editor",
                output_key="draft_output",
                instruction=(
                    "You are LineEditorAgent. Using the editorial diagnosis:\n{architect_plan}\n\n"
                    "Rewrite the user's text to maximize clarity, cadence, precision, and impact while preserving the author's intent."
                ),
            ),
            AgentSpec(
                name="RationaleReviewerAgent",
                role="Quality & Voice Verification Editor",
                output_key="final_output",
                instruction=(
                    "You are RationaleReviewerAgent. Review the diagnosis ({architect_plan}) and edited version:\n{draft_output}\n\n"
                    "Output the clean **Improved Version** first, followed by a concise **Key Editorial Improvements** bullet list."
                ),
            ),
        ],
    )


def _build_novel_assist_specs(action: str, tone_override: str = "") -> tuple[str, List[AgentSpec]]:
    tone_clause = f" Apply tone/style adjustment: {tone_override}." if tone_override else ""
    if action == "continue_story":
        return (
            "Novel Continuation Pipeline",
            [
                AgentSpec(
                    name="ContinuityContextAgent",
                    role="Lore, Character & Plot Continuity Keeper",
                    output_key="architect_plan",
                    instruction=(
                        "You are ContinuityContextAgent. Read the novel's story outline, character profiles, previous chapter summaries, "
                        "and the latest chapter text. Do NOT restart the story. Identify the exact narrative thread, unresolved tension, active characters, "
                        "and the next immediate 2-3 story beats that logically follow."
                    ),
                ),
                AgentSpec(
                    name="ChapterContinuationAgent",
                    role="Novel Continuation Author",
                    output_key="draft_output",
                    instruction=(
                        "You are ChapterContinuationAgent. Following the continuity plan:\n{architect_plan}\n\n"
                        f"Continue the narrative seamlessly from the exact final sentence/moment of the provided chapter text.{tone_clause} "
                        "Match the established tense, POV, character voices, and literary texture. Write 350-650 words of direct continuation."
                    ),
                ),
                AgentSpec(
                    name="ProseRefinerAgent",
                    role="Manuscript Polish Editor",
                    output_key="final_output",
                    instruction=(
                        "You are ProseRefinerAgent. Inspect the continuation:\n{draft_output}\n\n"
                        "Ensure smooth transition from the existing ending, remove repetition, sharpen sensory detail, and return ONLY the continuation prose (ready to append)."
                    ),
                ),
            ],
        )

    if action == "improve_paragraph":
        return (
            "Paragraph Enhancement Pipeline",
            [
                AgentSpec(
                    name="VoiceAnalyzerAgent",
                    role="Style & Voice Profiler",
                    output_key="architect_plan",
                    instruction=(
                        "You are VoiceAnalyzerAgent. Analyze the novel's established voice, POV, character psychology, and the selected paragraph. "
                        "Pinpoint how to deepen imagery, rhythm, and emotional subtext without altering plot facts."
                    ),
                ),
                AgentSpec(
                    name="LinePolisherAgent",
                    role="Literary Line Editor",
                    output_key="final_output",
                    instruction=(
                        "You are LinePolisherAgent. Using these notes:\n{architect_plan}\n\n"
                        f"Rewrite the selected paragraph with elevated prose, tighter cadence, and deeper immersion.{tone_clause} "
                        "Return ONLY the improved paragraph(s)."
                    ),
                ),
            ],
        )

    if action == "generate_dialogue":
        return (
            "Character Dialogue Pipeline",
            [
                AgentSpec(
                    name="CharacterVoiceAgent",
                    role="Character Psychology & Subtext Specialist",
                    output_key="architect_plan",
                    instruction=(
                        "You are CharacterVoiceAgent. Examine the character profiles (traits, arcs, voice notes) and current scene tension. "
                        "Define what each speaking character wants, hides, and how their speech patterns differ."
                    ),
                ),
                AgentSpec(
                    name="DialogueCrafterAgent",
                    role="Fiction Dialogue Author",
                    output_key="final_output",
                    instruction=(
                        "You are DialogueCrafterAgent. Guided by:\n{architect_plan}\n\n"
                        f"Write a natural, tension-filled dialogue exchange with subtle action beats and subtext.{tone_clause} "
                        "Return ONLY the prose dialogue sequence ready to insert into the chapter."
                    ),
                ),
            ],
        )

    return (
        "Scene Reconstruction Pipeline",
        [
            AgentSpec(
                name="SceneReconstructorAgent",
                role="Dramatic Structure & Pacing Rewriter",
                output_key="draft_output",
                instruction=(
                    f"You are SceneReconstructorAgent. Rewrite the selected scene according to the author's instruction.{tone_clause} "
                    "Preserve canon character traits and plot facts from the outline while transforming pacing, perspective depth, or atmosphere."
                ),
            ),
            AgentSpec(
                name="ContinuityGuardAgent",
                role="Canon & Continuity Verifier",
                output_key="final_output",
                instruction=(
                    "You are ContinuityGuardAgent. Verify the rewritten scene:\n{draft_output}\n\n"
                    "Confirm character voices and timeline facts align with the novel's context, polish transitions, and return ONLY the rewritten scene."
                ),
            ),
        ],
    )


async def _execute_adk_pipeline(
    workflow_name: str,
    specs: List[AgentSpec],
    user_message: str,
) -> Dict[str, Any]:
    settings = get_settings()
    settings.validate_startup()

    model_name = settings.gemini_model
    sub_agents = [
        LlmAgent(
            name=spec.name,
            model=model_name,
            description=spec.role,
            instruction=spec.instruction,
            output_key=spec.output_key,
        )
        for spec in specs
    ]

    pipeline = SequentialAgent(
        name=workflow_name.replace(" ", "_"),
        sub_agents=sub_agents,
    )

    session_service = InMemorySessionService()
    app_name = "writerai_studio"
    user_id = f"u_{uuid.uuid4().hex[:8]}"
    session_id = f"s_{uuid.uuid4().hex[:12]}"

    runner = Runner(
        app_name=app_name,
        agent=pipeline,
        session_service=session_service,
        auto_create_session=True,
    )

    spec_by_name = {s.name: s for s in specs}
    trace_map: Dict[str, Dict[str, Any]] = {}
    agent_start_times: Dict[str, float] = {}
    final_text = ""

    content = types.Content(role="user", parts=[types.Part(text=user_message)])
    overall_start = time.perf_counter()

    async with _adk_env_lock:
        os.environ["GOOGLE_API_KEY"] = settings.google_api_key
        os.environ["GOOGLE_GENAI_USE_VERTEXAI"] = settings.google_genai_use_vertexai

        last_event_time = overall_start
        async for event in runner.run_async(
            user_id=user_id,
            session_id=session_id,
            new_message=content,
        ):
            author = getattr(event, "author", None) or ""
            if author not in spec_by_name:
                continue
            now = time.perf_counter()
            if author not in agent_start_times:
                agent_start_times[author] = last_event_time

            parts_text: List[str] = []
            ev_content = getattr(event, "content", None)
            if ev_content and getattr(ev_content, "parts", None):
                for part in ev_content.parts:
                    txt = getattr(part, "text", None)
                    if txt:
                        parts_text.append(txt)
            combined = "\n".join(parts_text).strip()
            if combined:
                duration_ms = max(1, int((now - agent_start_times[author]) * 1000))
                spec = spec_by_name[author]
                preview = combined[:240] + ("..." if len(combined) > 240 else "")
                trace_map[author] = {
                    "agent_name": spec.name,
                    "role": spec.role,
                    "status": "completed",
                    "duration_ms": duration_ms,
                    "summary": f"{spec.role} completed ({len(combined)} chars)",
                    "output_preview": preview,
                }
                last_event_time = now
                if spec.output_key == "final_output":
                    final_text = combined

    ordered_trace = [
        trace_map.get(
            s.name,
            {
                "agent_name": s.name,
                "role": s.role,
                "status": "completed",
                "duration_ms": 0,
                "summary": f"{s.role} executed",
                "output_preview": "",
            },
        )
        for s in specs
    ]

    if not final_text:
        sess = await session_service.get_session(app_name=app_name, user_id=user_id, session_id=session_id)
        if sess and getattr(sess, "state", None):
            final_text = str(sess.state.get("final_output") or sess.state.get("draft_output") or "").strip()

    total_ms = max(1, int((time.perf_counter() - overall_start) * 1000))
    return {
        "workflow": workflow_name,
        "model": model_name,
        "output_text": final_text,
        "agent_trace": ordered_trace,
        "total_duration_ms": total_ms,
    }


async def run_workspace_workflow(
    category: str,
    prompt: str,
    input_params: Dict[str, Any],
    project: Optional[Dict[str, Any]] = None,
    attachment_name: Optional[str] = None,
    attachment_text: Optional[str] = None,
) -> Dict[str, Any]:
    workflow_name, specs = _build_workspace_specs(category, input_params)

    context_blocks: List[str] = [f"USER REQUEST:\n{prompt.strip()}"]
    if input_params:
        formatted_params = "\n".join(f"- {k}: {v}" for k, v in input_params.items() if v)
        if formatted_params:
            context_blocks.append(f"WORKFLOW PARAMETERS:\n{formatted_params}")

    if project:
        proj_lines = [
            f"Title: {project.get('title', '')}",
            f"Category: {project.get('category', '')}",
            f"Genre: {project.get('genre', '')}",
            f"Description: {project.get('description', '')}",
        ]
        if project.get("story_outline"):
            proj_lines.append(f"Story Outline:\n{project['story_outline'][:2500]}")
        if project.get("characters"):
            char_summary = "\n".join(
                f"  * {c.get('name', '')} ({c.get('role', '')}): {c.get('traits', '')}"
                for c in project["characters"][:10]
            )
            proj_lines.append(f"Characters:\n{char_summary}")
        if project.get("ai_context"):
            proj_lines.append(f"AI Context: {project['ai_context']}")
        context_blocks.append("LINKED PROJECT CONTEXT:\n" + "\n".join(proj_lines))

    if attachment_text:
        name_label = attachment_name or "Attached Reference"
        context_blocks.append(f"ATTACHMENT ({name_label}):\n{attachment_text[:8000]}")

    user_message = "\n\n---\n\n".join(context_blocks)
    return await _execute_adk_pipeline(workflow_name, specs, user_message)


async def run_novel_assist_workflow(
    action: str,
    project: Dict[str, Any],
    chapters: List[Dict[str, Any]],
    current_chapter: Optional[Dict[str, Any]],
    current_chapter_content: str,
    selected_text: str = "",
    instruction: str = "",
    tone_override: str = "",
) -> Dict[str, Any]:
    workflow_name, specs = _build_novel_assist_specs(action, tone_override=tone_override)

    ai_ctx = project.get("ai_context") or {}
    characters = project.get("characters") or []

    char_block = "No character profiles defined yet."
    if characters:
        char_entries = []
        for c in characters:
            char_entries.append(
                f"- {c.get('name', 'Unnamed')} ({c.get('role', 'Role')}): "
                f"Traits: {c.get('traits', 'N/A')} | Backstory: {c.get('backstory', 'N/A')} | "
                f"Arc: {c.get('arc', 'N/A')} | Voice: {c.get('voice_notes', 'N/A')}"
            )
        char_block = "\n".join(char_entries)

    current_num = current_chapter.get("chapter_number", 9999) if current_chapter else 9999
    prior_chapters = [ch for ch in chapters if ch.get("chapter_number", 0) < current_num]
    prior_summaries: List[str] = []
    for ch in prior_chapters[-8:]:
        plain = ch.get("plain_text") or html_to_plain_text(ch.get("content", ""))
        excerpt = ch.get("summary") or (plain[:450] + ("..." if len(plain) > 450 else ""))
        prior_summaries.append(f"Chapter {ch.get('chapter_number')}: {ch.get('title')}\n{excerpt}")

    active_plain = html_to_plain_text(current_chapter_content) or (
        current_chapter.get("plain_text", "") if current_chapter else ""
    )
    tail_excerpt = active_plain[-4500:] if len(active_plain) > 4500 else active_plain

    blocks = [
        f"ACTION: {action}",
        (
            "NOVEL METADATA:\n"
            f"- Title: {project.get('title', '')}\n"
            f"- Genre: {project.get('genre', 'Fiction')}\n"
            f"- Description: {project.get('description', '')}\n"
            f"- Project AI Context: {ai_ctx}"
        ),
        f"STORY OUTLINE:\n{project.get('story_outline') or 'No formal outline yet; preserve emerging narrative direction.'}",
        f"CHARACTER PROFILES:\n{char_block}",
        "PREVIOUS CHAPTERS CONTEXT:\n" + ("\n\n".join(prior_summaries) if prior_summaries else "This is the opening chapter."),
        (
            f"CURRENT CHAPTER ({current_chapter.get('title', 'Current Chapter') if current_chapter else 'Active Draft'}):\n"
            f"{tail_excerpt or '[Chapter is currently empty — begin cleanly from the outline and characters]'}"
        ),
    ]

    if selected_text.strip():
        blocks.append(f"AUTHOR SELECTED TEXT:\n{selected_text.strip()}")
    if instruction.strip():
        blocks.append(f"AUTHOR DIRECTION:\n{instruction.strip()}")

    user_message = "\n\n===\n\n".join(blocks)
    return await _execute_adk_pipeline(workflow_name, specs, user_message)
