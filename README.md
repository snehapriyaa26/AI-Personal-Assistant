# Nova — AI Personal Assistant

A complete, modern full-stack **AI Personal Assistant** web application built with **Python**, **Django 5**, **SQLite**, **Bootstrap 5**, and **Groq (`llama-3.3-70b-versatile`)**.

Users can register and sign in securely, chat with an AI assistant with full conversation memory, interact by voice, manage private notes, check live weather, search Wikipedia, and summarize PDF documents.

---

## Features

- **Modern Responsive UI**: Glassmorphism-inspired dashboard with dark navy, purple, and blue gradients, collapsible sidebar navigation, smooth animations, and **System / Light / Dark** theme support.
- **User Authentication & Privacy**: Registration, login, logout, Django password validation, user profiles, and strict per-user isolation for notes, conversations, and PDF summaries.
- **Dashboard**: Time-aware greeting, live clock & date, metrics (notes, conversations, PDFs summarized), live weather widget, recent conversations, recent notes, and 6 quick-access cards.
- **AI Chat Assistant**: Powered by Groq (`llama-3.3-70b-versatile`) with multi-turn context, AJAX/Fetch updates (no page reloads), safe Markdown rendering, typing indicators, copy button, conversation history, new chat, and delete confirmations.
- **Voice Assistant**: Browser microphone speech-to-text, WAV audio upload fallback powered by `SpeechRecognition`, spoken AI output via browser speech synthesis **and** server-side `pyttsx3` WAV synthesis, play/stop controls, and voice log.
- **Notes Manager**: Full CRUD (add, edit, delete, pin/unpin), live search by title or content, category filtering, timestamps, and native modal dialogs.
- **Weather Assistant**: Real-time weather via OpenWeatherMap (`requests`) showing temperature, feels like, min/max, humidity, wind speed, pressure, visibility, sunrise/sunset, icons, quick cities, and saveable default city.
- **Wikipedia Search**: Search any topic with the `wikipedia` library, showing short descriptions, summaries, article images when available, disambiguation choices, related topics, and original Wikipedia links.
- **PDF Summarizer**: Drag-and-drop PDF upload with extension, size (10 MB), and `%PDF-` header validation, text extraction via **PyMuPDF**, structured AI summary via Groq, recent history, copy, and one-click **Save as Note**.

---

## Project Structure

```text
AI Personal Assistant/
├── manage.py
├── requirements.txt
├── .env                  # Your local secrets (git-ignored)
├── .env.example          # Template for environment variables
├── db.sqlite3
├── config/               # Django settings, URLs, WSGI/ASGI
├── accounts/             # Auth, UserProfile, registration/login/profile
├── assistant/            # Dashboard, AI chat, voice, weather, Wikipedia, PDF
├── notes/                # Private user notes CRUD & search API
├── templates/            # HTML templates (base, dashboard, auth, features)
├── static/
│   ├── css/app.css
│   ├── js/
│   └── images/
└── media/
    └── pdfs/
```

---

## Installation & Setup

### 1. Create and activate a virtual environment

**Windows (PowerShell):**
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```

**macOS / Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Configure environment variables

Copy `.env.example` to `.env` and add your API keys:

```bash
cp .env.example .env
```

On Windows PowerShell:
```powershell
Copy-Item .env.example .env
```

Edit `.env`:
```env
SECRET_KEY=your-random-secret-key
DEBUG=True
ALLOWED_HOSTS=127.0.0.1,localhost

GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=openai/gpt-oss-120b

OPENWEATHER_API_KEY=your_openweather_api_key_here
```

- Get a free **Groq API key** from [console.groq.com](https://console.groq.com/keys).
- Get a free **OpenWeatherMap API key** from [openweathermap.org](https://openweathermap.org/api).
- API keys are loaded strictly server-side via `python-dotenv` and are never exposed in frontend JavaScript.

### 4. Apply database migrations

```bash
python manage.py migrate
```

### 5. (Optional) Create an admin superuser

```bash
python manage.py createsuperuser
```

### 6. Run the development server

```bash
python manage.py runserver
```

Open **http://127.0.0.1:8000/** in your browser. You will be redirected to the sign-in screen where you can create a new account.

---

## Running Tests

```bash
python manage.py test
```

The test suite verifies authentication, password validation, private page protection, cross-user data isolation, notes CRUD & search, multi-turn chat, weather lookup, Wikipedia search, PDF validation & PyMuPDF extraction, and voice endpoint validation.

---

## Security Notes

- **Never commit `.env`** — it is excluded in `.gitignore`.
- **CSRF protection** is enabled across all forms and Fetch API mutations (`X-CSRFToken`).
- **Strict user isolation**: every note, conversation, message, and PDF record query is filtered by `request.user`.
- **Upload validation**: PDF uploads verify `.pdf` extension, non-empty size, 10 MB cap, `%PDF-` magic bytes, and encrypted/empty document checks.
- **Safe rendering**: AI Markdown output is HTML-escaped and sanitized with the native Sanitizer API (`setHTML()`) when available to prevent XSS.
- Before deploying to production, set `DEBUG=False`, configure a strong `SECRET_KEY`, and restrict `ALLOWED_HOSTS`.
