// Placement snapshot from Pass 47. Feature IDs are not necessarily route IDs.
// Technique entries remain children of the techniques tab. No routing side effects.
export interface FeaturePlacement {
    readonly id: string;
    readonly kind: 'static-route' | 'generated-technique' | 'component-passport';
    readonly path: string | null;
}
export interface NavigationTabPlacement {
    readonly workspaceId: string;
    readonly tabId: string;
    readonly label: string;
    /** Existing registry route used when opening the workspace hub card. */
    readonly entryRouteId?: string;
    readonly features: readonly FeaturePlacement[];
}
export const NAVIGATION_PLACEMENTS: readonly NavigationTabPlacement[] = [
  {
    "workspaceId": "workspace",
    "tabId": "home",
    "entryRouteId": "assistant",
    "label": "Обзор",
    "features": [
      {
        "id": "dashboard",
        "kind": "static-route",
        "path": "/"
      }
    ]
  },
  {
    "workspaceId": "workspace",
    "tabId": "assistant",
    "label": "Ассистент",
    "features": [
      {
        "id": "assistant",
        "kind": "static-route",
        "path": "/assistant"
      }
    ]
  },
  {
    "workspaceId": "workspace",
    "tabId": "work",
    "label": "Работа",
    "features": [
      {
        "id": "director",
        "kind": "static-route",
        "path": "/director"
      },
      {
        "id": "projects",
        "kind": "static-route",
        "path": "/projects"
      },
      {
        "id": "bookmarks",
        "kind": "static-route",
        "path": "/bookmarks"
      },
      {
        "id": "scratchpad",
        "kind": "static-route",
        "path": "/scratchpad"
      },
      {
        "id": "live",
        "kind": "static-route",
        "path": "/live"
      },
      {
        "id": "tools",
        "kind": "static-route",
        "path": "/tools"
      },
      {
        "id": "editors",
        "kind": "static-route",
        "path": "/editors"
      },
      {
        "id": "aquarium",
        "kind": "static-route",
        "path": "/aquarium"
      },
      {
        "id": "files",
        "kind": "static-route",
        "path": "/files"
      }
    ]
  },
  {
    "workspaceId": "workspace",
    "tabId": "execution",
    "label": "Задачи и процессы",
    "features": [
      {
        "id": "scheduler",
        "kind": "static-route",
        "path": "/scheduler"
      },
      {
        "id": "planner",
        "kind": "static-route",
        "path": "/planner"
      },
      {
        "id": "sop",
        "kind": "static-route",
        "path": "/sop"
      },
      {
        "id": "run-queue",
        "kind": "static-route",
        "path": "/run-queue"
      },
      {
        "id": "issues",
        "kind": "static-route",
        "path": "/issues"
      },
      {
        "id": "runs",
        "kind": "static-route",
        "path": "/runs"
      },
      {
        "id": "agent-tasks",
        "kind": "static-route",
        "path": "/agent-tasks"
      },
      {
        "id": "workflows",
        "kind": "static-route",
        "path": "/workflows"
      },
      {
        "id": "batch",
        "kind": "static-route",
        "path": "/batch"
      },
      {
        "id": "tasks",
        "kind": "static-route",
        "path": "/tasks"
      }
    ]
  },
  {
    "workspaceId": "workspace",
    "tabId": "communication",
    "label": "Коммуникации",
    "features": [
      {
        "id": "forum",
        "kind": "static-route",
        "path": "/forum"
      },
      {
        "id": "room",
        "kind": "static-route",
        "path": "/room"
      },
      {
        "id": "channels",
        "kind": "static-route",
        "path": "/channels"
      },
      {
        "id": "group-chat",
        "kind": "static-route",
        "path": "/group-chat"
      },
      {
        "id": "chat",
        "kind": "static-route",
        "path": "/chat"
      },
      {
        "id": "chat-sessions",
        "kind": "static-route",
        "path": "/chat-sessions"
      },
      {
        "id": "session-hub",
        "kind": "static-route",
        "path": "/session-hub"
      },
      {
        "id": "team-collaboration",
        "kind": "static-route",
        "path": "/team-collaboration"
      },
      {
        "id": "community-hub",
        "kind": "static-route",
        "path": "/community-hub"
      }
    ]
  },
  {
    "workspaceId": "workspace",
    "tabId": "voice-live",
    "label": "Live и голос",
    "features": [
      {
        "id": "gemini-live",
        "kind": "static-route",
        "path": "/gemini-live"
      },
      {
        "id": "voice-input",
        "kind": "static-route",
        "path": "/voice-input"
      }
    ]
  },
  {
    "workspaceId": "cognitive-lab",
    "tabId": "debate-studio",
    "entryRouteId": "debate",
    "label": "Дебаты и синтез",
    "features": [
      {
        "id": "synthesis",
        "kind": "static-route",
        "path": "/synthesis"
      },
      {
        "id": "dyad",
        "kind": "static-route",
        "path": "/dyad"
      },
      {
        "id": "debate",
        "kind": "static-route",
        "path": "/debate"
      },
      {
        "id": "debate-live",
        "kind": "static-route",
        "path": "/debate-live"
      },
      {
        "id": "debate-workspace",
        "kind": "static-route",
        "path": "/debate-workspace"
      },
      {
        "id": "debate-replay",
        "kind": "static-route",
        "path": "/debate-replay"
      },
      {
        "id": "debate-tournament",
        "kind": "static-route",
        "path": "/debate-tournament"
      },
      {
        "id": "audience",
        "kind": "static-route",
        "path": "/audience"
      },
      {
        "id": "argument-graph",
        "kind": "static-route",
        "path": "/argument-graph"
      },
      {
        "id": "strategy-builder",
        "kind": "static-route",
        "path": "/strategy-builder"
      },
      {
        "id": "debate-analysis",
        "kind": "static-route",
        "path": "/debate-analysis"
      },
      {
        "id": "debate-history",
        "kind": "static-route",
        "path": "/debate-history"
      },
      {
        "id": "debates-manager",
        "kind": "static-route",
        "path": "/debates-manager"
      },
      {
        "id": "topics",
        "kind": "static-route",
        "path": "/topics"
      },
      {
        "id": "debate-templates",
        "kind": "static-route",
        "path": "/debate-templates"
      },
      {
        "id": "debate-quality",
        "kind": "static-route",
        "path": "/debate-quality"
      },
      {
        "id": "quality-impact",
        "kind": "static-route",
        "path": "/quality-impact"
      }
    ]
  },
  {
    "workspaceId": "cognitive-lab",
    "tabId": "reasoning",
    "label": "Рассуждение и эпистемика",
    "features": [
      {
        "id": "experimental",
        "kind": "static-route",
        "path": "/experimental"
      },
      {
        "id": "steelman",
        "kind": "static-route",
        "path": "/steelman"
      },
      {
        "id": "bayesian-judge",
        "kind": "static-route",
        "path": "/bayesian-judge"
      },
      {
        "id": "blind-eval",
        "kind": "static-route",
        "path": "/blind-eval"
      },
      {
        "id": "credibility",
        "kind": "static-route",
        "path": "/credibility"
      },
      {
        "id": "calibration",
        "kind": "static-route",
        "path": "/calibration"
      },
      {
        "id": "consistency",
        "kind": "static-route",
        "path": "/consistency"
      },
      {
        "id": "frame-tracker",
        "kind": "static-route",
        "path": "/frame-tracker"
      },
      {
        "id": "stance-drift",
        "kind": "static-route",
        "path": "/stance-drift"
      },
      {
        "id": "insight-bus",
        "kind": "static-route",
        "path": "/insight-bus"
      },
      {
        "id": "entanglement",
        "kind": "static-route",
        "path": "/entanglement"
      },
      {
        "id": "anchoring",
        "kind": "static-route",
        "path": "/anchoring"
      },
      {
        "id": "belief-mining",
        "kind": "static-route",
        "path": "/belief-mining"
      },
      {
        "id": "expert-witness",
        "kind": "static-route",
        "path": "/expert-witness"
      },
      {
        "id": "rhetoric",
        "kind": "static-route",
        "path": "/rhetoric"
      },
      {
        "id": "bias-profiler",
        "kind": "static-route",
        "path": "/bias-profiler"
      },
      {
        "id": "incentive-detector",
        "kind": "static-route",
        "path": "/incentive-detector"
      },
      {
        "id": "stakeholder",
        "kind": "static-route",
        "path": "/stakeholder"
      },
      {
        "id": "persona-mixer",
        "kind": "static-route",
        "path": "/persona-mixer"
      },
      {
        "id": "bop-tracker",
        "kind": "static-route",
        "path": "/bop-tracker"
      },
      {
        "id": "got-deliberation",
        "kind": "static-route",
        "path": "/got-deliberation"
      },
      {
        "id": "shadow-opponent",
        "kind": "static-route",
        "path": "/shadow-opponent"
      },
      {
        "id": "adversarial-source",
        "kind": "static-route",
        "path": "/adversarial-source"
      },
      {
        "id": "vuln-targeting",
        "kind": "static-route",
        "path": "/vuln-targeting"
      },
      {
        "id": "justification",
        "kind": "static-route",
        "path": "/justification"
      },
      {
        "id": "logical-form",
        "kind": "static-route",
        "path": "/logical-form"
      },
      {
        "id": "what-if",
        "kind": "static-route",
        "path": "/what-if"
      },
      {
        "id": "counterfactual",
        "kind": "static-route",
        "path": "/counterfactual"
      },
      {
        "id": "simulation",
        "kind": "static-route",
        "path": "/simulation"
      },
      {
        "id": "gov-stress-test",
        "kind": "static-route",
        "path": "/gov-stress-test"
      }
    ]
  },
  {
    "workspaceId": "cognitive-lab",
    "tabId": "research",
    "label": "Исследования и открытия",
    "features": [
      {
        "id": "knowledge-generator",
        "kind": "static-route",
        "path": "/knowledge-generator"
      },
      {
        "id": "research-gemini",
        "kind": "static-route",
        "path": "/research-gemini"
      },
      {
        "id": "stochastic-search",
        "kind": "static-route",
        "path": "/stochastic-search"
      },
      {
        "id": "stochastic-exclusion-search",
        "kind": "static-route",
        "path": "/stochastic-exclusion-search"
      },
      {
        "id": "role-stochastic-search",
        "kind": "static-route",
        "path": "/role-stochastic-search"
      },
      {
        "id": "research-engine",
        "kind": "static-route",
        "path": "/research-engine"
      },
      {
        "id": "component-enriched-knowledge",
        "kind": "static-route",
        "path": "/component-enriched-knowledge"
      },
      {
        "id": "topic-research",
        "kind": "static-route",
        "path": "/topic-research"
      },
      {
        "id": "concept-blender",
        "kind": "static-route",
        "path": "/concept-blender"
      },
      {
        "id": "research-cockpit",
        "kind": "static-route",
        "path": "/research-cockpit"
      },
      {
        "id": "debate-system-research",
        "kind": "static-route",
        "path": "/debate-system-research"
      },
      {
        "id": "research-reports",
        "kind": "static-route",
        "path": "/research-reports"
      },
      {
        "id": "research-advanced",
        "kind": "static-route",
        "path": "/research-advanced"
      },
      {
        "id": "hypothesis-gen",
        "kind": "static-route",
        "path": "/hypothesis-gen"
      },
      {
        "id": "rival-labs",
        "kind": "static-route",
        "path": "/rival-labs"
      },
      {
        "id": "rivals-catalog",
        "kind": "static-route",
        "path": "/rivals-catalog"
      },
      {
        "id": "eval-datasets",
        "kind": "static-route",
        "path": "/eval-datasets"
      },
      {
        "id": "routing-experiments",
        "kind": "static-route",
        "path": "/routing-experiments"
      },
      {
        "id": "playground",
        "kind": "static-route",
        "path": "/playground"
      },
      {
        "id": "ab-testing",
        "kind": "static-route",
        "path": "/ab-testing"
      },
      {
        "id": "prompt-audit",
        "kind": "static-route",
        "path": "/prompt-audit"
      }
    ]
  },
  {
    "workspaceId": "cognitive-lab",
    "tabId": "strategy",
    "label": "Стратегия и прогнозирование",
    "features": [
      {
        "id": "outcome-forecaster",
        "kind": "static-route",
        "path": "/outcome-forecaster"
      },
      {
        "id": "minimax-planner",
        "kind": "static-route",
        "path": "/minimax-planner"
      },
      {
        "id": "similarity",
        "kind": "static-route",
        "path": "/similarity"
      },
      {
        "id": "drift-detector",
        "kind": "static-route",
        "path": "/drift-detector"
      }
    ]
  },
  {
    "workspaceId": "cognitive-lab",
    "tabId": "techniques",
    "label": "Библиотека техник",
    "features": [
      {
        "id": "cross-examination",
        "kind": "generated-technique",
        "path": "/cross-examination"
      },
      {
        "id": "delta-focusing",
        "kind": "generated-technique",
        "path": "/delta-focusing"
      },
      {
        "id": "vulnerability-targeting",
        "kind": "generated-technique",
        "path": "/vulnerability-targeting"
      },
      {
        "id": "agreement-anchoring",
        "kind": "generated-technique",
        "path": "/agreement-anchoring"
      },
      {
        "id": "graph-minimax",
        "kind": "generated-technique",
        "path": "/graph-minimax"
      },
      {
        "id": "burden-of-proof",
        "kind": "generated-technique",
        "path": "/burden-of-proof"
      },
      {
        "id": "consistency-check",
        "kind": "generated-technique",
        "path": "/consistency-check"
      },
      {
        "id": "credibility-scoring",
        "kind": "generated-technique",
        "path": "/credibility-scoring"
      },
      {
        "id": "causal-graph",
        "kind": "generated-technique",
        "path": "/causal-graph"
      },
      {
        "id": "pre-publish-critic",
        "kind": "generated-technique",
        "path": "/pre-publish-critic"
      },
      {
        "id": "fact-checking",
        "kind": "generated-technique",
        "path": "/fact-checking"
      },
      {
        "id": "epistemic-calibration",
        "kind": "generated-technique",
        "path": "/epistemic-calibration"
      },
      {
        "id": "socratic-pivot",
        "kind": "generated-technique",
        "path": "/socratic-pivot"
      },
      {
        "id": "concession-engine",
        "kind": "generated-technique",
        "path": "/concession-engine"
      },
      {
        "id": "bayesian-judges",
        "kind": "generated-technique",
        "path": "/bayesian-judges"
      },
      {
        "id": "dpo-sampler",
        "kind": "generated-technique",
        "path": "/dpo-sampler"
      },
      {
        "id": "critic",
        "kind": "generated-technique",
        "path": "/critic"
      },
      {
        "id": "pivot",
        "kind": "generated-technique",
        "path": "/pivot"
      },
      {
        "id": "concession",
        "kind": "generated-technique",
        "path": "/concession"
      },
      {
        "id": "triangulation",
        "kind": "generated-technique",
        "path": "/triangulation"
      },
      {
        "id": "empathy",
        "kind": "generated-technique",
        "path": "/empathy"
      },
      {
        "id": "heat",
        "kind": "generated-technique",
        "path": "/heat"
      },
      {
        "id": "sentinel",
        "kind": "generated-technique",
        "path": "/sentinel"
      },
      {
        "id": "redundancy",
        "kind": "generated-technique",
        "path": "/redundancy"
      },
      {
        "id": "replay",
        "kind": "generated-technique",
        "path": "/replay"
      },
      {
        "id": "enthymeme",
        "kind": "generated-technique",
        "path": "/enthymeme"
      },
      {
        "id": "multi-hop",
        "kind": "generated-technique",
        "path": "/multi-hop"
      },
      {
        "id": "bias-exploit",
        "kind": "generated-technique",
        "path": "/bias-exploit"
      },
      {
        "id": "interrupt",
        "kind": "generated-technique",
        "path": "/interrupt"
      },
      {
        "id": "frame",
        "kind": "generated-technique",
        "path": "/frame"
      },
      {
        "id": "rhetorical-device",
        "kind": "generated-technique",
        "path": "/rhetorical-device"
      },
      {
        "id": "narrative-arc",
        "kind": "generated-technique",
        "path": "/narrative-arc"
      },
      {
        "id": "abstraction-ladder",
        "kind": "generated-technique",
        "path": "/abstraction-ladder"
      },
      {
        "id": "role-reversal",
        "kind": "generated-technique",
        "path": "/role-reversal"
      },
      {
        "id": "fog-of-war",
        "kind": "generated-technique",
        "path": "/fog-of-war"
      },
      {
        "id": "evidence-revelation",
        "kind": "generated-technique",
        "path": "/evidence-revelation"
      },
      {
        "id": "humor",
        "kind": "generated-technique",
        "path": "/humor"
      },
      {
        "id": "status-dynamics",
        "kind": "generated-technique",
        "path": "/status-dynamics"
      },
      {
        "id": "style-matching",
        "kind": "generated-technique",
        "path": "/style-matching"
      },
      {
        "id": "dynamic-persona",
        "kind": "generated-technique",
        "path": "/dynamic-persona"
      },
      {
        "id": "strategist",
        "kind": "generated-technique",
        "path": "/strategist"
      },
      {
        "id": "whisper-channels",
        "kind": "generated-technique",
        "path": "/whisper-channels"
      },
      {
        "id": "alliance",
        "kind": "generated-technique",
        "path": "/alliance"
      },
      {
        "id": "prediction-market",
        "kind": "generated-technique",
        "path": "/prediction-market"
      },
      {
        "id": "rtom",
        "kind": "generated-technique",
        "path": "/rtom"
      },
      {
        "id": "strategy-fingerprint",
        "kind": "generated-technique",
        "path": "/strategy-fingerprint"
      },
      {
        "id": "objection-anticipation",
        "kind": "generated-technique",
        "path": "/objection-anticipation"
      },
      {
        "id": "evidence-triangulation",
        "kind": "generated-technique",
        "path": "/evidence-triangulation"
      },
      {
        "id": "hegelian-synthesis",
        "kind": "generated-technique",
        "path": "/hegelian-synthesis"
      },
      {
        "id": "uncertainty-propagation",
        "kind": "generated-technique",
        "path": "/uncertainty-propagation"
      },
      {
        "id": "rhetoric-safety",
        "kind": "generated-technique",
        "path": "/rhetoric-safety"
      },
      {
        "id": "blind-evaluation",
        "kind": "generated-technique",
        "path": "/blind-evaluation"
      },
      {
        "id": "bidding-time",
        "kind": "generated-technique",
        "path": "/bidding-time"
      },
      {
        "id": "adaptive-order",
        "kind": "generated-technique",
        "path": "/adaptive-order"
      },
      {
        "id": "executable-evidence",
        "kind": "generated-technique",
        "path": "/executable-evidence"
      },
      {
        "id": "hidden-incentives",
        "kind": "generated-technique",
        "path": "/hidden-incentives"
      },
      {
        "id": "semantic-blending",
        "kind": "generated-technique",
        "path": "/semantic-blending"
      },
      {
        "id": "judge-deliberation",
        "kind": "generated-technique",
        "path": "/judge-deliberation"
      }
    ]
  },
  {
    "workspaceId": "cognitive-lab",
    "tabId": "builder",
    "label": "Конструктор",
    "features": [
      {
        "id": "builder",
        "kind": "static-route",
        "path": "/builder"
      }
    ]
  },
  {
    "workspaceId": "agents",
    "tabId": "directory",
    "entryRouteId": "agents",
    "label": "Каталог и идентичность",
    "features": [
      {
        "id": "agents",
        "kind": "static-route",
        "path": "/agents"
      },
      {
        "id": "roles",
        "kind": "static-route",
        "path": "/roles"
      },
      {
        "id": "agent-comparison",
        "kind": "static-route",
        "path": "/agent-comparison"
      },
      {
        "id": "agent-protocol",
        "kind": "static-route",
        "path": "/agent-protocol"
      },
      {
        "id": "persona-picker",
        "kind": "static-route",
        "path": "/persona-picker"
      },
      {
        "id": "skills",
        "kind": "static-route",
        "path": "/skills"
      }
    ]
  },
  {
    "workspaceId": "agents",
    "tabId": "runtime",
    "label": "Работа агентов",
    "features": [
      {
        "id": "autonomy",
        "kind": "static-route",
        "path": "/autonomy"
      },
      {
        "id": "presence",
        "kind": "static-route",
        "path": "/presence"
      },
      {
        "id": "agent-journal",
        "kind": "static-route",
        "path": "/agent-journal"
      },
      {
        "id": "assistant-admin",
        "kind": "static-route",
        "path": "/assistant-admin"
      },
      {
        "id": "mission",
        "kind": "static-route",
        "path": "/mission"
      },
      {
        "id": "meta-agent",
        "kind": "static-route",
        "path": "/meta-agent"
      }
    ]
  },
  {
    "workspaceId": "agents",
    "tabId": "teams",
    "label": "Команды и флот",
    "features": [
      {
        "id": "roles-consortia",
        "kind": "static-route",
        "path": "/roles-consortia"
      },
      {
        "id": "fleet",
        "kind": "static-route",
        "path": "/fleet"
      },
      {
        "id": "fleet-crews",
        "kind": "static-route",
        "path": "/fleet-crews"
      },
      {
        "id": "fleet-councils",
        "kind": "static-route",
        "path": "/fleet-councils"
      },
      {
        "id": "fleet-graphs",
        "kind": "static-route",
        "path": "/fleet-graphs"
      },
      {
        "id": "fleet-persona",
        "kind": "static-route",
        "path": "/fleet-persona"
      },
      {
        "id": "fleet-interop",
        "kind": "static-route",
        "path": "/fleet-interop"
      },
      {
        "id": "fleet-frontier",
        "kind": "static-route",
        "path": "/fleet-frontier"
      },
      {
        "id": "companies",
        "kind": "static-route",
        "path": "/companies"
      }
    ]
  },
  {
    "workspaceId": "agents",
    "tabId": "ecosystem",
    "label": "Экосистема",
    "features": [
      {
        "id": "agent-marketplace",
        "kind": "static-route",
        "path": "/agent-marketplace"
      },
      {
        "id": "persona-marketplace",
        "kind": "static-route",
        "path": "/persona-marketplace"
      },
      {
        "id": "leaderboard",
        "kind": "static-route",
        "path": "/leaderboard"
      }
    ]
  },
  {
    "workspaceId": "knowledge",
    "tabId": "library",
    "entryRouteId": "knowledge",
    "label": "База знаний",
    "features": [
      {
        "id": "knowledge",
        "kind": "static-route",
        "path": "/knowledge"
      },
      {
        "id": "wiki",
        "kind": "static-route",
        "path": "/wiki"
      },
      {
        "id": "wiki-brain",
        "kind": "static-route",
        "path": "/wiki-brain"
      },
      {
        "id": "knowledge-gap-discovery",
        "kind": "static-route",
        "path": "/knowledge-gap-discovery"
      },
      {
        "id": "provenance",
        "kind": "static-route",
        "path": "/provenance"
      },
      {
        "id": "tutorials",
        "kind": "static-route",
        "path": "/tutorials"
      }
    ]
  },
  {
    "workspaceId": "knowledge",
    "tabId": "graphs",
    "label": "Графы знаний",
    "features": [
      {
        "id": "ai-graph-builder",
        "kind": "static-route",
        "path": "/ai-graph-builder"
      },
      {
        "id": "topic-graph",
        "kind": "static-route",
        "path": "/topic-graph"
      },
      {
        "id": "nav-graph",
        "kind": "static-route",
        "path": "/nav-graph"
      },
      {
        "id": "graph-studio",
        "kind": "static-route",
        "path": "/graph-studio"
      },
      {
        "id": "universal-graph",
        "kind": "static-route",
        "path": "/universal-graph"
      },
      {
        "id": "crystals",
        "kind": "static-route",
        "path": "/crystals"
      },
      {
        "id": "junctions",
        "kind": "static-route",
        "path": "/junctions"
      }
    ]
  },
  {
    "workspaceId": "knowledge",
    "tabId": "memory",
    "label": "Память",
    "features": [
      {
        "id": "memory-center",
        "kind": "static-route",
        "path": "/memory-center"
      },
      {
        "id": "memory",
        "kind": "static-route",
        "path": "/memory"
      },
      {
        "id": "memory-palace",
        "kind": "static-route",
        "path": "/memory-palace"
      },
      {
        "id": "federated-memory",
        "kind": "static-route",
        "path": "/federated-memory"
      },
      {
        "id": "memory-export-import",
        "kind": "static-route",
        "path": "/memory-export-import"
      }
    ]
  },
  {
    "workspaceId": "engineering",
    "tabId": "architecture",
    "entryRouteId": "project-os",
    "label": "Архитектура и проект",
    "features": [
      {
        "id": "project-os",
        "kind": "static-route",
        "path": "/project-os"
      },
      {
        "id": "dependency-map",
        "kind": "static-route",
        "path": "/dependency-map"
      },
      {
        "id": "architecture-map",
        "kind": "static-route",
        "path": "/architecture-map"
      },
      {
        "id": "service-registry",
        "kind": "static-route",
        "path": "/service-registry"
      },
      {
        "id": "topology-templates",
        "kind": "static-route",
        "path": "/topology-templates"
      },
      {
        "id": "arch-review",
        "kind": "static-route",
        "path": "/arch-review"
      },
      {
        "id": "contribution-graph",
        "kind": "static-route",
        "path": "/contribution-graph"
      },
      {
        "id": "component-registry",
        "kind": "component-passport",
        "path": "/component-registry"
      }
    ]
  },
  {
    "workspaceId": "engineering",
    "tabId": "observability",
    "label": "Наблюдаемость",
    "features": [
      {
        "id": "graph-workbench",
        "kind": "static-route",
        "path": "/graph-workbench"
      },
      {
        "id": "defect-map",
        "kind": "static-route",
        "path": "/defect-map"
      },
      {
        "id": "logs",
        "kind": "static-route",
        "path": "/logs"
      },
      {
        "id": "debugger",
        "kind": "static-route",
        "path": "/debugger"
      },
      {
        "id": "router-trace",
        "kind": "static-route",
        "path": "/router-trace"
      },
      {
        "id": "health",
        "kind": "static-route",
        "path": "/health"
      },
      {
        "id": "system-health",
        "kind": "static-route",
        "path": "/system-health"
      },
      {
        "id": "docs-health",
        "kind": "static-route",
        "path": "/docs-health"
      },
      {
        "id": "pressure",
        "kind": "static-route",
        "path": "/pressure"
      },
      {
        "id": "runtime-pressure",
        "kind": "static-route",
        "path": "/runtime-pressure"
      },
      {
        "id": "diagnostics",
        "kind": "static-route",
        "path": "/diagnostics"
      },
      {
        "id": "state-inspector",
        "kind": "static-route",
        "path": "/state-inspector"
      },
      {
        "id": "performance-profiler",
        "kind": "static-route",
        "path": "/performance-profiler"
      },
      {
        "id": "shadow",
        "kind": "static-route",
        "path": "/shadow"
      },
      {
        "id": "causal-debugger",
        "kind": "static-route",
        "path": "/causal-debugger"
      },
      {
        "id": "obs-gaps",
        "kind": "static-route",
        "path": "/obs-gaps"
      },
      {
        "id": "custom-metrics",
        "kind": "static-route",
        "path": "/custom-metrics"
      }
    ]
  },
  {
    "workspaceId": "engineering",
    "tabId": "reliability",
    "label": "Надёжность и SRE",
    "features": [
      {
        "id": "lenses",
        "kind": "static-route",
        "path": "/lenses"
      },
      {
        "id": "exceptions",
        "kind": "static-route",
        "path": "/exceptions"
      },
      {
        "id": "sre",
        "kind": "static-route",
        "path": "/sre"
      }
    ]
  },
  {
    "workspaceId": "engineering",
    "tabId": "platform",
    "label": "Платформа и расширения",
    "features": [
      {
        "id": "cache",
        "kind": "static-route",
        "path": "/cache"
      },
      {
        "id": "plugin-sdk",
        "kind": "static-route",
        "path": "/plugin-sdk"
      },
      {
        "id": "adapters",
        "kind": "static-route",
        "path": "/adapters"
      },
      {
        "id": "portability",
        "kind": "static-route",
        "path": "/portability"
      }
    ]
  },
  {
    "workspaceId": "administration",
    "tabId": "providers",
    "entryRouteId": "settings",
    "label": "Провайдеры и модели",
    "features": [
      {
        "id": "keys",
        "kind": "static-route",
        "path": "/keys"
      },
      {
        "id": "google-studio",
        "kind": "static-route",
        "path": "/google-studio"
      },
      {
        "id": "google-cache",
        "kind": "static-route",
        "path": "/google-cache"
      },
      {
        "id": "pools",
        "kind": "static-route",
        "path": "/pools"
      },
      {
        "id": "groups",
        "kind": "static-route",
        "path": "/groups"
      },
      {
        "id": "key-notes",
        "kind": "static-route",
        "path": "/key-notes"
      },
      {
        "id": "rotations",
        "kind": "static-route",
        "path": "/rotations"
      },
      {
        "id": "smart-routing",
        "kind": "static-route",
        "path": "/smart-routing"
      },
      {
        "id": "routing",
        "kind": "static-route",
        "path": "/routing"
      },
      {
        "id": "provider-dashboard",
        "kind": "static-route",
        "path": "/provider-dashboard"
      },
      {
        "id": "model-explorer",
        "kind": "static-route",
        "path": "/model-explorer"
      },
      {
        "id": "provider-marketplace",
        "kind": "static-route",
        "path": "/provider-marketplace"
      },
      {
        "id": "groq-speed",
        "kind": "static-route",
        "path": "/groq-speed"
      },
      {
        "id": "nvidia-enterprise",
        "kind": "static-route",
        "path": "/nvidia-enterprise"
      },
      {
        "id": "openrouter",
        "kind": "static-route",
        "path": "/openrouter"
      }
    ]
  },
  {
    "workspaceId": "administration",
    "tabId": "usage",
    "label": "Использование и расходы",
    "features": [
      {
        "id": "analytics",
        "kind": "static-route",
        "path": "/analytics"
      },
      {
        "id": "pricing",
        "kind": "static-route",
        "path": "/pricing"
      },
      {
        "id": "budget",
        "kind": "static-route",
        "path": "/budget"
      },
      {
        "id": "cost-analytics",
        "kind": "static-route",
        "path": "/cost-analytics"
      },
      {
        "id": "cost-optimization",
        "kind": "static-route",
        "path": "/cost-optimization"
      },
      {
        "id": "budget-alerts",
        "kind": "static-route",
        "path": "/budget-alerts"
      },
      {
        "id": "costs",
        "kind": "static-route",
        "path": "/costs"
      },
      {
        "id": "key-usage-analytics",
        "kind": "static-route",
        "path": "/key-usage-analytics"
      }
    ]
  },
  {
    "workspaceId": "administration",
    "tabId": "integrations",
    "label": "Интеграции и плагины",
    "features": [
      {
        "id": "template-sharing",
        "kind": "static-route",
        "path": "/template-sharing"
      },
      {
        "id": "session-bindings",
        "kind": "static-route",
        "path": "/session-bindings"
      },
      {
        "id": "connectors",
        "kind": "static-route",
        "path": "/connectors"
      },
      {
        "id": "mcp",
        "kind": "static-route",
        "path": "/mcp"
      },
      {
        "id": "webhooks",
        "kind": "static-route",
        "path": "/webhooks"
      },
      {
        "id": "plugins",
        "kind": "static-route",
        "path": "/plugins"
      },
      {
        "id": "plugin-marketplace",
        "kind": "static-route",
        "path": "/plugin-marketplace"
      }
    ]
  },
  {
    "workspaceId": "administration",
    "tabId": "security",
    "label": "Безопасность и управление",
    "features": [
      {
        "id": "guardians",
        "kind": "static-route",
        "path": "/guardians"
      },
      {
        "id": "policies",
        "kind": "static-route",
        "path": "/policies"
      },
      {
        "id": "policy-editor",
        "kind": "static-route",
        "path": "/policy-editor"
      },
      {
        "id": "audit",
        "kind": "static-route",
        "path": "/audit"
      },
      {
        "id": "governance",
        "kind": "static-route",
        "path": "/governance"
      },
      {
        "id": "guardrails",
        "kind": "static-route",
        "path": "/guardrails"
      },
      {
        "id": "security",
        "kind": "static-route",
        "path": "/security"
      },
      {
        "id": "approvals",
        "kind": "static-route",
        "path": "/approvals"
      }
    ]
  },
  {
    "workspaceId": "administration",
    "tabId": "settings",
    "label": "Настройки и данные",
    "features": [
      {
        "id": "settings",
        "kind": "static-route",
        "path": "/settings"
      },
      {
        "id": "history",
        "kind": "static-route",
        "path": "/history"
      },
      {
        "id": "export-import",
        "kind": "static-route",
        "path": "/export-import"
      },
      {
        "id": "time-machine",
        "kind": "static-route",
        "path": "/time-machine"
      },
      {
        "id": "prompts",
        "kind": "static-route",
        "path": "/prompts"
      },
      {
        "id": "prompt-versions",
        "kind": "static-route",
        "path": "/prompt-versions"
      }
    ]
  }
];
