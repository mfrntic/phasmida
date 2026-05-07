---
stepsCompleted: [1]
inputDocuments: []
session_topic: 'Design scene engine and scene programming model for 24/7 RGB terrarium control in Phasmida'
session_goals: 'Define worker placement and runtime model; define simplest-but-powerful scene DSL (JSON/YAML); define ownership model (global + user scenes); define 24h timeline rules and operational guidance for always-on execution'
selected_approach: ''
techniques_used: []
ideas_generated: []
context_file: ''
---

# Brainstorming Session Results

**Facilitator:** Marko
**Date:** 2026-05-07

## Session Overview

**Topic:** Design scene engine and scene programming model for 24/7 RGB terrarium control in Phasmida.

**Goals:**
- Decide where the scene worker should run (inside API process, dedicated API worker process, or web-side orchestration only for authoring).
- Define a scene format that is easy to author but expressive enough for complex day-cycle behavior.
- Support both global scenes and user-owned scenes (sharing deferred to a later phase).
- Establish clear 24-hour scheduling semantics and constraints.
- Define practical operational guidance for a 24/7 worker lifecycle outside user interactions.

### Session Setup

User highlighted uncertainty around architecture fit with current project structure and asked for guided discussion rather than immediate fixed answers. User preference is a practical model: simplest possible authoring experience, but with enough power for real terrarium lighting programs.
