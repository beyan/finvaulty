export interface Category {
    id: number;
    name: string;
    type: string;
}

const CATEGORY_RULES: Record<string, string[]> = {
    "food": ["zomato", "swiggy", "restaurant", "cafe", "mcdonalds", "burger", "pizza", "kfc", "starbucks", "grocery", "instamart", "zepto", "blinkit", "dining", "eats", "halwa", "briyani", "bhavan", "geetham", "veg"],
    "investments": ["auragold", "zerodha", "groww", "upstox", "mutual fund", "sip", "stocks", "ppf", "nps", "fd", "fixed deposit", "bonds", "indian clearing corp"],
    "transport": ["uber", "ola", "rapido", "petrol", "diesel", "fuel", "hpcl", "bpcl", "irctc", "railway", "flight", "indigo", "makemytrip", "bus", "metro", "cab", "auto"],
    "entertainment": ["netflix", "amazon prime", "spotify", "bookmyshow", "pvr", "cinema", "movie", "hotstar", "gaming", "steam", "playstation", "xbox", "digital"],
    "emi": ["emi", "loan", "bajaj finance", "credit card", "hdfc bank credit", "sbi card", "mortgage", "icici bank credit", "lic", "billpay"],
    "shopping": ["amazon", "flipkart", "myntra", "ajio", "meesho", "zara", "h&m", "retail", "mart", "ekart", "liberty"],
    "utilities": ["electricity", "water", "gas", "bescom", "airtel", "jio", "vi", "bsnl", "broadband", "wifi", "recharge", "bill", "subscription"],
    "healthcare": ["pharmacy", "hospital", "clinic", "apollo", "pharmeasy", "1mg", "doctor", "medical", "health", "insurance", "medplus", "orthopaed"],
    "transfer": ["transfer", "sent to", "paytm", "gpay", "phonepe", "neft", "imps", "rtgs"],
    "salary": ["salary", "payroll", "wages", "employer", "stipend", "payroll"],
    "freelance": ["upwork", "fiverr", "freelance", "contract", "consulting"],
    "self": ["HDFC0006359"],
    "fuel": ["agen", "agency", "fuel"],
    "education": ["school", "academy", "raack", "orchids"],
    "groceries": ["blinkit", "zepto", "provision", "supermarket", "market", "store", "retail", "fresh", "stores", "daily"],
    "dividend": ["ach", "dominic"],
    "fund transfer": ["ft"]
    // "interest": [""],
    // "other income": [""],

}

/**
 * An "agent-like" module to read the transaction description 
 * and intuitively map it to the correct available category dynamically.
 */
export const categorizeTransaction = (description: string, availableCategories: Category[]): Category | undefined => {
    if (!description) return undefined;

    const descLower = description.toLowerCase();

    // 1. Check against rules engine
    for (const [categoryName, keywords] of Object.entries(CATEGORY_RULES)) {
        if (keywords.some(keyword => descLower.includes(keyword))) {
            const matchedMatch = availableCategories.find(c => c.name.toLowerCase() === categoryName.toLowerCase());
            if (matchedMatch) return matchedMatch;
        }
    }

    // 2. Fallback fuzzy matching against available category names exactly
    for (const category of availableCategories) {
        if (descLower.includes(category.name.toLowerCase())) {
            return category;
        }
    }

    return availableCategories.find(c => c.name.toLowerCase() === "others");
}
