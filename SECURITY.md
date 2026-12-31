# Security

Pursuit is a local, single-user preview. Do not expose the API or Docker network to untrusted users. The local request header, host allowlist and absence of cross-origin permissions reduce accidental browser access. They are not authentication. Protect the machine, database volume, backups and .env. Data is stored unencrypted by the application.

Keep personal documents, OAuth client configuration and all tokens inside ignored locations. Use a dedicated Google account if practical. Revoke grants with the provider and remove local credentials to disconnect. Never put credentials in NEXT_PUBLIC variables. Inspect Git changes before publishing.

Listings and messages are untrusted data. They are rendered as text. Generated chat responses cannot invoke a submission endpoint. The model can reorder existing lines by index. Source-line verification has limited context and job parsing is heuristic. Validate eligibility, employer identity and advertised addresses before approving. The v1.2 UAT server rejects submission requests. Native OAuth requests Gmail read access. Protect private/gmail.token and private/client.json. Company research queries Google News with the company name. Optional ntfy.sh notifications disclose a count and topic to the service. Anyone with the topic can subscribe. Leave it off for local-only use.

Optional cloud chat sends listing excerpts and questions, interview answers or master résumé lines for AI reordering. Embeddings use the configured Ollama host. The public build has no private API path enabled. Keep separate browser origins for public and private builds.

The optional scanner reads trusted local YAML and a private .env. Only configure URLs you trust and have permission to access. Threads search sends your keywords to a third-party Apify actor. Classification sends listing fields and search preferences to the configured model provider. Discord receives selected match details and links. Use a private channel, keep the webhook secret and verify all links independently. A scanner run never needs mailbox access or a résumé. The SQLite cache, CSV and private workspace may contain contact details. Protect custom paths and exclude them from Git. See the [scanner guide](docs/SCANNER.md).

Use a dedicated private folder for the Malaysia scanner. Only put alerts there that you want to process. The scanner can send extracted job labels, recognized locations, board names, listing URLs and derived IDs to the configured classifier. Labels can contain personal information. Keep Gmail polling off unless you want automatic imports. Adaptive ranking uses local votes and tracked stages. Disabling it preserves history.

Report vulnerabilities privately to the repository owner. Avoid public issues containing personal data, access tokens or real application histories.
