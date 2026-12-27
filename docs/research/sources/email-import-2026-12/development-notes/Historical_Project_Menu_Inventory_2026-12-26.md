# Historical Project Menu Inventory 2026-12-26

**Source email:** Меню проекта...  
**Date:** 2026-12-26T00:49:17Z  
**Source:** self-sent Gmail archive  
**Status:** historical design/specification material. Verify current repository state before treating proposed interfaces or implementation claims as current.

---

Обработка заняла 46s

Ты прав, бро. Я пропустил новые пункты, потому что смотрел `main`, а
последние изменения находятся в PR #57. Ещё пропустил перенос Concept
Blending в Research.

Сейчас сравнил оба реестра. Ниже полный статический список меню с учётом
[PR #57](https://github.com/egilyad/ai-os-new/pull/57?utm_source=chatgpt.com).
Новые относительно `main` пункты отмечены 🆕.

### 1\. Dashboard

* Overview

* Assistant

* Providers

* Knowledge

* Topic Graph

* Project OS Explorer

* Lenses

* Exceptions

* Memory Center

* Navigation Graph

* Graph Workbench

* Graph Studio

* Universal Graph

* Defect Map

* Crystals

* Junctions

* Synthesis

* Knowledge Generator

* Forum

* Builder

* Director

* Room

* Projects

* Channels

* Group Chat

* Scheduler

* Planner

* Autonomy

* Dyad

* SOP

* Run Queue

* 🆕 AI Graph Builder

### 2\. Budget

* Analytics

* Economics

* Budget

* Cost Analytics

* Cost Optimization

* Budget Alerts

* Costs

### 3\. Chat

* Chat

* Chat Sessions

* Session Hub

* Bookmarks

### 4\. Debates

* Debate Arena

* Debate Live

* Debate Rooms

* Debate Replay

* Tournament

* Audience

* Argument Graph

* Strategy Builder

* Debate Analysis

* Debate History

* Debates Manager

* Topics

* Debate Templates

* Debate Quality

* Quality Impact

* Experimental

* Scratchpad

### 5\. Debate Strategy

* Outcome Forecaster

* Minimax Planner

* Similarity

* Drift Detector

### 6\. Debate Techniques

* Cross Examination

* Delta Focusing

* Vulnerability Targeting

* Agreement Anchoring

* Graph Minimax

* Burden of Proof

* Consistency Check

* Credibility Scoring

* Causal Graph

* Pre-Publish Critic

* Fact Checking

* Epistemic Calibration

* Socratic Pivot

* Concession Engine

* Bayesian Judges

* DPO Sampler

* Critic

* Pivot

* Concession

* Triangulation

* Empathy

* Heat

* Sentinel

* Redundancy

* Replay

* Enthymeme

* Multi-Hop

* Bias Exploit

* Interrupt

* Frame

* Rhetorical Device

* Narrative Arc

* Abstraction Ladder

* Role Reversal

* Fog of War

* Evidence Revelation

* Humor

* Status Dynamics

* Style Matching

* Dynamic Persona

* Strategist

* Whisper Channels

* Alliance

* Prediction Market

* RTOM

* Strategy Fingerprint

* Objection Anticipation

* Evidence Triangulation

* Hegelian Synthesis

* Uncertainty Propagation

* Rhetoric Safety

* Blind Evaluation

* Bidding Time

* Adaptive Order

* Executable Evidence

* Hidden Incentives

* Semantic Blending

* Judge Deliberation

* Steelman

* Bayesian Judge

* Blind Eval

* Credibility

* Calibration

* Consistency

* Frame Tracker

* Stance Drift

* Insight Bus

* Entanglement

* Anchoring

* Belief Mining

* Expert Witness

* Rhetoric

* Bias Profiler

* Incentive Detector

* Stakeholder

* Persona Mixer

* BOP Tracker

* GOT Deliberation

* Shadow Opponent

* Adversarial Source

* Vulnerability Targeting

* Justification

* Logical Form

### 7\. Agents

* Agents

* 🆕 Agent Presence System

* Roles

* Roles Consortia

* SRE Agent

* Agent Journal

* Assistant Admin

* Mission Control

* Live Workspace

* Agent Marketplace

* Agent Comparison

* Agent Protocol

* Persona Marketplace

* Persona Picker

* Skills

* Leaderboard

* Meta Agent

### 8\. Diagnostics

* Log Browser

* Traces

* Router Trace

* Memory

* Health

* System Health

* Docs Health

* Pressure Map

* Runtime Pressure Map

* What If

* Dependency Graph

* Diagnostics

* State Inspector

* Performance Profiler

* Shadow

* Causal Debugger

* Counterfactual

* Observability Gaps Scanner

* Custom Metrics

### 9\. Wiki

* Wiki

* Wiki Brain

* 🆕 Knowledge Gap Discovery (KGD)

* Architecture Map

### 10\. Fleet

* Fleet

* Fleet Crews

* Fleet Councils

* Fleet Graphs

* Fleet Persona

* Fleet Interop

* Fleet Frontier

* Companies

* Issues

* Runs

* Agent Tasks

* Provenance

### 11\. Google AI

* Google Studio

* Google Cache

* Gemini Live

* Research Gemini

### 12\. Research

* Stochastic Search

* 🆕 Stochastic Exclusion Search (SES)

* 🆕 Role Stochastic Search (RSS)

* Research Engine

* 🆕 Enriched Knowledge (EK)

* 🆕 Topic Research System

* Research Cockpit

* Debate System Research

* Research Reports

* Research Advanced

* Hypothesis Generator

* 🆕 Concept Blending

* Rival Labs

* Rivals Catalog

Concept Blending перенесён сюда из Debate Techniques.

### 13\. Integrations

\- Workflows

### 14\. Tutorials

* Tutorials

* Template Sharing

### 15\. AI Providers

* Pools

* Groups

* Key Notes

* Rotations

* Session Bindings

* Smart Routing

* Routing

* Provider Dashboard

* Model Explorer

* Provider Marketplace

* Key Usage Analytics

* Groq Speed

* NVIDIA Enterprise

* OpenRouter

### 16\. System

* Tools

* Connectors

* MCP Servers

* Service Registry

* Topology Templates

* Cache

* Webhooks

* Plugin SDK

* Plugins

* Plugin Marketplace

* Guardians

* Adapters

* Portability

### 17\. Security

* Settings

* Policies

* Policy Editor

* Audit Log

* Config History

* Export / Import

* Time Machine

* Governance

* Guardrails

* Security Scan

* Approvals

### 18\. Memory

* Memory Palace

* Federated Memory

* Memory Export / Import

### 19\. Lab

* Eval Datasets

* Model Routing Experiments

* Playground

* A/B Testing

* Architecture Review

* Prompt Strategy Audit

* Simulation

* Governance Stress Test

### 20\. Other

* Editors

* Prompts

* Prompt Version History

* Batch Processing

* Team Collaboration

* Community Hub

* Voice Input

* Aquarium

* Contribution Graph

* Tasks

* Files

### 21\. Component Registry — новый раздел

\- 🆕 Component Registry

Это новый раздел паспортов компонентов, добавленный в PR #57.

### 22\. Plugins

Динамический раздел, формируемый через PluginHost.

Все восемь компонентов Gemini теперь учтены в соответствующих разделах меню:

| Компонент | Раздел |
| ----------------------- | --------- |
| SES | Research |
| Role Stochastic Search | Research |
| Concept Blending | Research |
| Knowledge Gap Discovery | Wiki |
| Enriched Knowledge | Research |
| Topic Research System | Research |
| Agent Presence System | Agents |
| AI Graph Builder | Dashboard |

Важно: список составлен по объединённой версии PR #57, а не только по
`main`. На момент проверки GitHub ещё показывает PR #57 открытым.

Источники: [главный реестр](
https://github.com/egilyad/ai-os-new/blob/feat/component-registry-core/src/route-registry.tsx?utm_source=chatgpt.com)
· [Component Registry](
https://github.com/egilyad/ai-os-new/blob/feat/component-registry-core/src/component-registry/registry.ts?utm_source=chatgpt.com
).
