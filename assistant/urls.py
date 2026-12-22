from django.urls import path

from . import views

app_name = "assistant"

urlpatterns = [
    path("", views.dashboard_view, name="dashboard"),
    # AI Chat Assistant
    path("chat/", views.chat_view, name="chat"),
    path("api/conversations/", views.conversations_api, name="api_conversations"),
    path("api/conversations/new/", views.create_conversation_api, name="api_conversation_new"),
    path(
        "api/conversations/<int:conversation_id>/",
        views.conversation_detail_api,
        name="api_conversation_detail",
    ),
    path("api/chat/send/", views.chat_send_api, name="api_chat_send"),
    # Voice Assistant
    path("voice/", views.voice_view, name="voice"),
    path("api/voice/transcribe/", views.voice_transcribe_api, name="api_voice_transcribe"),
    path("api/voice/speak/", views.voice_speak_api, name="api_voice_speak"),
    # Weather
    path("weather/", views.weather_view, name="weather"),
    path("api/weather/", views.weather_api, name="api_weather"),
    # Wikipedia
    path("wikipedia/", views.wikipedia_view, name="wikipedia"),
    path("api/wikipedia/", views.wikipedia_api, name="api_wikipedia"),
    # PDF Summarizer
    path("pdf-summarizer/", views.pdf_summarizer_view, name="pdf"),
    path("api/pdf/summarize/", views.pdf_summarize_api, name="api_pdf_summarize"),
    path("api/pdf/<int:record_id>/", views.pdf_delete_api, name="api_pdf_delete"),
]
