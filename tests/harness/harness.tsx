// Banc d'essai visuel : l'interface réelle, branchée sur le faux Jira des tests. Données
// FICTIVES. Sert à contrôler le rendu sans jamais toucher à une instance Jira. N'est référencé
// ni par board.html ni par vite.config.ts : il n'entre jamais dans dist/.
//
//   npm run harness   puis   http://localhost:5199/?scenario=board|board-filtre|board-session|
//                            board-vide|board-dnd|board-choix|board-statuts|board-erreur|board-goals|
//                            board-epingle|board-epingle-refus|board-multi|board-infos|
//                            board-soustaches|board-kanban|board-kanban-vide|ok|xsrf|refuse|session|deconnecte|
//                            board-chargement|board-planning|board-planning-deux-actifs|
//                            connexion|recherche-board|
//                            board-renommer|
//                            board-reglages[&onglet=board|goals|cardFields|cardColors]
import { render } from "preact";
import packageDocument from "../../package.json?raw";
import { App } from "../../src/app/App";
import { AppModel } from "../../src/app/model/AppModel";
import { resolveLanguage, setLanguage } from "../../src/i18n/language";
import "../../src/app/styles/app.css";
import { LoadDiagnosticsView } from "../../src/app/views/LoadDiagnosticsView";
import { withSwimlaneName, withTypeDestination } from "../../src/core/boardSettings";
import { BOARD_PROPERTY_KEYS, SPRINT_PROPERTY_KEYS } from "../../src/jira/writes";
import { preferAtlassianGoals } from "../support/atlassianGoalsBoard";
import {
  BOARD_URL,
  boardSiteJira,
  GOALS_DOCUMENT,
  SECOND_BOARD_URL,
  SPRINT_GOAL_TEXT,
  SPRINT_ISSUES,
  withSecondBoard,
} from "../support/boardFixture";
import { FakeJira, isWriteRequest, type Reply, XSRF_REFUSAL } from "../support/fakeJira";
import { fakePlatform } from "../support/fakePlatform";
import { goalsGateway } from "../support/goalsGateway";
import { issueJson, statusJson } from "../support/jiraFixtures";
import { withJqlFixture } from "../support/jqlFixture";
import { KANBAN_NAME, KANBAN_SUBQUERY } from "../support/kanbanFixture";
import { PLANNING_BACKLOG, planningFixture } from "../support/planningFixture";

const PROPERTY = `/rest/agile/1.0/sprint/42/properties/${SPRINT_PROPERTY_KEYS.diagnostic}`;
const OK: Reply = { status: 200, json: {} };
const CLOUD: Reply = {
  status: 200,
  json: { data: { tenantContexts: [{ cloudId: "cloud-test" }] } },
};
const STORED: Reply = { status: 200, json: { value: { probe: true } } };
const CORS: Reply = {
  status: 403,
  json: { code: 403, message: "Invalid CORS request" },
  headers: { "Content-Type": "application/json", "X-Failure-Category": "FAILURE_CLIENT_CORS" },
};

const scenario = new URLSearchParams(location.search).get("scenario") ?? "board";
const jiraLocale = new URLSearchParams(location.search).get("jiraLocale") ?? "fr-FR";
setLanguage(resolveLanguage("auto", jiraLocale));
const container = document.getElementById("app");

/**
 * Glisser-déposer simulé sur les vraies vues : les événements DOM sont ceux qu'un vrai glissé
 * produit (dragstart, dragover, drop, dragend), avec un DataTransfer réel.
 */
async function simulateDrop(
  issueKey: string,
  laneLabel: string,
  columnName: string,
  beforeKey: string | null,
) {
  const card = document.querySelector<HTMLElement>(`[data-issue-key="${issueKey}"]`);
  const cell = document.querySelector<HTMLElement>(`ul[aria-label="${laneLabel} — ${columnName}"]`);
  if (!card || !cell)
    throw new Error(`glissé impossible : ${issueKey} → ${laneLabel} / ${columnName}`);
  const data = new DataTransfer();
  const at = (element: HTMLElement, where: "top" | "bottom") => {
    const box = element.getBoundingClientRect();
    return { clientX: box.left + 10, clientY: where === "top" ? box.top + 2 : box.bottom - 2 };
  };
  const reference = beforeKey
    ? document.querySelector<HTMLElement>(`[data-issue-key="${beforeKey}"]`)
    : null;
  const point = reference ? at(reference, "top") : at(cell, "bottom");
  card.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: data }));
  await new Promise((resolve) => setTimeout(resolve, 50));
  const destination = cell.querySelector<HTMLElement>(".status-drop-zone") ?? cell;
  destination.dispatchEvent(
    new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: data, ...point }),
  );
  await new Promise((resolve) => setTimeout(resolve, 50));
  destination.dispatchEvent(
    new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data, ...point }),
  );
  card.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer: data }));
}

if (scenario.startsWith("board")) {
  const pinning = scenario === "board-epingle" || scenario === "board-epingle-refus";
  const kanban = scenario.startsWith("board-kanban");
  const withSubtasks = scenario === "board-soustaches";
  const goalPriorityDrag = scenario === "board-drag-goal-priority";
  const automaticTransitionDrag =
    scenario === "board-drag-transition-auto" || scenario === "board-drag-transition-screen";
  const automaticTransitionScreen = scenario === "board-drag-transition-screen";
  let automaticTransitionReady = false;
  const nativeTransitions: { issueKey: string; transitionId: string }[] = [];
  // Réglages du board, sur l'onglet `onglet` : objectifs, swimlanes RUN et OPS, règles de couleur.
  const reglages = scenario === "board-reglages";
  const persistSettings = reglages && new URLSearchParams(location.search).get("persist") === "1";
  const settingsStorageKey = "harness-team-settings";
  const swimlanes = scenario === "board-swimlanes" || kanban || reglages;
  const withGoals = scenario === "board-goals" || pinning || withSubtasks || kanban || reglages;
  // Filtres rapides FICTIFS du board ; le faux Jira « évalue » leur JQL par table.
  const quickFilters = [
    { id: 1, name: "Mes tickets", jql: "assignee = currentUser()", position: 0 },
    {
      id: 2,
      name: "Priorité haute",
      jql: "priority in (High, Highest)",
      description: "Priorités hautes et critiques",
      position: 1,
    },
    { id: 3, name: "Sans estimation", jql: '"Story Points" is EMPTY', position: 2 },
  ];
  const quickFilterAnswers: Record<string, string[]> = {
    "(assignee = currentUser()) AND sprint in (42)": ["ABC-101", "RUN-7"],
    "(priority in (High, Highest)) AND sprint in (42)": ["ABC-101", "RUN-7"],
    '("Story Points" is EMPTY) AND sprint in (42)': ["ABC-104", "RUN-7"],
  };
  const jira = boardSiteJira(
    withGoals
      ? {
          quickFilters,
          graphql: goalsGateway({
            goals: [
              {
                id: "ari:cloud:townsquare:c:goal/paiement",
                key: "GOAL-1",
                name: "Paiement en une étape",
                status: "on_track",
                owner: "Camille Durand",
                url: "https://home.atlassian.com/goal/1",
                workItems: ["ABC-101", "ABC-102"],
              },
              {
                id: "ari:cloud:townsquare:c:goal/stabilite",
                key: "GOAL-2",
                name: "Zéro incident",
                status: "at_risk",
                workItems: ["ABC-103"],
              },
              {
                id: "ari:cloud:townsquare:c:goal/securite",
                key: "GOAL-3",
                name: "Sécurité des comptes clients",
                status: "pending",
                owner: "Alex Martin",
              },
              {
                id: "ari:cloud:townsquare:c:goal/ancien",
                key: "GOAL-4",
                name: "Objectif archivé",
                isArchived: true,
              },
            ],
          }),
        }
      : { quickFilters, canEdit: scenario !== "board-lecture-seule" },
  );
  // Tickets du sprint servis par le faux Jira (sous-tâches comprises pour `board-soustaches`).
  let sprintSource: Record<string, unknown>[] = SPRINT_ISSUES;
  if (goalPriorityDrag) {
    // RUN ne contient qu'une carte : sa destination disparaît dès le rattachement.
    sprintSource = [
      ...SPRINT_ISSUES,
      issueJson("OPS-20", {
        summary: "Ouvrir un compte de test prestataire",
        typeId: "10007",
        typeName: "Demande de service",
        statusId: "3",
        statusName: "En cours",
      }),
    ];
    const goalsProperty = `/rest/agile/1.0/sprint/42/properties/${SPRINT_PROPERTY_KEYS.goals}`;
    let stored: unknown = GOALS_DOCUMENT;
    jira
      .on("GET", goalsProperty, () => ({ status: 200, json: { value: stored } }))
      .on("PUT", goalsProperty, (request) => {
        stored = request.body;
        return { status: 200 };
      })
      .on("GET", "/rest/api/3/issue/RUN-7", {
        status: 200,
        json: { fields: { status: statusJson("3", "En cours") } },
      })
      .on("GET", "/rest/api/3/issue/RUN-7/transitions", {
        status: 200,
        json: { transitions: [] },
      });
    Object.assign(window, {
      __goalPriority: {
        ready: false,
        document: () => stored,
        writes: () => jira.sent("PUT", goalsProperty).length,
        otherWrites: () =>
          jira.requests.filter(
            (request) =>
              request.method !== "GET" &&
              request.path !== "/gateway/api/graphql" &&
              request.path !== goalsProperty &&
              !request.path.endsWith(BOARD_PROPERTY_KEYS.teamSettings),
          ).length,
      },
    });
  }
  if (scenario === "board-renommer") {
    // Story 13.1 : sprint 42 tenu comme Jira, texte `goal` (E8) et propriété (E5) relus après écriture.
    const goalsProperty = `/rest/agile/1.0/sprint/42/properties/${SPRINT_PROPERTY_KEYS.goals}`;
    let goalText = SPRINT_GOAL_TEXT;
    let stored: unknown = GOALS_DOCUMENT;
    const sprint = () => ({
      id: 42,
      name: "Sprint 42",
      state: "active",
      startDate: "2026-09-14T08:00:00.000+0200",
      endDate: "2026-09-25T18:00:00.000+0200",
      goal: goalText,
    });
    jira
      .on("GET", "/rest/agile/1.0/board/7/sprint", () => ({
        status: 200,
        json: { isLast: true, values: [sprint()] },
      }))
      .on("GET", "/rest/agile/1.0/sprint/42", () => ({ status: 200, json: sprint() }))
      .on("POST", "/rest/agile/1.0/sprint/42", (request) => {
        goalText = (request.body as { goal: string }).goal;
        return { status: 200, json: sprint() };
      })
      .on("GET", goalsProperty, () => ({ status: 200, json: { value: stored } }))
      .on("PUT", goalsProperty, (request) => {
        stored = request.body;
        return { status: 200 };
      });
    Object.assign(window, {
      __goalRename: {
        ready: false,
        goalText: () => goalText,
        document: () => stored,
        writes: () =>
          jira.requests
            .filter(
              (request) =>
                isWriteRequest(request) && !request.path.endsWith(BOARD_PROPERTY_KEYS.teamSettings),
            )
            .map((request) => `${request.method} ${request.path}`),
      },
    });
  }
  if (withSubtasks) {
    // Sous-tâches FICTIVES : ABC-101 en cours (1/3), ABC-102 à faire mais toutes terminées,
    // ABC-103 terminé avec une sous-tâche encore ouverte.
    const SUBTASK = { id: "10003", name: "Sous-tâche", subtask: true };
    const status = {
      new: statusJson("1", "À faire", "new"),
      indeterminate: statusJson("3", "En cours", "indeterminate"),
      done: statusJson("6", "Terminé", "done"),
    };
    const subtask = (
      key: string,
      parent: string,
      summary: string,
      category: keyof typeof status,
      assignee?: [string, string],
    ) =>
      issueJson(key, {
        summary,
        ...(assignee ? { assigneeId: assignee[0], assigneeName: assignee[1] } : {}),
        extraFields: {
          issuetype: SUBTASK,
          status: status[category],
          parent: { key: parent, fields: { summary: parent } },
        },
      });
    const subtasks = [
      subtask("ABC-111", "ABC-101", "Maquette du récapitulatif", "done", ["u2", "Alex Martin"]),
      subtask("ABC-112", "ABC-101", "Écran récapitulatif", "indeterminate", [
        "u1",
        "Camille Durand",
      ]),
      subtask("ABC-113", "ABC-101", "Tests de bout en bout", "new"),
      subtask("ABC-121", "ABC-102", "Contrat d'API du prestataire", "done", ["u2", "Alex Martin"]),
      subtask("ABC-122", "ABC-102", "Client HTTP", "done", ["u2", "Alex Martin"]),
      subtask("ABC-131", "ABC-103", "Mesure après mise en production", "indeterminate"),
    ];
    const refs = (parent: string) =>
      subtasks
        .filter((json) => (json.fields as { parent: { key: string } }).parent.key === parent)
        .map((json) => ({ key: json.key, fields: json.fields }));
    const withRefs = SPRINT_ISSUES.map((issue) => ({
      ...issue,
      fields: { ...(issue.fields as object), subtasks: refs(issue.key as string) },
    }));
    // Servis par la route commune des tickets du sprint, déclarée plus bas (la dernière gagne).
    sprintSource = [...withRefs, ...subtasks];
  }
  if (swimlanes) {
    // Tickets FICTIFS hors objectifs : RUN (anomalies) et OPS (demandes), deux swimlanes par type.
    const ticket = (
      key: string,
      summary: string,
      type: [string, string],
      status: [string, string, string?],
    ) =>
      issueJson(key, {
        summary,
        typeId: type[0],
        typeName: type[1],
        statusId: status[0],
        statusName: status[1],
        ...(status[2] ? { category: status[2] } : {}),
      });
    const RECETTE: [string, string] = ["10005", "Anomalie de Recette"];
    const CONFIGURATION: [string, string] = ["10006", "Demande de configuration"];
    const SERVICE: [string, string] = ["10007", "Demande de service"];
    const TODO: [string, string, string] = ["1", "À faire", "new"];
    sprintSource = [
      ...SPRINT_ISSUES,
      ticket("RUN-8", "Montant arrondi sur la facture", RECETTE, TODO),
      ticket("RUN-9", "Libellé tronqué dans le panier", RECETTE, TODO),
      ticket("RUN-10", "Code promo refusé à tort", ["10004", "Anomalie Prod"], TODO),
      ticket("RUN-11", "Mail de confirmation en double", RECETTE, TODO),
      ticket("OPS-20", "Ouvrir un compte de test prestataire", SERVICE, TODO),
      ticket("OPS-21", "Paramétrer les frais de port", CONFIGURATION, ["3", "En cours"]),
      ticket("OPS-22", "Ajouter un moyen de paiement", CONFIGURATION, TODO),
    ];
  }
  jira.on("GET", "/rest/agile/1.0/board/7/issue", (request) => {
    const jql = request.url.searchParams.get("jql");
    const keys = jql === null ? null : quickFilterAnswers[jql];
    // Sans JQL (découverte des types du board) : tous les tickets servis, ceux du scénario compris.
    const issues =
      keys === undefined
        ? []
        : keys === null
          ? sprintSource
          : SPRINT_ISSUES.filter((issue) => keys.includes(issue.key as string));
    return { status: 200, json: { issues, total: issues.length } };
  });
  if (pinning || reglages) {
    // Propriété du sprint qui garde ce qu'on y écrit, comme Jira.
    const goalsProperty = `/rest/agile/1.0/sprint/42/properties/${SPRINT_PROPERTY_KEYS.goals}`;
    let stored: unknown = { atlassianGoalIds: [] };
    jira
      .on("GET", goalsProperty, () => ({ status: 200, json: { value: stored } }))
      .on("PUT", goalsProperty, (request) => {
        // Refus de droits (permission « Gérer les sprints » absente) : repli local proposé.
        if (scenario === "board-epingle-refus") {
          return { status: 403, json: { errorMessages: ["Manage Sprints requis"] } };
        }
        stored = request.body;
        return { status: 200 };
      });
  }
  // Réglages d'équipe : propriété du board qui garde ce qu'on y publie, comme Jira. Pour simuler la
  // publication d'un collègue depuis la console : `__equipe.publier({ agingThresholdDays: 9 })`.
  const teamProperty = `/rest/agile/1.0/board/7/properties/${BOARD_PROPERTY_KEYS.teamSettings}`;
  let teamStored: Record<string, unknown> | null = persistSettings
    ? (JSON.parse(localStorage.getItem(settingsStorageKey) ?? "null") as Record<
        string,
        unknown
      > | null)
    : null;
  const restoredSettings = teamStored !== null;
  jira
    .on("GET", teamProperty, () =>
      teamStored === null ? { status: 404 } : { status: 200, json: { value: teamStored } },
    )
    .on("PUT", teamProperty, (request) => {
      teamStored = request.body as Record<string, unknown>;
      if (persistSettings) localStorage.setItem(settingsStorageKey, JSON.stringify(teamStored));
      return { status: 201 };
    });
  Object.assign(window, {
    __equipe: {
      document: () => teamStored,
      writes: () => jira.sent("PUT", teamProperty).length,
      publier(settings: Record<string, unknown>) {
        const current = (teamStored?.settings ?? {}) as Record<string, unknown>;
        teamStored = {
          ...(teamStored ?? { version: 1 }),
          publishedAt: new Date().toISOString(),
          publishedBy: { accountId: "collegue", displayName: "Alex Martin" },
          settings: { ...current, ...settings },
        };
      },
    },
  });
  // Parents, drapeau, versions et titres longs FICTIFS, pour juger la carte.
  const cardExtras: Record<string, Record<string, unknown>> = {
    "ABC-101": {
      parent: {
        key: "ABC-90",
        fields: { summary: "3 - [Paiement] Parcours en une étape pour tous" },
      },
      fixVersions: [{ id: "1", name: "AppWeb 99.0.0" }],
      components: [{ id: "1", name: "Web" }],
    },
    "ABC-102": {
      parent: {
        key: "ABC-90",
        fields: { summary: "3 - [Paiement] Parcours en une étape pour tous" },
      },
      customfield_10021: [{ value: "Impediment" }],
      priority: { id: "2", name: "High" },
      created: "2026-04-20T09:00:00.000+0000",
    },
    "ABC-103": { parent: { key: "ABC-91", fields: { summary: "Performance du panier" } } },
    "ABC-105": {
      summary:
        "Rédiger la note de version détaillée pour le support, le service client et les partenaires",
      parent: { key: "ABC-12", fields: { summary: "Communication des versions" } },
    },
    "RUN-7": { parent: { key: "RUN-1", fields: { summary: "Stabilité de la production" } } },
  };
  // Historique FICTIF du sprint : ABC-105 y est entré après le démarrage, les autres y étaient.
  const changelog = (key: string) => ({
    histories: [
      {
        // Mis dans le sprint pendant le planning (le sprint démarre le 14/09), ABC-105 après.
        created:
          key === "ABC-105" ? "2026-09-17T10:00:00.000+0200" : "2026-09-12T10:00:00.000+0200",
        items: [{ field: "Sprint", fromString: null, toString: "Sprint 42" }],
      },
    ],
  });
  const decorated = (issue: Record<string, unknown>): Record<string, unknown> => {
    const extras = cardExtras[issue.key as string];
    const withHistory = {
      ...issue,
      changelog: changelog(issue.key as string),
    };
    return extras
      ? { ...withHistory, fields: { ...(issue.fields as Record<string, unknown>), ...extras } }
      : withHistory;
  };
  // Faux Jira qui évolue : après la transition, ABC-102 est « En cours ».
  let moved: { id: string; name: string } | null = null;
  const issues = () =>
    (scenario === "board-kanban-vide" ? [] : sprintSource)
      .map((issue) =>
        moved && issue.key === "ABC-102"
          ? issueJson("ABC-102", {
              summary: "Brancher le prestataire de paiement",
              statusId: moved.id,
              statusName: moved.name,
              points: 8,
              extraFields: { issuelinks: (issue.fields as { issuelinks: unknown }).issuelinks },
            })
          : issue,
      )
      .map(decorated);
  if (reglages) withJqlFixture(jira, issues());
  jira.on("GET", "/rest/agile/1.0/board/7/sprint/42/issue", () => ({
    status: 200,
    json: { issues: issues(), total: issues().length },
  }));
  if (kanban) {
    jira
      .on("GET", "/rest/agile/1.0/board/7", {
        status: 200,
        json: { id: 7, name: KANBAN_NAME, type: "kanban", location: { projectKey: "ABC" } },
      })
      .on("GET", "/rest/agile/1.0/board/7/configuration", {
        status: 200,
        json: {
          subQuery: { query: KANBAN_SUBQUERY },
          columnConfig: {
            columns: [
              { name: "À faire", statuses: [{ id: "1" }] },
              { name: "En cours", statuses: [{ id: "3" }, { id: "4" }], max: 2 },
              { name: "Terminé", statuses: [{ id: "6" }] },
            ],
          },
          estimation: { field: { fieldId: "customfield_10016" } },
        },
      })
      .on("GET", "/rest/agile/1.0/board/7/issue", (request) => {
        const jql = request.url.searchParams.get("jql");
        if (jql === null)
          return { status: 200, json: { issues: sprintSource, total: sprintSource.length } };
        const quick = quickFilters.find((filter) => jql.includes(`(${filter.jql})`));
        const keys = quick ? quickFilterAnswers[`(${quick.jql}) AND sprint in (42)`] : null;
        const result = keys
          ? issues().filter((issue) => keys.includes(issue.key as string))
          : issues();
        return { status: 200, json: { issues: result, total: result.length } };
      });
  }
  jira.on("GET", "/rest/api/3/issue/ABC-102", () => ({
    status: 200,
    json: {
      fields: {
        status: moved ? statusJson(moved.id, moved.name) : statusJson("1", "À faire", "new"),
      },
    },
  }));
  const target = ["21", "3", "En cours"];
  jira.on("GET", "/rest/api/3/issue/ABC-102/transitions", {
    status: 200,
    json: {
      transitions: [
        {
          id: target[0],
          name: `Vers ${target[2]}`,
          to: statusJson(target[1] ?? "", target[2] ?? ""),
          isAvailable: true,
        },
        ...(scenario === "board-choix"
          ? [
              {
                id: "22",
                name: "Démarrer avec validation",
                to: statusJson("3", "En cours"),
                isAvailable: true,
              },
            ]
          : []),
        { id: "23", name: "Envoyer en revue", to: statusJson("4", "Revue"), isAvailable: true },
      ],
    },
  });
  jira.on("POST", "/rest/api/3/issue/ABC-102/transitions", (request) => {
    if (scenario === "board-erreur") {
      return {
        status: 400,
        json: { errorMessages: ["Le validateur du workflow a refusé la transition."] },
      };
    }
    const id = (request.body as { transition: { id: string } }).transition.id;
    moved = id === "23" ? { id: "4", name: "Revue" } : { id: "3", name: "En cours" };
    return { status: 204 };
  });
  if (automaticTransitionDrag) {
    const path = "/rest/api/3/issue/ABC-102/transitions";
    jira.on("GET", path, {
      status: 200,
      json: {
        transitions: [
          {
            id: "90",
            name: "Premier chemin Jira",
            to: statusJson("3", "En cours"),
            isAvailable: true,
            hasScreen: automaticTransitionScreen,
          },
          {
            id: "21",
            name: "Autre chemin vers En cours",
            to: statusJson("3", "En cours"),
            isAvailable: true,
            hasScreen: false,
          },
          {
            id: "23",
            name: "Envoyer en revue",
            to: statusJson("4", "Revue"),
            isAvailable: true,
            hasScreen: false,
          },
        ],
      },
    });
    Object.assign(window, {
      __transitionAuto: {
        ready: () => automaticTransitionReady,
        transitionIds: () =>
          jira
            .sent("POST", path)
            .map((request) => (request.body as { transition: { id: string } }).transition.id),
        nativeCalls: () => nativeTransitions,
        otherWrites: () =>
          jira.requests.filter(
            (request) =>
              isWriteRequest(request) && request.path !== path && request.path !== teamProperty,
          ).length,
      },
    });
  }
  if (scenario === "board-vide") {
    jira.on("GET", "/rest/agile/1.0/board/7/sprint", {
      status: 200,
      json: { values: [], isLast: true },
    });
  }
  // Régression navigateur : des transitions réelles du point de vue de l’interface,
  // sur plusieurs swimlanes. Les écritures ne touchent que cette mémoire de test.
  if (scenario === "board-drag-regression") {
    const changed = new Set<string>();
    jira.on("GET", "/rest/agile/1.0/board/7/sprint/42/issue", () => ({
      status: 200,
      json: {
        issues: issues().map((item) =>
          changed.has(String(item.key))
            ? {
                ...item,
                fields: {
                  ...(item.fields as Record<string, unknown>),
                  status: statusJson("3", "En cours"),
                },
              }
            : item,
        ),
        total: issues().length,
      },
    }));
    for (const key of ["ABC-102", "ABC-103", "ABC-105"]) {
      jira.on("GET", `/rest/api/3/issue/${key}`, () => ({
        status: 200,
        json: {
          fields: {
            status: statusJson(changed.has(key) ? "3" : key === "ABC-103" ? "6" : "1", "Statut"),
          },
        },
      }));
      jira.on("GET", `/rest/api/3/issue/${key}/transitions`, {
        status: 200,
        json: {
          transitions: [
            { id: "21", name: "Démarrer", to: statusJson("3", "En cours"), isAvailable: true },
            { id: "23", name: "Relire", to: statusJson("4", "Revue"), isAvailable: true },
          ],
        },
      });
      jira.on("POST", `/rest/api/3/issue/${key}/transitions`, () => {
        changed.add(key);
        return { status: 204 };
      });
    }
  }
  // `board-planning-deux-actifs` : un second sprint actif (45) à clôturer depuis le menu.
  const planningScenario =
    scenario === "board-planning" || scenario === "board-planning-deux-actifs";
  const planning = planningScenario
    ? planningFixture(jira, {
        otherFutureSprint: true,
        secondActiveSprint: scenario === "board-planning-deux-actifs",
        // Carte en consultation de « Où sont les tickets », et une personne pour le menu Personne,
        // depuis que le sprint actif n'y figure plus (story 8.31).
        backlogSubtask: true,
        issueFields: {
          "ABC-202": { assignee: { accountId: "u1", displayName: "Camille Durand" } },
        },
      })
    : null;
  if (planning) {
    // Filtres rapides FICTIFS évalués sur le périmètre du planning (sprints du board et backlog) ;
    // les autres JQL gardent la réponse du board.
    const planningScope =
      "sprint in (43,44) OR sprint is EMPTY OR (sprint in closedSprints() AND status not in (6))";
    const planningAnswers: Record<string, string[]> = {
      [`(assignee = currentUser()) AND (${planningScope})`]: ["ABC-201", "ABC-210", "ABC-101"],
    };
    const planningIssues = () => [
      ...issues(),
      ...PLANNING_BACKLOG,
      issueJson("ABC-210"),
      issueJson("ABC-220"),
    ];
    jira.on("GET", "/rest/agile/1.0/board/7/issue", (request) => {
      const jql = request.url.searchParams.get("jql");
      if (jql === null) return { status: 200, json: { issues: issues(), total: issues().length } };
      const planned = planningAnswers[jql];
      if (planned) {
        const result = planningIssues().filter((issue) => planned.includes(issue.key as string));
        return { status: 200, json: { issues: result, total: result.length } };
      }
      if (jql.includes("closedSprints()"))
        return { status: 400, json: { errorMessages: [`JQL inattendu : ${jql}`] } };
      const quick = quickFilters.find((filter) => jql.includes(`(${filter.jql})`));
      const keys = quick ? quickFilterAnswers[`(${quick.jql}) AND sprint in (42)`] : null;
      const result = keys ? issues().filter((issue) => keys.includes(issue.key as string)) : [];
      return { status: 200, json: { issues: result, total: result.length } };
    });
  }
  let planningReady = false;
  /** Fenêtres natives de clôture et de démarrage demandées à la « page hôte » du banc. */
  const sprintDialogs: { action: string; sprintId: number }[] = [];
  /** Fiches natives demandées à la page hôte simulée (clé du ticket). */
  const openedIssues: string[] = [];
  const platform = {
    ...fakePlatform(jira),
    // Le banc affiche la version réellement construite, sans modifier ensuite son rendu.
    extensionVersion: (JSON.parse(packageDocument) as { version: string }).version,
  };
  if (planning) {
    // Simule le stockage Chrome après un rechargement, uniquement dans le profil de test vierge.
    const storageKey = "harness-planning-store";
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]") as [string, unknown][];
    for (const [key, value] of saved) platform.stored.set(key, value);
    const persist = () => localStorage.setItem(storageKey, JSON.stringify([...platform.stored]));
    Object.assign(platform.store, {
      set: async (key: string, value: unknown) => {
        platform.stored.set(key, value);
        persist();
      },
      remove: async (key: string) => {
        platform.stored.delete(key);
        persist();
      },
    });
  }
  // Épinglage et réglages : un board déjà réglé sur les Goals Atlassian, comme après un choix fait
  // dans les réglages ; sinon ses Goals, découverts après une première lecture, arriveraient masqués.
  if (pinning || reglages) await preferAtlassianGoals(platform);
  let continueLoading = () => {};
  const loadingGate = new Promise<void>((resolve) => {
    continueLoading = resolve;
  });
  const model = new AppModel(
    scenario === "board-chargement"
      ? {
          ...platform,
          fetch: async (url, init) => {
            if (new URL(url).pathname === "/rest/agile/1.0/board/7/sprint/42/issue") {
              await loadingGate;
            }
            return platform.fetch(url, init);
          },
        }
      : platform,
    undefined,
    jiraLocale,
  );
  // Preuves de la capture : état compilé et véritable point d'entrée du modèle, en lecture seule
  // dans le mode package. Cette sonde reste dans le banc fictif, absent de la distribution.
  Object.assign(window, {
    __storeCapture: {
      ready: () => planningReady,
      inspect: () => ({
        version: model.extensionVersion,
        view: model.view.value,
      }),
      canOpenPlanning() {
        model.showPlanning();
        return model.view.value === "planning";
      },
    },
  });
  if (planning) {
    // Planning en direct sur le faux Jira, et garde-fous du paquet : appels réels du modèle avec
    // un ancien brouillon déjà dans le stockage.
    Object.assign(window, {
      __planning: {
        inspect: planning.inspect,
        ready: () => planningReady,
        requestCount: () => jira.requests.length,
        /** Requêtes émises depuis `since` (index dans le journal du faux Jira). */
        requestsSince: (since: number) =>
          jira.requests.slice(since).map(({ method, path }) => `${method} ${path}`),
        /** JQL des filtres rapides envoyés à Jira depuis `since`. */
        quickFilterJql: (since: number) =>
          jira.requests
            .slice(since)
            .filter(({ path }) => path === "/rest/agile/1.0/board/7/issue")
            .map(({ url }) => url.searchParams.get("jql")),
        storedDrafts: () =>
          [...platform.stored].filter(([key]) => key.startsWith("sprint-planning.")),
        changeGoalText: planning.changeGoalText,
        /** Ancien brouillon `sprint-planning.v1` du site, comme l'écrivait la décision du 14/10. */
        async seedLegacyDraft() {
          const current = model.connection.value;
          if (current.state !== "connected") throw new Error("Board fictif non connecté");
          await platform.store.set(`sprint-planning.v1:${current.board.site.origin}`, {
            version: 1,
            boards: { "7": { sprintId: 43, goals: [{ id: "brouillon", title: "Ancien" }] } },
          });
        },
        sprintDialogs: () => sprintDialogs,
        openedIssues: () => openedIssues,
        /**
         * Fermeture simulée de la fenêtre native (message `refresh` de la page hôte) : validée,
         * le sprint actif `sprintId` est clos dans le faux Jira, `lagMs` après la fermeture
         * (clôture lente) ; annulée, il reste actif. Ne fait que lancer la vérification, qui
         * relit l'état du sprint jusqu'à 10 s : le contrôle attend son effet à l'écran.
         */
        closeNativeDialog(completed: boolean, lagMs = 0, sprintId = 42) {
          const current = model.connection.value;
          if (current.state !== "connected") throw new Error("Board fictif non connecté");
          const sprint =
            sprintId === 42
              ? planning.activeSprint
              : sprintId === 45
                ? planning.secondActiveSprint
                : null;
          if (!sprint) throw new Error(`Sprint actif fictif inconnu : ${sprintId}`);
          if (completed && lagMs > 0)
            setTimeout(() => {
              sprint.state = "closed";
            }, lagMs);
          else if (completed) sprint.state = "closed";
          void current.board.planning.afterNativeDialog();
        },
        async exerciseEntrypoints() {
          const current = model.connection.value;
          if (current.state !== "connected") throw new Error("Board fictif non connecté");
          model.showPlanning();
          await current.board.planning.load();
          await current.board.planning.refresh();
          await current.board.planning.selectSprint(43);
          const planningModel = current.board.planning;
          planningModel.setSearch("ABC");
          await planningModel.addGoal("Objectif du paquet");
          await planningModel.renameGoal("objectif", "Renommé");
          await planningModel.moveGoal("objectif", 1);
          await planningModel.removeGoal("objectif");
          await planningModel.placeIssue("ABC-201", null);
          await planningModel.removeIssue("ABC-210", { kind: "backlog" });
          await planningModel.removeIssue("ABC-210", { kind: "sprint", sprintId: 44 });
          await planningModel.saveVelocity(20);
          await planningModel.searchGoals("");
          await planningModel.pinGoal("ari-paquet");
          await planningModel.unpinGoal("ari-paquet");
          planningModel.closeActiveSprint(42);
          planningModel.dismissCarryOverReport();
          planningModel.startSprint();
          await planningModel.afterNativeDialog();
          model.view.value = "planning";
          return {
            snapshot: planningModel.snapshot.value,
            sprints: planningModel.sprints.value.length,
            gesturesEnabled: !planningModel.gesturesDisabled.value,
            sprintDialogs: sprintDialogs.length,
          };
        },
      },
    });
  }
  if (scenario === "board-chargement") {
    // Contrôles du seul banc fictif ; aucun de ces objets n'entre dans le paquet de production.
    Object.assign(window, {
      __chargement: {
        continuer: continueLoading,
        rapports: platform.copied,
        actualiser: async () => {
          const active = model.connection.value;
          if (active.state === "connected") await active.board.sync();
        },
      },
    });
  }
  // `&hote=1` : comme dans une page Jira hôte, pour voir le bouton « Retour à Jira » (sans effet ici).
  if (new URLSearchParams(location.search).get("hote") === "1") model.hostReturn.value = () => {};
  if (container)
    render(
      <>
        <App model={model} />
        {/* Le diagnostic visuel est réservé à ce scénario technique. */}
        {scenario === "board-chargement" && (
          <LoadDiagnosticsView diagnostics={model.loadDiagnostics} />
        )}
      </>,
      container,
    );
  await model.connect("acme.atlassian.net");
  const connection = model.connection.value;
  if (connection.state === "connected") {
    if (scenario === "board-multi") {
      // Deux boards enregistrés (le second, fictif, sur le projet XYZ) ; le board 7 est affiché.
      withSecondBoard(jira);
      await connection.board.detect(SECOND_BOARD_URL);
    }
    await connection.board.detect(BOARD_URL);
    if (scenario !== "board-chargement" && !planningScenario && !restoredSettings)
      await connection.board.applySettings(
        (current) => ({
          ...current,
          cardFields: [{ kind: "fixVersions" }, { kind: "components" }, { kind: "labels" }],
        }),
        { resync: true },
      );
    if (swimlanes && !restoredSettings) {
      // RUN : les anomalies (classées d'office hors objectifs) ; OPS : les demandes, regroupées.
      await connection.board.applySettings(
        (current) => {
          const ops = withTypeDestination(current, "10006", { kind: "newSwimlane" });
          const both = withTypeDestination(ops, "10007", { kind: "swimlane", swimlaneId: "2" });
          return withSwimlaneName(withSwimlaneName(both, "1", "RUN"), "2", "OPS");
        },
        { resync: true },
      );
    }
    if (goalPriorityDrag) {
      await connection.board.applySettings(
        (current) => ({
          ...withSwimlaneName(
            withTypeDestination(current, "10007", { kind: "newSwimlane" }),
            "2",
            "OPS",
          ),
          // Le retour vers RUN vide doit laisser la carte source immobile malgré cet ordre.
          blockOrder: ["swimlane:1", "goal:g-paiement", "goal:g-stabilite", "build", "swimlane:2"],
        }),
        { resync: true },
      );
      const hook = (window as unknown as { __goalPriority: { ready: boolean } }).__goalPriority;
      hook.ready = true;
    }
    if (scenario === "board-renommer") {
      const hook = (window as unknown as { __goalRename: { ready: boolean } }).__goalRename;
      hook.ready = true;
    }
    if (scenario === "board-statuts") {
      connection.board.startDrag("ABC-102", null);
    }
    if (scenario === "board-filtre") connection.board.toggleQuickFilter("blocked");
    if (pinning) model.showSettings("goals");
    if (reglages) {
      if (!restoredSettings)
        await connection.board.applySettings(
          (current) => ({
            ...current,
            cardColorRules: [
              {
                id: "incident",
                name: "Bloquant",
                jql: "priority in (High, Highest)",
                color: "red",
                enabled: true,
                kind: null,
              },
              {
                id: "support",
                name: "Support N3",
                jql: 'component = "Support N3"',
                color: "gray",
                enabled: false,
                kind: null,
              },
            ],
          }),
          { resync: true },
        );
      const tab = new URLSearchParams(location.search).get("onglet");
      model.showSettings(
        tab === "goals" || tab === "cardFields" || tab === "cardColors" ? tab : "board",
      );
    }
    if (["board-dnd", "board-choix", "board-erreur"].includes(scenario)) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      await simulateDrop("ABC-102", "Finaliser le parcours de paiement", "En cours", null);
    }
    if (scenario === "board-session") {
      jira.on("GET", "/rest/agile/1.0/board/7/sprint", { status: 401 });
      await connection.board.sync();
    }
    if (scenario === "board-infos") {
      // Explications flottantes : propriété du sprint illisible et tickets hors colonnes visibles.
      const snapshot = connection.board.snapshot.value;
      const [first] = snapshot?.goalIssues ?? [];
      if (snapshot && first) {
        connection.board.snapshot.value = {
          ...snapshot,
          goalsReadOnly: true,
          goalIssues: [
            ...snapshot.goalIssues,
            { ...first, issue: { ...first.issue, key: "ABC-999" }, columnId: null },
          ],
        };
      }
    }
    if (new URLSearchParams(location.search).get("masques") === "1") {
      // Une longue liste FICTIVE vérifie que le pied de navigation reste à l'écran.
      const snapshot = connection.board.snapshot.value;
      const configuration = connection.board.configuration.value;
      const first = snapshot?.goals[0];
      if (snapshot && configuration && first) {
        const hidden = Array.from({ length: 30 }, (_, index) => ({
          ...first,
          id: `masque-${index}`,
          title: `Objectif masqué ${index + 1}`,
          position: index + snapshot.goals.length,
        }));
        connection.board.configuration.value = {
          ...configuration,
          hiddenGoalIds: hidden.map((goal) => goal.id),
        };
        connection.board.snapshot.value = { ...snapshot, goals: [...snapshot.goals, ...hidden] };
      }
    }
    if (planning) {
      // Page hôte simulée : la demande est notée ; la fermeture vient de `closeNativeDialog`.
      connection.board.nativeSprintDialogHandler = (action, sprint) => {
        sprintDialogs.push({ action, sprintId: sprint.id });
        return true;
      };
      connection.board.nativeIssueHandler = (key) => {
        openedIssues.push(key);
      };
    }
    if (automaticTransitionDrag) {
      connection.board.nativeTransitionHandler = (issueKey, transition) => {
        nativeTransitions.push({ issueKey, transitionId: transition.id });
        return true;
      };
      automaticTransitionReady = true;
    }
    planningReady = true;
  }
} else if (scenario === "connexion") {
  // Premier lancement : aucun site enregistré, aucune requête vers un faux Jira.
  const model = new AppModel(fakePlatform(new FakeJira()), undefined, jiraLocale);
  if (container) render(<App model={model} />, container);
  await model.start();
} else if (scenario === "recherche-board") {
  // Connecté, mais aucun board choisi pour ce site : l'écran de recherche de board.
  const jira = new FakeJira().on("GET", "/rest/agile/1.0/board", (request) => {
    const name = (request.url.searchParams.get("name") ?? "").toLowerCase();
    const boards = [
      { id: 7, name: "Équipe Paiement", location: { projectKey: "ABC" } },
      { id: 12, name: "Équipe Sécurité", location: { projectKey: "SEC" } },
      { id: 19, name: "Équipe Mobile", location: { projectKey: "MOB" } },
    ].filter((board) => board.name.toLowerCase().includes(name));
    return { status: 200, json: { values: boards, isLast: true } };
  });
  const model = new AppModel(fakePlatform(jira), undefined, jiraLocale);
  if (container) render(<App model={model} />, container);
  await model.connect("acme.atlassian.net");
} else {
  const jira = new FakeJira()
    .on("GET", "/rest/api/3/myself", { status: 200, json: { displayName: "Personne Test" } })
    .on("GET", "/rest/agile/1.0/board/7/sprint", {
      status: 200,
      json: { values: [{ id: 42, name: "Sprint de test 12" }] },
    })
    .on("DELETE", PROPERTY, { status: 204 });
  switch (scenario) {
    case "xsrf":
      jira
        .on("POST", "/rest/api/3/jql/parse", XSRF_REFUSAL, OK)
        .on("POST", "/gateway/api/graphql", CORS)
        .on("GET", PROPERTY, { status: 404 }, STORED)
        .on("PUT", PROPERTY, XSRF_REFUSAL, { status: 201 });
      break;
    case "refuse":
      jira
        .on("POST", "/rest/api/3/jql/parse", XSRF_REFUSAL)
        .on("POST", "/gateway/api/graphql", XSRF_REFUSAL)
        .on("GET", PROPERTY, { status: 404 })
        .on("PUT", PROPERTY, XSRF_REFUSAL);
      break;
    case "session":
      jira.on("GET", "/rest/api/3/myself", { status: 401 });
      break;
    default:
      jira
        .on("POST", "/rest/api/3/jql/parse", OK)
        .on("POST", "/gateway/api/graphql", CLOUD)
        .on("GET", PROPERTY, { status: 404 }, STORED)
        .on("PUT", PROPERTY, { status: 201 });
  }

  const model = new AppModel(fakePlatform(jira), undefined, jiraLocale);
  if (container) render(<App model={model} />, container);
  if (scenario === "deconnecte") {
    await model.start();
    await model.connect("jira.acme.example");
  } else {
    await model.connect("acme.atlassian.net");
    model.showDiagnostic();
    const connection = model.connection.value;
    if (connection.state === "connected" && scenario !== "session") {
      await connection.diagnostic.findSprint(BOARD_URL);
      await connection.diagnostic.runWriteTest();
    }
  }
}
