// @vitest-environment happy-dom
import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { AppModel } from "../../src/app/model/AppModel";
import { SPRINT_PROPERTY_KEYS } from "../../src/jira/writes";
import {
  BOARD_URL,
  boardSiteJira,
  GOALS_DOCUMENT,
  SPRINT_GOAL_TEXT,
} from "../support/boardFixture";
import { isWriteRequest } from "../support/fakeJira";
import { fakePlatform } from "../support/fakePlatform";

// Story 13.1 : crayon « Renommer l'objectif » sur l'en-tête d'un objectif du sprint en cours.
// Données FICTIVES.

afterEach(() => {
  render(null, document.body);
  vi.restoreAllMocks();
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));
const PAIEMENT = "Finaliser le parcours de paiement";
const PROPERTY = `/rest/agile/1.0/sprint/42/properties/${SPRINT_PROPERTY_KEYS.goals}`;

/** `manageSprints` : droit lu dans Jira pour le projet du board (sprint d'origine connue). */
async function connectedBoard(options: { manageSprints?: boolean } = {}) {
  const sprint = { goal: SPRINT_GOAL_TEXT, property: structuredClone(GOALS_DOCUMENT) as unknown };
  const origin = options.manageSprints === undefined ? {} : { originBoardId: 7 };
  const json = () => ({ id: 42, name: "Sprint 42", state: "active", goal: sprint.goal, ...origin });
  const jira = boardSiteJira()
    .on("GET", "/rest/agile/1.0/board/7/project", {
      status: 200,
      json: { isLast: true, startAt: 0, values: [{ id: "10000", key: "ABC" }] },
    })
    .on("GET", "/rest/api/3/mypermissions", (request) => {
      const keys = request.url.searchParams.get("permissions")?.split(",") ?? [];
      const granted = (key: string) => key !== "ADMINISTER" && options.manageSprints === true;
      return {
        status: 200,
        json: {
          permissions: Object.fromEntries(
            keys.map((key) => [key, { key, havePermission: granted(key) }]),
          ),
        },
      };
    })
    .on("GET", "/rest/agile/1.0/board/7/sprint", () => ({
      status: 200,
      json: { isLast: true, values: [json()] },
    }))
    .on("GET", "/rest/agile/1.0/sprint/42", () => ({ status: 200, json: json() }))
    .on("POST", "/rest/agile/1.0/sprint/42", (request) => {
      sprint.goal = (request.body as { goal: string }).goal;
      return { status: 200, json: json() };
    })
    .on("GET", PROPERTY, () => ({
      status: 200,
      json: { key: SPRINT_PROPERTY_KEYS.goals, value: sprint.property },
    }))
    .on("PUT", PROPERTY, (request) => {
      sprint.property = request.body;
      return { status: 200 };
    });
  const model = new AppModel(fakePlatform(jira));
  render(<App model={model} />, document.body);
  await model.connect("acme.atlassian.net");
  const connection = model.connection.value;
  if (connection.state !== "connected") throw new Error("connexion attendue");
  await connection.board.detect(BOARD_URL);
  await tick();
  return { model, jira };
}

const pencil = (name: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="Renommer l'objectif ${name}"]`);
const field = (name: string) =>
  document.querySelector<HTMLInputElement>(
    `input[aria-label="Nouveau titre de l'objectif ${name}"]`,
  );
const key = (target: EventTarget, name: string) =>
  target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));

describe("renommer un objectif du sprint en cours depuis le board", () => {
  it("crayon après le titre : champ en place, Entrée écrit, le titre de Jira revient", async () => {
    const { jira } = await connectedBoard();
    const button = pencil(PAIEMENT);
    expect(button).not.toBeNull();
    // Le titre-bouton reste celui du focus sur l'objectif.
    expect(button?.previousElementSibling?.classList.contains("lane-title")).toBe(true);

    button?.click();
    await settle();
    const input = field(PAIEMENT);
    expect(input).not.toBeNull();
    expect(document.activeElement).toBe(input);

    if (!input) return;
    input.value = "Payer en 1 clic";
    key(input, "Enter");
    await vi.waitFor(() => expect(pencil("Payer en 1 clic")).not.toBeNull());
    expect(field(PAIEMENT)).toBeNull();
    expect(jira.requests.filter(isWriteRequest).map((r) => `${r.method} ${r.path}`)).toEqual([
      "POST /rest/agile/1.0/sprint/42",
      `PUT ${PROPERTY}`,
    ]);
  });

  it("Échap : le champ se ferme, rien n'est écrit", async () => {
    const { jira } = await connectedBoard();
    pencil(PAIEMENT)?.click();
    await settle();
    const input = field(PAIEMENT);
    if (!input) throw new Error("champ attendu");
    input.value = "Autre titre";
    key(input, "Escape");
    await settle();
    expect(field(PAIEMENT)).toBeNull();
    expect(pencil(PAIEMENT)).not.toBeNull();
    expect(jira.requests.filter(isWriteRequest)).toEqual([]);
  });

  it("sans « Gérer les sprints » : crayon inactif, raison au survol, aucun champ ni écriture", async () => {
    const { jira } = await connectedBoard({ manageSprints: false });
    await vi.waitFor(() => expect(pencil(PAIEMENT)?.getAttribute("aria-disabled")).toBe("true"));
    const button = pencil(PAIEMENT);
    expect(button?.title).toContain("Gérer les sprints");
    button?.click();
    await settle();
    expect(field(PAIEMENT)).toBeNull();
    expect(jira.requests.filter(isWriteRequest)).toEqual([]);
  });

  it("avec « Gérer les sprints » : crayon actif", async () => {
    const { jira } = await connectedBoard({ manageSprints: true });
    await vi.waitFor(() =>
      expect(jira.sent("GET", "/rest/api/3/mypermissions").length).toBeGreaterThan(0),
    );
    await settle();
    expect(pencil(PAIEMENT)?.hasAttribute("aria-disabled")).toBe(false);
    expect(pencil(PAIEMENT)?.title).toBe("Renommer l'objectif");
  });

  it("mode Daily : aucun crayon", async () => {
    await connectedBoard();
    expect(document.querySelector(".lane-rename")).not.toBeNull();
    document.documentElement.requestFullscreen = vi.fn(() => Promise.resolve());
    document.querySelector<HTMLButtonElement>('button[aria-label="Lancer la daily"]')?.click();
    await settle();
    expect(document.querySelector(".board-screen-daily")).not.toBeNull();
    expect(document.querySelector(".lane-rename")).toBeNull();
  });
});
