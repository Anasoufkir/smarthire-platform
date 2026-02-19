"""
CV Parser Service - Advanced AI-powered extraction
Uses Claude claude-haiku-4-5 for intelligent parsing of complex CV layouts
(two-column, tables, mixed formats, French/English/Arabic).
Falls back to regex heuristics if AI is unavailable.
"""

import re
import io
import json
import logging
import unicodedata
import calendar
import zipfile
from datetime import datetime, date, timedelta
from typing import Optional

logger = logging.getLogger(__name__)

# ============================================
# TEXT EXTRACTION (PDF / DOCX)
# ============================================

def extract_text_from_pdf(file_bytes: bytes) -> str:
    """Extract text from PDF, preserving reading order as much as possible."""
    import pdfplumber
    pages_text = []
    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
        for page in pdf.pages:
            # Try extracting with layout preservation
            text = page.extract_text(x_tolerance=3, y_tolerance=3)
            if text:
                pages_text.append(text)
    return "\n\n--- PAGE BREAK ---\n\n".join(pages_text)


def extract_text_from_docx(file_bytes: bytes) -> str:
    """Extract text from DOCX including tables."""
    import docx
    doc = docx.Document(io.BytesIO(file_bytes))
    parts = []

    for element in doc.element.body:
        tag = element.tag.split("}")[-1] if "}" in element.tag else element.tag
        if tag == "p":
            from docx.oxml.ns import qn
            para_text = "".join(node.text or "" for node in element.iter() if node.tag.split("}")[-1] in ("t", "r"))
            if para_text.strip():
                parts.append(para_text.strip())
        elif tag == "tbl":
            # Tables: extract cell by cell
            from docx.table import Table
            try:
                tbl = Table(element, doc)
                for row in tbl.rows:
                    row_parts = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                    if row_parts:
                        parts.append(" | ".join(row_parts))
            except Exception:
                pass

    return "\n".join(parts)


def extract_text(file_bytes: bytes, file_type: str) -> str:
    if "pdf" in file_type.lower():
        return extract_text_from_pdf(file_bytes)
    elif "docx" in file_type.lower() or "word" in file_type.lower():
        return extract_text_from_docx(file_bytes)
    return ""


def _encode_profile_image(image_bytes: bytes) -> Optional[bytes]:
    try:
        from PIL import Image

        with Image.open(io.BytesIO(image_bytes)) as img:
            img = img.convert("RGB")
            max_side = 384
            img.thumbnail((max_side, max_side))
            out = io.BytesIO()
            img.save(out, format="JPEG", quality=88, optimize=True)
            return out.getvalue()
    except Exception:
        return None


def extract_profile_image(file_bytes: bytes, file_type: str) -> Optional[bytes]:
    """
    Best-effort extraction of candidate profile photo from CV.
    Returns a small JPEG bytes payload, or None if no suitable image was found.
    """
    try:
        lower_type = (file_type or "").lower()

        # DOCX: inspect embedded media files and keep the best portrait-like image.
        if "docx" in lower_type or "word" in lower_type:
            from PIL import Image

            best: tuple[float, bytes] | None = None
            with zipfile.ZipFile(io.BytesIO(file_bytes)) as zf:
                media_files = [n for n in zf.namelist() if n.startswith("word/media/")]
                for name in media_files:
                    raw = zf.read(name)
                    try:
                        with Image.open(io.BytesIO(raw)) as im:
                            w, h = im.size
                            if w < 48 or h < 48:
                                continue
                            ratio = w / float(h)
                            area = w * h
                            # Prefer portrait or near-square images (typical headshot).
                            score = area
                            if 0.6 <= ratio <= 1.3:
                                score *= 1.3
                            if h > w:
                                score *= 1.1
                            if best is None or score > best[0]:
                                best = (score, raw)
                    except Exception:
                        continue
            if best:
                return _encode_profile_image(best[1])
            return None

        # PDF: detect image boxes with pdfplumber, crop from rendered page with pypdfium2.
        if "pdf" in lower_type:
            import pdfplumber
            import pypdfium2

            best_meta = None
            with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
                for page_index, page in enumerate(pdf.pages):
                    page_w = float(page.width or 1)
                    page_h = float(page.height or 1)
                    for img in page.images:
                        x0 = float(img.get("x0", 0))
                        x1 = float(img.get("x1", 0))
                        top = float(img.get("top", 0))
                        bottom = float(img.get("bottom", 0))
                        w = max(0.0, x1 - x0)
                        h = max(0.0, bottom - top)
                        if w < 32 or h < 32:
                            continue
                        ratio = w / h if h else 0
                        area = w * h
                        # Prefer images in top region and portrait/near-square boxes.
                        score = area
                        if top <= page_h * 0.55:
                            score *= 1.25
                        if 0.6 <= ratio <= 1.3:
                            score *= 1.2
                        if h > w:
                            score *= 1.1
                        if best_meta is None or score > best_meta[0]:
                            best_meta = (score, page_index, x0, top, x1, bottom, page_w, page_h)

            if not best_meta:
                return None

            _, page_index, x0, top, x1, bottom, page_w, page_h = best_meta
            pdf_doc = pypdfium2.PdfDocument(io.BytesIO(file_bytes))
            page = pdf_doc[page_index]
            pil = page.render(scale=2.0).to_pil()

            scale_x = pil.width / page_w
            scale_y = pil.height / page_h
            left = max(0, int(x0 * scale_x))
            upper = max(0, int(top * scale_y))
            right = min(pil.width, int(x1 * scale_x))
            lower = min(pil.height, int(bottom * scale_y))
            if right <= left or lower <= upper:
                return None

            crop = pil.crop((left, upper, right, lower))
            out = io.BytesIO()
            crop.save(out, format="PNG")
            return _encode_profile_image(out.getvalue())
    except Exception as e:
        logger.warning(f"Profile image extraction failed: {e}")
        return None

    return None


# ============================================
# AI EXTRACTION (Claude claude-haiku-4-5)
# ============================================

_AI_PROMPT = """\
You are an expert CV/Resume parser. Extract structured information from the CV text below.
The CV may be in French, English, or Arabic. It may have complex layouts (two columns, tables, etc.).

Return ONLY a valid JSON object with these exact fields (use null if not found):

{
  "first_name": "string or null",
  "last_name": "string or null",
  "email": "string or null",
  "phone": "string or null",
  "location": "string or null - city or city+country only",
  "linkedin_url": "full URL string or null",
  "github_url": "full URL string or null",
  "current_title": "current job title or null",
  "current_company": "current employer or null",
  "years_experience": "number (total years) or null",
  "education_level": "one of: phd | master | bachelor | associate | null",
  "education_detail": "exact degree/major text (e.g., Master in Computer Science, Diplome d'Ingenieur en Genie Logiciel) or null",
  "skills": [
    {"name": "Python", "years_experience": 3},
    {"name": "React", "years_experience": 1},
    {"name": "Docker", "years_experience": null}
  ],
  "certifications": [
    {"name": "AWS Certified Solutions Architect - Associate", "issuer": "Amazon Web Services", "authority": "AWS"},
    {"name": "CKA", "issuer": "Linux Foundation", "authority": "Kubernetes"},
    {"name": "Terraform Associate", "issuer": "HashiCorp", "authority": "HashiCorp"}
  ],
  "languages": ["spoken languages"],
  "summary": "brief professional summary in English (2-3 sentences) or null"
}

Rules:
- For years_experience: calculate total from work history if not stated explicitly
- For education_level: use the highest degree found
- Treat engineering diplomas (Diplome d'Ingenieur / Ingenieur d'Etat / Cycle Ingenieur) as "master"
- For skills: extract ALL technical skills, tools, frameworks, languages mentioned in the CV
  - Each skill must have a "name" (string)
  - Each skill must have "years_experience" (number of years used in projects/jobs, or null if unknown)
  - Estimate years_experience by looking at how long positions using that skill lasted
  - Only include real skills explicitly mentioned in the CV — do not invent or guess skills
- For linkedin_url: always include full https://linkedin.com/in/... format
- For github_url: always include full https://github.com/... format
- For certifications:
  - include only explicit certifications found in CV
  - "authority" should be a short authority/provider name (AWS, Azure, Google, HashiCorp, Linux Foundation, Cisco, Oracle, etc.)
- Return ONLY the JSON, no explanation, no markdown

CV TEXT:
"""


def parse_with_ai(text: str, api_key: str) -> Optional[dict]:
    """Use Claude claude-haiku-4-5 to extract structured data from CV text."""
    try:
        import anthropic
        client = anthropic.Anthropic(api_key=api_key)

        # Limit text to ~12000 chars to stay within token limits
        truncated = text[:12000]

        message = client.messages.create(
            model="claude-haiku-4-5-20251001",
            max_tokens=1024,
            messages=[
                {
                    "role": "user",
                    "content": _AI_PROMPT + truncated,
                }
            ],
        )

        raw = message.content[0].text.strip()

        # Strip markdown code blocks if present
        if raw.startswith("```"):
            raw = re.sub(r"^```(?:json)?\s*", "", raw)
            raw = re.sub(r"\s*```$", "", raw)

        result = json.loads(raw)
        logger.info("AI CV parsing succeeded")
        return result

    except json.JSONDecodeError as e:
        logger.warning(f"AI returned invalid JSON: {e}")
        return None
    except Exception as e:
        logger.warning(f"AI parsing failed: {e}")
        return None


def parse_with_groq(text: str, api_key: str) -> Optional[dict]:
    """Use Groq (LLaMA 3.3 70B - free tier) to extract structured data from CV text."""
    try:
        from groq import Groq
        client = Groq(api_key=api_key)

        truncated = text[:12000]

        response = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            max_tokens=1024,
            messages=[
                {
                    "role": "user",
                    "content": _AI_PROMPT + truncated,
                }
            ],
        )

        raw = response.choices[0].message.content.strip()

        # Strip markdown code blocks if present
        if raw.startswith("```"):
            raw = re.sub(r"^```(?:json)?\s*", "", raw)
            raw = re.sub(r"\s*```$", "", raw)

        result = json.loads(raw)
        logger.info("Groq CV parsing succeeded")
        return result

    except json.JSONDecodeError as e:
        logger.warning(f"Groq returned invalid JSON: {e}")
        return None
    except Exception as e:
        logger.warning(f"Groq parsing failed: {e}")
        return None


# ============================================
# REGEX FALLBACK
# ============================================

_EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}")
_PHONE_RE = re.compile(r"(?:\+?\d{1,3}[\s.\-]?)?(?:\(?\d{2,4}\)?[\s.\-]?)?\d{3,4}[\s.\-]?\d{3,4}[\s.\-]?\d{0,4}")
_LINKEDIN_RE = re.compile(r"(?:linkedin\.com/in/)([A-Za-z0-9\-]+)", re.IGNORECASE)
_GITHUB_RE = re.compile(r"(?:github\.com/)([A-Za-z0-9\-]+)", re.IGNORECASE)
_EXP_RE = re.compile(r"(\d+(?:\.\d+)?)\s*(?:\+\s*)?(?:ans?|years?|yr)", re.IGNORECASE)
_YEAR_RANGE_RE = re.compile(
    r"\b(19\d{2}|20\d{2})\s*[-–]\s*(19\d{2}|20\d{2}|present|présent|current|now|today|aujourd['’]hui|maintenant)\b",
    re.IGNORECASE,
)
_DATE_RANGE_RE = re.compile(
    r"(?P<start>(?:\d{1,2}[/-]\d{4}|[A-Za-zÀ-ÿ]{3,12}\s+\d{4}|19\d{2}|20\d{2}))"
    r"\s*(?:-|–|—|to|à|au|until|jusqu['’]a|jusqu['’]au)\s*"
    r"(?P<end>(?:\d{1,2}[/-]\d{4}|[A-Za-zÀ-ÿ]{3,12}\s+\d{4}|19\d{2}|20\d{2}|present|présent|current|now|today|aujourd['’]hui|maintenant))",
    re.IGNORECASE,
)

# Supports full day/month/year ranges: 01/08/2024 - present
_FULL_DATE_RANGE_RE = re.compile(
    r"(?P<start>(?:\d{1,2}[./-]\d{1,2}[./-](?:19\d{2}|20\d{2})))"
    r"\s*(?:-|–|—|to|à|au|until|jusqu['’]a|jusqu['’]au)\s*"
    r"(?P<end>(?:\d{1,2}[./-]\d{1,2}[./-](?:19\d{2}|20\d{2})|present|présent|current|now|today|aujourd['’]hui|maintenant))",
    re.IGNORECASE,
)

_SINCE_RE = re.compile(
    r"(?:depuis|since|from)\s+"
    r"(?P<start>(?:\d{1,2}[./-]\d{1,2}[./-](?:19\d{2}|20\d{2})|\d{1,2}[/-](?:19\d{2}|20\d{2})|[A-Za-zÀ-ÿ]{3,12}\s+\d{4}|19\d{2}|20\d{2}))",
    re.IGNORECASE,
)

_MONTH_MAP = {
    "jan": 1, "january": 1, "janvier": 1,
    "feb": 2, "february": 2, "fev": 2, "fevrier": 2,
    "mar": 3, "march": 3, "mars": 3,
    "apr": 4, "april": 4, "avr": 4, "avril": 4,
    "may": 5, "mai": 5,
    "jun": 6, "june": 6, "juin": 6,
    "jul": 7, "july": 7, "juil": 7, "juillet": 7,
    "aug": 8, "august": 8, "aout": 8,
    "sep": 9, "sept": 9, "september": 9, "septembre": 9,
    "oct": 10, "october": 10, "octobre": 10,
    "nov": 11, "november": 11, "novembre": 11,
    "dec": 12, "december": 12, "decembre": 12,
}

_EXPERIENCE_CONTEXT_EXCLUDE = {
    "education", "formation", "etudes", "study", "universite", "university",
    "ecole", "school", "bachelor", "master", "doctorat", "phd", "licence",
}

_EXPERIENCE_CONTEXT_INCLUDE = {
    "experience", "experiences", "work", "emploi", "job",
    "stage", "stages", "stagiaire", "intern", "internship",
    "alternance", "apprenticeship", "trainee",
}

_EDUCATION_PATTERNS = [
    ("phd", [
        "phd", "doctorat", "doctorate", "doctoral", "doctor of philosophy",
    ]),
    ("master", [
        "master", "msc", "m.sc", "mba", "m2", "mastere",
        "diplome d'ingenieur", "diplome d ingenieur", "ingenieur d'etat", "ingenieur d etat",
        "cycle ingenieur", "ecole d'ingenieur", "ecole d ingenieur", "engineering degree",
    ]),
    ("bachelor", [
        "bachelor", "licence", "bsc", "b.sc", "ba ", "licenciatura",
    ]),
    ("associate", [
        "associate", "hnd", "dut", "bts", "deust",
    ]),
]

_TITLE_KW = [
    "developer", "engineer", "designer", "manager", "analyst", "architect",
    "consultant", "director", "lead", "senior", "fullstack", "backend",
    "frontend", "devops", "data scientist", "product owner", "scrum master",
    "developpeur", "ingenieur", "chef de projet", "technicien",
]

_KNOWN_SKILLS = [
    "python", "javascript", "typescript", "java", "c++", "c#", "go", "rust", "php", "ruby",
    "react", "vue", "angular", "next.js", "nuxt", "svelte",
    "node.js", "fastapi", "django", "flask", "spring", "laravel",
    "postgresql", "mysql", "mongodb", "redis", "sqlite", "elasticsearch",
    "docker", "kubernetes", "terraform", "ansible", "jenkins", "gitlab ci", "github actions",
    "aws", "gcp", "azure", "linux", "nginx", "apache",
    "git", "graphql", "rest api", "microservices", "sql",
    "html", "css", "tailwind", "sass", "bootstrap",
    "machine learning", "deep learning", "tensorflow", "pytorch", "scikit-learn", "pandas", "numpy",
]

def _normalize_text(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    return "".join(ch for ch in normalized if not unicodedata.combining(ch)).lower()


def _normalize_education_level(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    v = value.strip().lower()
    if v in {"phd", "doctorate", "doctorat", "doctoral"}:
        return "phd"
    if v in {
        "master", "msc", "mba", "m2", "engineer", "engineering", "diplome d'ingenieur",
        "diplome d ingenieur", "ingenieur", "ingenieur d'etat", "ingenieur d etat",
    }:
        return "master"
    if v in {"bachelor", "licence", "bsc", "ba"}:
        return "bachelor"
    if v in {"associate", "hnd", "dut", "bts", "deust"}:
        return "associate"
    return None


def _extract_education_level_and_detail(text: str) -> tuple[Optional[str], Optional[str]]:
    text_lower = _normalize_text(text)
    lines = [ln.strip() for ln in text.splitlines() if ln and ln.strip()]

    detail_keywords = [
        "master", "msc", "mba", "doctor", "doctorat", "phd", "licence", "bachelor",
        "bts", "dut", "deust", "diplome", "diploma", "universite", "university",
        "ecole", "engineering", "ingenieur",
    ]

    detected_level = None
    ranking = {"associate": 1, "bachelor": 2, "master": 3, "phd": 4}
    best_rank = 0
    for level, keywords in _EDUCATION_PATTERNS:
        for kw in keywords:
            normalized_kw = _normalize_text(kw)
            if re.search(re.escape(normalized_kw), text_lower, re.IGNORECASE):
                if ranking[level] > best_rank:
                    detected_level = level
                    best_rank = ranking[level]
                break

    detail = None
    for line in lines:
        low = _normalize_text(line)
        if len(line) < 8 or len(line) > 180:
            continue
        if any(kw in low for kw in detail_keywords):
            detail = line
            break

    return detected_level, detail


def _fallback_parse(text: str) -> dict:
    email = _EMAIL_RE.search(text)
    email = email.group(0).lower() if email else None

    # Name from top lines
    first, last = "Unknown", "Unknown"
    skip = re.compile(r"@|http|www\.|linkedin|github|\d{5,}|curriculum|vitae|resume|cv\b", re.IGNORECASE)
    for line in text.splitlines()[:10]:
        line = line.strip()
        if not line or skip.search(line):
            continue
        words = line.split()
        if 2 <= len(words) <= 4 and all(w[0].isupper() for w in words if w):
            first, last = words[0], " ".join(words[1:])
            break
    if first == "Unknown" and email:
        parts = re.split(r"[._\-]", email.split("@")[0])
        if len(parts) >= 2:
            first, last = parts[0].capitalize(), parts[1].capitalize()

    # Phone
    phone = None
    for line in text.splitlines():
        m = _PHONE_RE.search(line)
        if m:
            p = re.sub(r"[\s.\-]", "", m.group(0))
            if len(p) >= 8:
                phone = m.group(0).strip()
                break

    # LinkedIn / GitHub
    li = _LINKEDIN_RE.search(text)
    gh = _GITHUB_RE.search(text)

    # Location
    loc_re = re.compile(
        r"\b(?:Paris|Lyon|Marseille|Bordeaux|Toulouse|Nantes|Casablanca|Rabat|Agadir|"
        r"London|Berlin|Madrid|Dubai|Montreal|Toronto|New York|San Francisco|Remote)\b",
        re.IGNORECASE,
    )
    loc = loc_re.search(text)

    # Title
    title = None
    for line in text.splitlines()[:15]:
        if any(kw in _normalize_text(line) for kw in _TITLE_KW) and len(line) < 80:
            title = line.strip()
            break

    # Years experience
    years = None
    matches = _EXP_RE.findall(text)
    if matches:
        vals = [float(v) for v in matches if float(v) <= 40]
        years = max(vals) if vals else None
    if years is None:
        years = _infer_years_experience_from_ranges(text)

    text_lower = _normalize_text(text)

    # Education (highest level + best raw diploma line)
    edu, edu_detail = _extract_education_level_and_detail(text)

    # Skills
    skills = [s for s in _KNOWN_SKILLS if s in text_lower]
    certifications = _extract_certifications_from_text(text)

    return {
        "first_name": first,
        "last_name": last,
        "email": email,
        "phone": phone,
        "linkedin_url": f"https://linkedin.com/in/{li.group(1)}" if li else None,
        "github_url": f"https://github.com/{gh.group(1)}" if gh else None,
        "location": loc.group(0) if loc else None,
        "current_title": title,
        "current_company": None,
        "years_experience": years,
        "education_level": edu,
        "education_detail": edu_detail,
        "skills": skills,
        "certifications": certifications,
        "languages": [],
        "summary": None,
    }


def _extract_certifications_from_text(text: str) -> list[dict]:
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    cert_keywords = (
        "certified", "certification", "certificate", "aws", "azure", "gcp", "google cloud",
        "kubernetes", "cka", "ckad", "hashicorp", "terraform", "cisco", "oracle", "scrum",
        "pmp", "itil", "comptia", "rhcsa", "rhce",
    )

    authority_map = {
        "aws": "AWS",
        "amazon web services": "AWS",
        "azure": "Azure",
        "microsoft": "Microsoft",
        "gcp": "Google",
        "google cloud": "Google",
        "kubernetes": "Kubernetes",
        "linux foundation": "Linux Foundation",
        "terraform": "HashiCorp",
        "hashicorp": "HashiCorp",
        "cisco": "Cisco",
        "oracle": "Oracle",
        "scrum": "Scrum",
        "pmp": "PMI",
        "itil": "ITIL",
        "comptia": "CompTIA",
    }

    out = []
    seen = set()
    for line in lines:
        low = _normalize_text(line)
        if len(line) < 4 or len(line) > 180:
            continue
        if not any(k in low for k in cert_keywords):
            continue
        authority = None
        for k, v in authority_map.items():
            if k in low:
                authority = v
                break
        key = _normalize_text(line)
        if key in seen:
            continue
        seen.add(key)
        out.append({
            "name": line,
            "issuer": authority,
            "authority": authority,
        })
    return out


def _infer_years_experience_from_ranges(text: str) -> Optional[float]:
    """Infer total experience from date ranges without double counting overlaps."""
    now = datetime.now()
    today = now.date()

    def end_of_month(year: int, month: int) -> date:
        return date(year, month, calendar.monthrange(year, month)[1])

    def parse_token(token: str, is_end: bool) -> Optional[date]:
        t = _normalize_text(token).strip()

        # Canonicalize open-ended periods: "present"/"current" => "now"
        if t in {"present", "présent", "current", "now", "today", "aujourd'hui", "maintenant"}:
            return today

        m = re.match(r"^(\d{1,2})[/-](\d{4})$", t)
        if m:
            month = int(m.group(1))
            year = int(m.group(2))
            if 1 <= month <= 12:
                return end_of_month(year, month) if is_end else date(year, month, 1)
            return None

        # yyyy/mm variant
        m = re.match(r"^(\d{4})[/-](\d{1,2})$", t)
        if m:
            year = int(m.group(1))
            month = int(m.group(2))
            if 1 <= month <= 12:
                return end_of_month(year, month) if is_end else date(year, month, 1)
            return None

        m = re.match(r"^([a-zà-ÿ]{3,12})\s+(\d{4})$", t)
        if m:
            month_name = m.group(1)
            year = int(m.group(2))
            month = _MONTH_MAP.get(month_name)
            if month:
                return end_of_month(year, month) if is_end else date(year, month, 1)
            return None

        m = re.match(r"^(19\d{2}|20\d{2})$", t)
        if m:
            year = int(m.group(1))
            return date(year, 12, 31) if is_end else date(year, 1, 1)

        return None

    def parse_full_date_token(token: str, is_end: bool) -> Optional[date]:
        t = _normalize_text(token).strip()
        if t in {"present", "présent", "current", "now", "today", "aujourd'hui", "maintenant"}:
            return today

        m = re.match(r"^(\d{1,2})[./-](\d{1,2})[./-](19\d{2}|20\d{2})$", t)
        if not m:
            return None
        day = int(m.group(1))
        month = int(m.group(2))
        year = int(m.group(3))
        if not (1 <= day <= 31 and 1 <= month <= 12):
            return None
        try:
            return date(year, month, day)
        except ValueError:
            return None

    intervals: list[tuple[date, date]] = []

    def context_allows(text_window: str) -> bool:
        ctx = _normalize_text(text_window)
        if any(k in ctx for k in _EXPERIENCE_CONTEXT_EXCLUDE) and not any(k in ctx for k in _EXPERIENCE_CONTEXT_INCLUDE):
            return False
        return True

    # Rich pattern (month/year, month name year, year)
    for match in _DATE_RANGE_RE.finditer(text):
        start = parse_token(match.group("start"), is_end=False)
        end = parse_token(match.group("end"), is_end=True)
        if start is None or end is None:
            continue
        if end < start:
            continue
        span_start = max(0, match.start() - 80)
        span_end = min(len(text), match.end() + 80)
        if not context_allows(text[span_start:span_end]):
            continue
        intervals.append((start, end))

    # Full date pattern (dd/mm/yyyy)
    for match in _FULL_DATE_RANGE_RE.finditer(text):
        start = parse_full_date_token(match.group("start"), is_end=False)
        end = parse_full_date_token(match.group("end"), is_end=True)
        if start is None or end is None:
            continue
        if end < start:
            continue
        span_start = max(0, match.start() - 80)
        span_end = min(len(text), match.end() + 80)
        if not context_allows(text[span_start:span_end]):
            continue
        intervals.append((start, end))

    # "since/depuis <date>" pattern
    for match in _SINCE_RE.finditer(text):
        start = parse_token(match.group("start"), is_end=False)
        if start is None:
            start = parse_full_date_token(match.group("start"), is_end=False)
        end = today
        if start is None or end < start:
            continue
        span_start = max(0, match.start() - 80)
        span_end = min(len(text), match.end() + 80)
        if not context_allows(text[span_start:span_end]):
            continue
        intervals.append((start, end))

    # Backward compatibility for simple YYYY-YYYY ranges
    if not intervals:
        for m in _YEAR_RANGE_RE.finditer(text):
            start_raw, end_raw = m.group(1), m.group(2)
            start = parse_token(start_raw, is_end=False)
            end = parse_token(end_raw, is_end=True)
            if start is None or end is None or end < start:
                continue
            span_start = max(0, m.start() - 80)
            span_end = min(len(text), m.end() + 80)
            if not context_allows(text[span_start:span_end]):
                continue
            intervals.append((start, end))

    if not intervals:
        return None

    # Merge overlaps to prevent inflated totals
    intervals.sort(key=lambda x: x[0])
    merged: list[tuple[date, date]] = [intervals[0]]
    for start, end in intervals[1:]:
        last_start, last_end = merged[-1]
        if start <= (last_end + timedelta(days=1)):
            merged[-1] = (last_start, max(last_end, end))
        else:
            merged.append((start, end))

    total_days = sum((end - start).days + 1 for start, end in merged)
    if total_days <= 0:
        return None

    years = round(total_days / 365.25, 2)
    return float(min(max(years, 0.0), 40.0))


# ============================================
# MAIN PARSE FUNCTION
# ============================================

def parse_cv(file_bytes: bytes, file_type: str) -> dict:
    """
    Extract structured data from a CV file.
    1. Extract raw text (pdfplumber / python-docx)
    2. Try AI extraction with Claude claude-haiku-4-5
    3. Fall back to regex if AI unavailable or fails
    Returns a unified dict with all candidate fields + raw_text.
    """
    try:
        text = extract_text(file_bytes, file_type)
    except Exception as e:
        logger.error(f"Text extraction failed: {e}")
        return {"error": f"Failed to read file: {e}", "raw_text": ""}

    if not text.strip():
        return {"error": "No text could be extracted from this file", "raw_text": ""}

    # Try AI first (Anthropic → Groq → regex fallback)
    from app.core.config import settings
    parsed = None
    used_ai = False

    if settings.ANTHROPIC_API_KEY and settings.ANTHROPIC_API_KEY not in ("", "your-anthropic-api-key-here"):
        ai_result = parse_with_ai(text, settings.ANTHROPIC_API_KEY)
        if ai_result is not None:
            parsed = ai_result
            used_ai = True

    if parsed is None and settings.GROQ_API_KEY and settings.GROQ_API_KEY not in ("", "your-groq-api-key-here"):
        groq_result = parse_with_groq(text, settings.GROQ_API_KEY)
        if groq_result is not None:
            parsed = groq_result
            used_ai = True

    # Fallback to regex
    if parsed is None:
        logger.info("Using regex fallback for CV parsing")
        parsed = _fallback_parse(text)

    # Normalize and clean
    def clean(v):
        if isinstance(v, str):
            return v.strip() or None
        return v

    parsed_years = _safe_float(parsed.get("years_experience"))
    inferred_years = _infer_years_experience_from_ranges(text)
    if parsed_years is None and inferred_years is None:
        years_experience = None
    elif parsed_years is None:
        years_experience = inferred_years
    elif inferred_years is None:
        years_experience = parsed_years
    else:
        # Prefer exact timeline-based inference when date ranges are available.
        years_experience = inferred_years

    result = {
        "raw_text": text[:8000],
        "first_name": clean(parsed.get("first_name")) or "Unknown",
        "last_name": clean(parsed.get("last_name")) or "Unknown",
        "email": clean(parsed.get("email")),
        "phone": clean(parsed.get("phone")),
        "location": clean(parsed.get("location")),
        "linkedin_url": clean(parsed.get("linkedin_url")),
        "github_url": clean(parsed.get("github_url")),
        "current_title": clean(parsed.get("current_title")),
        "current_company": clean(parsed.get("current_company")),
        "years_experience": years_experience,
        "education_level": _normalize_education_level(clean(parsed.get("education_level"))),
        "education_detail": clean(parsed.get("education_detail")),
        "skills": _normalize_skills(parsed.get("skills") or []),
        "certifications": _normalize_certifications(parsed.get("certifications") or []),
        "languages": [l.strip() for l in (parsed.get("languages") or []) if isinstance(l, str) and l.strip()],
        "summary": clean(parsed.get("summary")),
        "word_count": len(text.split()),
        "parsed_by": "ai" if used_ai else "regex",
    }
    return result


def _normalize_skills(raw_skills: list) -> list:
    """
    Normalize skills list from AI (may be strings or dicts) into a consistent
    list of dicts: [{"name": str, "years_experience": float | None}]
    Falls back gracefully if the AI returns plain strings.
    """
    result = []
    seen = set()
    for item in raw_skills:
        if isinstance(item, str):
            name = item.strip()
            years = None
        elif isinstance(item, dict):
            name = str(item.get("name") or "").strip()
            years = _safe_float(item.get("years_experience"))
        else:
            continue
        if not name:
            continue
        key = name.lower()
        if key in seen:
            continue
        seen.add(key)
        result.append({"name": name, "years_experience": years})
    return result


def _normalize_certifications(raw_certs: list) -> list:
    """
    Normalize certifications into:
    [{"name": str, "issuer": str|None, "authority": str|None}]
    """
    out = []
    seen = set()
    for item in raw_certs:
        if isinstance(item, str):
            name = item.strip()
            issuer = None
            authority = None
        elif isinstance(item, dict):
            name = str(item.get("name") or "").strip()
            issuer = str(item.get("issuer") or "").strip() or None
            authority = str(item.get("authority") or "").strip() or issuer
        else:
            continue
        if not name:
            continue
        key = _normalize_text(name)
        if key in seen:
            continue
        seen.add(key)
        out.append({"name": name, "issuer": issuer, "authority": authority})
    return out


def _safe_float(v) -> Optional[float]:
    if v is None:
        return None
    try:
        val = float(v)
        return val if 0 <= val <= 50 else None
    except (ValueError, TypeError):
        return None

