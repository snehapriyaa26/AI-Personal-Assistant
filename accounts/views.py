from django.contrib import messages
from django.contrib.auth import login, logout
from django.contrib.auth.decorators import login_required
from django.shortcuts import redirect, render
from django.utils.http import url_has_allowed_host_and_scheme

from .forms import LoginForm, ProfileForm, RegisterForm, UserAccountForm


def register_view(request):
    if request.user.is_authenticated:
        return redirect("assistant:dashboard")

    if request.method == "POST":
        form = RegisterForm(request.POST)
        if form.is_valid():
            user = form.save()
            login(request, user)
            messages.success(
                request,
                f"Welcome, {user.profile.display_name}! Your AI Personal Assistant is ready.",
            )
            return redirect("assistant:dashboard")
        messages.error(request, "Please correct the errors below to create your account.")
    else:
        form = RegisterForm()

    return render(request, "register.html", {"form": form})


def login_view(request):
    if request.user.is_authenticated:
        return redirect("assistant:dashboard")

    next_url = request.GET.get("next") or request.POST.get("next") or ""

    if request.method == "POST":
        form = LoginForm(request, data=request.POST)
        if form.is_valid():
            user = form.get_user()
            login(request, user)
            messages.success(request, f"Welcome back, {user.profile.display_name}!")
            if next_url and url_has_allowed_host_and_scheme(
                next_url, allowed_hosts={request.get_host()}
            ):
                return redirect(next_url)
            return redirect("assistant:dashboard")
        messages.error(request, "Invalid username or password. Please try again.")
    else:
        form = LoginForm(request)

    return render(request, "login.html", {"form": form, "next": next_url})


def logout_view(request):
    if request.method == "POST":
        logout(request)
        messages.info(request, "You have been signed out safely.")
        return redirect("accounts:login")
    # Safe fallback if visited directly
    logout(request)
    messages.info(request, "You have been signed out safely.")
    return redirect("accounts:login")


@login_required
def profile_view(request):
    profile = request.user.profile
    if request.method == "POST":
        user_form = UserAccountForm(request.POST, instance=request.user)
        profile_form = ProfileForm(request.POST, instance=profile)
        if user_form.is_valid() and profile_form.is_valid():
            user_form.save()
            profile_form.save()
            messages.success(request, "Profile and preferences updated successfully.")
            return redirect("accounts:profile")
        messages.error(request, "Please check the form for errors.")
    else:
        user_form = UserAccountForm(instance=request.user)
        profile_form = ProfileForm(instance=profile)

    return render(
        request,
        "profile.html",
        {
            "user_form": user_form,
            "profile_form": profile_form,
            "active_page": "profile",
        },
    )
