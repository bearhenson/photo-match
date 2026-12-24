# 0004. Claude works here in Ponytail mode

Date: 2026-12-24 · Status: Accepted

## Context
Scott asked to turn on Ponytail, which steers Claude towards the smallest change that fully solves a task. It normally installs as a Claude Code plugin, but cloud threads in a Claude project don't load plugins or hooks from a repository's settings. Adding the plugin to Scott's Claude account would turn it on for every project, not only this one.

## Decision
We keep Ponytail's own rules file in the repository at `.claude/rules/ponytail.md`, copied from version 5.4.0. Claude reads it at the start of every session here, in the cloud and on the Mac.

## Consequences
- Nothing to install, no outside code runs, and only Photo Match is affected.
- The `/ponytail` commands, such as `/ponytail-review`, aren't included. They need the full plugin.
- Updates don't arrive by themselves, so copy the file again to pick up a newer version.
- To turn it off, delete the file. If the full plugin is ever added, delete the file too, so the rules don't load twice.
