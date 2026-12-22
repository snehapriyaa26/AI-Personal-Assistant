from django.contrib.auth.models import User
from django.db import models


class Note(models.Model):
    CATEGORY_CHOICES = [
        ("general", "General"),
        ("work", "Work"),
        ("study", "Study"),
        ("ideas", "Ideas"),
        ("personal", "Personal"),
    ]

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="notes",
    )
    title = models.CharField(max_length=200)
    content = models.TextField()
    category = models.CharField(
        max_length=20,
        choices=CATEGORY_CHOICES,
        default="general",
    )
    is_pinned = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_pinned", "-updated_at"]

    def __str__(self):
        return f"{self.title} ({self.user.username})"

    def to_dict(self):
        return {
            "id": self.id,
            "title": self.title,
            "content": self.content,
            "category": self.category,
            "category_label": self.get_category_display(),
            "is_pinned": self.is_pinned,
            "created_at": self.created_at.strftime("%b %d, %Y · %I:%M %p"),
            "updated_at": self.updated_at.strftime("%b %d, %Y · %I:%M %p"),
        }
