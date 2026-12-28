# Public Demo feature-card descriptions — Pass 139

Date: 2026-12-28  
Base commit: `a4fea576c1c51a8b7acd85ae4465f1e5d9e96cc5`

## Scope

Continued the conservative feature-copy audit for the 282-item public Demo navigation. The current source of navigation identity and grouping is the workspace placement snapshot; route registries supply route identifiers and their localization keys. This pass did not infer runtime behavior from route IDs alone.

## Added reviewed descriptions

Added 20 additional feature-specific entries covering:

- Work surfaces: Bookmarks, Scratchpad, Live Workspace, Tools, Editors, Aquarium and Files.
- Execution surfaces: Standard Operating Procedures, Run Queue, Issues, Runs, Agent Tasks, Workflows and Batch Processing.
- Communication surfaces: Forum, Room, Channels, Group Chat, Chat, Chat Sessions and Session Hub.

The copy describes each area's apparent product scope and avoids claims about actual live data, persistence, scheduling or execution.

## Totals

The curated feature-specific set now contains 42 IDs. All 282 navigation entries continue to receive a label, description and one of the existing safe presentation statuses. Unreviewed entries keep the conservative generic explanation.

## Safety and compatibility

No route IDs, route paths, placements, workspace order or runtime capability decisions changed. The public Demo still does not mount operational panels or connect to local processes, provider credentials, file systems, plugin activation or live session state. The Desktop Sidebar is untouched.

## Verification

Updated the item-presentation tests to require 42 reviewed IDs and check coverage of work, execution and communication groups, while preserving full 282-item coverage. Tests were added but not executed in this GitHub API-only pass; exact-SHA CI status must be checked separately.
