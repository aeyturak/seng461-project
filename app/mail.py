"""Şifre sıfırlama e-postası. SMTP ayarlı değilse bağlantı sunucu konsoluna yazılır (yerel geliştirme için)."""
import logging
import os
import smtplib
from email.message import EmailMessage

logger = logging.getLogger("uvicorn.error")


def send_reset(email, token):
    base = os.getenv("APP_URL", "").strip().rstrip("/") or "http://127.0.0.1:8000"
    # Anahtar # işaretinden sonra olduğu için sunucu kayıtlarına ve Referer başlığına girmez.
    link = f"{base}/#sifre-yenile/{token}"
    host = os.getenv("SMTP_HOST", "").strip()
    if not host:
        logger.warning("SMTP ayarlı değil. Şifre sıfırlama bağlantısı: %s", link)
        return
    message = EmailMessage()
    message["Subject"] = "MyDaily AI şifre sıfırlama"
    message["From"] = os.getenv("SMTP_FROM", "").strip() or os.getenv("SMTP_USER", "").strip()
    message["To"] = email
    message.set_content(
        "MyDaily AI şifrenizi yenilemek için bağlantıyı açın (1 saat geçerlidir):\n\n"
        f"{link}\n\nBu isteği siz yapmadıysanız bu e-postayı yok sayın.\n")
    port = int(os.getenv("SMTP_PORT") or 587)
    try:
        client = smtplib.SMTP_SSL if port == 465 else smtplib.SMTP
        with client(host, port, timeout=15) as smtp:
            if port != 465:
                smtp.starttls()
            if os.getenv("SMTP_USER", "").strip():
                smtp.login(os.environ["SMTP_USER"].strip(), os.getenv("SMTP_PASSWORD", ""))
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException, ValueError) as error:
        logger.error("Şifre sıfırlama e-postası gönderilemedi: %s", type(error).__name__)
