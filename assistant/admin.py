from django.contrib import admin

from .models import ChatMessage, Conversation, PDFSummaryRecord


class ChatMessageInline(admin.TabularInline):
    model = ChatMessage
    extra = 0
    readonly_fields = ("role", "content", "created_at")


@admin.register(Conversation)
class ConversationAdmin(admin.ModelAdmin):
    list_display = ("title", "user", "is_voice", "updated_at")
    list_filter = ("is_voice", "created_at")
    search_fields = ("title", "user__username")
    inlines = [ChatMessageInline]


@admin.register(ChatMessage)
class ChatMessageAdmin(admin.ModelAdmin):
    list_display = ("conversation", "role", "short_content", "created_at")
    list_filter = ("role", "created_at")
    search_fields = ("content", "conversation__title")

    @admin.display(description="Content")
    def short_content(self, obj):
        return obj.content[:60]


@admin.register(PDFSummaryRecord)
class PDFSummaryRecordAdmin(admin.ModelAdmin):
    list_display = ("filename", "user", "page_count", "created_at")
    list_filter = ("created_at",)
    search_fields = ("filename", "user__username")
