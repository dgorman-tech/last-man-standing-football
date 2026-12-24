# Reporting a vulnerability

On the upstream GitHub repository, choose **Security → Report a vulnerability**. Send the affected version, impact and the smallest reproduction you can make with fictional data. Leave out PINs, keys, session cookies, invite links and database dumps.

If the button is missing, open an issue asking the maintainers to enable private vulnerability reporting. Give no details there. Wait for the private route before sharing anything sensitive. For an incident on someone else’s installation, contact its operator privately too.

Maintainers will check the report, discuss a fix privately and agree on disclosure with the reporter. Security fixes target the current main branch. Please give operators time to update.

## Running a league

Use HTTPS and keep the database, signing keys, PIN secret and scheduler secret private. Never share a browser trace or server log without reviewing it first. Recovery links grant account access. Keep them out of access logs and analytics. See [hosting](docs/self-hosting.md).
