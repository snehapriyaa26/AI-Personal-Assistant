import json
from unittest.mock import patch

import pymupdf
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse

from .models import Conversation, PDFSummaryRecord


def _make_sample_pdf_bytes(text: str = "Hello Django and PyMuPDF test document.") -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


class AssistantTests(TestCase):
    def setUp(self):
        self.user_a = User.objects.create_user(username="alice", password="Str0ng!Pass99")
        self.user_b = User.objects.create_user(username="bob", password="Str0ng!Pass99")
        self.client.force_login(self.user_a)

    def test_all_pages_render_200(self):
        for name in (
            "assistant:dashboard",
            "assistant:chat",
            "assistant:voice",
            "assistant:weather",
            "assistant:wikipedia",
            "assistant:pdf",
        ):
            resp = self.client.get(reverse(name))
            self.assertEqual(resp.status_code, 200, f"Failed to render {name}")

    @patch("assistant.views.generate_ai_reply", return_value="Hello! I am Nova.")
    def test_chat_multi_turn_and_privacy(self, mock_ai):
        resp1 = self.client.post(
            reverse("assistant:api_chat_send"),
            data=json.dumps({"message": "Hi Nova"}),
            content_type="application/json",
        )
        self.assertEqual(resp1.status_code, 200)
        conv_id = resp1.json()["conversation"]["id"]
        self.assertEqual(resp1.json()["assistant_message"]["content"], "Hello! I am Nova.")

        # Follow-up sends history context
        resp2 = self.client.post(
            reverse("assistant:api_chat_send"),
            data=json.dumps({"message": "What did I just say?", "conversation_id": conv_id}),
            content_type="application/json",
        )
        self.assertEqual(resp2.status_code, 200)
        history_passed = mock_ai.call_args[0][0]
        self.assertGreaterEqual(len(history_passed), 3)

        # User B cannot access or delete User A's conversation
        self.client.force_login(self.user_b)
        self.assertEqual(
            self.client.get(reverse("assistant:api_conversation_detail", args=[conv_id])).status_code,
            404,
        )
        self.assertEqual(
            self.client.delete(reverse("assistant:api_conversation_detail", args=[conv_id])).status_code,
            404,
        )
        self.assertTrue(Conversation.objects.filter(id=conv_id).exists())

    @patch("assistant.views.fetch_weather")
    def test_weather_endpoint_and_default_city(self, mock_weather):
        mock_weather.return_value = {
            "city": "Mumbai",
            "country": "IN",
            "temperature": 30.2,
            "feels_like": 33.1,
            "temp_min": 28.0,
            "temp_max": 32.0,
            "humidity": 65,
            "pressure": 1010,
            "wind_speed": 4.2,
            "wind_kmh": 15.1,
            "condition": "Clouds",
            "description": "Scattered Clouds",
            "icon_code": "03d",
            "icon_class": "bi-cloud-fill",
            "visibility_km": 6.0,
            "sunrise": "06:20 AM",
            "sunset": "06:55 PM",
            "updated_at": "10:00 AM",
        }
        resp = self.client.post(
            reverse("assistant:api_weather"),
            data=json.dumps({"city": "Mumbai", "save_default": True}),
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["weather"]["city"], "Mumbai")
        self.user_a.refresh_from_db()
        self.assertEqual(self.user_a.profile.preferred_city, "Mumbai")

    @patch("assistant.views.search_wikipedia")
    def test_wikipedia_endpoint(self, mock_wiki):
        mock_wiki.return_value = {
            "disambiguation": False,
            "title": "Python (programming language)",
            "short_description": "Python is a high-level programming language.",
            "summary": "Python is a high-level, general-purpose programming language.",
            "url": "https://en.wikipedia.org/wiki/Python_(programming_language)",
            "image_url": "",
            "related": ["Django (web framework)"],
        }
        resp = self.client.post(
            reverse("assistant:api_wikipedia"),
            data=json.dumps({"query": "Python"}),
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["result"]["title"], "Python (programming language)")

    @patch("assistant.views.summarize_pdf_text", return_value="### Executive Summary\nTest summary.")
    def test_pdf_validation_and_summarization(self, mock_sum):
        # Reject non-PDF extension
        bad_ext = SimpleUploadedFile("note.txt", b"hello", content_type="text/plain")
        resp_bad = self.client.post(reverse("assistant:api_pdf_summarize"), {"pdf": bad_ext})
        self.assertEqual(resp_bad.status_code, 400)

        # Reject fake PDF header
        fake_pdf = SimpleUploadedFile("fake.pdf", b"not a pdf", content_type="application/pdf")
        resp_fake = self.client.post(reverse("assistant:api_pdf_summarize"), {"pdf": fake_pdf})
        self.assertEqual(resp_fake.status_code, 400)

        # Valid PyMuPDF PDF
        valid_bytes = _make_sample_pdf_bytes()
        good_pdf = SimpleUploadedFile("sample.pdf", valid_bytes, content_type="application/pdf")
        resp_ok = self.client.post(reverse("assistant:api_pdf_summarize"), {"pdf": good_pdf})
        self.assertEqual(resp_ok.status_code, 201)
        rec_id = resp_ok.json()["record"]["id"]
        self.assertEqual(resp_ok.json()["record"]["page_count"], 1)

        # Clean up uploaded record & file
        del_resp = self.client.delete(reverse("assistant:api_pdf_delete", args=[rec_id]))
        self.assertEqual(del_resp.status_code, 200)
        self.assertFalse(PDFSummaryRecord.objects.filter(id=rec_id).exists())

    def test_voice_validation(self):
        self.assertEqual(self.client.post(reverse("assistant:api_voice_transcribe")).status_code, 400)
        self.assertEqual(
            self.client.post(
                reverse("assistant:api_voice_speak"),
                data=json.dumps({"text": ""}),
                content_type="application/json",
            ).status_code,
            400,
        )
