# n8n-nodes-uservox

This is an n8n community node for [UserVox](https://uservox.ai). UserVox runs AI voice
calls for leads. With this package you can create a lead and have UserVox call it,
update or look up a lead, and start an n8n workflow when a call completes.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/n8n-community-license/) workflow automation platform.

[Installation](#installation)
[Operations](#operations)
[Credentials](#credentials)
[Compatibility](#compatibility)
[Usage](#usage)
[Resources](#resources)
[Version history](#version-history)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

Install the package `n8n-nodes-uservox` from **Settings > Community Nodes** in n8n.

## Operations

**UserVox** node (action):

| Operation | API call | What it does |
|---|---|---|
| Create | `POST /leads/initiate` | Creates a lead and queues (or immediately starts, with Call Now) its AI calling workflow |
| Update | `POST /leads/update` | Merges metadata, renames the lead, or moves it to a target state. Asynchronous: returns an `updateId` |
| Get | `GET /leads/get` | Returns the lead with its activities. Can mask the phone number |

**UserVox Trigger** node (webhook):

Starts the workflow on `call.completed`, one event per finished call, with the outcome,
summary and collected data. On activation the node registers its own n8n webhook URL
with UserVox (`POST /webhooks/subscribe`) and removes it on deactivation
(`DELETE /webhooks/unsubscribe/{id}`). No manual callback setup is needed.

Emitted fields:

| Field | Meaning |
|---|---|
| `event` | Always `call.completed` |
| `activityId` | Call activity id (use for idempotency; redelivery keeps this value) |
| `leadId`, `projectId`, `processId`, `referenceId` | Lead and tenant identifiers |
| `outcome`, `outcomeType` | Final disposition and its type (for example Interested / positive) |
| `summary` | AI summary of the conversation |
| `callStatus`, `connectedStatus` | Telephony status and whether the call connected |
| `collectedData` | Key/value data collected from the conversation |
| `leadDisposition`, `leadSummary`, `leadConnectedStatus` | Latest values on the lead |
| `phone`, `leadData` | Lead phone number and lead information |
| `timestamp` | Event time in epoch milliseconds |
| `X-Vox-Delivery`, `X-Vox-Event`, `X-Vox-Signature`, `X-Vox-Timestamp` | Request headers. Signature is `HMAC-SHA256(secret, "<timestamp>.<raw body>")` prefixed with `sha256=` |

Only calls that were actually placed and analysed are emitted; skipped dials, blocked
numbers and errored dial attempts do not produce an event.

## Credentials

Create a project API token in the UserVox platform (Project > Settings > API) and copy it.

In n8n, create a **UserVox API** credential:

- **API Key**: the project API token. Sent as `Authorization: Bearer <token>`.
- **Base URL**: keep `https://crm.uservox.ai/api/v1` unless you use a dedicated host.

Saving the credential tests it with `GET /project`; a valid token shows the project it
belongs to. The internal server token is rejected (403) and is not a project token.

The **Process** dropdown lists processes from `GET /processes`, which returns only id,
title and project id.

## Compatibility

This node needs n8n 2.46.1 or later.

No runtime dependencies; only the n8n peer dependency.

## Usage

Example workflow (import this JSON in n8n): create a lead, wait for the call to
complete, then use the outcome.

```json
{
  "name": "UserVox: create lead and handle call result",
  "nodes": [
    {
      "parameters": {},
      "name": "When clicking Execute workflow",
      "type": "n8n-nodes-base.manualTrigger",
      "typeVersion": 1,
      "position": [0, 0]
    },
    {
      "parameters": {
        "resource": "lead",
        "operation": "create",
        "processId": "YOUR_PROCESS_ID",
        "name": "Test Lead",
        "phone": "+910000000000",
        "referenceId": "crm-1001",
        "init": true
      },
      "name": "UserVox",
      "type": "n8n-nodes-uservox.userVox",
      "typeVersion": 1,
      "position": [220, 0],
      "credentials": {
        "userVoxApi": { "id": "YOUR_CREDENTIAL_ID", "name": "UserVox API" }
      }
    }
  ],
  "connections": {
    "When clicking Execute workflow": {
      "main": [[{ "node": "UserVox", "type": "main", "index": 0 }]]
    }
  }
}
```

Full loop: **UserVox Trigger** -> **UserVox** (Get, by Reference ID) -> **Set** node with
`{{ $json.outcome }}` and `{{ $json.summary }}`.

Caveats:

- `Update` is asynchronous; the returned `updateId` identifies the queued operation.
- The trigger emits one event per call activity. Redeliveries keep the same `activityId`
  and `X-Vox-Delivery`, so dedupe on `activityId` if your downstream has no idempotency.
- `POST /leads/initiate` enforces duplicate detection: repeated submissions of the same
  phone in 60 seconds can block the API key for 60 minutes.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [UserVox API documentation](https://docs.uservox.ai/api-reference/introduction)
- [UserVox](https://uservox.ai)

## Support

Questions, bug reports and API changes: support@uservox.ai

- API reference: [docs.uservox.ai/api-reference/introduction](https://docs.uservox.ai/api-reference/introduction)
- Package repository: [github.com/girnarai/n8n-nodes-uservox](https://github.com/girnarai/n8n-nodes-uservox)

## Version history

### 0.1.0

- Initial release: Create / Update / Get lead, and the UserVox Trigger for `call.completed`.
