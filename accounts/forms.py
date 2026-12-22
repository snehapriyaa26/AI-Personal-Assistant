from django import forms
from django.contrib.auth.forms import AuthenticationForm, UserCreationForm
from django.contrib.auth.models import User

from .models import UserProfile


class RegisterForm(UserCreationForm):
    first_name = forms.CharField(
        max_length=50,
        required=False,
        widget=forms.TextInput(
            attrs={"class": "form-control glass-input", "placeholder": "First name"}
        ),
    )
    last_name = forms.CharField(
        max_length=50,
        required=False,
        widget=forms.TextInput(
            attrs={"class": "form-control glass-input", "placeholder": "Last name"}
        ),
    )
    email = forms.EmailField(
        required=True,
        widget=forms.EmailInput(
            attrs={
                "class": "form-control glass-input",
                "placeholder": "you@example.com",
                "autocomplete": "email",
            }
        ),
    )

    class Meta:
        model = User
        fields = ("username", "first_name", "last_name", "email")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["username"].widget.attrs.update(
            {
                "class": "form-control glass-input",
                "placeholder": "Choose a username",
                "autocomplete": "username",
            }
        )
        self.fields["password1"].widget.attrs.update(
            {
                "class": "form-control glass-input",
                "placeholder": "Create a strong password",
                "autocomplete": "new-password",
            }
        )
        self.fields["password2"].widget.attrs.update(
            {
                "class": "form-control glass-input",
                "placeholder": "Confirm your password",
                "autocomplete": "new-password",
            }
        )

    def clean_email(self):
        email = self.cleaned_data["email"].strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise forms.ValidationError("An account with this email already exists.")
        return email


class LoginForm(AuthenticationForm):
    username = forms.CharField(
        widget=forms.TextInput(
            attrs={
                "class": "form-control glass-input",
                "placeholder": "Enter your username",
                "autocomplete": "username",
                "autofocus": True,
            }
        )
    )
    password = forms.CharField(
        widget=forms.PasswordInput(
            attrs={
                "class": "form-control glass-input",
                "placeholder": "Enter your password",
                "autocomplete": "current-password",
            }
        )
    )


class UserAccountForm(forms.ModelForm):
    class Meta:
        model = User
        fields = ("first_name", "last_name", "email")
        widgets = {
            "first_name": forms.TextInput(
                attrs={"class": "form-control glass-input", "placeholder": "First name"}
            ),
            "last_name": forms.TextInput(
                attrs={"class": "form-control glass-input", "placeholder": "Last name"}
            ),
            "email": forms.EmailInput(
                attrs={"class": "form-control glass-input", "placeholder": "you@example.com"}
            ),
        }

    def clean_email(self):
        email = self.cleaned_data["email"].strip().lower()
        if (
            email
            and User.objects.filter(email__iexact=email)
            .exclude(pk=self.instance.pk)
            .exists()
        ):
            raise forms.ValidationError("Another account already uses this email.")
        return email


class ProfileForm(forms.ModelForm):
    class Meta:
        model = UserProfile
        fields = ("preferred_city", "bio", "theme_preference")
        widgets = {
            "preferred_city": forms.TextInput(
                attrs={
                    "class": "form-control glass-input",
                    "placeholder": "e.g., Mumbai, London, New York",
                }
            ),
            "bio": forms.Textarea(
                attrs={
                    "class": "form-control glass-input",
                    "rows": 3,
                    "placeholder": "Tell your assistant a bit about your work or interests...",
                }
            ),
            "theme_preference": forms.Select(
                attrs={"class": "form-select glass-input"}
            ),
        }
