# Security

Report a problem [in private](https://github.com/themetalfleece/yagram/security/advisories/new), and not as an issue. Say what someone could do with it and how to see it. Fixes go in the latest version.

What matters most here:

- **`yagram dev` starts an agent on your computer.** No other website and no other computer should be able to ask it anything, and no other website can show the page in a frame. If one can, that is a problem. Programs on the same computer can open the page and ask, as with any local dev server, so don't run it on a computer you share with people you don't trust.
- **The agent should only read.** `claude` and `codex` are started with their own limits. Hooks in your settings of Claude Code or in the repository's run as in any session. A command you name yourself has whatever rights it has.
- **A map's config is code**, which every command runs, as a build tool's config is. Running yagram in a repository you don't trust is not safe, and is no problem of yagram's.
