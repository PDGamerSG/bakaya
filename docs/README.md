# Documentation

Where to find each part of the Bakaya documentation. Everything here describes the repository as it is. Statements cite the file they come from, and anything the repository does not record is marked "Not recorded in the repository".

## Start here

| Document | What it covers |
| --- | --- |
| [README](../README.md) | What Bakaya is, the team, the live link, how it works and the quick start |
| [Judge guide](../JUDGING.md) | Each scoring area mapped to a command, a file and the expected result |
| [User guide](user-guide.md) | Each page of the site and what it does |
| [Troubleshooting](TROUBLESHOOTING.md) | Setup, build and deploy problems |

## Suggested reading order

1. [README](../README.md): what the site does and the "How it works" diagram.
2. [User guide](user-guide.md): try the live site page by page.
3. [The law in code](LEGAL.md): the MSMED Act rules Bakaya computes and what is simulated.
4. [Architecture](ARCHITECTURE.md): how the parts connect and what is not built yet.
5. [Measured results](RESULTS.md): the evals and the ladder benchmark.
6. [Configuration](CONFIGURATION.md): the settings each part reads.

## Reference

| Document | What it covers |
| --- | --- |
| [Architecture](ARCHITECTURE.md) | The parts, outside services, the main requests, the data model and deployment |
| [The law in code](LEGAL.md) | The problem, the legal engine, the reminder ladder, WhatsApp and calling rules, the audit log, what is simulated |
| [Measured results](RESULTS.md) | Voice-note extraction, the offline fallback and the ladder benchmark, and how to rerun each |
| [Models and providers](PROVIDERS.md) | Which model does which job, the Gnani integration, sponsor integrations and the fallback order |
| [Configuration](CONFIGURATION.md) | Every environment variable, its default and what reads it |
| [HTTP API](../API.md) | Every route, its input and output; also served as OpenAPI 3.1 at `/api/openapi` |
| [Design](../DESIGN.md) | Colours, type, components and motion |
| [Deployment](operations/deployment.md) | Render, the domain, the scheduled workflows and logs |
| [Threat model](security/threat-model.md) | What data the app stores and sends, and how it is protected |
| [Test plan](testing/test-plan.md) | What is tested, how to run it and what CI runs |
| [Decision records](adr/README.md) | Why the main technical choices were made |
| [Glossary](glossary.md) | Legal, tax and product terms used in the code and the docs |
| [Business model](business-model.md) | Pricing and go-to-market |
| [Third-party notices](../THIRD_PARTY_NOTICES.md) | Fonts, packages and services, with their licenses |
