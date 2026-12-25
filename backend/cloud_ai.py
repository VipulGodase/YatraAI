"""Optional Groq inference for YatraAI. Keep all secrets on the server."""
import os
from pathlib import Path
import httpx
from dotenv import load_dotenv

load_dotenv(Path(__file__).with_name(".env"))
ENDPOINT = "https://api.groq.com/openai/v1/chat/completions"
MODEL = "openai/gpt-oss-20b"


def provider():
    return os.getenv("AI_PROVIDER", "ollama").strip().lower()


def generate(messages, *, selection=False):
    key = os.getenv("GROQ_API_KEY", "").strip()
    if provider() != "groq" or not key:
        return None
    payload = dict(model=MODEL, messages=messages, temperature=0, stream=False,
                   max_completion_tokens=1024, reasoning_effort="low")
    if selection:
        payload["response_format"] = {"type":"json_object"}
    try:
        response = httpx.post(ENDPOINT, headers={"Authorization":"Bearer "+key},
                              json=payload, timeout=18, follow_redirects=False)
        response.raise_for_status()
        choice = response.json()["choices"][0]
        if choice["finish_reason"] != "stop":
            return None
        answer = choice["message"]["content"]
        return answer.strip() if isinstance(answer,str) else None
    except (httpx.HTTPError, ValueError, IndexError, TypeError, KeyError):
        return None


if __name__ == "__main__":
    if provider() != "groq" or not os.getenv("GROQ_API_KEY","").strip():
        raise SystemExit("Set AI_PROVIDER=groq and GROQ_API_KEY in backend/.env.")
    result = generate([{"role":"user","content":"Reply with the single word OK."}])
    if not result:
        raise SystemExit("No complete Groq response. Check the key, model access, network and free quota.")
    print("Groq replied successfully with", MODEL)
