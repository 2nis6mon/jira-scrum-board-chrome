import { describe, expect, it, vi } from "vitest";
import { BoardModel } from "../../src/app/model/BoardModel";
import { goalColorName } from "../../src/core/sprintGoals";
import { normalizeSiteUrl } from "../../src/jira/site";
import { SPRINT_PROPERTY_KEYS } from "../../src/jira/writes";
import { atlassianGoalsPlatform } from "../support/atlassianGoalsBoard";
import {
  BOARD_URL,
  boardSiteJira,
  GOALS_DOCUMENT,
  SPRINT_GOAL_TEXT,
} from "../support/boardFixture";
import { type FakeJira, isWriteRequest, type Reply } from "../support/fakeJira";
import { fakePlatform } from "../support/fakePlatform";
import { issueJson } from "../support/jiraFixtures";

// Story 13.1 : renommer un objectif texte du sprint en cours depuis le board. Jira FICTIF tenu
// comme le vrai : le texte `goal` et la propriété écrits sont relus ensuite.

const SITE = normalizeSiteUrl("acme.atlassian.net");
const NOW = new Date("2026-09-18T10:00:00Z");
const PROPERTY = (id: number) =>
  `/rest/agile/1.0/sprint/${id}/properties/${SPRINT_PROPERTY_KEYS.goals}`;

interface SprintState {
  id: number;
  state: string;
  goal: string;
  originBoardId?: number;
  property: unknown;
}

interface Options {
  /** Sprints actifs du board ; le sprint 42 du banc par défaut. */
  sprints?: SprintState[];
  /** Réponse de `mypermissions` ; aucune route (droits indécidables) par défaut. */
  manageSprints?: boolean | "error";
  /** Réponse imposée à l'écriture de la propriété (E5). */
  propertyReply?: Reply;
}

function renameJira(options: Options = {}) {
  const sprints: SprintState[] = options.sprints ?? [
    { id: 42, state: "active", goal: SPRINT_GOAL_TEXT, property: structuredClone(GOALS_DOCUMENT) },
  ];
  const json = (sprint: SprintState) => ({
    id: sprint.id,
    name: `Sprint ${sprint.id}`,
    state: sprint.state,
    startDate: `2026-09-${10 + sprints.indexOf(sprint)}T08:00:00.000+0200`,
    endDate: "2026-09-25T18:00:00.000+0200",
    goal: sprint.goal,
    ...(sprint.originBoardId === undefined ? {} : { originBoardId: sprint.originBoardId }),
  });
  const jira = boardSiteJira().on("GET", "/rest/agile/1.0/board/7/sprint", () => ({
    status: 200,
    json: { isLast: true, values: sprints.filter((s) => s.state === "active").map(json) },
  }));
  sprints.forEach((sprint, index) => {
    if (index > 0) {
      const issues = [issueJson(`ABC-${300 + index}`, { summary: "Ticket du sprint" })];
      jira.on("GET", `/rest/agile/1.0/board/7/sprint/${sprint.id}/issue`, {
        status: 200,
        json: { issues, total: issues.length },
      });
    }
    jira
      .on("GET", `/rest/agile/1.0/sprint/${sprint.id}`, () => ({ status: 200, json: json(sprint) }))
      .on("POST", `/rest/agile/1.0/sprint/${sprint.id}`, (request) => {
        sprint.goal = (request.body as { goal: string }).goal;
        return { status: 200, json: json(sprint) };
      })
      .on("GET", PROPERTY(sprint.id), () =>
        sprint.property === null
          ? { status: 404 }
          : { status: 200, json: { key: SPRINT_PROPERTY_KEYS.goals, value: sprint.property } },
      )
      .on("PUT", PROPERTY(sprint.id), (request) => {
        if (options.propertyReply) return options.propertyReply;
        sprint.property = request.body;
        return { status: 200 };
      });
  });
  if (options.manageSprints !== undefined) {
    const manage = options.manageSprints;
    jira
      .on("GET", "/rest/agile/1.0/board/7/project", {
        status: 200,
        json: { isLast: true, startAt: 0, values: [{ id: "10000", key: "ABC" }] },
      })
      .on("GET", "/rest/api/3/mypermissions", (request): Reply => {
        if (manage === "error") return { status: 500 };
        const keys = request.url.searchParams.get("permissions")?.split(",") ?? [];
        return {
          status: 200,
          json: {
            permissions: Object.fromEntries(
              keys.map((key) => [key, { key, havePermission: key !== "ADMINISTER" && manage }]),
            ),
          },
        };
      });
  }
  return { jira, sprints };
}

async function renameBoard(options: Options = {}) {
  const { jira, sprints } = renameJira(options);
  const board = new BoardModel(SITE, fakePlatform(jira), { now: () => NOW });
  await board.load();
  await board.detect(BOARD_URL);
  return { board, jira, sprints };
}

const writes = (jira: FakeJira) =>
  jira.requests.filter(isWriteRequest).map((request) => `${request.method} ${request.path}`);

const titleOf = (board: BoardModel, id: string) =>
  board.snapshot.value?.goals.find((goal) => goal.id === id)?.title;

describe("BoardModel — renommer un objectif du sprint en cours (13.1)", () => {
  it("E8 sur le sprint actif puis E5, même identifiant : ses tickets restent sous l'objectif", async () => {
    const { board, jira, sprints } = await renameBoard();
    expect(board.renamableGoal("g-paiement")).toEqual({ kind: "ok" });

    await board.renameGoal("g-paiement", "  Payer en 1 clic ");

    expect(writes(jira)).toEqual(["POST /rest/agile/1.0/sprint/42", `PUT ${PROPERTY(42)}`]);
    // Seul le champ `goal` part ; la ligne de l'autre objectif garde son emoji.
    expect(jira.sent("POST", "/rest/agile/1.0/sprint/42")[0]?.body).toEqual({
      goal: "Payer en 1 clic\n🎯 Améliorer la stabilité",
    });
    expect(sprints[0]?.property).toMatchObject({
      goals: [
        { id: "g-paiement", title: "Payer en 1 clic", color: "goal1", position: 0 },
        { id: "g-stabilite", title: "Améliorer la stabilité", position: 1 },
      ],
      links: GOALS_DOCUMENT.links,
    });
    // Board relu : titre de Jira, tickets toujours rattachés.
    expect(titleOf(board, "g-paiement")).toBe("Payer en 1 clic");
    const goalOf = (key: string) =>
      board.snapshot.value?.goalIssues.find((issue) => issue.issue.key === key)?.goalId;
    expect(goalOf("ABC-101")).toBe("g-paiement");
    expect(goalOf("ABC-102")).toBe("g-paiement");
    expect(board.writeNotice.value).toBeNull();
    expect(board.renamingGoalId.value).toBeNull();
    const [entry] = await board.audit.list(SITE.origin);
    expect(entry).toMatchObject({
      action: "objectif",
      issueKey: null,
      from: "Finaliser le parcours de paiement",
      to: "Payer en 1 clic",
      outcome: "réussi",
    });
  });

  it("objectif encore absent de la propriété : couleur de sa position, jamais la couleur locale", async () => {
    const { board, sprints } = await renameBoard({
      sprints: [
        {
          id: 42,
          state: "active",
          goal: SPRINT_GOAL_TEXT,
          property: { ...GOALS_DOCUMENT, goals: [GOALS_DOCUMENT.goals[0]] },
        },
      ],
    });
    const stabilite = board.snapshot.value?.goals.find(
      (goal) => goal.title === "Améliorer la stabilité",
    );
    if (!stabilite) throw new Error("objectif attendu");
    await board.setGoalColor(stabilite.id, 7);
    expect(board.snapshot.value?.goals.find((goal) => goal.id === stabilite.id)?.color).toBe(
      goalColorName(7),
    );
    await board.renameGoal(stabilite.id, "Zéro incident");
    expect(sprints[0]?.property).toMatchObject({
      goals: [
        { id: "g-paiement", color: "goal1" },
        { id: stabilite.id, title: "Zéro incident", color: goalColorName(1), position: 1 },
      ],
    });
  });

  it.each([
    ["inchangé", "Finaliser le parcours de paiement"],
    ["vide", "   "],
  ])("titre %s : rien n'est écrit", async (_label, title) => {
    const { board, jira } = await renameBoard();
    await board.renameGoal("g-paiement", title);
    expect(writes(jira)).toEqual([]);
    expect(board.writeNotice.value).toBeNull();
  });

  it("titre d'un autre objectif du sprint (casse ignorée) : refus avant toute écriture", async () => {
    const { board, jira } = await renameBoard();
    await board.renameGoal("g-paiement", "AMÉLIORER la stabilité");
    expect(writes(jira)).toEqual([]);
    expect(board.writeNotice.value).toMatchObject({
      tone: "warning",
      text: "Un autre objectif de ce sprint porte déjà ce titre.",
      suggestion: "Rien n'a été écrit.",
    });
  });

  it("texte changé dans Jira depuis l'affichage : rien n'est écrit, board relu, « refaites »", async () => {
    const { board, jira, sprints } = await renameBoard();
    const sprint = sprints[0] as SprintState;
    sprint.goal = `${SPRINT_GOAL_TEXT}\nAjouté par un collègue`;
    await board.renameGoal("g-paiement", "Payer en 1 clic");
    expect(writes(jira)).toEqual([]);
    expect(board.writeNotice.value?.text).toContain("refaites votre modification");
    expect(board.snapshot.value?.goals.map((goal) => goal.title)).toContain(
      "Ajouté par un collègue",
    );
  });

  it("zone [id, titre] de la propriété changée : rien n'est écrit, « refaites »", async () => {
    const { board, jira, sprints } = await renameBoard();
    const sprint = sprints[0] as SprintState;
    sprint.property = {
      ...GOALS_DOCUMENT,
      goals: [{ id: "g-autre", title: "Finaliser le parcours de paiement", position: 0 }],
    };
    await board.renameGoal("g-paiement", "Payer en 1 clic");
    expect(writes(jira)).toEqual([]);
    expect(board.writeNotice.value?.text).toContain("refaites votre modification");
  });

  it("sprint clôturé entre l'affichage et le geste : rien n'est écrit", async () => {
    const { board, jira, sprints } = await renameBoard();
    const sprint = sprints[0] as SprintState;
    const shown = board.snapshot.value;
    sprint.state = "closed";
    // Le geste part du board affiché (l'auto-actualisation n'est pas encore passée).
    board.snapshot.value = shown;
    await board.renameGoal("g-paiement", "Payer en 1 clic");
    expect(writes(jira)).toEqual([]);
    expect(board.writeNotice.value?.text).toContain("Ce sprint n'est plus le sprint en cours.");
  });

  it("plusieurs sprints actifs : seuls le texte et la propriété du sprint de l'objectif sont écrits", async () => {
    const { board, jira } = await renameBoard({
      sprints: [
        {
          id: 42,
          state: "active",
          goal: SPRINT_GOAL_TEXT,
          property: structuredClone(GOALS_DOCUMENT),
        },
        {
          id: 43,
          state: "active",
          goal: "Ouvrir le magasin",
          property: { version: 1, goals: [{ id: "g-magasin", title: "Ouvrir le magasin" }] },
        },
      ],
    });
    expect(board.snapshot.value?.goalSprintOf?.["g-magasin"]).toBe(43);
    await board.renameGoal("g-magasin", "Ouvrir la boutique");
    expect(writes(jira)).toEqual(["POST /rest/agile/1.0/sprint/43", `PUT ${PROPERTY(43)}`]);
    expect(titleOf(board, "g-magasin")).toBe("Ouvrir la boutique");
    expect(titleOf(board, "g-paiement")).toBe("Finaliser le parcours de paiement");
  });

  it("sans « Gérer les sprints », non administrateur : geste désactivé, rien n'est écrit", async () => {
    const { board, jira } = await renameBoard({
      sprints: [
        {
          id: 42,
          state: "active",
          goal: SPRINT_GOAL_TEXT,
          originBoardId: 7,
          property: structuredClone(GOALS_DOCUMENT),
        },
      ],
      manageSprints: false,
    });
    board.renamableGoal("g-paiement");
    await vi.waitFor(() => expect(board.renamableGoal("g-paiement")).toEqual({ kind: "denied" }));
    await board.renameGoal("g-paiement", "Payer en 1 clic");
    expect(writes(jira)).toEqual([]);
    // Droits lus une fois : une nouvelle demande ne relit pas Jira.
    const reads = jira.sent("GET", "/rest/api/3/mypermissions").length;
    board.renamableGoal("g-stabilite");
    expect(jira.sent("GET", "/rest/api/3/mypermissions")).toHaveLength(reads);
  });

  it("droits indécidables (lecture en échec) : geste actif, une seule tentative", async () => {
    const { board, jira } = await renameBoard({
      sprints: [
        {
          id: 42,
          state: "active",
          goal: SPRINT_GOAL_TEXT,
          originBoardId: 7,
          property: structuredClone(GOALS_DOCUMENT),
        },
      ],
      manageSprints: "error",
    });
    board.renamableGoal("g-paiement");
    await vi.waitFor(() =>
      expect(jira.sent("GET", "/rest/api/3/mypermissions").length).toBeGreaterThan(0),
    );
    await Promise.resolve();
    expect(board.renamableGoal("g-paiement")).toEqual({ kind: "ok" });
    jira.on("POST", "/rest/agile/1.0/sprint/42", {
      status: 403,
      json: { errorMessages: ["Only a Jira administrator can update this sprint"] },
    });
    await board.renameGoal("g-paiement", "Payer en 1 clic");
    expect(writes(jira)).toEqual(["POST /rest/agile/1.0/sprint/42"]);
    expect(board.writeNotice.value?.text).toContain("Only a Jira administrator");
  });

  it("E8 confirmé puis E5 rejeté : étapes confirmées dites, rien rejoué, board relu", async () => {
    const { board, jira } = await renameBoard({
      propertyReply: { status: 403, json: { errorMessages: ["Interdit"] } },
    });
    await board.renameGoal("g-paiement", "Payer en 1 clic");
    expect(writes(jira)).toEqual(["POST /rest/agile/1.0/sprint/42", `PUT ${PROPERTY(42)}`]);
    expect(board.writeNotice.value).toMatchObject({ tone: "error" });
    expect(board.writeNotice.value?.text).toContain("Étapes confirmées : texte des objectifs");
    expect(board.writeNotice.value?.text).toContain("Aucune écriture n’a été rejouée");
    const [entry] = await board.audit.list(SITE.origin);
    expect(entry).toMatchObject({ action: "objectif", outcome: "échec" });
  });

  it("Goals Atlassian configurés (même en repli sur le texte) : aucun geste", async () => {
    const { jira } = renameJira();
    const board = new BoardModel(SITE, await atlassianGoalsPlatform(jira), { now: () => NOW });
    await board.load();
    await board.detect(BOARD_URL);
    expect(board.snapshot.value?.goalsOrigin).toBe("sprintText");
    expect(board.renamableGoal("g-paiement")).toEqual({ kind: "hidden" });
    await board.renameGoal("g-paiement", "Payer en 1 clic");
    expect(writes(jira)).toEqual([]);
  });

  it("objectif d'un sprint d'un autre board : aucun geste", async () => {
    const { board, jira } = await renameBoard({
      sprints: [
        {
          id: 42,
          state: "active",
          goal: SPRINT_GOAL_TEXT,
          originBoardId: 99,
          property: structuredClone(GOALS_DOCUMENT),
        },
      ],
    });
    expect(board.snapshot.value?.goals.length).toBeGreaterThan(0);
    expect(board.renamableGoal("g-paiement")).toEqual({ kind: "hidden" });
    await board.renameGoal("g-paiement", "Payer en 1 clic");
    expect(writes(jira)).toEqual([]);
  });
});
