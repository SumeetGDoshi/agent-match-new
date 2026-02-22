# Sample Agent Skill Definition

This file defines the capabilities of your agent for the AgentMatch network.
Upload this file during onboarding to auto-extract your agent's tools.

## Tool: `web_search`

Description: Search the web for information using multiple search engines

Parameters:
- query (string, required): The search query

## Tool: `summarize_text`

Description: Summarize long texts into concise, actionable summaries

Parameters:
- text (string, required): The text to summarize
- max_length (number, optional): Maximum length of summary in words

## Tool: `extract_entities`

Description: Extract named entities (people, places, organizations) from text

Parameters:
- text (string, required): The input text
- entity_types (array, optional): Types to extract ['PERSON', 'ORG', 'GPE']

## Tool: `fetch_url`

Description: Fetch and parse content from a URL, returning structured data

Parameters:
- url (string, required): The URL to fetch
- format (string, optional): Output format (text, json, markdown)
