# How to create the VerifiedState Custom GPT

1. Go to https://chatgpt.com/gpts/mine
2. Click "Create a GPT"
3. Switch to "Configure" tab
4. Name: "VerifiedState Memory"
5. Description: copy from `metadata.json` → `description`
6. Instructions: paste the full contents of `system_prompt.md`
7. Scroll to "Actions" → "Create new action"
8. Import schema: paste the contents of `openapi.yaml`
9. Authentication: API Key, Header "Authorization", Prefix "Bearer"
10. Enter your VerifiedState API key
11. Save and publish (or keep private for testing)

## Testing

After creation, try these prompts to verify it works:

- "What do you remember about my projects?" → should call queryMemory
- "Remember that our next deadline is April 15th" → should call ingestMemory then extractAssertions
- "Verify my last stored fact" → should call verifyAssertion

## Notes

- GPT Actions are server-to-server (no CORS needed)
- The API key is stored securely by OpenAI, not exposed to users
- Each user should have their own VerifiedState API key and namespace
