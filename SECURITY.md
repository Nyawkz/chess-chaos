# Security Policy

Chess Chaos is a public, client-side application. Please do not publish exploitable vulnerabilities in public issues.

## Reporting a vulnerability

Use GitHub's private **Report a vulnerability** option in the repository's Security tab. Include the affected commit, reproduction steps, and impact. Do not include passwords, access tokens, or other secrets in the report.

## Scope

The project uses GitHub Pages for static hosting and Supabase Auth/Postgres for accounts and player profiles. The browser only contains the Supabase publishable key; privileged server keys must never be committed or shipped to the client.
