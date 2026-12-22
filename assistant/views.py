import json
import os
import re

from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, render
from django.utils import timezone
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from notes.models import Note

from .models import ChatMessage, Conversation, PDFSummaryRecord
from .services import (
    ServiceError,
    extract_pdf_text,
    fetch_weather,
    generate_ai_reply,
    search_wikipedia,
    summarize_pdf_text,
    synthesize_speech_wav,
    transcribe_audio_file,
)


def _strip_markdown_for_speech(text: str) -> str:
    """Clean Markdown symbols so spoken responses sound natural."""
    cleaned = re.sub(r"```[\s\S]*?```", " Code snippet omitted. ", text)
    cleaned = re.sub(r"`([^`]+)`", r"\1", cleaned)
    cleaned = re.sub(r"[#*_\->~]+", " ", cleaned)
    cleaned = re.sub(r"\[([^\]]+)\]\([^\)]+\)", r"\1", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned.strip()


def _make_conversation_title(first_message: str) -> str:
    title = " ".join(first_message.strip().split())
    if len(title) > 52:
        return title[:49].rstrip() + "..."
    return title or "New Conversation"


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------

@login_required
def dashboard_view(request):
    user = request.user
    recent_conversations = Conversation.objects.filter(user=user).order_by("-updated_at")[:5]
    total_notes = Note.objects.filter(user=user).count()
    total_conversations = Conversation.objects.filter(user=user).count()
    total_pdfs = PDFSummaryRecord.objects.filter(user=user).count()
    recent_notes = Note.objects.filter(user=user).order_by("-updated_at")[:3]
    preferred_city = getattr(user.profile, "preferred_city", "London") or "London"

    return render(
        request,
        "dashboard.html",
        {
            "active_page": "dashboard",
            "recent_conversations": recent_conversations,
            "recent_notes": recent_notes,
            "total_notes": total_notes,
            "total_conversations": total_conversations,
            "total_pdfs": total_pdfs,
            "preferred_city": preferred_city,
            "server_now": timezone.localtime(),
            "groq_configured": bool(
                settings.GROQ_API_KEY and not settings.GROQ_API_KEY.startswith("your_")
            ),
            "weather_configured": bool(
                settings.OPENWEATHER_API_KEY
                and not settings.OPENWEATHER_API_KEY.startswith("your_")
            ),
        },
    )


# ---------------------------------------------------------------------------
# AI Chat Assistant
# ---------------------------------------------------------------------------

@login_required
def chat_view(request):
    conversations = Conversation.objects.filter(user=request.user, is_voice=False)
    active_id = request.GET.get("c")
    active_conversation = None
    active_messages = []

    if active_id:
        active_conversation = Conversation.objects.filter(
            id=active_id, user=request.user
        ).first()
    if active_conversation is None:
        active_conversation = conversations.first()
    if active_conversation:
        active_messages = active_conversation.messages.all()

    return render(
        request,
        "chat.html",
        {
            "active_page": "chat",
            "conversations": conversations,
            "active_conversation": active_conversation,
            "active_messages": active_messages,
            "groq_configured": bool(
                settings.GROQ_API_KEY and not settings.GROQ_API_KEY.startswith("your_")
            ),
        },
    )


@login_required
@require_GET
def conversations_api(request):
    conversations = Conversation.objects.filter(user=request.user, is_voice=False)
    return JsonResponse({"conversations": [c.to_dict() for c in conversations]})


@login_required
@require_http_methods(["GET", "DELETE"])
def conversation_detail_api(request, conversation_id):
    conversation = get_object_or_404(Conversation, id=conversation_id, user=request.user)

    if request.method == "DELETE":
        conversation.delete()
        return JsonResponse({"success": True})

    messages = [m.to_dict() for m in conversation.messages.all()]
    return JsonResponse(
        {
            "conversation": conversation.to_dict(),
            "messages": messages,
        }
    )


@login_required
@require_POST
def create_conversation_api(request):
    conversation = Conversation.objects.create(
        user=request.user,
        title="New Conversation",
        is_voice=False,
    )
    return JsonResponse({"conversation": conversation.to_dict()}, status=201)


@login_required
@require_POST
def chat_send_api(request):
    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "Invalid JSON request."}, status=400)

    user_text = (payload.get("message") or "").strip()
    conversation_id = payload.get("conversation_id")
    is_voice = bool(payload.get("is_voice", False))

    if not user_text:
        return JsonResponse({"error": "Please enter a message."}, status=400)
    if len(user_text) > 8000:
        return JsonResponse({"error": "Message is too long (max 8000 characters)."}, status=400)

    if conversation_id:
        conversation = get_object_or_404(
            Conversation, id=conversation_id, user=request.user
        )
    else:
        conversation = Conversation.objects.create(
            user=request.user,
            title=_make_conversation_title(user_text),
            is_voice=is_voice,
        )

    # Save user message first
    user_msg = ChatMessage.objects.create(
        conversation=conversation,
        role="user",
        content=user_text,
    )

    if conversation.title == "New Conversation":
        conversation.title = _make_conversation_title(user_text)
        conversation.save(update_fields=["title", "updated_at"])

    # Send last 16 messages for multi-turn context
    history_qs = conversation.messages.order_by("-created_at", "-id")[:16]
    history = [
        {"role": msg.role, "content": msg.content}
        for msg in reversed(list(history_qs))
    ]

    try:
        reply_text = generate_ai_reply(history)
    except ServiceError as exc:
        return JsonResponse(
            {
                "error": exc.message,
                "conversation": conversation.to_dict(),
                "user_message": user_msg.to_dict(),
            },
            status=exc.status_code,
        )

    assistant_msg = ChatMessage.objects.create(
        conversation=conversation,
        role="assistant",
        content=reply_text,
    )
    conversation.save(update_fields=["updated_at"])

    return JsonResponse(
        {
            "conversation": conversation.to_dict(),
            "user_message": user_msg.to_dict(),
            "assistant_message": assistant_msg.to_dict(),
            "speech_text": _strip_markdown_for_speech(reply_text),
        }
    )


# ---------------------------------------------------------------------------
# Voice Assistant
# ---------------------------------------------------------------------------

@login_required
def voice_view(request):
    recent_voice = Conversation.objects.filter(user=request.user, is_voice=True).first()
    voice_messages = recent_voice.messages.order_by("-created_at")[:12] if recent_voice else []
    return render(
        request,
        "voice.html",
        {
            "active_page": "voice",
            "voice_conversation": recent_voice,
            "voice_messages": list(reversed(list(voice_messages))),
            "groq_configured": bool(
                settings.GROQ_API_KEY and not settings.GROQ_API_KEY.startswith("your_")
            ),
        },
    )


@login_required
@require_POST
def voice_transcribe_api(request):
    audio_file = request.FILES.get("audio")
    if not audio_file:
        return JsonResponse({"error": "No audio recording received."}, status=400)
    if audio_file.size > 10 * 1024 * 1024:
        return JsonResponse({"error": "Audio file is too large (max 10 MB)."}, status=400)

    try:
        transcript = transcribe_audio_file(audio_file)
    except ServiceError as exc:
        return JsonResponse({"error": exc.message}, status=exc.status_code)

    return JsonResponse({"text": transcript})


@login_required
@require_POST
def voice_speak_api(request):
    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "Invalid JSON request."}, status=400)

    text = _strip_markdown_for_speech(payload.get("text") or "")
    if not text:
        return JsonResponse({"error": "Please provide text to speak."}, status=400)

    try:
        wav_bytes = synthesize_speech_wav(text)
    except ServiceError as exc:
        return JsonResponse({"error": exc.message}, status=exc.status_code)

    response = HttpResponse(wav_bytes, content_type="audio/wav")
    response["Content-Disposition"] = 'inline; filename="response.wav"'
    return response


# ---------------------------------------------------------------------------
# Weather Assistant
# ---------------------------------------------------------------------------

@login_required
def weather_view(request):
    preferred_city = getattr(request.user.profile, "preferred_city", "London") or "London"
    return render(
        request,
        "weather.html",
        {
            "active_page": "weather",
            "preferred_city": preferred_city,
            "weather_configured": bool(
                settings.OPENWEATHER_API_KEY
                and not settings.OPENWEATHER_API_KEY.startswith("your_")
            ),
        },
    )


@login_required
@require_POST
def weather_api(request):
    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "Invalid JSON request."}, status=400)

    city = (payload.get("city") or "").strip()
    save_default = bool(payload.get("save_default", False))

    try:
        weather = fetch_weather(city)
    except ServiceError as exc:
        return JsonResponse({"error": exc.message}, status=exc.status_code)

    if save_default:
        profile = request.user.profile
        profile.preferred_city = weather["city"]
        profile.save(update_fields=["preferred_city", "updated_at"])

    return JsonResponse({"weather": weather})


# ---------------------------------------------------------------------------
# Wikipedia Search
# ---------------------------------------------------------------------------

@login_required
def wikipedia_view(request):
    return render(
        request,
        "wikipedia.html",
        {
            "active_page": "wikipedia",
        },
    )


@login_required
@require_POST
def wikipedia_api(request):
    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "Invalid JSON request."}, status=400)

    query = (payload.get("query") or "").strip()
    try:
        result = search_wikipedia(query)
    except ServiceError as exc:
        return JsonResponse({"error": exc.message}, status=exc.status_code)

    return JsonResponse({"result": result})


# ---------------------------------------------------------------------------
# PDF Summarizer
# ---------------------------------------------------------------------------

@login_required
def pdf_summarizer_view(request):
    history = PDFSummaryRecord.objects.filter(user=request.user)[:8]
    return render(
        request,
        "pdf_summarizer.html",
        {
            "active_page": "pdf",
            "history": history,
            "groq_configured": bool(
                settings.GROQ_API_KEY and not settings.GROQ_API_KEY.startswith("your_")
            ),
        },
    )


@login_required
@require_POST
def pdf_summarize_api(request):
    uploaded = request.FILES.get("pdf")
    if not uploaded:
        return JsonResponse({"error": "Please select a PDF file to summarize."}, status=400)

    filename = os.path.basename(uploaded.name or "document.pdf")
    if not filename.lower().endswith(".pdf"):
        return JsonResponse({"error": "Only PDF files (.pdf) are supported."}, status=400)

    if uploaded.size == 0:
        return JsonResponse({"error": "The uploaded PDF file is empty."}, status=400)

    if uploaded.size > settings.MAX_PDF_UPLOAD_SIZE:
        max_mb = settings.MAX_PDF_UPLOAD_SIZE // (1024 * 1024)
        return JsonResponse(
            {"error": f"PDF file exceeds the {max_mb} MB size limit."},
            status=400,
        )

    pdf_bytes = uploaded.read()
    # Verify PDF magic header
    if not pdf_bytes.lstrip()[:5].startswith(b"%PDF-"):
        return JsonResponse(
            {"error": "The uploaded file does not appear to be a valid PDF document."},
            status=400,
        )

    try:
        extracted_text, page_count = extract_pdf_text(pdf_bytes, is_bytes=True)
        summary = summarize_pdf_text(extracted_text, filename=filename)
    except ServiceError as exc:
        return JsonResponse({"error": exc.message}, status=exc.status_code)

    uploaded.seek(0)
    record = PDFSummaryRecord.objects.create(
        user=request.user,
        filename=filename,
        file=uploaded,
        page_count=page_count,
        char_count=len(extracted_text),
        summary=summary,
    )

    return JsonResponse({"record": record.to_dict()}, status=201)


@login_required
@require_http_methods(["DELETE"])
def pdf_delete_api(request, record_id):
    record = get_object_or_404(PDFSummaryRecord, id=record_id, user=request.user)
    if record.file:
        record.file.delete(save=False)
    record.delete()
    return JsonResponse({"success": True})
