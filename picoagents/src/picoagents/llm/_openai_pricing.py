"""Per-token price table shared by the OpenAI and Azure OpenAI clients.

Prices are USD per token, derived from the published per-million-token
list prices. The gpt-6 tiers were read from developers.openai.com/docs/models
on 2026-11-19; the gpt-4.1 and gpt-4o rows from the same site's pricing
page on the same date; older rows are retained for saved runs.

Matching is longest-prefix-first on the model id with any trailing date
snapshot removed, so ``gpt-4.1-mini-2025-04-14`` matches ``gpt-4.1-mini`` and
never ``gpt-4``. Before 0.6.0 the Azure client used a substring test, which
billed ``gpt-4.1-mini`` at legacy GPT-4 rates (about 75x too high).
"""

from __future__ import annotations

import logging
import re
from typing import Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)

_M = 1_000_000

# (prefix, {"input": $/token, "output": $/token}); longest prefix wins.
PRICING: List[Tuple[str, Dict[str, float]]] = [
    ("gpt-6.2-astra", {"input": 8 / _M, "output": 40 / _M}),
    ("gpt-6.2-sol", {"input": 2 / _M, "output": 10 / _M}),
    ("gpt-6.1-terra", {"input": 1 / _M, "output": 5 / _M}),
    ("gpt-6-luna", {"input": 0.10 / _M, "output": 0.50 / _M}),
    ("gpt-4.1-nano", {"input": 0.10 / _M, "output": 0.40 / _M}),
    ("gpt-4.1-mini", {"input": 0.40 / _M, "output": 1.60 / _M}),
    ("gpt-4.1", {"input": 2 / _M, "output": 8 / _M}),
    ("gpt-4o-mini", {"input": 0.15 / _M, "output": 0.60 / _M}),
    ("gpt-4o", {"input": 2.50 / _M, "output": 10 / _M}),
    ("gpt-4-turbo", {"input": 10 / _M, "output": 30 / _M}),
    ("gpt-4", {"input": 30 / _M, "output": 60 / _M}),
    ("gpt-3.5-turbo", {"input": 0.50 / _M, "output": 1.50 / _M}),
]

_DATE_SUFFIX = re.compile(r"-\d{4}-\d{2}-\d{2}$")
_warned: set = set()


def lookup_pricing(*names: Optional[str]) -> Optional[Dict[str, float]]:
    """Return the price row for the first name that matches a known prefix.

    ``names`` are tried in order (for Azure: the model, then the deployment
    name). Returns ``None`` when nothing matches; callers should treat that
    as "unknown", not as any particular model's rate.
    """
    for name in names:
        if not name:
            continue
        key = _DATE_SUFFIX.sub("", name.lower())
        best: Optional[Tuple[str, Dict[str, float]]] = None
        for prefix, prices in PRICING:
            if key == prefix or key.startswith(prefix + "-") or key.startswith(prefix):
                if best is None or len(prefix) > len(best[0]):
                    best = (prefix, prices)
        if best is not None:
            return best[1]
    return None


def estimate_cost(input_tokens: int, output_tokens: int, *names: Optional[str]) -> float:
    """Estimated USD cost, or 0.0 with a one-time warning for an unknown model."""
    prices = lookup_pricing(*names)
    if prices is None:
        label = next((n for n in names if n), "<unknown>")
        if label not in _warned:
            _warned.add(label)
            logger.warning(
                "No pricing entry for model %r; reporting cost_estimate=0.0. "
                "Add a row to picoagents.llm._openai_pricing.PRICING.",
                label,
            )
        return 0.0
    return input_tokens * prices["input"] + output_tokens * prices["output"]
