# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }

"""GenLayer contract that classifies a repository's live license text."""

from genlayer import *
import json


PERMISSIVE = 1
COPYLEFT = 2
OTHER = 3
UNCLEAR = 4
MAX_LICENSE_BYTES = 20000


def clean(value: object, limit: int) -> str:
    return " ".join(str(value).strip().split())[:limit]


def category_name(code: int) -> str:
    if code == PERMISSIVE:
        return "PERMISSIVE"
    if code == COPYLEFT:
        return "COPYLEFT"
    if code == OTHER:
        return "OTHER"
    return "UNCLEAR"


def parse_result(value: object) -> dict:
    if not isinstance(value, dict):
        value = json.loads(str(value))
    category = clean(value.get("category", "UNCLEAR"), 12).upper()
    if category not in ("PERMISSIVE", "COPYLEFT", "OTHER", "UNCLEAR"):
        category = "UNCLEAR"
    return {
        "category": category,
        "license_name": clean(value.get("license_name", "Unknown"), 80),
        "reasoning": clean(value.get("reasoning", "The license text is inconclusive."), 400),
    }


class RepoRightsOracle(gl.Contract):
    last_repository: str
    last_license_url: str
    last_category: u8
    last_license_name: str
    last_reasoning: str
    last_requester: str
    scan_count: u256

    def __init__(self):
        self.last_repository = ""
        self.last_license_url = ""
        self.last_category = u8(UNCLEAR)
        self.last_license_name = "Unknown"
        self.last_reasoning = "No license has been finalized yet."
        self.last_requester = ""
        self.scan_count = u256(0)

    def _scan_with_consensus(self, repository: str, license_url: str) -> dict:
        def fetch_license() -> str:
            response = gl.nondet.web.get(license_url)
            return response.body[:MAX_LICENSE_BYTES].decode("utf-8")

        def classify(text: str) -> dict:
            prompt = f"""You are a GenLayer validator classifying live open-source license text.
Use ONLY the fetched text below. Do not use training knowledge about the repository.

REPOSITORY LABEL: {repository}
LIVE LICENSE TEXT:
{text}

Return ONLY JSON:
{{"category":"PERMISSIVE|COPYLEFT|OTHER|UNCLEAR","license_name":"short detected name","reasoning":"short evidence-based explanation, max 400 chars"}}

PERMISSIVE includes MIT, BSD, Apache, and similar licenses.
COPYLEFT includes GPL, AGPL, LGPL, and similar reciprocal licenses.
OTHER is a readable license that is neither permissive nor copyleft.
UNCLEAR means the fetched text is missing or insufficient."""
            return parse_result(gl.nondet.exec_prompt(prompt, response_format="json"))

        def leader_fn() -> str:
            return json.dumps(classify(fetch_license()), sort_keys=True)

        def validator_fn(leader_result) -> bool:
            if not isinstance(leader_result, gl.vm.Return):
                return False
            try:
                proposed = parse_result(json.loads(leader_result.calldata))
                observed = classify(fetch_license())
                return proposed["category"] == observed["category"]
            except Exception:
                return False

        return parse_result(json.loads(gl.vm.run_nondet_unsafe(leader_fn, validator_fn)))

    @gl.public.write
    def scan_license(self, repository: str, license_url: str) -> dict:
        safe_repository = clean(repository, 160)
        safe_url = clean(license_url, 500)
        if len(safe_repository) < 2:
            raise Exception("Repository label must contain at least 2 characters")
        if not (safe_url.startswith("https://") or safe_url.startswith("http://")):
            raise Exception("URL must start with http:// or https://")

        result = self._scan_with_consensus(safe_repository, safe_url)
        category = result["category"]
        code = PERMISSIVE if category == "PERMISSIVE" else COPYLEFT if category == "COPYLEFT" else OTHER if category == "OTHER" else UNCLEAR
        self.last_repository = safe_repository
        self.last_license_url = safe_url
        self.last_category = u8(code)
        self.last_license_name = result["license_name"]
        self.last_reasoning = result["reasoning"]
        self.last_requester = str(gl.message.sender_address)
        self.scan_count += u256(1)
        return self._latest()

    def _latest(self) -> dict:
        return {
            "repository": self.last_repository,
            "license_url": self.last_license_url,
            "category_code": self.last_category,
            "category": category_name(int(self.last_category)),
            "license_name": self.last_license_name,
            "reasoning": self.last_reasoning,
            "requester": self.last_requester,
            "scan_count": self.scan_count,
        }

    @gl.public.view
    def get_latest_scan(self) -> dict:
        return self._latest()

    @gl.public.view
    def get_scan_count(self) -> int:
        return int(self.scan_count)
