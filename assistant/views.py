import os
import json
import requests

from django.shortcuts import render
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from .models import Note, UserProfile, ChatHistory

from dotenv import load_dotenv
from groq import Groq
from PyPDF2 import PdfReader

load_dotenv()

client = Groq(
    api_key=os.getenv("GROQ_API_KEY")
)

def home(request):
    return render(request, "assistant/home.html")

def chat(request):
    return render(request, "assistant/chat.html")

def pdf_page(request):
    return render(request, "assistant/pdf.html")

def weather_page(request):
    return render(request, "assistant/weather.html")

def notes_page(request):
    return render(request, "assistant/notes.html")

def settings_page(request):
    return render(request, "assistant/settings.html")

def voice_page(request):
    return render(request, "assistant/voice.html")

def history_page(request):
    return render(request, "assistant/history.html")


def history_api(request):

    chats = ChatHistory.objects.all().order_by("-created_at")

    data = []

    for chat in chats:
        data.append({
            "id": chat.id,
            "message": chat.user_message,
            "reply": chat.ai_reply,
            "date": chat.created_at.strftime("%d %b %Y %I:%M %p")
        })

    return JsonResponse(data, safe=False)


@csrf_exempt
def chat_api(request):

    if request.method == "POST":

        try:

            data = json.loads(request.body)
            message = data.get("message", "")

            completion = client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are an intelligent AI Personal Assistant. "
                            "You help users with coding, studies, writing, "
                            "general knowledge, productivity, and daily tasks. "
                            "Answer clearly, politely, and accurately."
                        ),
                    },
                    {
                        "role": "user",
                        "content": message,
                    },
                ],
                temperature=0.7,
                max_tokens=1024,
            )

            reply = completion.choices[0].message.content

            ChatHistory.objects.create(
                user_message=message,
                ai_reply=reply
            )

            return JsonResponse({
                "reply": reply
            })

        except Exception as e:

            return JsonResponse({
                "reply": f"Error: {str(e)}"
            })

    return JsonResponse({
        "reply": "Invalid request"
    })

@csrf_exempt
def pdf_summary(request):

    if request.method != "POST":
        return JsonResponse({
            "error": "Invalid request."
        })

    try:

        uploaded_pdf = request.FILES.get("pdf")

        if not uploaded_pdf:
            return JsonResponse({
                "error": "No PDF uploaded."
            })

        reader = PdfReader(uploaded_pdf)

        text = ""

        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                text += page_text + "\n"

        if not text.strip():
            return JsonResponse({
                "error": "Could not extract text from the PDF."
            })
        
        text = text[:12000]

        prompt = f"""
Summarize the following PDF.

Return:
1. A concise summary.
2. Five key points.

PDF Content:

{text}
"""

        completion = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {
                    "role": "system",
                    "content": "You are an expert document summarizer."
                },
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            temperature=0.3,
            max_tokens=800,
        )

        ai_response = completion.choices[0].message.content

        lines = [
            line.strip("-• ").strip()
            for line in ai_response.split("\n")
            if line.strip()
        ]

        key_points = []

        for line in lines:
            if len(key_points) < 5:
                key_points.append(line)

        return JsonResponse({
            "summary": ai_response,
            "key_points": key_points
        })

    except Exception as e:

        return JsonResponse({
            "error": str(e)
        })

@csrf_exempt
def weather_api(request):

    if request.method != "POST":
        return JsonResponse({
            "error": "Invalid request"
        })

    try:

        data = json.loads(request.body)

        city = data.get("city")

        api_key = os.getenv("OPENWEATHER_API_KEY")

        url = (
            f"https://api.openweathermap.org/data/2.5/weather"
            f"?q={city}&appid={api_key}&units=metric"
        )

        response = requests.get(url)
        weather = response.json()

        if response.status_code != 200:

            return JsonResponse({
                "error": weather.get("message", "City not found")
            })

        return JsonResponse({

            "city": weather["name"],

            "country": weather["sys"]["country"],

            "temperature": weather["main"]["temp"],

            "humidity": weather["main"]["humidity"],

            "condition": weather["weather"][0]["main"],

            "wind": weather["wind"]["speed"]

        })

    except Exception as e:

        return JsonResponse({
            "error": str(e)
        })

from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
from .models import Note
import json

@csrf_exempt
def notes_api(request, note_id=None):

    if request.method == "GET":

        search = request.GET.get("search", "")

        if search:
            notes = Note.objects.filter(title__icontains=search).order_by("-updated_at")
        else:
            notes = Note.objects.all().order_by("-updated_at")

        data = []

        for note in notes:
            data.append({
                "id": note.id,
                "title": note.title,
                "content": note.content
            })

        return JsonResponse(data, safe=False)

    elif request.method == "POST":

        data = json.loads(request.body)

        note = Note.objects.create(
            title=data["title"],
            content=data["content"]
        )

        return JsonResponse({
            "success": True,
            "id": note.id
        })

    elif request.method == "PUT":

        if note_id is None:
            return JsonResponse({"error": "Note ID required"}, status=400)

        data = json.loads(request.body)

        try:
            note = Note.objects.get(id=note_id)

            note.title = data["title"]
            note.content = data["content"]
            note.save()

            return JsonResponse({"success": True})

        except Note.DoesNotExist:
            return JsonResponse({"error": "Note not found"}, status=404)

    elif request.method == "DELETE":

        if note_id is None:
            return JsonResponse({"error": "Note ID required"}, status=400)

        try:
            note = Note.objects.get(id=note_id)
            note.delete()

            return JsonResponse({"success": True})

        except Note.DoesNotExist:
            return JsonResponse({"error": "Note not found"}, status=404)

    return JsonResponse({"error": "Invalid request"}, status=400)

@csrf_exempt
def settings_api(request):

    if request.method == "GET":

        profile = UserProfile.objects.first()

        if profile:

            return JsonResponse({
                "name": profile.name,
                "email": profile.email
            })

        return JsonResponse({
            "name": "",
            "email": ""
        })

    elif request.method == "POST":

        data = json.loads(request.body)

        profile = UserProfile.objects.first()

        if profile:

            profile.name = data["name"]
            profile.email = data["email"]
            profile.save()

        else:

            UserProfile.objects.create(
                name=data["name"],
                email=data["email"]
            )

        return JsonResponse({
            "success": True
        })

    return JsonResponse({
        "error": "Invalid Request"
    })