# Security

Pursuit is a local, single-user preview. Do not expose the API or Docker network to untrusted users. The local request header, host allowlist and absence of cross-origin permissions reduce accidental browser access. They are not authentication. Protect the machine, database volume, backups and .env. Data is stored unencrypted by the application.

Keep personal documents, OAuth client configuration and all tokens inside ignored locations. Use a dedicated Google account if practical. Revoke grants with the provider and remove local credentials to disconnect. Never put credentials in NEXT_PUBLIC variables. Inspect Git changes before publishing.

Listings and messages are untrusted data. They are rendered as text. Generated chat responses cannot invoke a submission endpoint. The model can reorder existing lines by index. Source-line verification has limited context and job parsing is heuristic. Validate eligibility, employer identity and advertised addresses before approving. The v1.1 UAT server rejects submission requests. Native OAuth requests Gmail read access. Protect private/gmail.token and private/client.json. Company research queries Google News with the company name. Optional ntfy.sh notifications disclose a count and topic to the service. Anyone with the topic can subscribe. Leave it off for local-only use.

Optional cloud chat sends listing excerpts and questions, interview answers or master résumé lines for AI reordering. Embeddings use the configured Ollama host. The public build has no private API path enabled. Keep separate browser origins for public and private builds.

Report vulnerabilities privately to the repository owner. Avoid public issues containing personal data, access tokens or real application histories.
