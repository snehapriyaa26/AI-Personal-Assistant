from django.urls import path
from . import views

urlpatterns = [

    path("", views.home, name="home"),

    path("chat/", views.chat, name="chat"),
    path("chat-api/", views.chat_api, name="chat_api"),

    path("voice/", views.voice_page, name="voice"),

    path("pdf/", views.pdf_page, name="pdf"),
    path("pdf-summary/", views.pdf_summary, name="pdf_summary"),

    path("weather/", views.weather_page, name="weather"),
    path("weather-api/", views.weather_api, name="weather_api"),

    path("notes/", views.notes_page, name="notes"),
    path("notes-api/", views.notes_api, name="notes_api"),
    path("notes-api/<int:note_id>/", views.notes_api, name="note_detail"),

    path("settings/", views.settings_page, name="settings"),
    path("settings-api/", views.settings_api, name="settings_api"),

    path("history/", views.history_page, name="history"),
    path("history-api/", views.history_api, name="history_api"),

]