# Photo Match: notes for Claude

A memory match game with your own photos, NASA's pictures and calming nature photos. Plain HTML, CSS and JavaScript with no build step, published on GitHub Pages from `main`. The README describes every feature; keep it current when a feature changes, and bump the version in `sw.js` with every change.

## Docs live in Notion
Notion is the master copy of every Markdown file in this project: README, CLAUDE.md, ROADMAP, `docs/` and any other `.md` file. Scott reads and edits them in his **Claude Projects › Project Docs** database in Notion (data source `collection://438f3e50-5ea3-81b5-bf59-000bbbfe8aa9`): one page per file, with **Project** set to **Photo Match** and **Path** set to the file's path in this repo.
- **Start of a session that changes this project:** bring in Scott's Notion edits first. Query Project Docs for this project and update any file whose page changed since the file's last commit.
- **New Markdown file** (a ROADMAP, a plan, notes, anything `.md`): create its Project Docs page first, then write the file to match it. A new `.md` file isn't done until its page exists, and it's never committed without one.
- **Changed Markdown file:** update its Notion page before you commit, then commit the file with the work. Never commit a doc change that isn't in Notion.
- If Notion can't be reached, tell Scott and leave the doc uncommitted until it's in Notion.
- On Scott's Mac, `~/Projects/.notion-sync/SYNC.md` has the steps and a helper that does them. In a cloud session, use the Notion connector.
