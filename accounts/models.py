from django.contrib.auth.models import User
from django.db import models


class UserProfile(models.Model):
    THEME_CHOICES = [
        ("system", "System Default"),
        ("light", "Light"),
        ("dark", "Dark"),
    ]

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    bio = models.TextField(blank=True, default="", max_length=500)
    preferred_city = models.CharField(max_length=100, blank=True, default="London")
    theme_preference = models.CharField(
        max_length=10,
        choices=THEME_CHOICES,
        default="system",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "User Profile"
        verbose_name_plural = "User Profiles"

    def __str__(self):
        return f"{self.user.username}'s profile"

    @property
    def display_name(self):
        full_name = self.user.get_full_name().strip()
        return full_name if full_name else self.user.username

    @property
    def initials(self):
        name = self.display_name
        parts = [p for p in name.split() if p]
        if len(parts) >= 2:
            return (parts[0][0] + parts[-1][0]).upper()
        return name[:2].upper() if name else "AI"
