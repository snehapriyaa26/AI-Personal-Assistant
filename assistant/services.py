"""External AI, weather, Wikipedia, PDF, and voice services."""
import logging
import os
import tempfile
import threading
from datetime import datetime, timezone
from typing import Any

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

DEFAULT_SYSTEM_PROMPT = (
    "You are Nova, a knowledgeable, friendly, and concise AI Personal Assistant. "
    "You help users with programming, education, general knowledge, technology, "
    "productivity, and everyday tasks. Format answers cleanly using Markdown "
    "(headings, bullet lists, and fenced code blocks where helpful). "
    "Never invent facts; state uncertainty clearly when needed."
)

_tts_lock = threading.Lock()


class ServiceError(Exception):
    """Domain error with a safe, user-facing message."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _get_groq_client():
    api_key = settings.GROQ_API_KEY
    if not api_key or api_key.startswith("your_"):
        raise ServiceError(
            "Groq API key is not configured. Please add a valid GROQ_API_KEY to your .env file and restart the server.",
            status_code=503,
        )
    try:
        from groq import Groq
    except ImportError as exc:
        raise ServiceError("Groq SDK is not installed. Run pip install -r requirements.txt.", 500) from exc
    return Groq(api_key=api_key, timeout=30.0)


def generate_ai_reply(
    messages: list[dict[str, str]],
    system_prompt: str = DEFAULT_SYSTEM_PROMPT,
    temperature: float = 0.6,
    max_tokens: int = 2048,
) -> str:
    """Call Groq chat completions with conversation context and model fallback."""
    client = _get_groq_client()
    payload_messages = [{"role": "system", "content": system_prompt}, *messages]

    candidates = [settings.GROQ_MODEL]
    for fallback in getattr(settings, "GROQ_FALLBACK_MODELS", []):
        if fallback and fallback not in candidates:
            candidates.append(fallback)

    last_exc = None
    for model_name in candidates:
        try:
            completion = client.chat.completions.create(
                model=model_name,
                messages=payload_messages,
                temperature=temperature,
                max_tokens=max_tokens,
            )
            content = completion.choices[0].message.content or ""
            if not content.strip():
                raise ServiceError("The AI model returned an empty response. Please try again.", 502)
            return content.strip()
        except ServiceError:
            raise
        except Exception as exc:
            last_exc = exc
            err_text = str(exc).lower()
            if "model_not_found" in err_text or "does not exist" in err_text or "model_decommissioned" in err_text:
                logger.warning("Groq model '%s' unavailable, trying fallback.", model_name)
                continue
            logger.exception("Groq API request failed with model '%s'", model_name)
            if "401" in err_text or "invalid_api_key" in err_text or "authentication" in err_text:
                raise ServiceError(
                    "Groq API authentication failed. Please verify your GROQ_API_KEY in .env.",
                    status_code=502,
                ) from exc
            if "429" in err_text or "rate limit" in err_text:
                raise ServiceError(
                    "Groq API rate limit reached. Please wait a moment and try again.",
                    status_code=429,
                ) from exc
            raise ServiceError(
                "Unable to reach the AI service right now. Please check your internet connection and try again.",
                status_code=502,
            ) from exc

    logger.error("All configured Groq models failed. Last error: %s", last_exc)
    raise ServiceError(
        "The configured Groq AI model is unavailable for this API key. Please update GROQ_MODEL in your .env file.",
        status_code=502,
    )


def _weather_icon_class(icon_code: str) -> str:
    mapping = {
        "01d": "bi-sun-fill",
        "01n": "bi-moon-stars-fill",
        "02d": "bi-cloud-sun-fill",
        "02n": "bi-cloud-moon-fill",
        "03d": "bi-cloud-fill",
        "03n": "bi-cloud-fill",
        "04d": "bi-clouds-fill",
        "04n": "bi-clouds-fill",
        "09d": "bi-cloud-drizzle-fill",
        "09n": "bi-cloud-drizzle-fill",
        "10d": "bi-cloud-rain-heavy-fill",
        "10n": "bi-cloud-rain-heavy-fill",
        "11d": "bi-cloud-lightning-rain-fill",
        "11n": "bi-cloud-lightning-rain-fill",
        "13d": "bi-snow",
        "13n": "bi-snow",
        "50d": "bi-cloud-haze2-fill",
        "50n": "bi-cloud-haze2-fill",
    }
    return mapping.get(icon_code, "bi-cloud-sun-fill")


def fetch_weather(city: str) -> dict[str, Any]:
    """Fetch current weather from OpenWeatherMap for the given city."""
    clean_city = (city or "").strip()
    if not clean_city:
        raise ServiceError("Please enter a city name.", status_code=400)

    api_key = settings.OPENWEATHER_API_KEY
    if not api_key or api_key.startswith("your_"):
        raise ServiceError(
            "Weather API key is not configured. Please add a valid OPENWEATHER_API_KEY to your .env file.",
            status_code=503,
        )

    try:
        response = requests.get(
            "https://api.openweathermap.org/data/2.5/weather",
            params={"q": clean_city, "appid": api_key, "units": "metric"},
            timeout=10,
        )
    except requests.RequestException as exc:
        logger.exception("Weather request failed")
        raise ServiceError(
            "Could not connect to the weather service. Please check your internet connection.",
            status_code=502,
        ) from exc

    try:
        data = response.json()
    except ValueError as exc:
        raise ServiceError("Received an invalid response from the weather service.", 502) from exc

    if response.status_code == 401:
        raise ServiceError(
            "Invalid or inactive OpenWeatherMap API key. Please check OPENWEATHER_API_KEY in .env.",
            status_code=502,
        )
    if response.status_code == 404:
        raise ServiceError(f'City "{clean_city}" was not found. Check the spelling and try again.', 404)
    if response.status_code != 200:
        msg = data.get("message", "Unable to retrieve weather information.")
        raise ServiceError(msg.capitalize(), status_code=502)

    weather_info = (data.get("weather") or [{}])[0]
    icon_code = weather_info.get("icon", "02d")
    tz_offset = data.get("timezone", 0)
    sunrise_ts = data.get("sys", {}).get("sunrise")
    sunset_ts = data.get("sys", {}).get("sunset")

    def _fmt_local(ts):
        if not ts:
            return "--:--"
        dt = datetime.fromtimestamp(ts + tz_offset, tz=timezone.utc)
        return dt.strftime("%I:%M %p")

    visibility_m = data.get("visibility")
    wind_ms = float(data.get("wind", {}).get("speed", 0))

    return {
        "city": data.get("name", clean_city),
        "country": data.get("sys", {}).get("country", ""),
        "temperature": round(float(data.get("main", {}).get("temp", 0)), 1),
        "feels_like": round(float(data.get("main", {}).get("feels_like", 0)), 1),
        "temp_min": round(float(data.get("main", {}).get("temp_min", 0)), 1),
        "temp_max": round(float(data.get("main", {}).get("temp_max", 0)), 1),
        "humidity": int(data.get("main", {}).get("humidity", 0)),
        "pressure": int(data.get("main", {}).get("pressure", 0)),
        "wind_speed": round(wind_ms, 1),
        "wind_kmh": round(wind_ms * 3.6, 1),
        "condition": weather_info.get("main", "Clear"),
        "description": weather_info.get("description", "").title(),
        "icon_code": icon_code,
        "icon_class": _weather_icon_class(icon_code),
        "visibility_km": round(visibility_m / 1000, 1) if visibility_m is not None else None,
        "sunrise": _fmt_local(sunrise_ts),
        "sunset": _fmt_local(sunset_ts),
        "updated_at": datetime.now().strftime("%I:%M %p"),
    }


def search_wikipedia(query: str) -> dict[str, Any]:
    """Search Wikipedia and return article summary, URL, and related topics."""
    clean_query = (query or "").strip()
    if not clean_query:
        raise ServiceError("Please enter a topic to search on Wikipedia.", status_code=400)

    try:
        import wikipedia
    except ImportError as exc:
        raise ServiceError("The wikipedia package is not installed.", status_code=500) from exc

    wikipedia.set_lang("en")
    wikipedia.set_rate_limiting(True)

    try:
        search_results = wikipedia.search(clean_query, results=6)
    except Exception as exc:
        logger.exception("Wikipedia search failed")
        raise ServiceError(
            "Unable to reach Wikipedia right now. Please check your internet connection.",
            status_code=502,
        ) from exc

    if not search_results:
        raise ServiceError(f'No Wikipedia articles found for "{clean_query}".', status_code=404)

    target = search_results[0]
    try:
        page = wikipedia.page(target, auto_suggest=False)
        summary_text = wikipedia.summary(target, sentences=6, auto_suggest=False)
    except wikipedia.exceptions.DisambiguationError as exc:
        return {
            "disambiguation": True,
            "query": clean_query,
            "message": f'"{clean_query}" refers to multiple topics. Choose one below:',
            "suggestions": exc.options[:8],
        }
    except wikipedia.exceptions.PageError:
        try:
            page = wikipedia.page(clean_query, auto_suggest=True)
            summary_text = page.summary[:1600]
        except Exception as exc:
            return {
                "disambiguation": True,
                "query": clean_query,
                "message": f'Could not load an exact article for "{clean_query}". Try one of these related topics:',
                "suggestions": search_results[:6],
            }
    except Exception as exc:
        logger.exception("Wikipedia page load failed")
        raise ServiceError(
            "Wikipedia returned an error while loading this topic. Please try again.",
            status_code=502,
        ) from exc

    # Prefer a non-SVG, non-icon content image if available
    image_url = ""
    for img in getattr(page, "images", []) or []:
        lower = img.lower()
        if any(lower.endswith(ext) for ext in (".jpg", ".jpeg", ".png", ".webp")) and "logo" not in lower and "icon" not in lower and "commons-logo" not in lower:
            image_url = img
            break

    short_description = summary_text.split(". ")[0].strip()
    if short_description and not short_description.endswith("."):
        short_description += "."

    related = [item for item in search_results if item.lower() != page.title.lower()][:5]

    return {
        "disambiguation": False,
        "title": page.title,
        "short_description": short_description,
        "summary": summary_text,
        "url": page.url,
        "image_url": image_url,
        "related": related,
    }


def extract_pdf_text(file_path_or_bytes, is_bytes: bool = False) -> tuple[str, int]:
    """Extract plain text from a PDF file using PyMuPDF."""
    try:
        import pymupdf
    except ImportError as exc:
        raise ServiceError("PyMuPDF is not installed. Run pip install -r requirements.txt.", 500) from exc

    try:
        doc = pymupdf.open(stream=file_path_or_bytes, filetype="pdf") if is_bytes else pymupdf.open(file_path_or_bytes)
    except Exception as exc:
        raise ServiceError("The uploaded file is not a valid or readable PDF document.", 400) from exc

    try:
        if doc.is_encrypted:
            raise ServiceError("This PDF is password-protected. Please upload an unlocked PDF.", 400)
        page_count = doc.page_count
        if page_count == 0:
            raise ServiceError("This PDF has no pages to summarize.", 400)

        chunks = []
        for page in doc:
            text = page.get_text("text")
            if text:
                chunks.append(text.strip())
        full_text = "\n\n".join(chunks).strip()
    finally:
        doc.close()

    if not full_text:
        raise ServiceError(
            "No selectable text was found in this PDF (it may be empty or scanned images).",
            status_code=400,
        )

    return full_text, page_count


def summarize_pdf_text(text: str, filename: str = "document.pdf") -> str:
    """Summarize extracted PDF text using Groq AI."""
    # Cap text to keep request well within model context window
    max_chars = 16000
    truncated = len(text) > max_chars
    snippet = text[:max_chars]

    trunc_note = (
        "\n\n(Note: Only the first portion of this long document was analyzed.)"
        if truncated
        else ""
    )

    prompt = (
        f"Summarize the following PDF document titled \"{filename}\".\n"
        "Structure your response clearly in Markdown with these sections:\n"
        "### Executive Summary\n"
        "A clear, concise 2-4 sentence overview.\n\n"
        "### Key Points\n"
        "5 to 7 crisp bullet points capturing the most important facts, findings, or arguments.\n\n"
        "### Actionable Takeaways\n"
        "2 to 4 practical takeaways or conclusions (if applicable).\n\n"
        f"Document Content:\n{snippet}"
    )

    summary = generate_ai_reply(
        messages=[{"role": "user", "content": prompt}],
        system_prompt=(
            "You are an expert document analyst and summarizer. "
            "Produce accurate, structured summaries grounded strictly in the provided text."
        ),
        temperature=0.3,
        max_tokens=1000,
    )
    return summary + trunc_note


def transcribe_audio_file(uploaded_audio) -> str:
    """Transcribe a WAV audio file using SpeechRecognition."""
    try:
        import speech_recognition as sr
    except ImportError as exc:
        raise ServiceError("SpeechRecognition is not installed.", 500) from exc

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as tmp:
            for chunk in uploaded_audio.chunks():
                tmp.write(chunk)
            tmp_path = tmp.name

        recognizer = sr.Recognizer()
        with sr.AudioFile(tmp_path) as source:
            audio_data = recognizer.record(source)

        text = recognizer.recognize_google(audio_data)
        if not text.strip():
            raise ServiceError("No speech could be recognized from the recording.", 400)
        return text.strip()
    except sr.UnknownValueError as exc:
        raise ServiceError("Could not understand the audio. Please speak clearly and try again.", 400) from exc
    except sr.RequestError as exc:
        raise ServiceError(
            "Speech recognition service is temporarily unavailable. Check your internet connection.",
            status_code=502,
        ) from exc
    except ServiceError:
        raise
    except Exception as exc:
        logger.exception("Audio transcription error")
        raise ServiceError("Unsupported audio format. Please upload a valid WAV file or use the browser microphone.", 400) from exc
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


def synthesize_speech_wav(text: str) -> bytes:
    """Convert text to WAV speech bytes using pyttsx3."""
    clean_text = (text or "").strip()
    if not clean_text:
        raise ServiceError("No text provided for speech synthesis.", 400)

    # Cap speech length for fast synthesis
    if len(clean_text) > 1500:
        clean_text = clean_text[:1500] + "..."

    try:
        import pyttsx3
    except ImportError as exc:
        raise ServiceError("pyttsx3 is not installed.", 500) from exc

    tmp_path = None
    with _tts_lock:
        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as tmp:
                tmp_path = tmp.name

            engine = pyttsx3.init()
            engine.setProperty("rate", 175)
            engine.save_to_file(clean_text, tmp_path)
            engine.runAndWait()
            engine.stop()

            with open(tmp_path, "rb") as f:
                audio_bytes = f.read()

            if not audio_bytes:
                raise ServiceError("Speech synthesis produced empty audio.", 500)
            return audio_bytes
        except ServiceError:
            raise
        except Exception as exc:
            logger.exception("pyttsx3 TTS failed")
            raise ServiceError(
                "Server text-to-speech engine is unavailable on this device.",
                status_code=503,
            ) from exc
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass
