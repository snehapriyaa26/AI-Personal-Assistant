from django.contrib.auth.models import User
from django.db import models


class Conversation(models.Model):
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="conversations",
    )
    title = models.CharField(max_length=120, default="New Conversation")
    is_voice = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return f"{self.title} ({self.user.username})"

    def to_dict(self):
        last_msg = self.messages.order_by("-created_at").first()
        return {
            "id": self.id,
            "title": self.title,
            "is_voice": self.is_voice,
            "message_count": self.messages.count(),
            "preview": (last_msg.content[:80] + "...") if last_msg and len(last_msg.content) > 80 else (last_msg.content if last_msg else ""),
            "updated_at": self.updated_at.strftime("%b %d, %Y · %I:%M %p"),
            "created_at": self.created_at.strftime("%b %d, %Y · %I:%M %p"),
        }


class ChatMessage(models.Model):
    ROLE_CHOICES = [
        ("user", "User"),
        ("assistant", "Assistant"),
    ]

    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    role = models.CharField(max_length=15, choices=ROLE_CHOICES)
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"[{self.role}] {self.content[:50]}"

    def to_dict(self):
        return {
            "id": self.id,
            "role": self.role,
            "content": self.content,
            "created_at": self.created_at.strftime("%I:%M %p"),
        }


class PDFSummaryRecord(models.Model):
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="pdf_summaries",
    )
    filename = models.CharField(max_length=255)
    file = models.FileField(upload_to="pdfs/", blank=True, null=True)
    page_count = models.PositiveIntegerField(default=0)
    char_count = models.PositiveIntegerField(default=0)
    summary = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.filename} ({self.user.username})"

    def to_dict(self):
        return {
            "id": self.id,
            "filename": self.filename,
            "page_count": self.page_count,
            "char_count": self.char_count,
            "summary": self.summary,
            "created_at": self.created_at.strftime("%b %d, %Y · %I:%M %p"),
        }
