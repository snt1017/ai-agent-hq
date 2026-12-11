# Security policy

Report suspected vulnerabilities privately to the repository owner through GitHub private vulnerability reporting when enabled, or request a private contact channel from the maintainer. Include the affected version, impact and a minimal sanitized reproduction. Keep credentials and private conversation content out of public reports.

The initial release is a single-director workspace for trusted operators. Bind services to loopback and put remote access behind HTTPS. Model outputs and external tool results are untrusted data. Permission changes are director operations. Pull requests run on isolated hosted CI without deployment credentials. A maintainer reviews authenticated provider tests separately.
