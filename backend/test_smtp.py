"""Quick CLI utility to verify real Gmail SMTP OTP delivery from shelfdropai@gmail.com."""
from __future__ import annotations

import os
import sys
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

from app.auth import _send_otp_via_smtp, is_smtp_configured


def main() -> None:
    target = sys.argv[1] if len(sys.argv) > 1 else os.getenv("SMTP_USER", "shelfdropai@gmail.com")
    if not is_smtp_configured():
        print("SMTP_PASS is currently empty in backend/.env.")
        print("1. Sign in to shelfdropai@gmail.com -> https://myaccount.google.com/security")
        print("2. Turn on 2-Step Verification -> open 'App passwords'")
        print("3. Create an App Password named 'ShelfDrop AI' and paste the 16 chars into SMTP_PASS in backend/.env")
        sys.exit(1)

    print(f"Sending test OTP email from {os.getenv('SMTP_USER')} to {target} ...")
    ok, err = _send_otp_via_smtp(target, "842913")
    if ok:
        print("SUCCESS! Check your Gmail inbox for the test OTP code 842913.")
    else:
        print(f"FAILED: {err}")
        sys.exit(1)


if __name__ == "__main__":
    main()
