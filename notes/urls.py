from django.urls import path

from . import views

app_name = "notes"

urlpatterns = [
    path("", views.notes_page, name="index"),
    path("api/", views.notes_api, name="api_list"),
    path("api/<int:note_id>/", views.note_detail_api, name="api_detail"),
]
