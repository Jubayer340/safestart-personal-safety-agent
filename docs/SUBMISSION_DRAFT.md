# Fly.io Hack-mas submission draft

Project name: SafeStart Personal Safety Agent

Builder: Jubayer Hossain

Code link: TO_ADD_PUBLIC_GITHUB_REPO_URL

Demo link: TO_ADD_PUBLIC_SPRITE_URL

Social post link: TO_ADD_X_POST_URL

Short description:

SafeStart is a personal safety agent living on a Fly Sprite. It checks suspicious links and messages, remembers owner facts, tracks safety reminders and reads GitHub notifications and assigned issues through the Sprites GitHub connector. The GitHub token never enters the Sprite. The gateway attaches the credential server side after checking the connector access policy.

What to verify before submitting:

- Public Sprite URL loads without login
- Connector badge says GitHub connector connected
- GitHub safety brief shows real profile data from the connector
- Scam checker sample returns high risk
- Memory command saves and recalls a fact
- Reminder command creates a task
- Code repository is public
- Social post tags @flydotio
- Submission is sent before midnight PST on January 1, 2027

Honest limits:

- Scam score is rule based guidance, not a guarantee
- GitHub data is live only after the GitHub connector is connected and granted to the Sprite
- No model subscription is required for the core agent logic
