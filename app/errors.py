"""422 cevapları: Türkçe mesajlar. Gönderilen değer (ör. şifre) cevaba yazılmaz."""
from fastapi.responses import JSONResponse

LABELS = {"email": "E-posta", "password": "Şifre", "question": "Soru", "interests": "İlgi alanları",
          "keywords": "Anahtar kelimeler"}


def describe(error):
    field = next((part for part in reversed(error["loc"]) if isinstance(part, str)), "body")
    label, context, kind = LABELS.get(field, field), error.get("ctx") or {}, error["type"]
    if kind == "string_too_short":
        message = f"{label} en az {context['min_length']} karakter olmalı."
    elif kind == "string_too_long":
        message = f"{label} en fazla {context['max_length']} karakter olabilir."
    elif kind == "too_long":
        message = f"{label} en fazla {context['max_length']} öğe içerebilir."
    elif kind == "missing":
        message = f"{label} gerekli."
    elif kind == "value_error":
        message = str(context.get("error") or f"{label} geçersiz.")  # Our own validators' Turkish text.
    else:
        message = f"{label} geçersiz."
    return {"field": field, "message": message}


async def validation_error(request, error):
    return JSONResponse({"detail": "Girilen bilgileri kontrol edin.",
                         "errors": [describe(item) for item in error.errors()]}, status_code=422)
