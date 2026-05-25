"""
Keyword-based auto-categoriser for bank statement transactions.

Each rule is (category_name, tx_type_filter, [keywords]).
  - tx_type_filter: "income" | "expense" | None  (None matches both)
Keywords are matched case-insensitively against the transaction description.
"""

from typing import Optional

# ---------------------------------------------------------------------------
# Rules — ordered by specificity (more specific rules first)
# ---------------------------------------------------------------------------

_RULES = [
    # ── Income-specific ───────────────────────────────────────────────────
    ("Salary",    "income", ["salary", "sal cr", "sal credit", "payroll", "salary credit"]),
    ("Freelance", "income", ["freelance", "consultancy fee", "consulting fee", "professional fee"]),
    ("Interest",  "income", ["interest credit", "int cr", "fd interest", "savings interest", "interest earned"]),
    ("Dividend",  "income", ["dividend", "mfss settlement"]),
    ("Refund",    "income", ["refund", "cashback", "cash back", "reversal", "chargeback",
                             "zerodha", "indian clearing corporation limited"]),

    # ── Expense-specific ──────────────────────────────────────────────────
    ("Investments", "expense", ["zerodha"]),

    # ── Food & Dining ─────────────────────────────────────────────────────
    ("Food & Dining", None, [
        "swiggy", "zomato", "dominos", "domino's", "pizza hut", "mcdonald",
        "kfc", "burger king", "subway", "dunkin", "starbucks", "cafe coffee",
        "barbeque nation", "biryani", "restaurant", "food court", "dhaba",
        "hotel bill", "dining", "eatsure", "rebel foods",
        "halwa", "geetham", "sangeetha", "wedding",
    ]),

    # ── Groceries ─────────────────────────────────────────────────────────
    ("Groceries", None, [
        "bigbasket", "big basket", "grofers", "blinkit", "zepto", "dunzo",
        "dmart", "d-mart", "reliance fresh", "more supermarket", "spencer",
        "nature's basket", "lulu", "grocery", "supermarket", "hypermarket",
        "jiomart", "milkbasket",
        "store", "agencies", "proteins", "fresh", "milk",
    ]),

    # ── Shopping ──────────────────────────────────────────────────────────
    ("Shopping", None, [
        "amazon", "flipkart", "myntra", "ajio", "nykaa", "meesho", "snapdeal",
        "tatacliq", "tata cliq", "reliance digital", "croma", "vijay sales",
        "poorvika", "decathlon", "westside", "pantaloons",
        "lifestyle", "shoppers stop", "max fashion", "h&m", "zara", "uniqlo",
        "boat ", "noise ", "fastrack", "titan ", "tanishq",
    ]),

    # ── Transport ─────────────────────────────────────────────────────────
    ("Transport", None, [
        "uber", "ola cab", "ola auto", "rapido", "metro rail", "metro card",
        "irctc", "railway", "indian railway", "redbus", "abhibus",
        "makemytrip", "goibibo", "yatra", "easemytrip",
        "petrol", "fuel", "hp pump", "iocl", "bpcl", "hpcl",
        "fastag", "toll", "parking fee",
    ]),

    # ── Utilities ─────────────────────────────────────────────────────────
    ("Utilities", None, [
        "electricity", "bescom", "msedcl", "tpddl", "cesc", "tneb", "bses",
        "water bill", "water supply", "municipal",
        "lpg", "indane", "bharat gas", "hp gas", "mahanagar gas",
        "airtel", "jio", "vi payment", "vodafone", "bsnl", "idea",
        "broadband", "postpaid", "prepaid recharge", "bill payment", "bbps",
        "dish tv", "tata sky", "sun direct", "d2h", "cable tv",
    ]),

    # ── Entertainment ─────────────────────────────────────────────────────
    ("Entertainment", None, [
        "netflix", "spotify", "hotstar", "disney+", "prime video",
        "youtube premium", "apple tv", "zee5", "sonyliv", "voot",
        "pvr", "inox", "cinepolis", "bookmyshow",
        "steam", "playstation", "xbox", "epic games",
    ]),

    # ── Healthcare ────────────────────────────────────────────────────────
    ("Healthcare", None, [
        "pharmacy", "chemist", "medical store", "apollo pharmacy",
        "medplus", "netmeds", "1mg", "pharmeasy", "wellness forever",
        "hospital", "clinic", "doctor", "diagnostic", "pathlab",
        "thyrocare", "dr lal", "healthians", "practo",
    ]),

    # ── Rent ──────────────────────────────────────────────────────────────
    ("Rent", None, [
        "house rent", "rent payment", "rental", "pg payment",
        "hostel fee", "nobroker", "magicbricks rent",
    ]),

    # ── EMI & Loans ───────────────────────────────────────────────────────
    ("EMI & Loans", None, [
        "emi", "loan repayment", "loan emi", "home loan", "car loan",
        "vehicle loan", "personal loan", "education loan",
        "credit card payment", "credit card bill", "cc bill", "cc payment",
        "hdfc loan", "sbi loan", "icici loan", "bajaj finserv",
        "lichousingfinanceltd",
    ]),

    # ── Investments ───────────────────────────────────────────────────────
    ("Investments", None, [
        "mutual fund", "mf purchase", " sip ", "sip payment",
        "groww", "coin by zerodha", "kuvera", "paytm money",
        "smallcase", "nps", "ppf", "epf", "elss",
        "lic premium", "insurance premium", "term plan", "ulip",
        "fd opening", "rd opening", "fixed deposit",
    ]),

    # ── Education ─────────────────────────────────────────────────────────
    ("Education", None, [
        "school fee", "college fee", "university fee", "tuition fee",
        "coaching", "udemy", "coursera", "byju", "byjus",
        "unacademy", "vedantu", "skillshare", "linkedin learning",
        "sports", "raack", "academy", "baynes",
    ]),

    # ── ATM ───────────────────────────────────────────────────────────────
    ("ATM Withdrawal", None, [
        "atm ", "cash withdrawal", "atw", "atm/cdm",
    ]),

    # ── Transfer (catch-all for NEFT/UPI/IMPS) ────────────────────────────
    ("Transfer", None, [
        "neft", "imps", "upi", "rtgs", "transfer", "trf",
        "fund transfer", "payment to", "payment from",
        "google pay", "gpay", "phonepe", "paytm", "bhim", "mobikwik",
    ]),
]


# Categories whose rules are intentionally broad (catch-all) — flagged as low confidence.
_LOW_CONFIDENCE_CATEGORIES = {"Transfer", "ATM Withdrawal"}


def match_category(description: str, tx_type: Optional[str] = None) -> Optional[str]:
    """
    Return the best-matching category name for a transaction description.

    tx_type: "income" | "expense" | None
      - Rules with a type filter only match when tx_type agrees.
      - Rules with filter=None match regardless of tx_type.
    Returns None if nothing matches (caller should fall back to 'Others').
    """
    desc_lower = description.lower()
    for category, type_filter, keywords in _RULES:
        if type_filter is not None and type_filter != tx_type:
            continue
        for kw in keywords:
            if kw in desc_lower:
                return category
    return None


def match_category_detailed(
    description: str,
    tx_type: Optional[str] = None,
) -> dict:
    """
    Like match_category() but returns a detail dict:
      {
        "category":   str,              # matched category or "Others"
        "confidence": "high" | "medium" | "low" | "unmatched",
        "keyword":    str | None,       # the keyword token that fired the rule
      }

    Confidence levels:
      "high"      — keyword len >= 5, not a catch-all category
      "medium"    — keyword len < 5, not a catch-all category
      "low"       — catch-all category (Transfer / ATM Withdrawal)
      "unmatched" — no rule matched; defaulted to "Others"
    """
    desc_lower = description.lower()
    for category, type_filter, keywords in _RULES:
        if type_filter is not None and type_filter != tx_type:
            continue
        for kw in keywords:
            if kw in desc_lower:
                if category in _LOW_CONFIDENCE_CATEGORIES:
                    confidence = "low"
                elif len(kw.strip()) >= 5:
                    confidence = "high"
                else:
                    confidence = "medium"
                return {
                    "category": category,
                    "confidence": confidence,
                    "keyword": kw.strip(),
                }
    return {
        "category": "Others",
        "confidence": "unmatched",
        "keyword": None,
    }


def get_or_create_category(db, name: str, tx_type: str, user_id: Optional[int] = None):
    """
    Look up a category by (name, user_id); create it if missing.
    When user_id is provided queries are scoped per-user so two users
    can independently have a category with the same name.
    Returns the Category ORM object.
    """
    from app.models.category import Category as CategoryModel

    q = db.query(CategoryModel).filter(CategoryModel.name == name)
    if user_id is not None:
        q = q.filter(CategoryModel.user_id == user_id)
    cat = q.first()
    if not cat:
        cat = CategoryModel(name=name, type=tx_type, user_id=user_id or 1)
        db.add(cat)
        db.flush()
    return cat
