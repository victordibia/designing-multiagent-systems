"""Sample weather agent for Agent Framework Debug UI.

Prerequisites:
    - pip install "agent-framework>=1.29,<2"  (tested with 1.29.0, Python 3.11+)
    - Set AZURE_OPENAI_ENDPOINT, AZURE_OPENAI_API_KEY and AZURE_OPENAI_MODEL
      (your deployment name)
"""

import asyncio
import os
from typing import Annotated

from agent_framework import Agent
from agent_framework.openai import OpenAIChatCompletionClient


def calculator(a: float, b: float, operator: str) -> str:
    """Perform basic arithmetic operations."""
    try:
        if operator == '+':
            return str(a + b)
        elif operator == '-':
            return str(a - b)
        elif operator == '*':
            return str(a * b)
        elif operator == '/':
            if b == 0:
                return 'Error: Division by zero'
            return str(a / b)
        else:
            return 'Error: Invalid operator. Please use +, -, *, or /'
    except Exception as e:
        return f'Error: {str(e)}'

 
async def main() -> None:
# Agent instance following Agent Framework conventions
    agent = Agent(
        name="AzureWeatherAgent",
        description="A helpful assistant",
        instructions="""
        A helpful assistant""",
        client=OpenAIChatCompletionClient(
            model=os.environ.get("AZURE_OPENAI_MODEL", "gpt-4.1-mini"),
            azure_endpoint=os.environ["AZURE_OPENAI_ENDPOINT"],
        ),
        tools=[calculator],
    )
    result = await agent.run("What is the result of 545.34567 * 34555.34?")
    print(result)

asyncio.run(main())