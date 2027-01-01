"""Chat Completions rules for OpenAI reasoning models that call tools."""

import re
from typing import Any, Dict

# These models reject tools on Chat Completions unless reasoning_effort is "none",
# and they reason by default, so leaving the field out fails too.
# https://developers.openai.com/api/docs/models/gpt-6-luna
# https://learn.microsoft.com/azure/ai-foundry/openai/how-to/reasoning
_TOOLS_NEED_EFFORT_NONE = re.compile(
    r"^(gpt-6-sol|gpt-6-luna|gpt-6\.1-terra)(-\d{4}-\d{2}-\d{2})?$"
)


def allow_tools(request_params: Dict[str, Any], model: str) -> None:
    """Turn reasoning off when a request has tools and the model requires it.

    A reasoning_effort passed by the caller is left alone.
    """
    if request_params.get("tools") and _TOOLS_NEED_EFFORT_NONE.match(model):
        request_params.setdefault("reasoning_effort", "none")
