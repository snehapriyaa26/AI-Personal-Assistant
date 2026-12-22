import json

from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse

from .models import Note


class NotesTests(TestCase):
    def setUp(self):
        self.user_a = User.objects.create_user(username="usera", password="Str0ng!Pass99")
        self.user_b = User.objects.create_user(username="userb", password="Str0ng!Pass99")
        self.client.force_login(self.user_a)

    def test_notes_crud_and_search(self):
        # Create
        create_resp = self.client.post(
            reverse("notes:api_list"),
            data=json.dumps({
                "title": "Django Notes",
                "content": "Learn models, views, and templates.",
                "category": "study",
                "is_pinned": True,
            }),
            content_type="application/json",
        )
        self.assertEqual(create_resp.status_code, 201)
        note_id = create_resp.json()["note"]["id"]

        # Read & Search
        list_resp = self.client.get(reverse("notes:api_list") + "?search=Django&category=study")
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(len(list_resp.json()["notes"]), 1)

        miss_resp = self.client.get(reverse("notes:api_list") + "?search=Nonexistent")
        self.assertEqual(len(miss_resp.json()["notes"]), 0)

        # Update
        upd_resp = self.client.put(
            reverse("notes:api_detail", args=[note_id]),
            data=json.dumps({
                "title": "Django Updated",
                "content": "Mastered MTV pattern.",
                "category": "work",
                "is_pinned": False,
            }),
            content_type="application/json",
        )
        self.assertEqual(upd_resp.status_code, 200)
        self.assertEqual(upd_resp.json()["note"]["title"], "Django Updated")

        # Delete
        del_resp = self.client.delete(reverse("notes:api_detail", args=[note_id]))
        self.assertEqual(del_resp.status_code, 200)
        self.assertFalse(Note.objects.filter(id=note_id).exists())

    def test_user_cannot_access_other_users_note(self):
        other_note = Note.objects.create(
            user=self.user_b,
            title="Private B Note",
            content="Secret",
        )
        self.assertEqual(self.client.get(reverse("notes:api_detail", args=[other_note.id])).status_code, 404)
        self.assertEqual(
            self.client.put(
                reverse("notes:api_detail", args=[other_note.id]),
                data=json.dumps({"title": "Hack", "content": "Hack"}),
                content_type="application/json",
            ).status_code,
            404,
        )
        self.assertEqual(self.client.delete(reverse("notes:api_detail", args=[other_note.id])).status_code, 404)
        self.assertTrue(Note.objects.filter(id=other_note.id).exists())
