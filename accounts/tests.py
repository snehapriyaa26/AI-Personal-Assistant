from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse

from accounts.models import UserProfile


class AuthenticationTests(TestCase):
    def test_private_pages_require_login(self):
        protected_urls = [
            reverse("assistant:dashboard"),
            reverse("assistant:chat"),
            reverse("assistant:voice"),
            reverse("assistant:weather"),
            reverse("assistant:wikipedia"),
            reverse("assistant:pdf"),
            reverse("notes:index"),
            reverse("accounts:profile"),
        ]
        for url in protected_urls:
            resp = self.client.get(url)
            self.assertEqual(resp.status_code, 302, f"{url} should redirect anonymous users")
            self.assertIn(reverse("accounts:login"), resp["Location"])

    def test_register_creates_profile_and_logs_in(self):
        resp = self.client.post(
            reverse("accounts:register"),
            {
                "username": "alice",
                "first_name": "Alice",
                "last_name": "Smith",
                "email": "alice@example.com",
                "password1": "Str0ng!Pass99",
                "password2": "Str0ng!Pass99",
            },
        )
        self.assertRedirects(resp, reverse("assistant:dashboard"))
        user = User.objects.get(username="alice")
        self.assertTrue(UserProfile.objects.filter(user=user).exists())
        self.assertEqual(user.profile.initials, "AS")

    def test_register_rejects_weak_password_and_duplicate_email(self):
        User.objects.create_user(username="bob", email="bob@example.com", password="Str0ng!Pass99")
        resp = self.client.post(
            reverse("accounts:register"),
            {
                "username": "bob2",
                "email": "BOB@example.com",
                "password1": "12345678",
                "password2": "12345678",
            },
        )
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(User.objects.filter(username="bob2").exists())

    def test_login_logout_and_profile_update(self):
        user = User.objects.create_user(username="carol", email="carol@example.com", password="Str0ng!Pass99")
        login_resp = self.client.post(
            reverse("accounts:login"),
            {"username": "carol", "password": "Str0ng!Pass99"},
        )
        self.assertRedirects(login_resp, reverse("assistant:dashboard"))

        prof_resp = self.client.post(
            reverse("accounts:profile"),
            {
                "first_name": "Carol",
                "last_name": "Jones",
                "email": "carol@example.com",
                "preferred_city": "Tokyo",
                "theme_preference": "dark",
                "bio": "Python dev",
            },
        )
        self.assertRedirects(prof_resp, reverse("accounts:profile"))
        user.refresh_from_db()
        self.assertEqual(user.profile.preferred_city, "Tokyo")
        self.assertEqual(user.profile.theme_preference, "dark")

        logout_resp = self.client.post(reverse("accounts:logout"))
        self.assertRedirects(logout_resp, reverse("accounts:login"))
