import json

from django.contrib.auth.decorators import login_required
from django.db.models import Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, render
from django.views.decorators.http import require_http_methods

from .forms import NoteForm
from .models import Note


@login_required
def notes_page(request):
    notes = Note.objects.filter(user=request.user)
    return render(
        request,
        "notes.html",
        {
            "notes": notes,
            "categories": Note.CATEGORY_CHOICES,
            "active_page": "notes",
        },
    )


@login_required
@require_http_methods(["GET", "POST"])
def notes_api(request):
    if request.method == "GET":
        search = request.GET.get("search", "").strip()
        category = request.GET.get("category", "").strip()

        qs = Note.objects.filter(user=request.user)
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(content__icontains=search))
        if category and category != "all":
            qs = qs.filter(category=category)

        return JsonResponse(
            {
                "notes": [note.to_dict() for note in qs],
                "total": Note.objects.filter(user=request.user).count(),
            }
        )

    # POST: create note
    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "Invalid JSON payload."}, status=400)

    form = NoteForm(
        {
            "title": payload.get("title", ""),
            "content": payload.get("content", ""),
            "category": payload.get("category") or "general",
            "is_pinned": bool(payload.get("is_pinned", False)),
        }
    )
    if not form.is_valid():
        return JsonResponse({"error": form.errors.as_text()}, status=400)

    note = form.save(commit=False)
    note.user = request.user
    note.save()

    return JsonResponse(
        {
            "note": note.to_dict(),
            "total": Note.objects.filter(user=request.user).count(),
        },
        status=201,
    )


@login_required
@require_http_methods(["GET", "PUT", "PATCH", "DELETE"])
def note_detail_api(request, note_id):
    note = get_object_or_404(Note, id=note_id, user=request.user)

    if request.method == "GET":
        return JsonResponse({"note": note.to_dict()})

    if request.method == "DELETE":
        note.delete()
        return JsonResponse(
            {
                "success": True,
                "total": Note.objects.filter(user=request.user).count(),
            }
        )

    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "Invalid JSON payload."}, status=400)

    form = NoteForm(
        {
            "title": payload.get("title", note.title),
            "content": payload.get("content", note.content),
            "category": payload.get("category", note.category),
            "is_pinned": payload.get("is_pinned", note.is_pinned),
        },
        instance=note,
    )
    if not form.is_valid():
        return JsonResponse({"error": form.errors.as_text()}, status=400)

    updated = form.save()
    return JsonResponse({"note": updated.to_dict()})
